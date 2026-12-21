import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import AppError from "../../common/utils/AppError.js";
import * as sellerRepository from "./seller.repository.js";
import * as shopMapper from "./shop.mapper.js";
import { toPublicShop } from "./shop.public.mapper.js";
import { toPage } from "../order/order.mapper.js";
import * as shopRepository from "./shop.repository.js";

const normalizeShopPayload = (data = {}) => {
    const { cover, coverImage, avatar, cuisineType, licenseImage, ...rest } = data;
    const normalized = { ...rest };
    if (avatar !== undefined) normalized.avatar = avatar || null;
    if (coverImage !== undefined || cover !== undefined) {
        normalized.coverImage = (coverImage !== undefined ? coverImage : cover) || null;
    }
    if (cuisineType !== undefined) normalized.cuisineType = cuisineType || null;
    if (licenseImage !== undefined) normalized.licenseImage = licenseImage || null;
    return normalized;
};

// Người bán gửi đăng ký cửa hàng. Cửa hàng mới luôn ở trạng thái chờ duyệt,
// nên chưa đăng món được cho tới khi quản trị viên duyệt.
export const registerShop = async (accountId, data) => {
    const seller = await sellerRepository.findByAccountId(accountId);
    if (!seller) {
        throw new AppError(404, "SELLER_NOT_FOUND", "Không tìm thấy hồ sơ người bán");
    }

    // Mỗi người bán một cửa hàng; chỉ được đăng ký lại khi lần trước bị từ chối
    const current = await shopRepository.findLatestBySellerId(seller.id);
    if (current && current.status !== SHOP_STATUS.REJECTED) {
        throw new AppError(409, "SHOP_ALREADY_EXISTS", "Bạn đã đăng ký cửa hàng rồi");
    }

    const shop = await shopRepository.create({
        ...normalizeShopPayload(data),
        sellerId: seller.id,
        status: SHOP_STATUS.PENDING_APPROVAL
    });
    return shopMapper.toShopResponse(shop);
};


export const searchShops = async ({ keyword, page, limit }) => {
    const { rows, total } = await shopRepository.searchOpen({ keyword }, (page - 1) * limit, limit);
    return toPage(rows, total, page, limit, toPublicShop);
};

export const getShopDetail = async (id) => {
    const shop = await shopRepository.findOpenById(id);
    if (!shop) {
        throw new AppError(404, "SHOP_NOT_FOUND", "Không tìm thấy cửa hàng");
    }
    return toPublicShop(shop);
};

// ---------------------------------------------------------------------
// Người bán quản lý cửa hàng của chính mình (ShopInfoPage)
// Không nhận shopId từ client: cửa hàng luôn lấy từ tài khoản đang đăng nhập,
// nên người bán không thể sửa cửa hàng của người khác.
// ---------------------------------------------------------------------

const findMyShopOrFail = async (accountId) => {
    const seller = await sellerRepository.findByAccountId(accountId);
    if (!seller) {
        throw new AppError(404, "SELLER_NOT_FOUND", "Không tìm thấy hồ sơ người bán");
    }
    const shop = await shopRepository.findLatestBySellerId(seller.id);
    if (!shop) {
        throw new AppError(404, "SHOP_NOT_FOUND", "Bạn chưa đăng ký cửa hàng");
    }
    return shop;
};

// Cửa hàng chờ duyệt hoặc bị từ chối thì chưa được sửa thông tin / mở cửa
const assertApproved = (shop) => {
    if (shop.status === SHOP_STATUS.PENDING_APPROVAL || shop.status === SHOP_STATUS.REJECTED) {
        throw new AppError(403, "SHOP_NOT_APPROVED", "Cửa hàng của bạn chưa được duyệt");
    }
};

// Xem cửa hàng của tôi ở mọi trạng thái (để hiện cả trạng thái chờ duyệt, lý do từ chối)
export const getMyShop = async (accountId) =>
    shopMapper.toShopResponse(await findMyShopOrFail(accountId));

export const updateMyShop = async (accountId, data) => {
    const shop = await findMyShopOrFail(accountId);
    assertApproved(shop);
    const updated = await shopRepository.update(shop.id, normalizeShopPayload(data));
    return shopMapper.toShopResponse(updated);
};

// Mở / đóng cửa. Cửa hàng CLOSED: khách không thấy ở danh sách công khai và không đặt được món
// (shop.repository.searchOpen, dish.repository và order.service đều chỉ nhận cửa hàng OPEN).
export const changeMyShopStatus = async (accountId, status) => {
    const shop = await findMyShopOrFail(accountId);
    assertApproved(shop);
    if (shop.status === status) return shopMapper.toShopResponse(shop); // đã đúng trạng thái, không cần ghi
    const updated = await shopRepository.update(shop.id, { status });
    return shopMapper.toShopResponse(updated);
};
