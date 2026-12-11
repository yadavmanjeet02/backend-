import crypto from "crypto";
import mongoose from "mongoose";
import { Order } from "../models/order.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getRazorpay } from "../utils/razorpay.js";

// finds the logged-in user's own order and makes sure it is an online-payment order
const findMyOnlineOrder = async(orderId,userId)=>{
    if(!mongoose.isValidObjectId(orderId)){
        throw new ApiError(400,"Invalid order id")
    }

    const order = await Order.findOne({_id:orderId,user:userId})
    if(!order){
        throw new ApiError(404,"Order not found")
    }

    if(order.paymentMethod!=="razorpay"){
        throw new ApiError(400,"This order is not an online-payment order")
    }

    return order
}

// Razorpay signs "<razorpay_order_id>|<razorpay_payment_id>" with the key secret (HMAC SHA256)
const isValidSignature = (razorpayOrderId,razorpayPaymentId,signature)=>{
    if(!process.env.RAZORPAY_KEY_SECRET){
        throw new ApiError(500,"Online payments are not configured on the server")
    }

    const expected = crypto
        .createHmac("sha256",process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex")

    const expectedBuffer = Buffer.from(expected,"utf8")
    const givenBuffer = Buffer.from(String(signature),"utf8")

    return expectedBuffer.length===givenBuffer.length &&
        crypto.timingSafeEqual(expectedBuffer,givenBuffer)
}

// step 1: create a Razorpay order for an order that was placed with paymentMethod "razorpay"
const createRazorpayOrder = asyncHandler(async(req,res)=>{
    const order = await findMyOnlineOrder(req.body.orderId,req.user._id)

    if(order.orderStatus==="cancelled"){
        throw new ApiError(409,"This order was cancelled")
    }

    if(order.paymentStatus==="paid"){
        throw new ApiError(409,"This order is already paid")
    }

    // Razorpay amounts are in paise (1 rupee = 100 paise)
    const amount = Math.round(order.totalAmount*100)
    if(amount<100){
        throw new ApiError(400,"Order amount is too small for online payment")
    }

    let razorpayOrder
    try {
        razorpayOrder = await getRazorpay().orders.create({
            amount,
            currency:"INR",
            receipt:String(order._id)
        })
    } catch (error) {
        if(error instanceof ApiError){
            throw error
        }
        console.log("Razorpay order creation failed:",error?.error?.description || error?.message || error)
        throw new ApiError(502,"Could not start the payment. Please try again.")
    }

    // every attempt gets a fresh Razorpay order; a retry after a failed payment starts as pending again
    await Order.updateOne(
        {_id:order._id,paymentStatus:{$ne:"paid"}},
        {$set:{razorpayOrderId:razorpayOrder.id,paymentStatus:"pending"}}
    )

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                orderId:order._id,
                razorpayOrderId:razorpayOrder.id,
                amount:razorpayOrder.amount,
                currency:razorpayOrder.currency,
                keyId:process.env.RAZORPAY_KEY_ID
            },
            "Payment order created"
        )
    )
})

// step 2: the browser sends back what Razorpay returned; we only trust a correct signature
const verifyRazorpayPayment = asyncHandler(async(req,res)=>{
    const {orderId,razorpay_order_id,razorpay_payment_id,razorpay_signature} = req.body

    const missing = [
        ["razorpay_order_id",razorpay_order_id],
        ["razorpay_payment_id",razorpay_payment_id],
        ["razorpay_signature",razorpay_signature]
    ].filter(([name,value])=>typeof value!=="string" || value.trim()==="")

    if(missing.length>0){
        throw new ApiError(400,`Missing fields: ${missing.map(([name])=>name).join(", ")}`)
    }

    const order = await findMyOnlineOrder(orderId,req.user._id)

    // verifying the same payment twice is harmless
    if(order.paymentStatus==="paid"){
        if(order.razorpayPaymentId===razorpay_payment_id){
            return res.status(200).json(
                new ApiResponse(200,order,"Payment already verified")
            )
        }
        throw new ApiError(409,"This order is already paid")
    }

    if(order.orderStatus==="cancelled"){
        throw new ApiError(409,"This order was cancelled")
    }

    if(!order.razorpayOrderId || order.razorpayOrderId!==razorpay_order_id){
        throw new ApiError(400,"Payment does not match this order")
    }

    if(!isValidSignature(razorpay_order_id,razorpay_payment_id,razorpay_signature)){
        throw new ApiError(400,"Payment verification failed")
    }

    // the status check and the change happen in one atomic step
    const updated = await Order.findOneAndUpdate(
        {
            _id:order._id,
            user:req.user._id,
            paymentStatus:{$ne:"paid"},
            orderStatus:{$ne:"cancelled"}
        },
        {
            $set:{
                paymentStatus:"paid",
                razorpayPaymentId:razorpay_payment_id,
                paidAt:new Date(),
                orderStatus:"processing"
            }
        },
        {returnDocument:"after"}
    )

    if(!updated){
        throw new ApiError(409,"This order can no longer be updated")
    }

    return res.status(200).json(
        new ApiResponse(200,updated,"Payment verified successfully")
    )
})

// the browser tells us the payment attempt failed or was closed; the customer can retry afterwards
const markPaymentFailed = asyncHandler(async(req,res)=>{
    const order = await findMyOnlineOrder(req.body.orderId,req.user._id)

    const updated = await Order.findOneAndUpdate(
        {
            _id:order._id,
            paymentStatus:"pending",
            orderStatus:{$ne:"cancelled"}
        },
        {$set:{paymentStatus:"failed"}},
        {returnDocument:"after"}
    )

    if(!updated){
        throw new ApiError(409,"This payment cannot be marked as failed")
    }

    return res.status(200).json(
        new ApiResponse(200,updated,"Payment marked as failed. You can try again.")
    )
})

export {
    createRazorpayOrder,
    verifyRazorpayPayment,
    markPaymentFailed
}