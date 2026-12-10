import { Router } from "express";
import {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory
} from "../controllers/category.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();

router.route("/")
    .get(getAllCategories)
    .post(verifyJWT,authorizeRoles("admin"),createCategory)

router.route("/:categoryId")
    .get(getCategoryById)
    .patch(verifyJWT,authorizeRoles("admin"),updateCategory)
    .delete(verifyJWT,authorizeRoles("admin"),deleteCategory)

export default router