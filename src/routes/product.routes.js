import { Router } from "express";
import {
    createProduct,
    getAllProducts,
    getProductById,
    updateProduct,
    deleteProduct
} from "../controllers/product.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

const router = Router();

router.route("/")
    .get(getAllProducts)
    .post(verifyJWT,authorizeRoles("admin"),upload.array("images",5),createProduct)

router.route("/:productId")
    .get(getProductById)
    .patch(verifyJWT,authorizeRoles("admin"),updateProduct)
    .delete(verifyJWT,authorizeRoles("admin"),deleteProduct)

export default router