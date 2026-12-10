import { z } from "zod";
import { optionalText, requiredText } from "../../common/utils/validationFields.js";
import {
  APPLICABLE_SCOPES,
  DISCOUNT_MODES,
  FUNDING_SOURCES,
  PROMOTION_STATUS,
  PROMOTION_TYPES
} from "./promotion.rules.js";

const emptyToUndefined = (value) => (value === "" ? undefined : value);

const optionalInt = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number().int().min(1).nullable()
);

const optionalNonNegNumber = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number().min(0).nullable()
);

const optionalIdArray = z.preprocess((v) => {
  if (v === undefined) return undefined;
  if (v === null || v === "") return [];
  if (Array.isArray(v)) return v.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  return [];
}, z.array(z.number().int().min(1)).optional());

const voucherCodeSchema = z
  .string({ error: "Mã voucher là bắt buộc" })
  .trim()
  .min(3, "Mã voucher từ 3 đến 50 ký tự")
  .max(50, "Mã voucher tối đa 50 ký tự")
  .regex(/^[a-zA-Z0-9_-]+$/, "Mã voucher chỉ gồm chữ, số, gạch dưới hoặc gạch ngang")
  .transform((s) => s.toUpperCase());

export const promotionQuerySchema = z.object({
  category: z.preprocess(emptyToUndefined, z.string().trim().max(40).optional()),
  keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  shopId: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  fundingSource: z.preprocess(
    emptyToUndefined,
    z.enum([FUNDING_SOURCES.PLATFORM, FUNDING_SOURCES.STORE, "ALL"]).optional()
  ),
  status: z.preprocess(emptyToUndefined, z.string().trim().max(30).optional()),
  expiringSoon: z.preprocess(emptyToUndefined, z.string().optional())
});

export const applyVoucherSchema = z.object({
  code: z.preprocess(emptyToUndefined, voucherCodeSchema.optional()),
  voucherCode: z.preprocess(emptyToUndefined, voucherCodeSchema.optional()),
  platformVoucherCode: z.preprocess(emptyToUndefined, voucherCodeSchema.optional()),
  storeVoucherCode: z.preprocess(emptyToUndefined, voucherCodeSchema.optional()),
  voucherCodes: z.array(voucherCodeSchema).max(5).optional(),
  shippingFee: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? 0 : v),
    z.coerce.number().min(0).default(0)
  ),
  shopId: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  storeGroups: z
    .array(
      z.object({
        shopId: z.coerce.number().int().min(1),
        shippingFee: z.coerce.number().min(0).default(0),
        storeVoucherCode: z.preprocess(emptyToUndefined, voucherCodeSchema.optional()),
        items: z
          .array(
            z.object({
              dishId: z.coerce.number().int().min(1),
              quantity: z.coerce.number().int().min(1).default(1)
            })
          )
          .min(1)
      })
    )
    .optional()
});

export const createPromotionSchema = z
  .object({
    name: requiredText("Tên chương trình", 150),
    description: optionalText("Mô tả", 2000),
    bannerImage: optionalText("Hình ảnh banner", 500),
    promotionType: z
      .enum(Object.values(PROMOTION_TYPES), {
        error: "Loại khuyến mãi không hợp lệ"
      })
      .optional(),
    discountMode: z.enum(Object.values(DISCOUNT_MODES), {
      error: "Hình thức giảm giá không hợp lệ"
    }),
    discountValue: z.coerce
      .number({ error: "Giá trị giảm không hợp lệ" })
      .min(1, "Giá trị giảm phải lớn hơn 0"),
    maxDiscount: optionalNonNegNumber.optional(),
    minOrderValue: z.coerce.number().min(0).default(0),
    startDate: z.coerce.date({ error: "Ngày bắt đầu không hợp lệ" }),
    endDate: z.coerce.date({ error: "Ngày kết thúc không hợp lệ" }),
    usageLimit: optionalInt.optional(),
    perUserLimit: z.coerce.number().int().min(1).default(1),
    status: z.enum(Object.values(PROMOTION_STATUS)).default(PROMOTION_STATUS.ACTIVE),
    fundingSource: z.enum(Object.values(FUNDING_SOURCES)).optional(),
    applicableScope: z.enum(Object.values(APPLICABLE_SCOPES)).optional(),
    applicableShopIds: optionalIdArray,
    applicableCategoryIds: optionalIdArray,
    applicableDishIds: optionalIdArray,
    shopId: optionalInt.optional(),
    dishId: optionalInt.optional(),
    terms: optionalText("Điều kiện áp dụng", 500),
    code: voucherCodeSchema
  })
  .refine((data) => data.endDate > data.startDate, {
    message: "Ngày kết thúc phải sau ngày bắt đầu",
    path: ["endDate"]
  })
  .refine((data) => data.discountMode !== DISCOUNT_MODES.PERCENT || data.discountValue <= 100, {
    message: "Mức giảm phần trăm tối đa là 100%",
    path: ["discountValue"]
  });

export const updatePromotionSchema = z
  .object({
    name: requiredText("Tên chương trình", 150),
    description: optionalText("Mô tả", 2000),
    bannerImage: optionalText("Hình ảnh banner", 500),
    promotionType: z.enum(Object.values(PROMOTION_TYPES)).optional(),
    discountMode: z.enum(Object.values(DISCOUNT_MODES)).optional(),
    discountValue: z.coerce.number().min(1).optional(),
    maxDiscount: optionalNonNegNumber.optional(),
    minOrderValue: z.coerce.number().min(0).optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    usageLimit: optionalInt.optional(),
    perUserLimit: z.coerce.number().int().min(1).optional(),
    status: z.enum(Object.values(PROMOTION_STATUS)).optional(),
    fundingSource: z.enum(Object.values(FUNDING_SOURCES)).optional(),
    applicableScope: z.enum(Object.values(APPLICABLE_SCOPES)).optional(),
    applicableShopIds: optionalIdArray,
    applicableCategoryIds: optionalIdArray,
    applicableDishIds: optionalIdArray,
    shopId: optionalInt.optional(),
    dishId: optionalInt.optional(),
    terms: optionalText("Điều kiện áp dụng", 500)
  })
  .refine((data) => !data.startDate || !data.endDate || data.endDate > data.startDate, {
    message: "Ngày kết thúc phải sau ngày bắt đầu",
    path: ["endDate"]
  })
  .refine(
    (data) =>
      data.discountMode !== DISCOUNT_MODES.PERCENT ||
      data.discountValue === undefined ||
      data.discountValue <= 100,
    {
      message: "Mức giảm phần trăm tối đa là 100%",
      path: ["discountValue"]
    }
  );

// Seller không bị chặn bởi Zod khi cố gửi fundingSource=PLATFORM để service trả đúng 403
export const sellerCreatePromotionSchema = createPromotionSchema;
export const sellerUpdatePromotionSchema = updatePromotionSchema;

export const updatePromotionStatusSchema = z.object({
  status: z.enum(Object.values(PROMOTION_STATUS), {
    error: "Trạng thái voucher không hợp lệ"
  })
});

export const createVoucherSchema = z.object({
  code: voucherCodeSchema,
  usageLimit: optionalInt.optional(),
  perUserLimit: z.coerce.number().int().min(1).default(1),
  status: z.enum(Object.values(PROMOTION_STATUS)).default(PROMOTION_STATUS.ACTIVE)
});

export const promotionStatsQuerySchema = z.object({
  from: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  to: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  startDate: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  endDate: z.preprocess(emptyToUndefined, z.string().trim().optional()),
  groupBy: z.enum(["day", "month"]).default("day"),
  shopId: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});
