import { Router } from "express";
import {
    getAllOrders,
    getOrderByIdAdmin,
    updateOrderStatus
} from "../controllers/adminOrder.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();

router.use(verifyJWT,authorizeRoles("admin"))

router.route("/orders").get(getAllOrders)
router.route("/orders/:orderId").get(getOrderByIdAdmin)
router.route("/orders/:orderId/status").patch(updateOrderStatus)

export default router