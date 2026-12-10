import { ROLES } from "../../common/constants/roles.js";
import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { getCurrentCustomerId, getCurrentSellerId } from "../../common/utils/currentUser.js";
import { verifyToken } from "../../common/utils/jwt.js";
import { parseId } from "../order/order.schema.js";
import * as promotionService from "./promotion.service.js";

const tryGetCustomerId = async (req) => {
  try {
    const header = req.headers?.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) return null;
    const { accountId, role } = verifyToken(token);
    if (role !== ROLES.CUSTOMER) return null;
    return await getCurrentCustomerId({ user: { accountId, role } });
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------------
// Customer / Public
// ---------------------------------------------------------------------

export const listPromotions = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const data = await promotionService.listPromotions(req.query, customerId);
  res.json(ok(data));
});

export const getPromotionById = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.getPromotionById(id, customerId);
  res.json(ok(data));
});

export const listVouchers = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const data = await promotionService.listVouchers(req.query, customerId);
  res.json(ok(data));
});

export const getVoucherByCode = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const data = await promotionService.getVoucherByCode(req.params.code, customerId);
  res.json(ok(data));
});

export const saveVoucher = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const id = parseId(req.params.id, "Mã voucher");
  const data = await promotionService.saveVoucher(customerId, id);
  res.status(201).json(ok(data, "Đã lưu voucher vào tài khoản của bạn"));
});

export const getMyVouchers = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await promotionService.getMyVouchers(customerId, req.query);
  res.json(ok(data));
});

export const deleteMyVoucher = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const id = parseId(req.params.id, "Mã voucher đã lưu");
  const data = await promotionService.deleteMyVoucher(customerId, id);
  res.json(ok(data, "Đã gỡ voucher khỏi danh sách đã lưu"));
});

export const validateVouchers = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await promotionService.validateVouchersPreview(customerId, req.body);
  res.json(ok(data, "Voucher hợp lệ"));
});

export const applyVoucher = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await promotionService.applyVoucherPreview(customerId, req.body);
  res.json(ok(data, "Áp dụng mã giảm giá thành công"));
});

// ---------------------------------------------------------------------
// Admin (Platform Vouchers)
// ---------------------------------------------------------------------

export const adminListPromotions = asyncHandler(async (req, res) => {
  const data = await promotionService.adminListPromotions(req.query);
  res.json(ok(data));
});

export const adminGetPromotionById = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminGetPromotionById(id);
  res.json(ok(data));
});

export const adminGetStats = asyncHandler(async (req, res) => {
  const data = await promotionService.adminGetStatistics(req.query);
  res.json(ok(data));
});

export const adminGetUsages = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminGetPromotionUsages(id, req.query);
  res.json(ok(data));
});

export const adminCreatePromotion = asyncHandler(async (req, res) => {
  const data = await promotionService.adminCreatePromotion(req.body, req.user?.accountId);
  res.status(201).json(ok(data, "Tạo voucher sàn thành công"));
});

export const adminUpdatePromotion = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminUpdatePromotion(id, req.body);
  res.json(ok(data, "Cập nhật voucher sàn thành công"));
});

export const adminUpdatePromotionStatus = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminUpdatePromotionStatus(id, req.body.status);
  res.json(ok(data, "Cập nhật trạng thái voucher sàn thành công"));
});

export const adminDeletePromotion = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminDeletePromotion(id);
  const msg =
    data.action === "PAUSED"
      ? "Chương trình đã phát sinh lượt dùng nên được chuyển sang tạm ngừng"
      : "Đã xóa chương trình khuyến mãi";
  res.json(ok(data, msg));
});

export const adminCreateVoucher = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã chương trình");
  const data = await promotionService.adminCreateVoucher(id, req.body);
  res.status(201).json(ok(data, "Tạo mã voucher thành công"));
});

// ---------------------------------------------------------------------
// Seller (Store Vouchers)
// ---------------------------------------------------------------------

export const sellerListPromotions = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const data = await promotionService.sellerListPromotions(sellerId, req.query);
  res.json(ok(data));
});

export const sellerGetStatistics = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const data = await promotionService.sellerGetStatistics(sellerId, req.query);
  res.json(ok(data));
});

export const sellerGetPromotionById = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const id = parseId(req.params.id, "Mã voucher cửa hàng");
  const data = await promotionService.sellerGetPromotionById(sellerId, id);
  res.json(ok(data));
});

export const sellerGetUsages = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const id = parseId(req.params.id, "Mã voucher cửa hàng");
  const data = await promotionService.sellerGetPromotionUsages(sellerId, id, req.query);
  res.json(ok(data));
});

export const sellerCreatePromotion = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const data = await promotionService.sellerCreatePromotion(
    sellerId,
    req.user?.accountId,
    req.body
  );
  res.status(201).json(ok(data, "Tạo voucher cửa hàng thành công"));
});

export const sellerUpdatePromotion = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const id = parseId(req.params.id, "Mã voucher cửa hàng");
  const data = await promotionService.sellerUpdatePromotion(sellerId, id, req.body);
  res.json(ok(data, "Cập nhật voucher cửa hàng thành công"));
});

export const sellerUpdatePromotionStatus = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const id = parseId(req.params.id, "Mã voucher cửa hàng");
  const data = await promotionService.sellerUpdatePromotionStatus(sellerId, id, req.body.status);
  res.json(ok(data, "Cập nhật trạng thái voucher cửa hàng thành công"));
});

export const sellerDeletePromotion = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const id = parseId(req.params.id, "Mã voucher cửa hàng");
  const data = await promotionService.sellerDeletePromotion(sellerId, id);
  const msg =
    data.action === "PAUSED"
      ? "Voucher đã có lượt sử dụng nên được chuyển sang tạm ngừng"
      : "Đã xóa voucher cửa hàng";
  res.json(ok(data, msg));
});
