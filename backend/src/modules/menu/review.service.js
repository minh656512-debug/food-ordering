import AppError from '../../common/utils/AppError.js';
import { ORDER_STATUS } from '../../common/constants/orderStatus.js';
import * as reviewMapper from './review.mapper.js';
import * as reviewRepository from './review.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const parseRangeDates = ({ from, to } = {}) => ({
  from: from ? new Date(`${from}T00:00:00.000Z`) : undefined,
  to: to ? new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY_MS) : undefined
});

const bucketKey = (dateInput, groupBy) => {
  const d = new Date(dateInput);
  if (groupBy === 'month') {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (groupBy === 'week') {
    const temp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = temp.getUTCDay() || 7;
    temp.setUTCDate(temp.getUTCDate() - dayNum + 1);
    return temp.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
};

// ---- Public ----

export const getReviewsByDish = async (dishId, query = {}) => {
  const parsedDishId = Number(dishId);
  if (!Number.isInteger(parsedDishId) || parsedDishId < 1) {
    throw new AppError(400, 'INVALID_DISH_ID', 'Mã món ăn không hợp lệ');
  }
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Number(query.limit) || 10);
  const hasImage =
    query.hasImage === 'true' || query.hasImage === '1'
      ? true
      : query.hasImage === 'false' || query.hasImage === '0'
        ? false
        : undefined;

  const [{ rows, total }, summary] = await Promise.all([
    reviewRepository.findPublicDishReviews(parsedDishId, {
      rating: query.rating,
      hasImage,
      sort: query.sort || 'newest',
      page,
      limit
    }),
    reviewRepository.aggregateDishStats(parsedDishId)
  ]);

  return {
    summary,
    items: rows.map((r) => reviewMapper.toDishReviewResponse(r)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getReviewsByShop = async (shopId, query = {}) => {
  const parsedShopId = Number(shopId);
  if (!Number.isInteger(parsedShopId) || parsedShopId < 1) {
    throw new AppError(400, 'INVALID_SHOP_ID', 'Mã cửa hàng không hợp lệ');
  }
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Number(query.limit) || 10);

  const [{ storeRows, storeTotal, dishRows }, summary] = await Promise.all([
    reviewRepository.findPublicStoreReviews(parsedShopId, { page, limit }),
    reviewRepository.aggregateStoreStats(parsedShopId)
  ]);

  return {
    summary,
    storeReviews: storeRows.map((r) => reviewMapper.toStoreReviewResponse(r)),
    dishReviews: dishRows.map((r) => reviewMapper.toDishReviewResponse(r)),
    pagination: {
      page,
      limit,
      total: storeTotal,
      totalPages: Math.max(1, Math.ceil(storeTotal / limit))
    }
  };
};

// ---- Customer ----

export const getOrderReviewStatus = async (customerId, orderId) => {
  const order = await reviewRepository.findOrderForReview(orderId);
  if (!order || Number(order.customerId) !== Number(customerId)) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  }

  const reviewedDishIds = (order.reviews || [])
    .filter((r) => r.status !== 'DELETED')
    .map((r) => Number(r.dishId));
  const hasStoreReview = (order.storeReviews || []).some((sr) => sr.status !== 'DELETED');
  const orderDishIds = (order.items || []).map((it) => Number(it.dishId));
  const allDishesReviewed =
    orderDishIds.length > 0 && orderDishIds.every((id) => reviewedDishIds.includes(id));

  return {
    orderId: order.id,
    shopId: order.shopId,
    canReview: order.status === ORDER_STATUS.COMPLETED,
    reviewedDishIds,
    hasStoreReview,
    isFullyReviewed: allDishesReviewed && hasStoreReview
  };
};

export const createDishReview = async (customerId, payload) => {
  const order = await reviewRepository.findOrderForReview(payload.orderId);
  if (!order || Number(order.customerId) !== Number(customerId)) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  }
  if (order.status !== ORDER_STATUS.COMPLETED) {
    throw new AppError(409, 'ORDER_NOT_COMPLETED', 'Chỉ có thể đánh giá đơn hàng đã giao thành công / hoàn thành');
  }

  const orderItem = (order.items || []).find((it) => Number(it.dishId) === Number(payload.dishId));
  if (!orderItem) {
    throw new AppError(400, 'DISH_NOT_IN_ORDER', 'Bạn chỉ được đánh giá món ăn đã mua trong đơn hàng này');
  }

  const existing = await reviewRepository.findDishReviewByOrderAndDish(order.id, orderItem.dishId);
  if (existing && existing.status !== 'DELETED') {
    throw new AppError(409, 'REVIEW_ALREADY_EXISTS', 'Bạn đã đánh giá món ăn này trong đơn hàng rồi');
  }
  if (existing && existing.status === 'DELETED') {
    throw new AppError(409, 'REVIEW_ALREADY_EXISTS', 'Mỗi món trong một đơn hàng chỉ được đánh giá một lần');
  }

  const created = await reviewRepository.createDishReview({
    customerId,
    orderId: order.id,
    orderItemId: orderItem.id,
    dishId: orderItem.dishId,
    shopId: order.shopId,
    rating: payload.rating,
    comment: payload.comment,
    quickTags: payload.quickTags || [],
    images: payload.images || []
  });

  return reviewMapper.toDishReviewResponse(created);
};

export const updateDishReview = async (customerId, reviewId, payload) => {
  const existing = await reviewRepository.findDishReviewById(reviewId);
  if (!existing || existing.status === 'DELETED') {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá');
  }
  if (Number(existing.customerId) !== Number(customerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được chỉnh sửa đánh giá của chính mình');
  }
  if (!reviewMapper.isWithinEditWindow(existing.createdAt)) {
    throw new AppError(409, 'REVIEW_EDIT_EXPIRED', 'Đã quá thời hạn 7 ngày để chỉnh sửa đánh giá này');
  }

  const updated = await reviewRepository.updateDishReview(reviewId, payload);
  return reviewMapper.toDishReviewResponse(updated);
};

export const deleteDishReview = async (customerId, reviewId) => {
  const existing = await reviewRepository.findDishReviewById(reviewId);
  if (!existing || existing.status === 'DELETED') {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá');
  }
  if (Number(existing.customerId) !== Number(customerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được xóa đánh giá của chính mình');
  }
  await reviewRepository.softDeleteDishReview(reviewId);
  return { deleted: true, id: Number(reviewId) };
};

const computeOverallFromSubRatings = (payload, fallbackExisting = null) => {
  if (payload.overallRating !== undefined && payload.overallRating !== null) {
    return Number(Number(payload.overallRating).toFixed(2));
  }
  const subKeys = [
    'foodQualityRating',
    'serviceRating',
    'preparationTimeRating',
    'packagingRating',
    'descriptionAccuracyRating'
  ];
  const values = subKeys
    .map((k) => (payload[k] !== undefined ? payload[k] : fallbackExisting?.[k]))
    .filter((v) => v !== null && v !== undefined)
    .map(Number);

  if (values.length > 0) {
    return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
  }
  return fallbackExisting ? Number(fallbackExisting.overallRating) : 5;
};

export const createStoreReview = async (customerId, payload) => {
  const order = await reviewRepository.findOrderForReview(payload.orderId);
  if (!order || Number(order.customerId) !== Number(customerId)) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng');
  }
  if (order.status !== ORDER_STATUS.COMPLETED) {
    throw new AppError(409, 'ORDER_NOT_COMPLETED', 'Chỉ có thể đánh giá cửa hàng sau khi đơn hàng hoàn thành');
  }
  if (Number(order.shopId) !== Number(payload.shopId)) {
    throw new AppError(400, 'SHOP_NOT_IN_ORDER', 'Cửa hàng không thuộc đơn hàng này');
  }

  const existing = await reviewRepository.findStoreReviewByOrderAndShop(order.id, order.shopId);
  if (existing) {
    throw new AppError(409, 'STORE_REVIEW_ALREADY_EXISTS', 'Bạn đã đánh giá cửa hàng cho đơn hàng này rồi');
  }

  const overallRating = computeOverallFromSubRatings(payload);
  const created = await reviewRepository.createStoreReview({
    customerId,
    orderId: order.id,
    shopId: order.shopId,
    foodQualityRating: payload.foodQualityRating,
    serviceRating: payload.serviceRating,
    preparationTimeRating: payload.preparationTimeRating,
    packagingRating: payload.packagingRating,
    descriptionAccuracyRating: payload.descriptionAccuracyRating,
    overallRating,
    comment: payload.comment
  });

  return reviewMapper.toStoreReviewResponse(created);
};

export const updateStoreReview = async (customerId, reviewId, payload) => {
  const existing = await reviewRepository.findStoreReviewById(reviewId);
  if (!existing || existing.status === 'DELETED') {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá cửa hàng');
  }
  if (Number(existing.customerId) !== Number(customerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được chỉnh sửa đánh giá của chính mình');
  }
  if (!reviewMapper.isWithinEditWindow(existing.createdAt)) {
    throw new AppError(409, 'REVIEW_EDIT_EXPIRED', 'Đã quá thời hạn 7 ngày để chỉnh sửa đánh giá này');
  }

  const overallRating = computeOverallFromSubRatings(payload, existing);
  const data = {
    ...(payload.foodQualityRating !== undefined && { foodQualityRating: payload.foodQualityRating }),
    ...(payload.serviceRating !== undefined && { serviceRating: payload.serviceRating }),
    ...(payload.preparationTimeRating !== undefined && { preparationTimeRating: payload.preparationTimeRating }),
    ...(payload.packagingRating !== undefined && { packagingRating: payload.packagingRating }),
    ...(payload.descriptionAccuracyRating !== undefined && { descriptionAccuracyRating: payload.descriptionAccuracyRating }),
    ...(payload.comment !== undefined && { comment: payload.comment }),
    overallRating
  };

  const updated = await reviewRepository.updateStoreReview(reviewId, data);
  return reviewMapper.toStoreReviewResponse(updated);
};

export const deleteStoreReview = async (customerId, reviewId) => {
  const existing = await reviewRepository.findStoreReviewById(reviewId);
  if (!existing || existing.status === 'DELETED') {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá cửa hàng');
  }
  if (Number(existing.customerId) !== Number(customerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được xóa đánh giá của chính mình');
  }
  await reviewRepository.softDeleteStoreReview(reviewId);
  return { deleted: true, id: Number(reviewId) };
};

export const getMyReviews = async (customerId) => {
  const { dishReviews, storeReviews } = await reviewRepository.findCustomerReviews(customerId);
  return {
    dishReviews: dishReviews.map((r) => reviewMapper.toDishReviewResponse(r)),
    storeReviews: storeReviews.map((r) => reviewMapper.toStoreReviewResponse(r))
  };
};

export const reportReview = async ({ accountId, role }, payload) => {
  if (payload.targetType === 'STORE') {
    const target = await reviewRepository.findStoreReviewById(payload.reviewId);
    if (!target || target.status === 'DELETED') {
      throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá để báo cáo');
    }
  } else {
    const target = await reviewRepository.findDishReviewById(payload.reviewId);
    if (!target || target.status === 'DELETED') {
      throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá để báo cáo');
    }
  }

  const created = await reviewRepository.createReport({
    reviewId: payload.targetType === 'DISH' ? Number(payload.reviewId) : null,
    storeReviewId: payload.targetType === 'STORE' ? Number(payload.reviewId) : null,
    reporterId: Number(accountId),
    reporterRole: role,
    reason: payload.reason,
    description: payload.description || null,
    status: 'PENDING'
  });

  return reviewMapper.toReportResponse(created);
};

// ---- Seller ----

export const getSellerReviews = async (sellerId, query = {}) => {
  const shop = await reviewRepository.findShopBySellerId(sellerId);
  if (!shop) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Bạn chưa có cửa hàng');
  }

  const { from, to } = parseRangeDates(query);
  const { dishRows, storeRows } = await reviewRepository.findSellerReviews(shop.id, {
    type: query.type || 'ALL',
    rating: query.rating,
    keyword: query.keyword,
    from,
    to
  });

  const combined = [
    ...dishRows.map((r) => reviewMapper.toDishReviewResponse(r)),
    ...storeRows.map((r) => reviewMapper.toStoreReviewResponse(r))
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Number(query.limit) || 15);
  const items = combined.slice((page - 1) * limit, page * limit);
  const storeStats = await reviewRepository.aggregateStoreStats(shop.id);

  return {
    shop: { id: shop.id, name: shop.name },
    summary: storeStats,
    items,
    pagination: {
      page,
      limit,
      total: combined.length,
      totalPages: Math.max(1, Math.ceil(combined.length / limit))
    }
  };
};

export const replyToReview = async (sellerId, reviewId, payload) => {
  const shop = await reviewRepository.findShopBySellerId(sellerId);
  if (!shop) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Bạn chưa có cửa hàng');
  }

  if (payload.targetType === 'STORE') {
    const storeReview = await reviewRepository.findStoreReviewById(reviewId);
    if (!storeReview || storeReview.status === 'DELETED') {
      throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá cửa hàng');
    }
    if (Number(storeReview.shopId) !== Number(shop.id)) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được phản hồi đánh giá thuộc cửa hàng của mình');
    }
  } else {
    const dishReview = await reviewRepository.findDishReviewById(reviewId);
    if (!dishReview || dishReview.status === 'DELETED') {
      throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá món ăn');
    }
    const reviewShopId = dishReview.shopId ?? dishReview.dish?.shopId;
    if (Number(reviewShopId) !== Number(shop.id)) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được phản hồi đánh giá thuộc cửa hàng của mình');
    }
  }

  const existingReply = await reviewRepository.findReplyByTarget(payload.targetType, reviewId);
  if (existingReply) {
    const updated = await reviewRepository.updateReply(existingReply.id, payload.content);
    return reviewMapper.toReplyResponse(updated);
  }

  const created = await reviewRepository.createReply({
    reviewId: payload.targetType === 'DISH' ? Number(reviewId) : null,
    storeReviewId: payload.targetType === 'STORE' ? Number(reviewId) : null,
    sellerId: Number(sellerId),
    shopId: Number(shop.id),
    content: payload.content
  });
  return reviewMapper.toReplyResponse(created);
};

export const updateSellerReply = async (sellerId, replyId, content) => {
  const existing = await reviewRepository.findReplyById(replyId);
  if (!existing) {
    throw new AppError(404, 'REPLY_NOT_FOUND', 'Không tìm thấy phản hồi');
  }
  if (Number(existing.sellerId) !== Number(sellerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được chỉnh sửa phản hồi của chính mình');
  }
  const updated = await reviewRepository.updateReply(replyId, content);
  return reviewMapper.toReplyResponse(updated);
};

export const deleteSellerReply = async (sellerId, replyId) => {
  const existing = await reviewRepository.findReplyById(replyId);
  if (!existing) {
    throw new AppError(404, 'REPLY_NOT_FOUND', 'Không tìm thấy phản hồi');
  }
  if (Number(existing.sellerId) !== Number(sellerId)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được xóa phản hồi của chính mình');
  }
  await reviewRepository.deleteReply(replyId);
  return { deleted: true, id: Number(replyId) };
};

// ---- Admin ----

export const getAdminStatistics = async (query = {}) => {
  const { from, to } = parseRangeDates(query);
  const groupBy = query.groupBy || 'day';
  const { dishRows, pendingReportsCount } = await reviewRepository.findVisibleReviewsForAdminStats({ from, to });

  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  const seriesMap = new Map();

  for (const r of dishRows) {
    const star = Math.min(5, Math.max(1, Number(r.rating) || 0));
    dist[star] = (dist[star] || 0) + 1;
    sum += star;

    const key = bucketKey(r.createdAt, groupBy);
    const cur = seriesMap.get(key) || { period: key, totalReviews: 0, ratingSum: 0 };
    cur.totalReviews += 1;
    cur.ratingSum += star;
    seriesMap.set(key, cur);
  }

  const totalReviews = dishRows.length;
  const averageRating = totalReviews > 0 ? Number((sum / totalReviews).toFixed(2)) : 0;

  const series = Array.from(seriesMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((item) => ({
      period: item.period,
      totalReviews: item.totalReviews,
      averageRating: Number((item.ratingSum / item.totalReviews).toFixed(2))
    }));

  return {
    totalReviews,
    averageRating,
    rating5Count: dist[5],
    rating4Count: dist[4],
    rating3Count: dist[3],
    rating2Count: dist[2],
    rating1Count: dist[1],
    reportedCount: pendingReportsCount,
    distribution: dist,
    series
  };
};

export const getAdminReviews = async (query = {}) => {
  const { from, to } = parseRangeDates(query);
  const reportedOnly = query.reportedOnly === 'true' || query.reportedOnly === '1';

  const { dishRows, storeRows } = await reviewRepository.findAdminReviews({
    type: query.type || 'ALL',
    shopId: query.shopId,
    dishId: query.dishId,
    rating: query.rating,
    status: query.status,
    reportedOnly,
    keyword: query.keyword,
    from,
    to
  });

  const combined = [
    ...dishRows.map((r) => reviewMapper.toDishReviewResponse(r)),
    ...storeRows.map((r) => reviewMapper.toStoreReviewResponse(r))
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Number(query.limit) || 15);
  return {
    items: combined.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      limit,
      total: combined.length,
      totalPages: Math.max(1, Math.ceil(combined.length / limit))
    }
  };
};

export const moderateReview = async (adminId, reviewId, payload) => {
  const target =
    payload.targetType === 'STORE'
      ? await reviewRepository.findStoreReviewById(reviewId)
      : await reviewRepository.findDishReviewById(reviewId);

  if (!target || target.status === 'DELETED') {
    throw new AppError(404, 'REVIEW_NOT_FOUND', 'Không tìm thấy đánh giá để kiểm duyệt');
  }

  const updated = await reviewRepository.moderateReviewWithLog({
    targetType: payload.targetType,
    reviewId,
    adminId,
    action: payload.action,
    reason: payload.reason
  });

  return payload.targetType === 'STORE'
    ? reviewMapper.toStoreReviewResponse(updated)
    : reviewMapper.toDishReviewResponse(updated);
};

export const getModerationLogs = async (targetType, reviewId) => {
  const cleanType = String(targetType || 'DISH').toUpperCase() === 'STORE' ? 'STORE' : 'DISH';
  const logs = await reviewRepository.findModerationLogs(cleanType, reviewId);
  return logs.map(reviewMapper.toModerationLogResponse);
};

export const getAdminReports = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Number(query.limit) || 15);
  const { rows, total } = await reviewRepository.findReports({
    status: query.status,
    page,
    limit
  });
  return {
    items: rows.map(reviewMapper.toReportResponse),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const resolveReport = async (adminId, reportId, payload) => {
  const report = await reviewRepository.findReportById(reportId);
  if (!report) {
    throw new AppError(404, 'REPORT_NOT_FOUND', 'Không tìm thấy báo cáo đánh giá');
  }

  const updated = await reviewRepository.updateReportAndMaybeHide(reportId, {
    status: payload.status,
    adminNote: payload.adminNote,
    handledById: adminId,
    hideReview: Boolean(payload.hideReview),
    targetType: report.storeReviewId ? 'STORE' : 'DISH',
    targetReviewId: report.reviewId ?? report.storeReviewId
  });
  return updated;
};
