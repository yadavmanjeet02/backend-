import mongoose from "mongoose";
import { Cart } from "../models/cart.model.js";
import { Product } from "../models/product.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_QUANTITY = 99

const parseQuantity = (value)=>{
    let parsed = NaN
    if(typeof value==="number"){
        parsed = value
    } else if(typeof value==="string" && value.trim()!==""){
        parsed = Number(value)
    }
    if(!Number.isInteger(parsed) || parsed<1 || parsed>MAX_QUANTITY){
        throw new ApiError(400,`Quantity must be a whole number between 1 and ${MAX_QUANTITY}`)
    }
    return parsed
}

const checkProductId = (productId)=>{
    if(!mongoose.isValidObjectId(productId)){
        throw new ApiError(400,"Invalid product id")
    }
}

const roundMoney = (amount)=>Math.round(amount*100)/100

const findItem = (cart,productId)=>{
    return cart.items.find((item)=>String(item.product)===String(productId))
}

// every user has exactly one cart; create it the first time it is needed
const getOrCreateCart = async(userId)=>{
    return Cart.findOneAndUpdate(
        {user:userId},
        {$setOnInsert:{items:[]}},
        {upsert:true,returnDocument:"after"}
    )
}

// builds the response using CURRENT product prices and stock
const buildCartView = async(cart)=>{
    const productIds = cart.items.map((item)=>item.product)
    const products = await Product.find({_id:{$in:productIds}})
        .select("name price stock images isActive")
    const productMap = new Map(products.map((product)=>[String(product._id),product]))

    let subtotal = 0
    let totalQuantity = 0
    let hasUnavailableItems = false

    const items = cart.items.map((item)=>{
        const product = productMap.get(String(item.product))
        let available = true
        let issue = null

        if(!product || !product.isActive){
            available = false
            issue = "This product is no longer available"
        } else if(product.stock < item.quantity){
            available = false
            issue = product.stock===0 ? "Out of stock" : `Only ${product.stock} in stock`
        }

        const lineTotal = available ? roundMoney(product.price*item.quantity) : 0

        if(available){
            subtotal += lineTotal
            totalQuantity += item.quantity
        } else {
            hasUnavailableItems = true
        }

        return {
            productId:item.product,
            name:product ? product.name : null,
            price:product ? product.price : null,
            image:product?.images?.[0]?.url || null,
            stock:product ? product.stock : 0,
            quantity:item.quantity,
            lineTotal,
            available,
            issue
        }
    })

    return {
        items,
        totalQuantity,
        subtotal:roundMoney(subtotal),
        hasUnavailableItems
    }
}

const getCart = asyncHandler(async(req,res)=>{
    const cart = await getOrCreateCart(req.user._id)
    const view = await buildCartView(cart)

    return res.status(200).json(
        new ApiResponse(200,view,"Cart fetched successfully")
    )
})

const addItem = asyncHandler(async(req,res)=>{
    const {productId} = req.body

    checkProductId(productId)
    const quantity = req.body.quantity===undefined ? 1 : parseQuantity(req.body.quantity)

    const product = await Product.findOne({_id:productId,isActive:true})
    if(!product){
        throw new ApiError(404,"Product not found")
    }

    if(product.stock===0){
        throw new ApiError(400,"This product is out of stock")
    }

    const cart = await getOrCreateCart(req.user._id)
    const existing = findItem(cart,productId)
    const inCart = existing ? existing.quantity : 0
    const newQuantity = inCart + quantity

    if(newQuantity>MAX_QUANTITY){
        throw new ApiError(400,`You can have at most ${MAX_QUANTITY} of one product in the cart`)
    }

    if(newQuantity>product.stock){
        throw new ApiError(
            400,
            `Only ${product.stock} in stock` + (inCart>0 ? ` (you already have ${inCart} in your cart)` : "")
        )
    }

    if(existing){
        existing.quantity = newQuantity
    } else {
        cart.items.push({product:product._id,quantity})
    }

    await cart.save()
    const view = await buildCartView(cart)

    return res.status(200).json(
        new ApiResponse(200,view,"Item added to cart")
    )
})

const updateItem = asyncHandler(async(req,res)=>{
    const {productId} = req.params

    checkProductId(productId)
    const quantity = parseQuantity(req.body.quantity)

    const cart = await getOrCreateCart(req.user._id)
    const existing = findItem(cart,productId)
    if(!existing){
        throw new ApiError(404,"Item is not in your cart")
    }

    const product = await Product.findOne({_id:productId,isActive:true})
    if(!product){
        throw new ApiError(404,"Product is no longer available. Remove it from your cart.")
    }

    if(product.stock===0){
        throw new ApiError(400,"This product is out of stock")
    }

    if(quantity>product.stock){
        throw new ApiError(400,`Only ${product.stock} in stock`)
    }

    existing.quantity = quantity
    await cart.save()
    const view = await buildCartView(cart)

    return res.status(200).json(
        new ApiResponse(200,view,"Cart updated")
    )
})

const removeItem = asyncHandler(async(req,res)=>{
    const {productId} = req.params

    checkProductId(productId)

    const cart = await getOrCreateCart(req.user._id)
    if(!findItem(cart,productId)){
        throw new ApiError(404,"Item is not in your cart")
    }

    cart.items = cart.items.filter((item)=>String(item.product)!==String(productId))
    await cart.save()
    const view = await buildCartView(cart)

    return res.status(200).json(
        new ApiResponse(200,view,"Item removed from cart")
    )
})

const clearCart = asyncHandler(async(req,res)=>{
    const cart = await getOrCreateCart(req.user._id)

    cart.items = []
    await cart.save()
    const view = await buildCartView(cart)

    return res.status(200).json(
        new ApiResponse(200,view,"Cart cleared")
    )
})

export {
    getCart,
    addItem,
    updateItem,
    removeItem,
    clearCart
}