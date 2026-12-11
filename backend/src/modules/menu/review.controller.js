import * as reviewService from './review.service.js';
import { ok } from '../../common/utils/apiResponse.js';
import asyncHandler from '../../common/utils/asyncHandler.js';
import { parseId } from '../order/order.schema.js';
import { getCurrentCustomerId, getCurrentSellerId } from '../../common/utils/currentUser.js';
import AppError from '../../common/utils/AppError.js';

// ---- Public ----

export const getByDish = asyncHandler(async (req, res) => {
  const result = await reviewService.getReviewsByDish(req.params.dishId, req.query);
  res.status(200).json(ok(result));
});

export const getByShop = asyncHandler(async (req, res) => {
  const result = await reviewService.getReviewsByShop(req.params.shopId, req.query);
  res.status(200).json(ok(result));
});

// ---- Customer ----

export const uploadImages = asyncHandler(async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) {
    throw new AppError(400, 'NO_FILES', 'Vui lòng chọn ít nhất một hình ảnh hợp lệ');
  }
  const urls = files.map((file) => `/uploads/reviews/${file.filename}`);
  res.status(200).json(ok({ urls }, 'Tải ảnh đánh giá thành công'));
});

export const getOrderReviewStatus = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const orderId = parseId(req.params.orderId, 'Mã đơn hàng');
  const data = await reviewService.getOrderReviewStatus(customerId, orderId);
  res.status(200).json(ok(data));
});

export const getMyReviews = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await reviewService.getMyReviews(customerId);
  res.status(200).json(ok(data));
});

export const createDishReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await reviewService.createDishReview(customerId, req.body);
  res.status(201).json(ok(data, 'Gửi đánh giá món ăn thành công'));
});

export const updateDishReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const reviewId = parseId(req.params.id, 'Mã đánh giá');
  const data = await reviewService.updateDishReview(customerId, reviewId, req.body);
  res.status(200).json(ok(data, 'Cập nhật đánh giá thành công'));
});

export const deleteDishReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const reviewId = parseId(req.params.id, 'Mã đánh giá');
  const data = await reviewService.deleteDishReview(customerId, reviewId);
  res.status(200).json(ok(data, 'Đã xóa đánh giá'));
});

export const createStoreReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await reviewService.createStoreReview(customerId, req.body);
  res.status(201).json(ok(data, 'Gửi đánh giá cửa hàng thành công'));
});

export const updateStoreReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const reviewId = parseId(req.params.id, 'Mã đánh giá cửa hàng');
  const data = await reviewService.updateStoreReview(customerId, reviewId, req.body);
  res.status(200).json(ok(data, 'Cập nhật đánh giá cửa hàng thành công'));
});

export const deleteStoreReview = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const reviewId = parseId(req.params.id, 'Mã đánh giá cửa hàng');
  const data = await reviewService.deleteStoreReview(customerId, reviewId);
  res.status(200).json(ok(data, 'Đã xóa đánh giá cửa hàng'));
});

// ---- Report (Customer & Seller) ----

export const reportReview = asyncHandler(async (req, res) => {
  const data = await reviewService.reportReview(
    { accountId: req.user.accountId, role: req.user.role },
    req.body
  );
  res.status(201).json(ok(data, 'Đã gửi báo cáo đánh giá tới quản trị viên'));
});

// ---- Seller ----

export const listSellerReviews = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const data = await reviewService.getSellerReviews(sellerId, req.query);
  res.status(200).json(ok(data));
});

export const replyToReview = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const reviewId = parseId(req.params.id, 'Mã đánh giá');
  const data = await reviewService.replyToReview(sellerId, reviewId, req.body);
  res.status(200).json(ok(data, 'Đã gửi phản hồi đánh giá'));
});

export const updateReply = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const replyId = parseId(req.params.replyId, 'Mã phản hồi');
  const data = await reviewService.updateSellerReply(sellerId, replyId, req.body.content);
  res.status(200).json(ok(data, 'Đã cập nhật phản hồi'));
});

export const deleteReply = asyncHandler(async (req, res) => {
  const sellerId = await getCurrentSellerId(req);
  const replyId = parseId(req.params.replyId, 'Mã phản hồi');
  const data = await reviewService.deleteSellerReply(sellerId, replyId);
  res.status(200).json(ok(data, 'Đã xóa phản hồi'));
});

// ---- Admin ----

export const adminGetStatistics = asyncHandler(async (req, res) => {
  const data = await reviewService.getAdminStatistics(req.query);
  res.status(200).json(ok(data));
});

export const adminListReviews = asyncHandler(async (req, res) => {
  const data = await reviewService.getAdminReviews(req.query);
  res.status(200).json(ok(data));
});

export const adminModerateReview = asyncHandler(async (req, res) => {
  const reviewId = parseId(req.params.id, 'Mã đánh giá');
  const data = await reviewService.moderateReview(req.user.accountId, reviewId, req.body);
  res.status(200).json(ok(data, req.body.action === 'HIDE' ? 'Đã ẩn đánh giá vi phạm' : 'Đã khôi phục đánh giá'));
});

export const adminGetModerationLogs = asyncHandler(async (req, res) => {
  const reviewId = parseId(req.params.id, 'Mã đánh giá');
  const data = await reviewService.getModerationLogs(req.params.targetType, reviewId);
  res.status(200).json(ok(data));
});

export const adminListReports = asyncHandler(async (req, res) => {
  const data = await reviewService.getAdminReports(req.query);
  res.status(200).json(ok(data));
});

export const adminResolveReport = asyncHandler(async (req, res) => {
  const reportId = parseId(req.params.reportId, 'Mã báo cáo');
  const data = await reviewService.resolveReport(req.user.accountId, reportId, req.body);
  res.status(200).json(ok(data, 'Đã xử lý báo cáo đánh giá'));
});
