import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { verifyToken } from "../utils/jwt.js";
import { ACCOUNT_STATUS } from "../constants/accountStatus.js";
import * as accountRepository from "../../modules/account/auth.repository.js";

// Đọc "Authorization: Bearer <token>", kiểm tra token và gán req.user = { accountId, role }.
// Thiếu token, token sai hoặc hết hạn đều trả 401.
// Sau khi kiểm tra token còn đối chiếu trạng thái tài khoản trong database: tài khoản bị khóa
// (hoặc đã bị xóa) thì token cũ cũng hết tác dụng ngay, không phải chờ token hết hạn.
const auth = asyncHandler(async (req, res, next) => {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
        throw new AppError(401, "UNAUTHORIZED", "Bạn chưa đăng nhập");
    }

    try {
        const { accountId, role } = verifyToken(token);
        req.user = { accountId, role };
    } catch (error) {
        const expired = error.name === "TokenExpiredError";
        throw new AppError(
            401,
            expired ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
            expired ? "Phiên đăng nhập đã hết hạn" : "Token không hợp lệ"
        );
    }

    // Dùng 401 để frontend tự đăng xuất; lúc đăng nhập lại sẽ thấy thông báo "tài khoản đã bị khóa"
    const account = await accountRepository.findStatusById(req.user.accountId);
    if (!account) {
        throw new AppError(401, "INVALID_TOKEN", "Tài khoản không tồn tại");
    }
    if (account.status === ACCOUNT_STATUS.LOCKED) {
        throw new AppError(401, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa");
    }

    next();
});

export default auth;
