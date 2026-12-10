import { ApiError } from "../utils/ApiError.js"

// usage in routes: router.route("/").post(verifyJWT, authorizeRoles("admin"), createProduct)
export const authorizeRoles = (...allowedRoles)=>{
    return (req,res,next)=>{
        if(!req.user){
            return next(new ApiError(401,"Unauthorized Request"))
        }

        if(!allowedRoles.includes(req.user.role)){
            return next(new ApiError(403,`Role '${req.user.role}' is not allowed to access this resource`))
        }

        next()
    }
}