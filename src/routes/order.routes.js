import { Router } from "express";
import {
    createOrder,
    getMyOrders,
    getOrderById,
    cancelOrder
} from "../controllers/order.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT)

router.route("/")
    .get(getMyOrders)
    .post(createOrder)

router.route("/:orderId")
    .get(getOrderById)

router.route("/:orderId/cancel")
    .patch(cancelOrder)

export default router