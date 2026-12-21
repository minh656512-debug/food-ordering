import { toShopResponse } from "./shop.mapper.js";

// Một dòng trong danh sách hồ sơ người bán (chờ duyệt / đã duyệt / từ chối).
export const toPendingSeller = (seller) => ({
    sellerId: seller.id,
    accountId: seller.accountId ?? seller.account?.id ?? null,
    username: seller.account.username,
    fullName: seller.fullName,
    email: seller.email,
    phone: seller.phone,
    accountStatus: seller.account.status,
    avatar: seller.account?.avatar ?? null,
    shop: seller.shops?.[0] ? toShopResponse(seller.shops[0]) : null
});

export const toSellerApplication = toPendingSeller;

// Kết quả sau khi duyệt / từ chối
export const toApprovalResult = (seller, accountStatus, shop) => ({
    sellerId: seller.id,
    username: seller.account.username,
    accountStatus,
    shop: toShopResponse(shop)
});
