import { z } from "zod";
import { paginationShape, parseId } from "../order/order.schema.js";

export { parseId };

// Query của GET /dishes: tìm theo từ khóa, lọc danh mục / cửa hàng, phân trang.
// Giá trị rỗng (?keyword=) được coi như không lọc.
const emptyToUndefined = (value) => (value === "" ? undefined : value);

export const DISH_STATUS_FILTERS = ["AVAILABLE", "UNAVAILABLE", "ALL"];
export const DISH_SORT_OPTIONS = ["default", "price_asc", "price_desc", "newest"];

const parseCategoryIds = (value) => {
    if (value === undefined || value === null || value === "") return undefined;
    const rawList = Array.isArray(value)
        ? value.flatMap((v) => String(v).split(","))
        : String(value).split(",");
    const cleaned = rawList.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) return undefined;
    const nums = cleaned.map((s) => Number(s));
    return nums;
};

export const searchDishQuerySchema = z
    .object({
        keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100, "Từ khóa tối đa 100 ký tự").optional()),
        categoryId: z.preprocess(
            emptyToUndefined,
            z.coerce.number({ error: "Mã danh mục không hợp lệ" }).int().min(1, "Mã danh mục không hợp lệ").optional()
        ),
        categoryIds: z.preprocess(
            parseCategoryIds,
            z
                .array(z.number({ error: "Danh sách mã danh mục không hợp lệ" }).int().min(1, "Mã danh mục không hợp lệ"))
                .transform((arr) => Array.from(new Set(arr)))
                .optional()
        ),
        shopId: z.preprocess(
            emptyToUndefined,
            z.coerce.number({ error: "Mã cửa hàng không hợp lệ" }).int().min(1, "Mã cửa hàng không hợp lệ").optional()
        ),
        storeId: z.preprocess(
            emptyToUndefined,
            z.coerce.number({ error: "Mã cửa hàng không hợp lệ" }).int().min(1, "Mã cửa hàng không hợp lệ").optional()
        ),
        minPrice: z.preprocess(
            emptyToUndefined,
            z.coerce.number({ error: "Giá tối thiểu không hợp lệ" }).min(0, "Giá tối thiểu không được âm").optional()
        ),
        maxPrice: z.preprocess(
            emptyToUndefined,
            z.coerce.number({ error: "Giá tối đa không hợp lệ" }).min(0, "Giá tối đa không được âm").optional()
        ),
        status: z.preprocess(
            (value) => {
                if (value === undefined || value === null) return undefined;
                const trimmed = String(value).trim();
                return trimmed === "" ? undefined : trimmed.toUpperCase();
            },
            z.enum(DISH_STATUS_FILTERS, { error: "Tình trạng món ăn không hợp lệ" }).optional()
        ),
        sort: z.preprocess(
            (value) => {
                if (value === undefined || value === null) return undefined;
                const trimmed = String(value).trim().toLowerCase();
                return trimmed === "" ? undefined : trimmed;
            },
            z.enum(DISH_SORT_OPTIONS, { error: "Kiểu sắp xếp không hợp lệ" }).optional()
        ),
        ...paginationShape
    })
    .refine(
        (data) => data.minPrice === undefined || data.maxPrice === undefined || data.minPrice <= data.maxPrice,
        {
            message: "Giá tối thiểu không được lớn hơn giá tối đa",
            path: ["minPrice"]
        }
    );

// Query của GET /shops
export const searchShopQuerySchema = z.object({
    keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100, "Từ khóa tối đa 100 ký tự").optional()),
    ...paginationShape
});
