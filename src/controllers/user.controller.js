import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/user.model.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import fs from "fs";

// cookies: secure + cross-site only in production (needed for Vercel frontend + Render backend)
const cookieOptions = ()=>{
    const isProduction = process.env.NODE_ENV === "production"
    return {
        httpOnly:true,
        secure:isProduction,
        sameSite:isProduction ? "none" : "lax"
    }
}

// deletes temp files saved by multer when a request fails before they reach Cloudinary
const removeTempFiles = (...filePaths)=>{
    filePaths.forEach((filePath)=>{
        try {
            if(filePath && fs.existsSync(filePath)){
                fs.unlinkSync(filePath)
            }
        } catch (error) {
            console.log("Could not remove temp file",filePath,error.message)
        }
    })
}

const generateAccessAndRefreshTokens= async(userId)=>{
    try {
        const user= await User.findById(userId)
        const accessToken=user.generateAccessToken()
        const refreshToken = user.generateRefreshToken()

        user.refreshToken=refreshToken
        await user.save({validateBeforeSave : false})

        return {accessToken,refreshToken}

        
    } catch (error) {
        throw new ApiError(500,"Something went wrong while generating access and refresh tokens")
    }
}

const registerUser = asyncHandler(async (req,res)=>{
    //get user details from frontend
    //validation-not empty
    //check if user already exist:username ,email
    //upload avatar and cover image to cloudinary if they were sent (both are optional)
    //create user object-create entry in db
    //remove password and refresh token field from response
    //check for user reation
    //return response

    const {fullname,username,email,password} = req.body

    const avatarLocalPath=req.files?.avatar?.[0]?.path;
    const coverimageLocalPath = req.files?.coverimage?.[0]?.path

    try {
        if(
            [fullname,username,email,password].some((field)=> 
            typeof field!=="string" || field.trim()==="")
        ){
            throw new ApiError(400,"All fields are required")
        }

        if(password.length<6){
            throw new ApiError(400,"Password must be at least 6 characters")
        }

        const existedUser=await User.findOne({
            $or:[{ username: username.toLowerCase() },{ email }] 
        })
        
        if(existedUser){
            throw new ApiError(409,"User with email or username already exists")
        }
    } catch (error) {
        removeTempFiles(avatarLocalPath,coverimageLocalPath)
        throw error
    }

    // uploadOnCloudinary removes each temp file itself, whether the upload works or not
    let avatarUrl = ""
    if(avatarLocalPath){
        const avatar = await uploadOnCloudinary(avatarLocalPath)
        if(!avatar){
            removeTempFiles(coverimageLocalPath)
            throw new ApiError(400,"Error while uploading avatar")
        }
        avatarUrl = avatar.url
    }

    let coverimageUrl = ""
    if(coverimageLocalPath){
        const coverimage = await uploadOnCloudinary(coverimageLocalPath)
        coverimageUrl = coverimage?.url || ""
    }
    
    const user=await User.create({
        fullname,
        avatar:avatarUrl,
        coverimage:coverimageUrl,
        email,
        password,
        username:username.toLowerCase()
    })

    const createdUser =await User.findById(user._id).select(
        "-password -refreshToken"
    )

    if(!createdUser){
        throw new ApiError(500,"Something went wrong while registering the user")
    }
    
    return res.status(201).json(
        new ApiResponse(201,createdUser,"User registered Successfully")
    )

})

const loginUser=asyncHandler(async (req,res)=>{
    //req body->dat
    //username or email 
    //find te user
    //password check
    //access and refresk token
    //send cookie

    const {email, username, password}= req.body

    if(!username && !email){
        throw new ApiError(400,"username or email is required")

    }

    if(!password){
        throw new ApiError(400,"password is required")
    }

    const user=await User.findOne({
        $or:[{email},{username}]
    })

    if(!user){
        throw new ApiError(404,"user does not exist")
    }

    const isPasswordValid=await user.isPasswordCorrect(password)

    if(!isPasswordValid){
        throw new ApiError(401,"Invalid user credentials")
    }
    
    const {accessToken,refreshToken}=await generateAccessAndRefreshTokens(user._id)

    const loggedInUser=await User.findById(user._id).select("-password -refreshToken")

    //cookies
    const options=cookieOptions()

    return res
    .status(200)
    .cookie("accessToken",accessToken, options)
    .cookie("refreshToken",refreshToken,options)
    .json(
        new ApiResponse(
            200,
            {
                user:loggedInUser,accessToken,refreshToken
            },
            "User logged in successfully"
        )
    )



})

const logoutUser=asyncHandler(async(req,res)=>{
    await User.findByIdAndUpdate(
        req.user._id,
        {
            $unset:{
                refreshToken:1
            }
        },{
            new:true
        }
    )
    const options=cookieOptions()

    return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(
        new ApiResponse(200,{},"User logged out")
    )

})

const refreshaccessToken=asyncHandler(async(req,res)=>{

    const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken

    if(!incomingRefreshToken){
        throw new ApiError(401,"unauthorized request")
    }
    
    try {
        const decodedToken=jwt.verify(incomingRefreshToken,process.env.REFRESH_TOKEN_SECRET)
    
        const user=await User.findById(decodedToken?._id)
    
        if(!user){
            throw new ApiError(401,"Invalid refresh Token")
        }
    
        if(user?.refreshToken !== incomingRefreshToken){
            throw new ApiError(401,"Refresh Token is expired or used ")
        }
        
        const options=cookieOptions()
    
        const {accessToken,refreshToken:newRefreshToken}=await generateAccessAndRefreshTokens(user._id)
    
        return res
        .status(200)
        .cookie("accessToken",accessToken,options)
        .cookie("refreshToken",newRefreshToken,options)
        .json(
            new ApiResponse(
                200,
                {accessToken,refreshToken:newRefreshToken},
                "Access Token Refreshed"
            )
        )
    } catch (error) {

        throw new ApiError(401,error?.message || "Invalid refresh Token")
        
    }

})

const changecurrentPassword=asyncHandler(async(req,res)=>{

    const {oldPassword,newPassword}=req.body

    if(!oldPassword || !newPassword){
        throw new ApiError(400,"oldPassword and newPassword are required")
    }

    if(newPassword.length<6){
        throw new ApiError(400,"Password must be at least 6 characters")
    }

    const user=await User.findById(req.user?._id)

    const isPasswordCorrect =await user.isPasswordCorrect(oldPassword)
     
    if(!isPasswordCorrect){
        throw new ApiError(400,"Invalid Old Password")
    }

    user.password=newPassword
    await user.save({validateBeforeSave:false})

    return res
    .status(200)
    .json( new ApiResponse(200,{},"Password Changed Successfully"))


})

const getCurrentUser=asyncHandler(async(req,res)=>{

    return res
    .status(200)
    .json(
        new ApiResponse(200,req.user,"current user fetched successfully")
    )
})

const updateAccountDetails=asyncHandler(async(req,res)=>{

    const {fullname,email} =req.body

    if(!fullname || !email){
        throw new ApiError(400,"All fields are required")
    }

    const user=await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                fullname,
                email:email
            }
        },
        {returnDocument:"after"}
    ).select("-password -refreshToken")

    
    return res
    .status(200)
    .json(
        new ApiResponse(200,user,"account details updated successfully")
    )

})

const updateUserAvatar=asyncHandler(async(req,res)=>{

    const avatarLocalPath=req.file?.path

    if(!avatarLocalPath){
        throw new ApiError(400,"Avatar file is missing")
    }

    const avatar= await uploadOnCloudinary(avatarLocalPath)

    if(!avatar || !avatar.url){
        throw new ApiError(400,"Error while uploading Avatar ")
    
    }

    const user=await User.findByIdAndUpdate(
        req.user._id,
        {
            $set:{
                avatar:avatar.url
            }
        },
        {returnDocument:"after"}
    ).select("-password -refreshToken")
    
    return res
    .status(200)
    .json(
        new ApiResponse(200,user,"avatar updated successfully")
    )

})

const updateUserCoverImage=asyncHandler(async(req,res)=>{

    const coverimageLocalPath=req.file?.path

    if(!coverimageLocalPath){
        throw new ApiError(400,"Coverimage file is missing")
    }

    const coverimage= await uploadOnCloudinary(coverimageLocalPath)

    if(!coverimage || !coverimage.url){
        throw new ApiError(400,"Error while uploading coverimage ")
    
    }

    const user=await User.findByIdAndUpdate(
        req.user._id,
        {
            $set:{
                coverimage:coverimage.url
            }
        },
        {returnDocument:"after"}
    ).select("-password -refreshToken")
    
    return res
    .status(200)
    .json(
        new ApiResponse(200,user,"coverimage updated successfully")
    )

})

const getUserChannelProfile=asyncHandler(async(req,res)=>{

    const {username}=req.params

    if(!username?.trim()){
        throw new ApiError(400,"username is missing")
    }

    const channel=await User.aggregate([
        {
            $match:{
                username:username?.toLowerCase()
            }
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:"_id",
                foreignField:"channel",
                as:"subscribers"
            }
        },
        {
            $lookup:{
                from:"subscriptions",
                localField:"_id",
                foreignField:"subscriber",
                as:"subscribedTo"

            }
        },
        {
            $addFields:{
                subscribersCount:{
                    $size:"$subscribers"
                },
                channelsSubscribedToCount:{
                    $size:"$subscribedTo"
                },
                isSubscribed:{
                    $cond:{
                        if:{$in: [req.user?._id,"$subscribers.subscriber"]},
                        then:true,
                        else:false
                    }
                }
            }
        },
        {
            $project:{
                fullname:1,
                username:1,
                subscribersCount:1,
                channelsSubscribedToCount:1,
                isSubscribed:1,
                avatar:1,
                coverimage:1,
                email:1
            }
        }
    ])

    if(!channel?.length){
        throw new ApiError(404,"Channel does not exists")
    }
    return res
    .status(200)
    .json(
        new ApiResponse(200,channel[0],"User channel fetched successfully")
    )

})

const getWatchHistory=asyncHandler(async(req,res)=>{

    const user= await User.aggregate([
        {
            $match:{
                _id:new mongoose.Types.ObjectId(req.user._id)
            }
        },
        {
            $lookup:{
                from:"videos",
                localField:"watchHistory",
                foreignField:"_id",
                as:"watchHistory",
                pipeline:[
                    {
                        $lookup:{
                            from:"users",
                            localField:"owner",
                            foreignField:"_id",
                            as :"owner",
                            pipeline:[
                                {
                                    $project:{
                                        fullname:1,
                                        username:1,
                                        avatar:1
                                    }

                                }
                            ]
                        }
                    },
                    {
                        $addFields:{
                            owner:{
                                $first:"$owner"
                            }
                        }
                    }
                ]
            }
        }
    ])

    return res
    .status(200)
    .json(
        new ApiResponse(200,user[0].watchHistory,"Watch History fetched successfully")
    )

})



export {
    loginUser,
    registerUser,
    logoutUser,
    refreshaccessToken,
    changecurrentPassword,
    getCurrentUser,
    updateAccountDetails,
    updateUserAvatar,
    updateUserCoverImage,
    getUserChannelProfile,
    getWatchHistory
}