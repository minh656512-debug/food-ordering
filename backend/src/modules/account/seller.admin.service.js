import { ACCOUNT_STATUS } from "../../common/constants/accountStatus.js";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import AppError from "../../common/utils/AppError.js";
import prisma from "../../config/prisma.js";
import { toPage } from "../order/order.mapper.js";
import * as accountRepository from "./auth.repository.js";
import * as adminMapper from "./seller.admin.mapper.js";
import * as sellerRepository from "./seller.repository.js";
import * as shopRepository from "./shop.repository.js";

export const listPendingSellers = async ({ page, limit }) => {
    const { rows, total } = await sellerRepository.findPendingPage((page - 1) * limit, limit);
    return toPage(rows, total, page, limit, adminMapper.toPendingSeller);
};

export const listAllSellers = async ({ status, page, limit }) => {
    const { rows, total } = await sellerRepository.findAllApplicationsPage(
        { status },
        (page - 1) * limit,
        limit
    );
    return toPage(rows, total, page, limit, adminMapper.toSellerApplication);
};

// Lấy người bán + cửa hàng mới nhất và bảo đảm cửa hàng đang chờ duyệt.
// Chạy trong transaction (`tx`) để việc kiểm tra và việc cập nhật dùng cùng một dữ liệu.
const loadPendingOrFail = async (sellerId, tx) => {
    const seller = await sellerRepository.findById(sellerId, tx);
    if (!seller) {
        throw new AppError(404, "SELLER_NOT_FOUND", "Không tìm thấy người bán");
    }

    const shop = await shopRepository.findLatestBySellerId(sellerId, tx);
    if (!shop) {
        throw new AppError(409, "SHOP_NOT_SUBMITTED", "Người bán chưa đăng ký cửa hàng");
    }
    if (shop.status !== SHOP_STATUS.PENDING_APPROVAL) {
        throw new AppError(409, "SHOP_NOT_PENDING", "Cửa hàng không ở trạng thái chờ duyệt");
    }
    // Tài khoản đang bị khóa thì không được duyệt (tránh duyệt xong lại "mở khóa ngầm")
    if (seller.account.status === ACCOUNT_STATUS.LOCKED) {
        throw new AppError(409, "ACCOUNT_LOCKED", "Tài khoản người bán đang bị khóa");
    }
    return { seller, shop };
};

const conflict = () =>
    new AppError(409, "SHOP_NOT_PENDING", "Yêu cầu đã được xử lý bởi người khác, hãy tải lại danh sách");

// Duyệt: cửa hàng PENDING_APPROVAL -> OPEN, tài khoản PENDING_APPROVAL -> ACTIVE (một transaction).
export const approveSeller = (sellerId) =>
    prisma.$transaction(async (tx) => {
        const { seller, shop } = await loadPendingOrFail(sellerId, tx);

        // Cập nhật có điều kiện: nếu hai admin bấm cùng lúc, chỉ một người thành công
        const changed = await shopRepository.updateStatusIf(
            shop.id,
            [SHOP_STATUS.PENDING_APPROVAL],
            { status: SHOP_STATUS.OPEN, rejectReason: null },
            tx
        );
        if (changed === 0) throw conflict();

        await accountRepository.updateStatusIf(
            seller.accountId,
            [ACCOUNT_STATUS.PENDING_APPROVAL],
            ACCOUNT_STATUS.ACTIVE,
            tx
        );

        const updatedShop = await shopRepository.findById(shop.id, tx);
        return adminMapper.toApprovalResult(seller, ACCOUNT_STATUS.ACTIVE, updatedShop);
    });

// Từ chối: cửa hàng -> REJECTED kèm lý do. Tài khoản giữ nguyên PENDING_APPROVAL
// để người bán còn đăng nhập, xem lý do và đăng ký lại cửa hàng (shop.service.registerShop cho phép).
export const rejectSeller = (sellerId, reason) =>
    prisma.$transaction(async (tx) => {
        const { seller, shop } = await loadPendingOrFail(sellerId, tx);

        const changed = await shopRepository.updateStatusIf(
            shop.id,
            [SHOP_STATUS.PENDING_APPROVAL],
            { status: SHOP_STATUS.REJECTED, rejectReason: reason },
            tx
        );
        if (changed === 0) throw conflict();

        const updatedShop = await shopRepository.findById(shop.id, tx);
        return adminMapper.toApprovalResult(seller, seller.account.status, updatedShop);
    });
