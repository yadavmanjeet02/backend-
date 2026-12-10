import mongoose from "mongoose";
import { Category } from "../models/category.model.js";
import { Product } from "../models/product.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { slugify } from "../utils/slugify.js";

const createCategory = asyncHandler(async(req,res)=>{
    const {name,description} = req.body

    if(typeof name!=="string" || name.trim()===""){
        throw new ApiError(400,"Category name is required")
    }

    const slug = slugify(name)
    if(!slug){
        throw new ApiError(400,"Category name must contain letters or numbers")
    }

    const existing = await Category.findOne({
        $or:[{name:name.trim()},{slug}]
    })
    if(existing){
        throw new ApiError(409,"A category with this name already exists")
    }

    const category = await Category.create({
        name:name.trim(),
        slug,
        description:typeof description==="string" ? description.trim() : ""
    })

    return res.status(201).json(
        new ApiResponse(201,category,"Category created successfully")
    )
})

const getAllCategories = asyncHandler(async(req,res)=>{
    const categories = await Category.find({isActive:true}).sort({name:1})

    return res.status(200).json(
        new ApiResponse(200,categories,"Categories fetched successfully")
    )
})

const getCategoryById = asyncHandler(async(req,res)=>{
    const {categoryId} = req.params

    if(!mongoose.isValidObjectId(categoryId)){
        throw new ApiError(400,"Invalid category id")
    }

    const category = await Category.findById(categoryId)
    if(!category){
        throw new ApiError(404,"Category not found")
    }

    return res.status(200).json(
        new ApiResponse(200,category,"Category fetched successfully")
    )
})

const updateCategory = asyncHandler(async(req,res)=>{
    const {categoryId} = req.params

    if(!mongoose.isValidObjectId(categoryId)){
        throw new ApiError(400,"Invalid category id")
    }

    const {name,description,isActive} = req.body
    const updates = {}

    if(name!==undefined){
        if(typeof name!=="string" || name.trim()===""){
            throw new ApiError(400,"Category name cannot be empty")
        }
        const slug = slugify(name)
        if(!slug){
            throw new ApiError(400,"Category name must contain letters or numbers")
        }
        const conflict = await Category.findOne({
            _id:{$ne:categoryId},
            $or:[{name:name.trim()},{slug}]
        })
        if(conflict){
            throw new ApiError(409,"A category with this name already exists")
        }
        updates.name = name.trim()
        updates.slug = slug
    }

    if(description!==undefined){
        if(typeof description!=="string"){
            throw new ApiError(400,"Description must be text")
        }
        updates.description = description.trim()
    }

    if(isActive!==undefined){
        if(typeof isActive!=="boolean"){
            throw new ApiError(400,"isActive must be true or false")
        }
        updates.isActive = isActive
    }

    if(Object.keys(updates).length===0){
        throw new ApiError(400,"Nothing to update")
    }

    const category = await Category.findByIdAndUpdate(
        categoryId,
        {$set:updates},
        {returnDocument:"after",runValidators:true}
    )

    if(!category){
        throw new ApiError(404,"Category not found")
    }

    return res.status(200).json(
        new ApiResponse(200,category,"Category updated successfully")
    )
})

const deleteCategory = asyncHandler(async(req,res)=>{
    const {categoryId} = req.params

    if(!mongoose.isValidObjectId(categoryId)){
        throw new ApiError(400,"Invalid category id")
    }

    const category = await Category.findById(categoryId)
    if(!category){
        throw new ApiError(404,"Category not found")
    }

    // do not leave products pointing at a category that no longer exists
    const productCount = await Product.countDocuments({category:categoryId})
    if(productCount>0){
        throw new ApiError(409,`Cannot delete: ${productCount} product(s) still use this category. Move or delete them first.`)
    }

    await Category.findByIdAndDelete(categoryId)

    return res.status(200).json(
        new ApiResponse(200,{},"Category deleted successfully")
    )
})

export {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory
}