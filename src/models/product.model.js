import mongoose, {Schema} from "mongoose";

const imageSchema = new Schema({
    url:{
        type:String,
        required:true
    },
    publicId:{
        type:String,
        required:true
    }
},{_id:false})

const productSchema = new Schema({
    name:{
        type:String,
        required:true,
        trim:true,
        index:true
    },
    description:{
        type:String,
        trim:true,
        default:""
    },
    price:{
        type:Number,
        required:true,
        min:0
    },
    stock:{
        type:Number,
        required:true,
        min:0,
        default:0
    },
    category:{
        type:Schema.Types.ObjectId,
        ref:"Category",
        required:true,
        index:true
    },
    images:[imageSchema],
    isActive:{
        type:Boolean,
        default:true
    }
},
{
    timestamps:true
})

export const Product = mongoose.model("Product",productSchema)