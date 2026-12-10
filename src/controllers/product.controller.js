import mongoose from "mongoose";
import fs from "fs";
import { Product } from "../models/product.model.js";
import { Category } from "../models/category.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { uploadOnCloudinary, deleteOnCloudinaryImage } from "../utils/cloudinary.js";

// removes temp files saved by multer when a request fails before upload
const removeTempFiles = (files=[])=>{
    files.forEach((file)=>{
        try {
            if(file?.path && fs.existsSync(file.path)){
                fs.unlinkSync(file.path)
            }
        } catch (error) {
            console.log("Could not remove temp file",file?.path,error.message)
        }
    })
}

// multipart form fields arrive as strings, JSON bodies may send real numbers
const toNumber = (value)=>{
    if(typeof value==="number"){
        return Number.isFinite(value) ? value : null
    }
    if(typeof value!=="string" || value.trim()===""){
        return null
    }
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
}

const escapeRegex = (text)=>text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")

// validates the fields sent by the client; requireAll=true for create, false for update
const buildProductFields = async(body,requireAll)=>{
    const fields = {}
    const {name,description,price,stock,category,isActive} = body

    if(name!==undefined || requireAll){
        if(typeof name!=="string" || name.trim()===""){
            throw new ApiError(400,"Product name is required")
        }
        fields.name = name.trim()
    }

    if(description!==undefined){
        if(typeof description!=="string"){
            throw new ApiError(400,"Description must be text")
        }
        fields.description = description.trim()
    }

    if(price!==undefined || requireAll){
        const parsed = toNumber(price)
        if(parsed===null || parsed<0){
            throw new ApiError(400,"Price must be a number 0 or more")
        }
        fields.price = parsed
    }

    if(stock!==undefined){
        const parsed = toNumber(stock)
        if(parsed===null || !Number.isInteger(parsed) || parsed<0){
            throw new ApiError(400,"Stock must be a whole number 0 or more")
        }
        fields.stock = parsed
    }

    if(category!==undefined || requireAll){
        if(!mongoose.isValidObjectId(category)){
            throw new ApiError(400,"A valid category id is required")
        }
        const categoryDoc = await Category.findById(category)
        if(!categoryDoc || !categoryDoc.isActive){
            throw new ApiError(400,"Category not found or inactive")
        }
        fields.category = category
    }

    if(isActive!==undefined){
        let parsed = null
        if(isActive===true || isActive==="true") parsed = true
        if(isActive===false || isActive==="false") parsed = false
        if(parsed===null){
            throw new ApiError(400,"isActive must be true or false")
        }
        fields.isActive = parsed
    }

    return fields
}

const createProduct = asyncHandler(async(req,res)=>{
    const files = req.files || []

    let fields
    try {
        fields = await buildProductFields(req.body,true)
    } catch (error) {
        removeTempFiles(files)
        throw error
    }

    // upload images (uploadOnCloudinary deletes each temp file itself)
    const uploaded = await Promise.all(files.map((file)=>uploadOnCloudinary(file.path)))

    if(uploaded.some((item)=>!item)){
        await Promise.all(
            uploaded.filter(Boolean).map((item)=>deleteOnCloudinaryImage(item.public_id))
        )
        throw new ApiError(502,"Error while uploading product images")
    }

    const images = uploaded.map((item)=>({url:item.url,publicId:item.public_id}))

    let product
    try {
        product = await Product.create({...fields,images})
    } catch (error) {
        // do not leave orphan images on Cloudinary if saving fails
        await Promise.all(images.map((image)=>deleteOnCloudinaryImage(image.publicId)))
        throw error
    }

    const populated = await product.populate("category","name slug")

    return res.status(201).json(
        new ApiResponse(201,populated,"Product created successfully")
    )
})

const sortOptions = {
    newest:{createdAt:-1,_id:1},
    price_asc:{price:1,_id:1},
    price_desc:{price:-1,_id:1},
    name_asc:{name:1,_id:1}
}

const getAllProducts = asyncHandler(async(req,res)=>{
    const {search,category,minPrice,maxPrice,inStock,sort="newest"} = req.query

    const page = Math.max(parseInt(req.query.page)||1,1)
    const limit = Math.min(Math.max(parseInt(req.query.limit)||12,1),50)

    const filter = {isActive:true}

    if(search && String(search).trim()!==""){
        const safeSearch = escapeRegex(String(search).trim())
        filter.$or = [
            {name:{$regex:safeSearch,$options:"i"}},
            {description:{$regex:safeSearch,$options:"i"}}
        ]
    }

    if(category!==undefined){
        if(!mongoose.isValidObjectId(category)){
            throw new ApiError(400,"Invalid category id")
        }
        filter.category = category
    }

    if(minPrice!==undefined || maxPrice!==undefined){
        filter.price = {}
        if(minPrice!==undefined){
            const parsed = toNumber(minPrice)
            if(parsed===null){
                throw new ApiError(400,"minPrice must be a number")
            }
            filter.price.$gte = parsed
        }
        if(maxPrice!==undefined){
            const parsed = toNumber(maxPrice)
            if(parsed===null){
                throw new ApiError(400,"maxPrice must be a number")
            }
            filter.price.$lte = parsed
        }
    }

    if(inStock==="true"){
        filter.stock = {$gt:0}
    }

    if(!sortOptions[sort]){
        throw new ApiError(400,`sort must be one of: ${Object.keys(sortOptions).join(", ")}`)
    }

    const totalItems = await Product.countDocuments(filter)
    const products = await Product.find(filter)
        .sort(sortOptions[sort])
        .skip((page-1)*limit)
        .limit(limit)
        .populate("category","name slug")

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                products,
                pagination:{
                    page,
                    limit,
                    totalItems,
                    totalPages:Math.ceil(totalItems/limit)
                }
            },
            "Products fetched successfully"
        )
    )
})

const getProductById = asyncHandler(async(req,res)=>{
    const {productId} = req.params

    if(!mongoose.isValidObjectId(productId)){
        throw new ApiError(400,"Invalid product id")
    }

    const product = await Product.findOne({_id:productId,isActive:true})
        .populate("category","name slug")

    if(!product){
        throw new ApiError(404,"Product not found")
    }

    return res.status(200).json(
        new ApiResponse(200,product,"Product fetched successfully")
    )
})

const updateProduct = asyncHandler(async(req,res)=>{
    const {productId} = req.params

    if(!mongoose.isValidObjectId(productId)){
        throw new ApiError(400,"Invalid product id")
    }

    const fields = await buildProductFields(req.body,false)

    if(Object.keys(fields).length===0){
        throw new ApiError(400,"Nothing to update")
    }

    const product = await Product.findByIdAndUpdate(
        productId,
        {$set:fields},
        {returnDocument:"after",runValidators:true}
    ).populate("category","name slug")

    if(!product){
        throw new ApiError(404,"Product not found")
    }

    return res.status(200).json(
        new ApiResponse(200,product,"Product updated successfully")
    )
})

const deleteProduct = asyncHandler(async(req,res)=>{
    const {productId} = req.params

    if(!mongoose.isValidObjectId(productId)){
        throw new ApiError(400,"Invalid product id")
    }

    const product = await Product.findByIdAndDelete(productId)

    if(!product){
        throw new ApiError(404,"Product not found")
    }

    // remove the product's images from Cloudinary
    await Promise.all(
        product.images.map((image)=>deleteOnCloudinaryImage(image.publicId))
    )

    return res.status(200).json(
        new ApiResponse(200,{},"Product deleted successfully")
    )
})

export {
    createProduct,
    getAllProducts,
    getProductById,
    updateProduct,
    deleteProduct
}