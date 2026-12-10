import { ACCOUNT_STATUS } from "../constants/accountStatus.js";
import { ROLES } from "../constants/roles.js";
import * as accountRepository from "../../modules/account/auth.repository.js";
import * as customerRepository from "../../modules/account/customer.repository.js";
import * as sellerRepository from "../../modules/account/seller.repository.js";
import AppError from "./AppError.js";
import { verifyToken } from "./jwt.js";

// Nguồn danh tính của người đang đăng nhập cho BE2, BE3 (không tự giải mã token).
// Điều kiện: route đã đi qua middleware `auth` (để có req.user).
// LƯU Ý: các hàm này async, phải dùng `await`.
//
//   const customerId = await getCurrentCustomerId(req);
//   const cart = await cartRepository.findByCustomerId(customerId);

export const getCurrentCustomerId = async (req) => {
    const customer = await customerRepository.findIdByAccountId(req.user.accountId);
    if (!customer) {
        throw new AppError(403, "CUSTOMER_NOT_FOUND", "Tài khoản này không phải khách hàng");
    }
    return customer.id;
};

export const getCurrentSellerId = async (req) => {
    const seller = await sellerRepository.findIdByAccountId(req.user.accountId);
    if (!seller) {
        throw new AppError(403, "SELLER_NOT_FOUND", "Tài khoản này không phải người bán");
    }
    return seller.id;
};

// Dùng cho các endpoint công khai có cá nhân hóa theo khách hàng (nếu có Bearer token hợp lệ).
// Không bao giờ ném lỗi để khách vãng lai hoặc token hết hạn vẫn xem được dữ liệu công khai.
export const tryGetCustomerId = async (req) => {
    try {
        const header = req.headers?.authorization || "";
        const [scheme, token] = header.split(" ");
        if (scheme !== "Bearer" || !token) return null;

        const { accountId, role } = verifyToken(token);
        if (role !== ROLES.CUSTOMER) return null;

        if (typeof accountRepository.findStatusById === "function") {
            const account = await accountRepository.findStatusById(accountId);
            if (!account || account.status === ACCOUNT_STATUS.LOCKED) return null;
        }

        const customerId = await getCurrentCustomerId({ user: { accountId, role } });
        return Number(customerId) || null;
    } catch {
        return null;
    }
};
