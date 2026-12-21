import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import auth from "../middlewares/auth.js";
import authorize from "../middlewares/authorize.js";
import {
    mediaImageUpload,
    saveBase64Image,
    validateUploadedImages
} from "../middlewares/upload.js";
import { ok } from "../utils/apiResponse.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

const router = Router();

router.use(auth, authorize(ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN));

router.post(
    "/image",
    mediaImageUpload.single("image"),
    validateUploadedImages,
    asyncHandler(async (req, res) => {
        if (!req.file?.filename) {
            throw new AppError(400, "IMAGE_REQUIRED", "Vui lòng chọn tệp ảnh để tải lên");
        }
        const url = `/uploads/media/${req.file.filename}`;
        res.status(201).json(ok({ url }, "Tải ảnh thành công"));
    })
);

router.post(
    "/base64",
    asyncHandler(async (req, res) => {
        const dataUrl = req.body?.dataUrl;
        if (!dataUrl || typeof dataUrl !== "string") {
            throw new AppError(400, "IMAGE_REQUIRED", "Thiếu dữ liệu ảnh (dataUrl)");
        }
        const url = saveBase64Image(dataUrl, req.body?.prefix || "media");
        res.status(201).json(ok({ url }, "Tải ảnh thành công"));
    })
);

export default router;
