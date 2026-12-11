import { Router } from "express";
import {
    createRazorpayOrder,
    verifyRazorpayPayment,
    markPaymentFailed
} from "../controllers/payment.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT)

router.route("/razorpay/order").post(createRazorpayOrder)
router.route("/razorpay/verify").post(verifyRazorpayPayment)
router.route("/razorpay/failed").post(markPaymentFailed)

export default router