import { z } from "zod";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import { paginationShape } from "../order/order.schema.js";
import { requiredText } from "../../common/utils/validationFields.js";

// Query của GET /admin/sellers/pending
export const pendingSellersQuerySchema = z.object({ ...paginationShape });

// Query của GET /admin/sellers (tất cả hồ sơ hoặc lọc theo trạng thái cửa hàng)
export const listSellersQuerySchema = z.object({
    status: z
        .preprocess(
            (v) => (v === "" ? undefined : v),
            z
                .enum([
                    SHOP_STATUS.PENDING_APPROVAL,
                    SHOP_STATUS.OPEN,
                    SHOP_STATUS.CLOSED,
                    SHOP_STATUS.REJECTED
                ])
                .optional()
        ),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50)
});

// Body của PATCH /admin/sellers/:id/reject. Lý do bắt buộc, tối đa 255 ký tự (cột LyDoTuChoi).
export const rejectSellerSchema = z.object({
    reason: requiredText("Lý do từ chối", 255)
});
