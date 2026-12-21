import { z } from "zod";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import { optionalText, phoneField, requiredText } from "../../common/utils/validationFields.js";

const optionalMediaUrl = (label, maxLen = 500) =>
    z.preprocess(
        (v) => (v === "" ? null : v),
        z.string().trim().max(maxLen, `${label} tối đa ${maxLen} ký tự`).nullable().optional()
    );

export const createShopSchema = z.object({
    name: requiredText("Tên cửa hàng", 150),
    address: requiredText("Địa chỉ", 255),
    phone: phoneField,
    description: optionalText("Mô tả", 2000),
    openingHours: optionalText("Giờ mở cửa", 50), // ví dụ: "07:00 - 21:00"
    avatar: optionalMediaUrl("Ảnh đại diện cửa hàng", 500),
    cover: optionalMediaUrl("Ảnh bìa cửa hàng", 500),
    coverImage: optionalMediaUrl("Ảnh bìa cửa hàng", 500),
    cuisineType: optionalMediaUrl("Loại hình ẩm thực", 100),
    licenseImage: optionalMediaUrl("Ảnh giấy phép kinh doanh", 500)
});

// PUT /seller/shop: gửi đủ các trường, cùng quy tắc với lúc đăng ký.
export const updateShopSchema = createShopSchema;

// PATCH /seller/shop/status: người bán chỉ được chuyển giữa mở và đóng cửa.
// PENDING_APPROVAL và REJECTED do quản trị viên quyết định nên không cho gửi lên.
export const changeShopStatusSchema = z.object({
    status: z.enum([SHOP_STATUS.OPEN, SHOP_STATUS.CLOSED], {
        error: "Trạng thái chỉ nhận OPEN hoặc CLOSED"
    })
});
