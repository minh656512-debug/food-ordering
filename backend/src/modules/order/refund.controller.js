import { ROLES } from "../../common/constants/roles.js";
import AppError from "../../common/utils/AppError.js";
import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { getCurrentCustomerId, getCurrentSellerId } from "../../common/utils/currentUser.js";
import { parseId } from "./order.schema.js";
import * as refundService from "./refund.service.js";

const getViewer = async (req) => {
    const { role, accountId } = req.user;
    if (role === ROLES.CUSTOMER) {
        return { role, accountId, customerId: await getCurrentCustomerId(req) };
    }
    if (role === ROLES.SELLER) {
        return { role, accountId, sellerId: await getCurrentSellerId(req) };
    }
    return { role, accountId };
};

export const reject = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const data = await refundService.rejectOrder(
        sellerId,
        parseId(req.params.id, "Mã đơn hàng"),
        req.body.reason
    );
    res.json(ok(data, "Đã từ chối đơn hàng"));
});

export const adminRefund = asyncHandler(async (req, res) => {
    const data = await refundService.adminRefundOrder(
        parseId(req.params.id, "Mã đơn hàng"),
        req.body?.reason
    );
    res.json(ok(data, "Đã hoàn tiền đơn hàng và hoàn lại chi phí voucher"));
});

export const uploadImages = asyncHandler(async (req, res) => {
    const files = req.files || [];
    if (files.length === 0) {
        throw new AppError(400, "NO_FILES", "Vui lòng chọn ít nhất một hình ảnh hợp lệ");
    }
    const urls = files.map((file) => `/uploads/refunds/${file.filename}`);
    res.status(200).json(ok({ urls }, "Tải ảnh thành công"));
});

export const getOrderRefundPreview = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const orderId = parseId(req.params.id, "Mã đơn hàng");
    const data = await refundService.getOrderRefundPreview(customerId, orderId);
    res.json(ok(data));
});

export const createRefundRequest = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const orderId = req.params.id ? parseId(req.params.id, "Mã đơn hàng") : req.body.orderId;
    if (!orderId) {
        throw new AppError(400, "VALIDATION_ERROR", "Mã đơn hàng là bắt buộc");
    }
    const data = await refundService.createRefundRequest(customerId, req.user.accountId, {
        ...req.body,
        orderId: Number(orderId)
    });
    res.status(201).json(ok(data, "Đã gửi yêu cầu hoàn tiền tới cửa hàng"));
});

export const listMyRefunds = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const data = await refundService.listMyRefunds(customerId, req.query);
    res.json(ok(data));
});

export const getRefundDetail = asyncHandler(async (req, res) => {
    const viewer = await getViewer(req);
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.getRefundDetail(viewer, refundId);
    res.json(ok(data));
});

export const cancelRefundRequest = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.cancelRefundRequest(
        customerId,
        req.user.accountId,
        refundId,
        req.body?.note
    );
    res.json(ok(data, "Đã hủy yêu cầu hoàn tiền"));
});

export const listSellerRefunds = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const data = await refundService.listSellerRefunds(sellerId, req.query);
    res.json(ok(data));
});

export const approveByStore = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.approveRefundByStore(
        sellerId,
        req.user.accountId,
        refundId,
        req.body?.note
    );
    res.json(ok(data, "Đã chấp nhận yêu cầu hoàn tiền"));
});

export const rejectByStore = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.rejectRefundByStore(
        sellerId,
        req.user.accountId,
        refundId,
        req.body.reason
    );
    res.json(ok(data, "Đã từ chối yêu cầu hoàn tiền"));
});

export const submitTransferProof = asyncHandler(async (req, res) => {
    const sellerId = await getCurrentSellerId(req);
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.submitTransferProofByStore(
        sellerId,
        req.user.accountId,
        refundId,
        req.body
    );
    res.json(ok(data, "Đã gửi thông tin chuyển tiền và biên lai cho Admin xác minh"));
});

export const listAdminRefunds = asyncHandler(async (req, res) => {
    const data = await refundService.listAdminRefunds(req.query);
    res.json(ok(data));
});

export const verifyByAdmin = asyncHandler(async (req, res) => {
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.verifyRefundByAdmin(
        req.user.accountId,
        refundId,
        req.body?.note
    );
    res.json(ok(data, "Đã xác minh hoàn tiền thành công và cập nhật đối soát doanh thu"));
});

export const requestEvidenceByAdmin = asyncHandler(async (req, res) => {
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.requestEvidenceByAdmin(
        req.user.accountId,
        refundId,
        req.body.note
    );
    res.json(ok(data, "Đã gửi yêu cầu bổ sung bằng chứng tới cửa hàng"));
});

export const rejectByAdmin = asyncHandler(async (req, res) => {
    const refundId = parseId(req.params.id, "Mã yêu cầu hoàn tiền");
    const data = await refundService.rejectRefundByAdmin(
        req.user.accountId,
        refundId,
        req.body.reason
    );
    res.json(ok(data, "Đã từ chối xác minh giao dịch hoàn tiền"));
});

export const listNotifications = asyncHandler(async (req, res) => {
    const data = await refundService.listMyNotifications(req.user.accountId);
    res.json(ok(data));
});

export const markNotificationRead = asyncHandler(async (req, res) => {
    const id = req.params.id === "all" ? "all" : parseId(req.params.id, "Mã thông báo");
    const data = await refundService.markNotificationRead(req.user.accountId, id);
    res.json(ok(data));
});
