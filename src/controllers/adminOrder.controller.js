import mongoose from "mongoose";
import { Order } from "../models/order.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { restoreStock } from "../utils/stock.js";

const ORDER_STATUSES = ["pending","processing","shipped","delivered","cancelled"]
const PAYMENT_STATUSES = ["pending","paid","failed","refunded"]

// which status an order may move to from its current status
const ALLOWED_TRANSITIONS = {
    pending:["processing","cancelled"],
    processing:["shipped","cancelled"],
    shipped:["delivered"],
    delivered:[],
    cancelled:[]
}

const checkOrderId = (orderId)=>{
    if(!mongoose.isValidObjectId(orderId)){
        throw new ApiError(400,"Invalid order id")
    }
}

const getAllOrders = asyncHandler(async(req,res)=>{
    const {status,paymentStatus} = req.query

    const page = Math.max(parseInt(req.query.page)||1,1)
    const limit = Math.min(Math.max(parseInt(req.query.limit)||20,1),100)

    const filter = {}

    if(status!==undefined){
        if(!ORDER_STATUSES.includes(status)){
            throw new ApiError(400,`status must be one of: ${ORDER_STATUSES.join(", ")}`)
        }
        filter.orderStatus = status
    }

    if(paymentStatus!==undefined){
        if(!PAYMENT_STATUSES.includes(paymentStatus)){
            throw new ApiError(400,`paymentStatus must be one of: ${PAYMENT_STATUSES.join(", ")}`)
        }
        filter.paymentStatus = paymentStatus
    }

    const totalItems = await Order.countDocuments(filter)
    const orders = await Order.find(filter)
        .sort({createdAt:-1,_id:1})
        .skip((page-1)*limit)
        .limit(limit)
        .populate("user","username email fullname")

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

const getOrderByIdAdmin = asyncHandler(async(req,res)=>{
    const {orderId} = req.params
    checkOrderId(orderId)

    const order = await Order.findById(orderId).populate("user","username email fullname")
    if(!order){
        throw new ApiError(404,"Order not found")
    }

    return res.status(200).json(
        new ApiResponse(200,order,"Order fetched successfully")
    )
})

const updateOrderStatus = asyncHandler(async(req,res)=>{
    const {orderId} = req.params
    const {status} = req.body

    checkOrderId(orderId)

    if(!ORDER_STATUSES.includes(status)){
        throw new ApiError(400,`status must be one of: ${ORDER_STATUSES.join(", ")}`)
    }

    const order = await Order.findById(orderId)
    if(!order){
        throw new ApiError(404,"Order not found")
    }

    if(!ALLOWED_TRANSITIONS[order.orderStatus].includes(status)){
        throw new ApiError(409,`Cannot change status from ${order.orderStatus} to ${status}`)
    }

    // an online order must be paid before it is processed
    const isOnline = order.paymentMethod==="razorpay"
    if(isOnline && order.paymentStatus!=="paid" && status!=="cancelled"){
        throw new ApiError(409,"This online order has not been paid yet")
    }

    // refunds are not built yet, so paid online orders cannot be cancelled here
    if(status==="cancelled" && order.paymentStatus==="paid"){
        throw new ApiError(409,"This order was paid online. Cancelling it needs a refund, which is not available yet.")
    }

    const changes = {orderStatus:status}

    if(status==="cancelled"){
        changes.cancelledAt = new Date()
    }

    if(status==="delivered"){
        changes.deliveredAt = new Date()
        // cash on delivery is paid when the parcel is handed over
        if(order.paymentMethod==="cod"){
            changes.paymentStatus = "paid"
            changes.paidAt = new Date()
        }
    }

    // only apply the change if the order is still exactly as we read it
    const updated = await Order.findOneAndUpdate(
        {_id:order._id,orderStatus:order.orderStatus,paymentStatus:order.paymentStatus},
        {$set:changes},
        {returnDocument:"after"}
    )

    if(!updated){
        throw new ApiError(409,"The order was changed by someone else. Please reload it and try again.")
    }

    if(status==="cancelled"){
        await restoreStock(updated.items)
    }

    return res.status(200).json(
        new ApiResponse(200,updated,`Order status changed to ${status}`)
    )
})

export {
    getAllOrders,
    getOrderByIdAdmin,
    updateOrderStatus
}