import mongoose from "mongoose";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_ADDRESSES = 10

// order matters: it is the order missing fields are reported in
const FIELD_RULES = {
    fullName:{required:true},
    phone:{required:true,pattern:/^[6-9]\d{9}$/,message:"Phone must be a valid 10-digit Indian mobile number"},
    addressLine1:{required:true},
    addressLine2:{required:false},
    city:{required:true},
    state:{required:true},
    postalCode:{required:true,pattern:/^\d{6}$/,message:"Postal code must be 6 digits"},
    country:{required:false}
}

// validates the address fields in the request; requireAll=true for create, false for update
const buildAddressFields = (body,requireAll)=>{
    const fields = {}
    const missing = []

    for(const [name,rule] of Object.entries(FIELD_RULES)){
        const value = body[name]

        if(value===undefined){
            if(requireAll && rule.required){
                missing.push(name)
            }
            continue
        }

        if(typeof value!=="string"){
            throw new ApiError(400,`${name} must be text`)
        }

        const text = value.trim()

        if(rule.required && text===""){
            if(requireAll){
                missing.push(name)
                continue
            }
            throw new ApiError(400,`${name} cannot be empty`)
        }

        if(text!=="" && rule.pattern && !rule.pattern.test(text)){
            throw new ApiError(400,rule.message)
        }

        fields[name] = text
    }

    if(missing.length>0){
        throw new ApiError(400,`Missing address fields: ${missing.join(", ")}`)
    }

    return fields
}

const readDefaultFlag = (body)=>{
    if(body.isDefault===undefined){
        return undefined
    }
    if(typeof body.isDefault!=="boolean"){
        throw new ApiError(400,"isDefault must be true or false")
    }
    return body.isDefault
}

const checkAddressId = (addressId)=>{
    if(!mongoose.isValidObjectId(addressId)){
        throw new ApiError(400,"Invalid address id")
    }
}

// loads the full user document of the logged-in user
const loadUser = async(userId)=>{
    const user = await User.findById(userId)
    if(!user){
        throw new ApiError(404,"User not found")
    }
    return user
}

// default address first, then oldest first
const sortedAddresses = (user)=>{
    return user.addresses.toObject().sort((a,b)=>{
        if(a.isDefault!==b.isDefault){
            return a.isDefault ? -1 : 1
        }
        return 0
    })
}

const getAddresses = asyncHandler(async(req,res)=>{
    const user = await loadUser(req.user._id)

    return res.status(200).json(
        new ApiResponse(200,sortedAddresses(user),"Addresses fetched successfully")
    )
})

const addAddress = asyncHandler(async(req,res)=>{
    const fields = buildAddressFields(req.body,true)
    const wantsDefault = readDefaultFlag(req.body)

    const user = await loadUser(req.user._id)

    if(user.addresses.length>=MAX_ADDRESSES){
        throw new ApiError(400,`You can save at most ${MAX_ADDRESSES} addresses`)
    }

    // the first address is always the default
    const makeDefault = wantsDefault===true || user.addresses.length===0

    if(makeDefault){
        user.addresses.forEach((address)=>{
            address.isDefault = false
        })
    }

    user.addresses.push({...fields,isDefault:makeDefault})
    await user.save()

    return res.status(201).json(
        new ApiResponse(201,sortedAddresses(user),"Address added successfully")
    )
})

const updateAddress = asyncHandler(async(req,res)=>{
    const {addressId} = req.params
    checkAddressId(addressId)

    const fields = buildAddressFields(req.body,false)
    const wantsDefault = readDefaultFlag(req.body)

    if(Object.keys(fields).length===0 && wantsDefault===undefined){
        throw new ApiError(400,"Nothing to update")
    }

    const user = await loadUser(req.user._id)
    const address = user.addresses.id(addressId)
    if(!address){
        throw new ApiError(404,"Address not found")
    }

    if(wantsDefault===false && address.isDefault){
        throw new ApiError(400,"Choose another address as the default instead of unsetting this one")
    }

    address.set(fields)

    if(wantsDefault===true){
        user.addresses.forEach((item)=>{
            item.isDefault = String(item._id)===String(addressId)
        })
    }

    await user.save()

    return res.status(200).json(
        new ApiResponse(200,sortedAddresses(user),"Address updated successfully")
    )
})

const setDefaultAddress = asyncHandler(async(req,res)=>{
    const {addressId} = req.params
    checkAddressId(addressId)

    const user = await loadUser(req.user._id)
    if(!user.addresses.id(addressId)){
        throw new ApiError(404,"Address not found")
    }

    user.addresses.forEach((item)=>{
        item.isDefault = String(item._id)===String(addressId)
    })
    await user.save()

    return res.status(200).json(
        new ApiResponse(200,sortedAddresses(user),"Default address updated")
    )
})

const deleteAddress = asyncHandler(async(req,res)=>{
    const {addressId} = req.params
    checkAddressId(addressId)

    const user = await loadUser(req.user._id)
    const address = user.addresses.id(addressId)
    if(!address){
        throw new ApiError(404,"Address not found")
    }

    const wasDefault = address.isDefault
    user.addresses.pull({_id:addressId})

    // if the default was removed, the first remaining address takes over
    if(wasDefault && user.addresses.length>0){
        user.addresses[0].isDefault = true
    }

    await user.save()

    return res.status(200).json(
        new ApiResponse(200,sortedAddresses(user),"Address deleted successfully")
    )
})

export {
    getAddresses,
    addAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress
}