import { Router } from "express";
import {
    getAllOrders,
    getOrderByIdAdmin,
    updateOrderStatus
} from "../controllers/adminOrder.controller.js";
import {
    getAllUsers,
    updateUserRole
} from "../controllers/adminUser.controller.js";
import {
    getInventoryOverview,
    getSalesStats
} from "../controllers/adminDashboard.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

const router = Router();

router.use(verifyJWT,authorizeRoles("admin"))

router.route("/orders").get(getAllOrders)
router.route("/orders/:orderId").get(getOrderByIdAdmin)
router.route("/orders/:orderId/status").patch(updateOrderStatus)

router.route("/users").get(getAllUsers)
router.route("/users/:userId/role").patch(updateUserRole)

router.route("/inventory").get(getInventoryOverview)
router.route("/stats").get(getSalesStats)

export default router