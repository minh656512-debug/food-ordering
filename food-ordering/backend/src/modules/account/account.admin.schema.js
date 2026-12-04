import { z } from "zod";
import { ACCOUNT_STATUS } from "../../common/constants/accountStatus.js";
import { ROLES } from "../../common/constants/roles.js";
import { paginationShape } from "../order/order.schema.js";

// Giá trị rỗng (?role=) coi như không lọc
const emptyToUndefined = (value) => (value === "" ? undefined : value);

// Query của GET /admin/accounts
export const listAccountsQuerySchema = z.object({
    role: z.preprocess(
        emptyToUndefined,
        z.enum(Object.values(ROLES), { error: "Vai trò không hợp lệ" }).optional()
    ),
    status: z.preprocess(
        emptyToUndefined,
        z.enum(Object.values(ACCOUNT_STATUS), { error: "Trạng thái không hợp lệ" }).optional()
    ),
    keyword: z.preprocess(emptyToUndefined, z.string().trim().max(100, "Từ khóa tối đa 100 ký tự").optional()),
    ...paginationShape
});
