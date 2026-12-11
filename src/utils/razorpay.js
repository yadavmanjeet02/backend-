import Razorpay from "razorpay"
import { ApiError } from "./ApiError.js"

let instance = null

// created on first use so the server still starts if the keys are not set yet
export const getRazorpay = ()=>{
    if(!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET){
        throw new ApiError(500,"Online payments are not configured on the server")
    }

    if(!instance){
        instance = new Razorpay({
            key_id:process.env.RAZORPAY_KEY_ID,
            key_secret:process.env.RAZORPAY_KEY_SECRET
        })
    }

    return instance
}