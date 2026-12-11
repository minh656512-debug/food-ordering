import { z } from "zod";
import { paginationShape } from "../order/order.schema.js";

export const QUICK_REVIEW_TAGS = ["Ngon", "Đúng mô tả", "Đóng gói tốt", "Khẩu phần đầy đủ"];

export const REPORT_REASONS = [
  "OFFENSIVE_CONTENT",
  "SPAM_AD",
  "INAPPROPRIATE_IMAGE",
  "FAKE_REVIEW",
  "IRRELEVANT_CONTENT",
  "OTHER"
];

export const REPORT_REASON_LABELS = {
  OFFENSIVE_CONTENT: "Nội dung xúc phạm",
  SPAM_AD: "Spam hoặc quảng cáo",
  INAPPROPRIATE_IMAGE: "Hình ảnh không phù hợp",
  FAKE_REVIEW: "Đánh giá giả mạo",
  IRRELEVANT_CONTENT: "Nội dung không liên quan",
  OTHER: "Lý do khác"
};

const emptyToUndefined = (value) => (value === "" || value === null ? undefined : value);
const optionalRating = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1, "Điểm đánh giá từ 1 đến 5 sao").max(5, "Điểm đánh giá từ 1 đến 5 sao").optional()
);

const imageListSchema = z
  .array(z.string().trim().min(1).max(500))
  .max(5, "Tối đa 5 hình ảnh cho mỗi đánh giá")
  .optional();

const quickTagsSchema = z
  .array(z.string().trim().min(1).max(50))
  .max(8, "Tối đa 8 nhãn đánh giá nhanh")
  .optional();

export const createDishReviewSchema = z.object({
  orderId: z.coerce.number().int().min(1, "Mã đơn hàng không hợp lệ"),
  dishId: z.coerce.number().int().min(1, "Mã món ăn không hợp lệ"),
  rating: z.coerce.number().int().min(1, "Vui lòng chọn từ 1 đến 5 sao").max(5, "Số sao tối đa là 5"),
  comment: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(1000, "Bình luận tối đa 1000 ký tự").optional()
  ),
  quickTags: quickTagsSchema,
  images: imageListSchema
});

export const updateDishReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, "Số sao từ 1 đến 5").max(5, "Số sao từ 1 đến 5").optional(),
  comment: z.preprocess(
    (v) => (v === undefined ? undefined : v === null ? null : String(v).trim()),
    z.string().max(1000, "Bình luận tối đa 1000 ký tự").nullable().optional()
  ),
  quickTags: quickTagsSchema,
  images: imageListSchema
});

export const createStoreReviewSchema = z
  .object({
    orderId: z.coerce.number().int().min(1, "Mã đơn hàng không hợp lệ"),
    shopId: z.coerce.number().int().min(1, "Mã cửa hàng không hợp lệ"),
    foodQualityRating: optionalRating,
    serviceRating: optionalRating,
    preparationTimeRating: optionalRating,
    packagingRating: optionalRating,
    descriptionAccuracyRating: optionalRating,
    overallRating: z.preprocess(
      emptyToUndefined,
      z.coerce.number().min(1, "Điểm từ 1 đến 5").max(5, "Điểm tối đa là 5").optional()
    ),
    comment: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(1000, "Nhận xét tối đa 1000 ký tự").optional()
    )
  })
  .refine(
    (data) =>
      data.overallRating !== undefined ||
      data.foodQualityRating !== undefined ||
      data.serviceRating !== undefined ||
      data.preparationTimeRating !== undefined ||
      data.packagingRating !== undefined ||
      data.descriptionAccuracyRating !== undefined,
    { message: "Vui lòng chọn ít nhất một tiêu chí đánh giá cửa hàng" }
  );

export const updateStoreReviewSchema = z.object({
  foodQualityRating: optionalRating,
  serviceRating: optionalRating,
  preparationTimeRating: optionalRating,
  packagingRating: optionalRating,
  descriptionAccuracyRating: optionalRating,
  overallRating: z.preprocess(
    emptyToUndefined,
    z.coerce.number().min(1, "Điểm từ 1 đến 5").max(5, "Điểm tối đa là 5").optional()
  ),
  comment: z.preprocess(
    (v) => (v === undefined ? undefined : v === null ? null : String(v).trim()),
    z.string().max(1000, "Nhận xét tối đa 1000 ký tự").nullable().optional()
  )
});

export const replyReviewSchema = z.object({
  targetType: z.enum(["DISH", "STORE"]).default("DISH"),
  content: z.string().trim().min(1, "Vui lòng nhập nội dung phản hồi").max(1000, "Phản hồi tối đa 1000 ký tự")
});

export const updateReplySchema = z.object({
  content: z.string().trim().min(1, "Vui lòng nhập nội dung phản hồi").max(1000, "Phản hồi tối đa 1000 ký tự")
});

export const reportReviewSchema = z.object({
  targetType: z.enum(["DISH", "STORE"]).default("DISH"),
  reviewId: z.coerce.number().int().min(1, "Mã đánh giá không hợp lệ"),
  reason: z.enum(REPORT_REASONS, { error: "Lý do báo cáo không hợp lệ" }),
  description: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(500, "Mô tả tối đa 500 ký tự").optional()
  )
});

export const moderateReviewSchema = z.object({
  targetType: z.enum(["DISH", "STORE"]).default("DISH"),
  action: z.enum(["HIDE", "RESTORE"]),
  reason: z.string().trim().min(3, "Vui lòng nhập lý do kiểm duyệt (tối thiểu 3 ký tự)").max(500, "Lý do tối đa 500 ký tự")
});

export const resolveReportSchema = z.object({
  status: z.enum(["RESOLVED", "REJECTED"]),
  adminNote: z.preprocess(emptyToUndefined, z.string().trim().max(500, "Ghi chú tối đa 500 ký tự").optional()),
  hideReview: z.boolean().optional()
});

export const publicDishReviewsQuerySchema = z.object({
  rating: optionalRating,
  hasImage: z.preprocess(emptyToUndefined, z.enum(["true", "false", "1", "0"]).optional()),
  sort: z.preprocess(emptyToUndefined, z.enum(["newest", "highest", "lowest"]).default("newest")),
  ...paginationShape
});

export const publicStoreReviewsQuerySchema = z.object({
  ...paginationShape
});

export const sellerReviewsQuerySchema = z.object({
  type: z.preprocess(emptyToUndefined, z.enum(["ALL", "DISH", "STORE"]).default("ALL")),
  rating: optionalRating,
  keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  from: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  to: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  ...paginationShape
});

export const adminReviewsQuerySchema = z.object({
  type: z.preprocess(emptyToUndefined, z.enum(["ALL", "DISH", "STORE"]).default("ALL")),
  shopId: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  dishId: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  rating: optionalRating,
  status: z.preprocess(emptyToUndefined, z.enum(["VISIBLE", "HIDDEN", "DELETED"]).optional()),
  reportedOnly: z.preprocess(emptyToUndefined, z.enum(["true", "false", "1", "0"]).optional()),
  keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  from: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  to: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  ...paginationShape
});

export const adminReviewStatsQuerySchema = z.object({
  groupBy: z.preprocess(emptyToUndefined, z.enum(["day", "week", "month"]).default("day")),
  from: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  to: z.preprocess(emptyToUndefined, z.string().trim().optional())
});
