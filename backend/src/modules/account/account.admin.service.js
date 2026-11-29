import { ACCOUNT_STATUS } from "../../common/constants/accountStatus.js";
import AppError from "../../common/utils/AppError.js";
import { toPage } from "../order/order.mapper.js";
import * as accountMapper from "./account.admin.mapper.js";
import * as accountRepository from "./auth.repository.js";

export const listAccounts = async ({ role, status, keyword, page, limit }) => {
    const { rows, total } = await accountRepository.findPage(
        { role, status, keyword },
        (page - 1) * limit,
        limit
    );
    return toPage(rows, total, page, limit, accountMapper.toAccountResponse);
};

const findOrFail = async (id) => {
    const account = await accountRepository.findDetailById(id);
    if (!account) {
        throw new AppError(404, "ACCOUNT_NOT_FOUND", "Không tìm thấy tài khoản");
    }
    return account;
};

// Khóa tài khoản. Quy tắc:
//  - Admin không được tự khóa chính mình (nếu không có thể khóa mất hết quyền quản trị).
//  - Chỉ khóa được tài khoản ACTIVE. Tài khoản chờ duyệt phải xử lý ở màn "Duyệt người bán".
// Từ lúc bị khóa, đăng nhập bị chặn (auth.service) và token cũ cũng hết tác dụng (middleware auth).
export const lockAccount = async (adminAccountId, targetId) => {
    if (adminAccountId === targetId) {
        throw new AppError(400, "CANNOT_LOCK_SELF", "Bạn không thể tự khóa tài khoản của mình");
    }

    const account = await findOrFail(targetId);
    if (account.status === ACCOUNT_STATUS.LOCKED) {
        throw new AppError(409, "ACCOUNT_ALREADY_LOCKED", "Tài khoản đã bị khóa từ trước");
    }
    if (account.status !== ACCOUNT_STATUS.ACTIVE) {
        throw new AppError(
            409,
            "ACCOUNT_NOT_ACTIVE",
            "Tài khoản đang chờ duyệt, hãy duyệt hoặc từ chối ở màn Duyệt người bán"
        );
    }

    // Cập nhật có điều kiện để không ghi đè nếu trạng thái vừa bị người khác đổi
    const changed = await accountRepository.updateStatusIf(
        targetId,
        [ACCOUNT_STATUS.ACTIVE],
        ACCOUNT_STATUS.LOCKED
    );
    if (changed === 0) {
        throw new AppError(409, "ACCOUNT_STATUS_CHANGED", "Trạng thái tài khoản vừa thay đổi, hãy tải lại");
    }
    return accountMapper.toAccountResponse(await findOrFail(targetId));
};

// Mở khóa: LOCKED -> ACTIVE
export const unlockAccount = async (targetId) => {
    const account = await findOrFail(targetId);
    if (account.status !== ACCOUNT_STATUS.LOCKED) {
        throw new AppError(409, "ACCOUNT_NOT_LOCKED", "Tài khoản này không bị khóa");
    }

    const changed = await accountRepository.updateStatusIf(
        targetId,
        [ACCOUNT_STATUS.LOCKED],
        ACCOUNT_STATUS.ACTIVE
    );
    if (changed === 0) {
        throw new AppError(409, "ACCOUNT_STATUS_CHANGED", "Trạng thái tài khoản vừa thay đổi, hãy tải lại");
    }
    return accountMapper.toAccountResponse(await findOrFail(targetId));
};
