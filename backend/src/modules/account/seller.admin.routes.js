import { Router } from "express";
import validate from "../../common/middlewares/validate.js";
import * as sellerAdminController from "./seller.admin.controller.js";
import {
    listSellersQuerySchema,
    pendingSellersQuerySchema,
    rejectSellerSchema
} from "./seller.admin.schema.js";

const router = Router();

// Gắn tại /admin/sellers. Quyền ADMIN đã được chốt chặn ở routes.js (router.use("/admin", auth, authorize(ADMIN))).

/**
 * @swagger
 * tags:
 *   - name: Admin - Seller
 *     description: Quản trị viên duyệt người bán và cửa hàng
 */

/**
 * @swagger
 * /admin/sellers/pending:
 *   get:
 *     tags: [Admin - Seller]
 *     summary: Danh sách người bán đang chờ duyệt (kèm cửa hàng xin duyệt)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10, maximum: 50 } }
 *     responses:
 *       200: { description: "data: { items: [{ sellerId, username, fullName, email, phone, accountStatus, shop }], pagination }" }
 *       401: { description: Chưa đăng nhập }
 *       403: { description: Không phải quản trị viên }
 */
router.get("/", validate(listSellersQuerySchema, "query"), sellerAdminController.listAll);
router.get("/pending", validate(pendingSellersQuerySchema, "query"), sellerAdminController.listPending);

/**
 * @swagger
 * /admin/sellers/{id}/approve:
 *   patch:
 *     tags: [Admin - Seller]
 *     summary: Duyệt người bán (cửa hàng -> OPEN, tài khoản -> ACTIVE)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer }, description: Mã người bán (sellerId) }
 *     responses:
 *       200: { description: Đã duyệt }
 *       404: { description: SELLER_NOT_FOUND }
 *       409: { description: "SHOP_NOT_SUBMITTED, SHOP_NOT_PENDING hoặc ACCOUNT_LOCKED" }
 */
router.patch("/:id/approve", sellerAdminController.approve);

/**
 * @swagger
 * /admin/sellers/{id}/reject:
 *   patch:
 *     tags: [Admin - Seller]
 *     summary: Từ chối người bán (cửa hàng -> REJECTED, kèm lý do)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, maxLength: 255, example: Địa chỉ cửa hàng chưa rõ ràng }
 *     responses:
 *       200: { description: Đã từ chối }
 *       400: { description: VALIDATION_ERROR - thiếu lý do }
 *       404: { description: SELLER_NOT_FOUND }
 *       409: { description: "SHOP_NOT_SUBMITTED, SHOP_NOT_PENDING hoặc ACCOUNT_LOCKED" }
 */
router.patch("/:id/reject", validate(rejectSellerSchema), sellerAdminController.reject);

export default router;
