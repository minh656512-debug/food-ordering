import { Router } from "express";
import { ROLES } from "../../common/constants/roles.js";
import auth from "../../common/middlewares/auth.js";
import authorize from "../../common/middlewares/authorize.js";
import { refundImageUpload, validateUploadedImages } from "../../common/middlewares/upload.js";
import validate from "../../common/middlewares/validate.js";
import * as refundController from "./refund.controller.js";
import {
    adminRejectRefundSchema,
    adminRequestEvidenceSchema,
    adminVerifyRefundSchema,
    cancelRefundSchema,
    createRefundRequestSchema,
    listRefundsQuerySchema,
    rejectOrderSchema,
    storeApproveRefundSchema,
    storeRejectRefundSchema,
    storeSubmitTransferSchema
} from "./refund.schema.js";

// Gắn vào /orders trong routes.js (cùng tiền tố với order.routes.js)
const router = Router();

/**
 * @swagger
 * /orders/{id}/reject:
 *   patch:
 *     tags: [Seller Order]
 *     summary: Người bán từ chối đơn (PENDING hoặc CONFIRMED) kèm lý do, hoàn tiền nếu đã thanh toán
 *     description: |
 *       Bắt buộc nhập lý do. Đơn đã thanh toán: tạo Refund với số tiền bằng số đã thanh toán,
 *       thanh toán chuyển REFUNDED, đơn chuyển REJECTED. Đơn chưa thanh toán chỉ chuyển REJECTED.
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - $ref: '#/components/parameters/OrderId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason: { type: string, example: Quán hết nguyên liệu }
 *     responses:
 *       200:
 *         description: Đã từ chối đơn
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 message: { type: string }
 *                 data: { $ref: '#/components/schemas/Order' }
 *       400: { description: VALIDATION_ERROR (thiếu lý do) }
 *       404: { description: ORDER_NOT_FOUND }
 *       409: { description: ORDER_NOT_REJECTABLE }
 */
router.patch(
    "/:id/reject",
    auth,
    authorize(ROLES.SELLER),
    validate(rejectOrderSchema),
    refundController.reject
);

router.get(
    "/:id/refund-preview",
    auth,
    authorize(ROLES.CUSTOMER),
    refundController.getOrderRefundPreview
);

router.post(
    "/:id/refunds",
    auth,
    authorize(ROLES.CUSTOMER),
    validate(createRefundRequestSchema),
    refundController.createRefundRequest
);

export default router;

// ---------------------------------------------------------------------
// /refunds: Customer, Seller, Admin dùng chung upload, xem chi tiết, thông báo
// ---------------------------------------------------------------------
export const refundRoutes = Router();

refundRoutes.post(
    "/upload",
    auth,
    authorize(ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN),
    refundImageUpload.array("images", 5),
    validateUploadedImages,
    refundController.uploadImages
);

refundRoutes.get(
    "/notifications",
    auth,
    authorize(ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN),
    refundController.listNotifications
);

refundRoutes.patch(
    "/notifications/:id/read",
    auth,
    authorize(ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN),
    refundController.markNotificationRead
);

refundRoutes.get(
    "/my",
    auth,
    authorize(ROLES.CUSTOMER),
    validate(listRefundsQuerySchema, "query"),
    refundController.listMyRefunds
);

refundRoutes.post(
    "/",
    auth,
    authorize(ROLES.CUSTOMER),
    validate(createRefundRequestSchema),
    refundController.createRefundRequest
);

refundRoutes.get(
    "/:id",
    auth,
    authorize(ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN),
    refundController.getRefundDetail
);

refundRoutes.patch(
    "/:id/cancel",
    auth,
    authorize(ROLES.CUSTOMER),
    validate(cancelRefundSchema),
    refundController.cancelRefundRequest
);

// ---------------------------------------------------------------------
// /seller/refunds: Chủ cửa hàng quản lý & xử lý hoàn tiền
// ---------------------------------------------------------------------
export const sellerRefundRoutes = Router();
sellerRefundRoutes.use(auth, authorize(ROLES.SELLER));

sellerRefundRoutes.get(
    "/",
    validate(listRefundsQuerySchema, "query"),
    refundController.listSellerRefunds
);

sellerRefundRoutes.get("/:id", refundController.getRefundDetail);

sellerRefundRoutes.patch(
    "/:id/approve",
    validate(storeApproveRefundSchema),
    refundController.approveByStore
);

sellerRefundRoutes.patch(
    "/:id/reject",
    validate(storeRejectRefundSchema),
    refundController.rejectByStore
);

sellerRefundRoutes.patch(
    "/:id/transfer-proof",
    validate(storeSubmitTransferSchema),
    refundController.submitTransferProof
);

// ---------------------------------------------------------------------
// /admin/refunds: Admin xác minh & đối soát hoàn tiền
// ---------------------------------------------------------------------
export const adminRefundRoutes = Router();
adminRefundRoutes.use(auth, authorize(ROLES.ADMIN));

adminRefundRoutes.get(
    "/",
    validate(listRefundsQuerySchema, "query"),
    refundController.listAdminRefunds
);

adminRefundRoutes.get("/:id", refundController.getRefundDetail);

adminRefundRoutes.patch(
    "/:id/verify",
    validate(adminVerifyRefundSchema),
    refundController.verifyByAdmin
);

adminRefundRoutes.patch(
    "/:id/request-evidence",
    validate(adminRequestEvidenceSchema),
    refundController.requestEvidenceByAdmin
);

adminRefundRoutes.patch(
    "/:id/reject",
    validate(adminRejectRefundSchema),
    refundController.rejectByAdmin
);
