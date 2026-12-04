import { z } from "zod";
import { paginationShape } from "../order/order.schema.js";
import { requiredText } from "../../common/utils/validationFields.js";

// Query của GET /admin/sellers/pending
export const pendingSellersQuerySchema = z.object({ ...paginationShape });

// Body của PATCH /admin/sellers/:id/reject. Lý do bắt buộc, tối đa 255 ký tự (cột LyDoTuChoi).
export const rejectSellerSchema = z.object({
    reason: requiredText("Lý do từ chối", 255)
});
