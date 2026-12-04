import { Router } from "express";
import validate from "../../common/middlewares/validate.js";
import * as shopController from "./shop.controller.js";
import { changeShopStatusSchema, updateShopSchema } from "./shop.schema.js";

const router = Router();

// Gắn tại /seller/shop. Quyền SELLER đã được chốt chặn ở routes.js (router.use("/seller", auth, authorize(SELLER))).
// Không có shopId trên URL: cửa hàng luôn là cửa hàng của người đang đăng nhập.

/**
 * @swagger
 * tags:
 *   - name: Seller - Shop
 *     description: Người bán quản lý thông tin cửa hàng của mình
 */

/**
 * @swagger
 * /seller/shop:
 *   get:
 *     tags: [Seller - Shop]
 *     summary: Xem cửa hàng của tôi (mọi trạng thái, kèm lý do bị từ chối nếu có)
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Shop' }
 *       403: { description: Không phải người bán }
 *       404: { description: SHOP_NOT_FOUND - chưa đăng ký cửa hàng }
 *   put:
 *     tags: [Seller - Shop]
 *     summary: Sửa tên, địa chỉ, số điện thoại, mô tả, giờ mở cửa
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, address, phone]
 *             properties:
 *               name: { type: string }
 *               address: { type: string }
 *               phone: { type: string }
 *               description: { type: string, nullable: true }
 *               openingHours: { type: string, nullable: true, example: "07:00 - 21:00" }
 *     responses:
 *       200: { description: Cập nhật thành công }
 *       400: { description: VALIDATION_ERROR }
 *       403: { description: SHOP_NOT_APPROVED - cửa hàng chưa được duyệt }
 *       404: { description: SHOP_NOT_FOUND }
 */
router.get("/", shopController.getMine);
router.put("/", validate(updateShopSchema), shopController.updateMine);

/**
 * @swagger
 * /seller/shop/status:
 *   patch:
 *     tags: [Seller - Shop]
 *     summary: Mở hoặc đóng cửa hàng (đóng cửa thì khách không đặt được món)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status: { type: string, enum: [OPEN, CLOSED] }
 *     responses:
 *       200: { description: Đã đổi trạng thái }
 *       400: { description: VALIDATION_ERROR - status không phải OPEN/CLOSED }
 *       403: { description: SHOP_NOT_APPROVED }
 *       404: { description: SHOP_NOT_FOUND }
 */
router.patch("/status", validate(changeShopStatusSchema), shopController.changeMineStatus);

export default router;
