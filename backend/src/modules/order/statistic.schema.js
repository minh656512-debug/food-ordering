import { z } from "zod";
import { assertDateRange, DATE_RANGE_MESSAGE, dateRangeShape } from "./order.schema.js";

// groupBy: nhóm theo ngày, tuần hoặc tháng. Bỏ trống from thì lấy một khoảng mặc định theo groupBy.
export const revenueQuerySchema = z
    .object({
        groupBy: z
            .enum(["day", "week", "month"], { error: "groupBy phải là day, week hoặc month" })
            .default("day"),
        ...dateRangeShape
    })
    .refine(assertDateRange, { message: DATE_RANGE_MESSAGE, path: ["from"] });

const dateFieldOptional = z.iso.date("Ngày phải có dạng YYYY-MM-DD").optional();

export const exportRevenueQuerySchema = z
    .object({
        startDate: dateFieldOptional,
        endDate: dateFieldOptional,
        ...dateRangeShape,
        preset: z.enum(["today", "7days", "month", "custom"]).optional(),
        shopId: z.coerce.number().int().min(1, "Mã cửa hàng không hợp lệ").optional()
    })
    .refine(assertDateRange, { message: DATE_RANGE_MESSAGE, path: ["from"] })
    .refine((q) => !q.startDate || !q.endDate || q.startDate <= q.endDate, {
        message: DATE_RANGE_MESSAGE,
        path: ["startDate"]
    });

const ADMIN_PRESETS = [
    "today",
    "yesterday",
    "7days",
    "30days",
    "this_week",
    "this_month",
    "month",
    "last_month",
    "this_quarter",
    "this_year",
    "custom"
];

export const adminStatisticsQuerySchema = z
    .object({
        groupBy: z
            .enum(["day", "week", "month"], { error: "groupBy phải là day, week hoặc month" })
            .optional(),
        period: z
            .enum(["day", "week", "month"], { error: "period phải là day, week hoặc month" })
            .optional(),
        startDate: dateFieldOptional,
        endDate: dateFieldOptional,
        ...dateRangeShape,
        preset: z.enum(ADMIN_PRESETS).optional(),
        status: z.string().trim().max(30).optional(),
        paymentMethod: z.string().trim().max(30).optional(),
        search: z.string().trim().max(100).optional(),
        shopId: z.coerce.number().int().min(1).optional(),
        orderId: z.coerce.number().int().min(1).optional(),
        onlyEligible: z.preprocess(
            (v) => (v === "true" || v === true ? true : v === "false" || v === false ? false : undefined),
            z.boolean().optional()
        ),
        sort: z
            .enum(["revenue_desc", "revenue_asc", "commission_desc", "commission_asc", "orders_desc"])
            .optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(10)
    })
    .refine(assertDateRange, { message: DATE_RANGE_MESSAGE, path: ["from"] })
    .refine((q) => !q.startDate || !q.endDate || q.startDate <= q.endDate, {
        message: DATE_RANGE_MESSAGE,
        path: ["startDate"]
    });
