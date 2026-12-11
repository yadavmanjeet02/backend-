import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import { ApiError } from "./utils/ApiError.js"
import { ApiResponse } from "./utils/ApiResponse.js"

//routes import 
import userRouter from "./routes/user.routes.js"
import categoryRouter from "./routes/category.routes.js"
import productRouter from "./routes/product.routes.js"
import cartRouter from "./routes/cart.routes.js"
import orderRouter from "./routes/order.routes.js"
import paymentRouter from "./routes/payment.routes.js"
import adminRouter from "./routes/admin.routes.js"
import addressRouter from "./routes/address.routes.js"

const app=express()

// CORS_ORIGIN in .env can hold several addresses separated by commas
const allowedOrigins=(process.env.CORS_ORIGIN||"")
    .split(",")
    .map((origin)=>origin.trim())
    .filter(Boolean)

app.use(cors({
    origin:allowedOrigins,
    credentials:true
    
}))

app.use(express.json({limit:"10kb"}))
app.use(express.urlencoded({extended:true,limit:"16kb"}))
// the website itself (HTML, CSS, JS) is served from the frontend folder
app.use(express.static("frontend"))
app.use(cookieParser())

// Express 5 leaves req.body undefined when no body is sent; default it so destructuring never crashes
app.use((req,res,next)=>{
    if(req.body===undefined){
        req.body={}
    }
    next()
})

// health check
app.get("/api/v1/health",(req,res)=>{
    res.status(200).json(new ApiResponse(200,{status:"ok"},"Server is running"))
})

//routes declaration
app.use("/api/v1/users", userRouter)
app.use("/api/v1/categories", categoryRouter)
app.use("/api/v1/products", productRouter)
app.use("/api/v1/cart", cartRouter)
app.use("/api/v1/orders", orderRouter)
app.use("/api/v1/payments", paymentRouter)
app.use("/api/v1/admin", adminRouter)
app.use("/api/v1/addresses", addressRouter)

// unknown route -> 404 JSON
app.use((req,res,next)=>{
    next(new ApiError(404,`Route not found: ${req.method} ${req.originalUrl}`))
})

// global error handler (must have 4 parameters so Express treats it as an error handler)
app.use((err,req,res,next)=>{
    let statusCode=err.statusCode||err.status||500
    let message=err.message||"Something went wrong"
    let errors=Array.isArray(err.errors)?err.errors:[]

    if(err.name==="ValidationError" && err.errors){
        statusCode=400
        message="Validation failed"
        errors=Object.values(err.errors).map((e)=>e.message)
    } else if(err.name==="CastError"){
        statusCode=400
        message=`Invalid ${err.path}: ${err.value}`
    } else if(err.code===11000){
        statusCode=409
        message=`Duplicate value for: ${Object.keys(err.keyValue||{}).join(", ")}`
    } else if(err.name==="MulterError"){
        statusCode=400
    } else if(err.type==="entity.parse.failed"){
        statusCode=400
        message="Invalid JSON in request body"
    }

    if(!Number.isInteger(statusCode) || statusCode<400 || statusCode>599){
        statusCode=500
    }

    if(statusCode>=500){
        console.error(err)
        if(process.env.NODE_ENV==="production"){
            message="Internal server error"
        }
    }

    return res.status(statusCode).json({
        statusCode,
        data:null,
        message,
        success:false,
        errors
    })
})

export { app }