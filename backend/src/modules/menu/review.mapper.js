const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const parseQuickTags = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const isWithinEditWindow = (createdAt, now = new Date()) => {
  if (!createdAt) return false;
  return now.getTime() - new Date(createdAt).getTime() <= SEVEN_DAYS_MS;
};

export const toReplyResponse = (reply) =>
  reply
    ? {
        id: reply.id,
        sellerId: reply.sellerId,
        shopId: reply.shopId,
        sellerName: reply.seller?.fullName ?? null,
        content: reply.content,
        createdAt: reply.createdAt,
        updatedAt: reply.updatedAt
      }
    : null;

export const toDishReviewResponse = (r, { now = new Date() } = {}) => ({
  id: r.id,
  targetType: "DISH",
  customerId: r.customerId,
  customerName: r.customer?.fullName ?? "Khách hàng",
  orderId: r.orderId,
  orderItemId: r.orderItemId ?? null,
  dishId: r.dishId,
  dishName: r.dish?.name ?? null,
  dishImage: r.dish?.image ?? null,
  shopId: r.shopId ?? r.dish?.shopId ?? null,
  shopName: r.shop?.name ?? r.dish?.shop?.name ?? null,
  rating: Number(r.rating),
  comment: r.comment ?? "",
  quickTags: parseQuickTags(r.quickTags),
  images: (r.images || []).map((img) => ({
    id: img.id,
    imageUrl: img.imageUrl
  })),
  status: r.status || "VISIBLE",
  hideReason: r.hideReason ?? null,
  reply: toReplyResponse(r.reply),
  reportCount: Array.isArray(r.reports) ? r.reports.length : r._count?.reports ?? 0,
  canEdit: r.status !== "DELETED" && isWithinEditWindow(r.createdAt, now),
  createdAt: r.createdAt,
  updatedAt: r.updatedAt
});

export const toStoreReviewResponse = (r, { now = new Date() } = {}) => ({
  id: r.id,
  targetType: "STORE",
  customerId: r.customerId,
  customerName: r.customer?.fullName ?? "Khách hàng",
  orderId: r.orderId,
  shopId: r.shopId,
  shopName: r.shop?.name ?? null,
  foodQualityRating: r.foodQualityRating ?? null,
  serviceRating: r.serviceRating ?? null,
  preparationTimeRating: r.preparationTimeRating ?? null,
  packagingRating: r.packagingRating ?? null,
  descriptionAccuracyRating: r.descriptionAccuracyRating ?? null,
  overallRating: Number(r.overallRating),
  rating: Number(r.overallRating),
  comment: r.comment ?? "",
  status: r.status || "VISIBLE",
  hideReason: r.hideReason ?? null,
  reply: toReplyResponse(r.reply),
  reportCount: Array.isArray(r.reports) ? r.reports.length : r._count?.reports ?? 0,
  canEdit: r.status !== "DELETED" && isWithinEditWindow(r.createdAt, now),
  createdAt: r.createdAt,
  updatedAt: r.updatedAt
});

export const toReportResponse = (rp) => ({
  id: rp.id,
  targetType: rp.reviewId ? "DISH" : "STORE",
  reviewId: rp.reviewId ?? rp.storeReviewId,
  dishReviewId: rp.reviewId ?? null,
  storeReviewId: rp.storeReviewId ?? null,
  reporterId: rp.reporterId,
  reporterName: rp.reporter?.customer?.fullName ?? rp.reporter?.seller?.fullName ?? rp.reporter?.username ?? "Người dùng",
  reporterRole: rp.reporterRole,
  reason: rp.reason,
  description: rp.description ?? "",
  status: rp.status,
  adminNote: rp.adminNote ?? "",
  handledById: rp.handledById ?? null,
  createdAt: rp.createdAt,
  updatedAt: rp.updatedAt,
  reviewPreview: rp.review
    ? {
        id: rp.review.id,
        targetType: "DISH",
        rating: Number(rp.review.rating),
        comment: rp.review.comment ?? "",
        status: rp.review.status,
        dishName: rp.review.dish?.name ?? null,
        shopName: rp.review.shop?.name ?? null,
        customerName: rp.review.customer?.fullName ?? null
      }
    : rp.storeReview
      ? {
          id: rp.storeReview.id,
          targetType: "STORE",
          rating: Number(rp.storeReview.overallRating),
          comment: rp.storeReview.comment ?? "",
          status: rp.storeReview.status,
          dishName: null,
          shopName: rp.storeReview.shop?.name ?? null,
          customerName: rp.storeReview.customer?.fullName ?? null
        }
      : null
});

export const toModerationLogResponse = (log) => ({
  id: log.id,
  targetType: log.reviewId ? "DISH" : "STORE",
  reviewId: log.reviewId ?? log.storeReviewId,
  adminId: log.adminId,
  adminUsername: log.admin?.username ?? "admin",
  action: log.action,
  reason: log.reason,
  createdAt: log.createdAt
});
