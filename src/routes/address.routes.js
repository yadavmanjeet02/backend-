import { Router } from "express";
import {
    getAddresses,
    addAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress
} from "../controllers/address.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(verifyJWT)

router.route("/")
    .get(getAddresses)
    .post(addAddress)

router.route("/:addressId")
    .patch(updateAddress)
    .delete(deleteAddress)

router.route("/:addressId/default")
    .patch(setDefaultAddress)

export default router