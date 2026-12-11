import mongoose from "mongoose";
import { Order } from "../models/order.model.js";
import { Cart } from "../models/cart.model.js";
import { Product } from "../models/product.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { restoreStock } from "../utils/stock.js";

// flat shipping charge in rupees; change this one number to charge for delivery
const SHIPPING_PRICE = 0
const PAYMENT_METHODS = ["cod","razorpay"]
const CANCELLABLE_STATUSES = ["pending","processing"]

const roundMoney = (amount)=>Math.round(amount*100)/100

const cleanText = (value)=>typeof value==="string" ? value.trim() : ""

const validateShippingAddress = (address)=>{
    if(!address || typeof address!=="object" || Array.isArray(address)){
        throw new ApiError(400,"shippingAddress is required")
    }

    const shipping = {
        fullName:cleanText(address.fullName),
        phone:cleanText(address.phone),
        addressLine1:cleanText(address.addressLine1),
        addressLine2:cleanText(address.addressLine2),
        city:cleanText(address.city),
        state:cleanText(address.state),
        postalCode:cleanText(address.postalCode),
        country:cleanText(address.country) || "India"
    }

    const required = ["fullName","phone","addressLine1","city","state","postalCode"]
    const missing = required.filter((field)=>!shipping[field])
    if(missing.length>0){
        throw new ApiError(400,`Missing shipping address fields: ${missing.join(", ")}`)
    }

    if(!/^[6-9]\d{9}$/.test(shipping.phone)){
        throw new ApiError(400,"Phone must be a valid 10-digit Indian mobile number")
    }

    if(!/^\d{6}$/.test(shipping.postalCode)){
        throw new ApiError(400,"Postal code must be 6 digits")
    }

    return shipping
}

const createOrder = asyncHandler(async(req,res)=>{
    const shippingAddress = validateShippingAddress(req.body.shippingAddress)
    const {paymentMethod} = req.body

    if(!PAYMENT_METHODS.includes(paymentMethod)){
        throw new ApiError(400,`paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}`)
    }

    const cart = await Cart.findOne({user:req.user._id})
    if(!cart || cart.items.length===0){
        throw new ApiError(400,"Your cart is empty")
    }

    const products = await Product.find({_id:{$in:cart.items.map((item)=>item.product)}})
    const productMap = new Map(products.map((product)=>[String(product._id),product]))

    // first pass: nothing is changed yet, just make sure the whole cart can be ordered
    for(const item of cart.items){
        const product = productMap.get(String(item.product))
        if(!product || !product.isActive){
            throw new ApiError(409,"A product in your cart is no longer available. Remove it and try again.")
        }
        if(product.stock<item.quantity){
            throw new ApiError(409,`Only ${product.stock} of "${product.name}" in stock`)
        }
    }

    // second pass: reserve stock with an atomic check on every product
    const reserved = []
    try {
        for(const item of cart.items){
            const updated = await Product.findOneAndUpdate(
                {_id:item.product,isActive:true,stock:{$gte:item.quantity}},
                {$inc:{stock:-item.quantity}},
                {returnDocument:"after"}
            )
            if(!updated){
                const name = productMap.get(String(item.product)).name
                throw new ApiError(409,`"${name}" just ran out of stock. Please review your cart.`)
            }
            reserved.push(item)
        }
    } catch (error) {
        await restoreStock(reserved)
        throw error
    }

    const orderItems = cart.items.map((item)=>{
        const product = productMap.get(String(item.product))
        return {
            product:product._id,
            name:product.name,
            price:product.price,
            quantity:item.quantity,
            image:product.images?.[0]?.url || null
        }
    })

    const itemsTotal = roundMoney(
        orderItems.reduce((sum,item)=>sum+item.price*item.quantity,0)
    )

    let order
    try {
        order = await Order.create({
            user:req.user._id,
            items:orderItems,
            shippingAddress,
            itemsTotal,
            shippingPrice:SHIPPING_PRICE,
            totalAmount:roundMoney(itemsTotal+SHIPPING_PRICE),
            paymentMethod
        })
    } catch (error) {
        await restoreStock(reserved)
        throw error
    }

    await Cart.updateOne({user:req.user._id},{$set:{items:[]}})

    return res.status(201).json(
        new ApiResponse(201,order,"Order placed successfully")
    )
})

const getMyOrders = asyncHandler(async(req,res)=>{
    const page = Math.max(parseInt(req.query.page)||1,1)
    const limit = Math.min(Math.max(parseInt(req.query.limit)||10,1),50)

    const filter = {user:req.user._id}

    const totalItems = await Order.countDocuments(filter)
    const orders = await Order.find(filter)
        .sort({createdAt:-1,_id:1})
        .skip((page-1)*limit)
        .limit(limit)

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                orders,
                pagination:{
                    page,
                    limit,
                    totalItems,
                    totalPages:Math.ceil(totalItems/limit)
                }
            },
            "Orders fetched successfully"
        )
    )
})

const getOrderById = asyncHandler(async(req,res)=>{
    const {orderId} = req.params

    if(!mongoose.isValidObjectId(orderId)){
        throw new ApiError(400,"Invalid order id")
    }

    // customers can only see their own orders; admins can see any order
    const filter = {_id:orderId}
    if(req.user.role!=="admin"){
        filter.user = req.user._id
    }

    const order = await Order.findOne(filter)
    if(!order){
        throw new ApiError(404,"Order not found")
    }

    return res.status(200).json(
        new ApiResponse(200,order,"Order fetched successfully")
    )
})

const cancelOrder = asyncHandler(async(req,res)=>{
    const {orderId} = req.params

    if(!mongoose.isValidObjectId(orderId)){
        throw new ApiError(400,"Invalid order id")
    }

    // the status check and the change happen in one atomic step;
    // orders already paid online cannot be cancelled here because they need a refund
    const order = await Order.findOneAndUpdate(
        {
            _id:orderId,
            user:req.user._id,
            orderStatus:{$in:CANCELLABLE_STATUSES},
            paymentStatus:{$ne:"paid"}
        },
        {$set:{orderStatus:"cancelled",cancelledAt:new Date()}},
        {returnDocument:"after"}
    )

    if(!order){
        const existing = await Order.findOne({_id:orderId,user:req.user._id})
            .select("paymentStatus orderStatus")

        if(!existing){
            throw new ApiError(404,"Order not found")
        }

        if(existing.paymentStatus==="paid" && CANCELLABLE_STATUSES.includes(existing.orderStatus)){
            throw new ApiError(409,"This order was paid online. Please contact support to cancel it and get a refund.")
        }

        throw new ApiError(409,"This order can no longer be cancelled")
    }

    await restoreStock(order.items)

    return res.status(200).json(
        new ApiResponse(200,order,"Order cancelled successfully")
    )
})

export {
    createOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
}