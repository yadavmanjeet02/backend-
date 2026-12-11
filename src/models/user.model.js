import mongoose, {Schema} from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt"

const addressSchema = new Schema({
    fullName:{
        type:String,
        required:true,
        trim:true
    },
    phone:{
        type:String,
        required:true,
        trim:true
    },
    addressLine1:{
        type:String,
        required:true,
        trim:true
    },
    addressLine2:{
        type:String,
        trim:true
    },
    city:{
        type:String,
        required:true,
        trim:true
    },
    state:{
        type:String,
        required:true,
        trim:true
    },
    postalCode:{
        type:String,
        required:true,
        trim:true
    },
    country:{
        type:String,
        default:"India",
        trim:true
    },
    isDefault:{
        type:Boolean,
        default:false
    }
})

const userSchema = new Schema({

    username:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true,
        index:true
    },
    email:{
        type:String,
        required:true,
        unique:true,
        lowercase:true,
        trim:true,
        
    },
    fullname:{
        type:String,
        required:true,
       
        trim:true,
        index:true
    },
    avatar:{
        type:String,//cloudinary url, optional
        default:""
        
    },
    coverimage:{
        type:String,    
        
    },
    role:{
        type:String,
        enum:["customer","admin"],
        default:"customer"
    },
    addresses:[addressSchema],
    watchHistory:[
        {
            type:Schema.Types.ObjectId,
            ref:"Video"
        }
    ],
    password:{
        type:String,
        required:[true,'Password is required']
    },
    refreshToken:{
        type:String
    }



},
{
    timestamps:true
});

userSchema.pre("save",async function (){
    if(!this.isModified("password")) return;
    this.password=await bcrypt.hash(this.password,10)
    
})

userSchema.methods.isPasswordCorrect =async function(password){
    return await bcrypt.compare(password,this.password)
}

userSchema.methods.generateAccessToken=function(){
    return jwt.sign(
        {
            _id:this._id,
            email:this.email,
            username:this.username,
            fullname:this.fullname

        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn:process.env.ACCESS_TOKEN_EXPIRY
        }
    )
}

userSchema.methods.generateRefreshToken=function(){
    return jwt.sign(
        {
            _id:this._id,

        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn:process.env.REFRESH_TOKEN_EXPIRY
        }
    )
}

export const User = mongoose.model("User",userSchema)