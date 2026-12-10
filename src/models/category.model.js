import mongoose, {Schema} from "mongoose";

const categorySchema = new Schema({
    name:{
        type:String,
        required:true,
        unique:true,
        trim:true
    },
    slug:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true
    },
    description:{
        type:String,
        trim:true,
        default:""
    },
    isActive:{
        type:Boolean,
        default:true
    }
},
{
    timestamps:true
})

export const Category = mongoose.model("Category",categorySchema)
