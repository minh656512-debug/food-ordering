import { Router } from "express";
import validate from "../../common/middlewares/validate.js";
import * as accountAdminController from "./account.admin.controller.js";
import { listAccountsQuerySchema } from "./account.admin.schema.js";

const router = Router();

// Gắn tại /admin/accounts. Quyền ADMIN đã được chốt chặn ở routes.js.

/**
 * @swagger
 * tags:
 *   - name: Admin - Account
 *     description: Quản trị viên quản lý tài khoản (xem, khóa, mở khóa)
 */

/**
 * @swagger
 * /admin/accounts:
 *   get:
 *     tags: [Admin - Account]
 *     summary: Danh sách tài khoản (lọc theo vai trò, trạng thái, từ khóa)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: role, schema: { type: string, enum: [CUSTOMER, SELLER, ADMIN] } }
 *       - { in: query, name: status, schema: { type: string, enum: [ACTIVE, LOCKED, PENDING_APPROVAL] } }
 *       - { in: query, name: keyword, schema: { type: string }, description: Tìm theo tên đăng nhập hoặc họ tên }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10, maximum: 50 } }
 *     responses:
 *       200: { description: "data: { items: [{ id, username, role, status, fullName, email, phone, createdAt }], pagination }" }
 *       400: { description: VALIDATION_ERROR }
 *       401: { description: Chưa đăng nhập }
 *       403: { description: Không phải quản trị viên }
 */
router.get("/", validate(listAccountsQuerySchema, "query"), accountAdminController.list);

/**
 * @swagger
 * /admin/accounts/{id}/lock:
 *   patch:
 *     tags: [Admin - Account]
 *     summary: Khóa tài khoản (ACTIVE -> LOCKED)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Đã khóa }
 *       400: { description: CANNOT_LOCK_SELF - admin không được tự khóa mình }
 *       404: { description: ACCOUNT_NOT_FOUND }
 *       409: { description: "ACCOUNT_ALREADY_LOCKED hoặc ACCOUNT_NOT_ACTIVE" }
 */
router.patch("/:id/lock", accountAdminController.lock);

/**
 * @swagger
 * /admin/accounts/{id}/unlock:
 *   patch:
 *     tags: [Admin - Account]
 *     summary: Mở khóa tài khoản (LOCKED -> ACTIVE)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Đã mở khóa }
 *       404: { description: ACCOUNT_NOT_FOUND }
 *       409: { description: ACCOUNT_NOT_LOCKED }
 */
router.patch("/:id/unlock", accountAdminController.unlock);

export default router;
