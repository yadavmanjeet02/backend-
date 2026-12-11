import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const ROLES = ["customer","admin"]

const escapeRegex = (text)=>text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")

const getAllUsers = asyncHandler(async(req,res)=>{
    const {role,search} = req.query

    const page = Math.max(parseInt(req.query.page)||1,1)
    const limit = Math.min(Math.max(parseInt(req.query.limit)||20,1),100)

    const filter = {}

    if(role!==undefined){
        if(!ROLES.includes(role)){
            throw new ApiError(400,`role must be one of: ${ROLES.join(", ")}`)
        }
        // users created before roles existed have no stored role, so "customer" means "not an admin"
        filter.role = role==="admin" ? "admin" : {$ne:"admin"}
    }

    if(typeof search==="string" && search.trim()!==""){
        const safeSearch = escapeRegex(search.trim())
        filter.$or = [
            {username:{$regex:safeSearch,$options:"i"}},
            {email:{$regex:safeSearch,$options:"i"}},
            {fullname:{$regex:safeSearch,$options:"i"}}
        ]
    }

    const totalItems = await User.countDocuments(filter)
    const users = await User.find(filter)
        .select("-password -refreshToken")
        .sort({createdAt:-1,_id:1})
        .skip((page-1)*limit)
        .limit(limit)

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                users,
                pagination:{
                    page,
                    limit,
                    totalItems,
                    totalPages:Math.ceil(totalItems/limit)
                }
            },
            "Users fetched successfully"
        )
    )
})

const updateUserRole = asyncHandler(async(req,res)=>{
    const {userId} = req.params
    const {role} = req.body

    if(!mongoose.isValidObjectId(userId)){
        throw new ApiError(400,"Invalid user id")
    }

    if(!ROLES.includes(role)){
        throw new ApiError(400,`role must be one of: ${ROLES.join(", ")}`)
    }

    // an admin cannot change their own role, so the last admin can never remove themselves
    if(String(req.user._id)===String(userId)){
        throw new ApiError(409,"You cannot change your own role")
    }

    const user = await User.findByIdAndUpdate(
        userId,
        {$set:{role}},
        {returnDocument:"after"}
    ).select("-password -refreshToken")

    if(!user){
        throw new ApiError(404,"User not found")
    }

    return res.status(200).json(
        new ApiResponse(200,user,`User role changed to ${role}`)
    )
})

export {
    getAllUsers,
    updateUserRole
}