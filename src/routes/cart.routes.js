import { Router } from "express";
import {
    getCart,
    addItem,
    updateItem,
    removeItem,
    clearCart
} from "../controllers/cart.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT)

router.route("/")
    .get(getCart)
    .delete(clearCart)

router.route("/items")
    .post(addItem)

router.route("/items/:productId")
    .patch(updateItem)
    .delete(removeItem)

export default router