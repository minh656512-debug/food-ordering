import { toShopResponse } from "./shop.mapper.js";

// Một dòng trong danh sách chờ duyệt: thông tin người bán + cửa hàng đang xin duyệt.
export const toPendingSeller = (seller) => ({
    sellerId: seller.id,
    username: seller.account.username,
    fullName: seller.fullName,
    email: seller.email,
    phone: seller.phone,
    accountStatus: seller.account.status,
    shop: toShopResponse(seller.shops[0])
});

// Kết quả sau khi duyệt / từ chối
export const toApprovalResult = (seller, accountStatus, shop) => ({
    sellerId: seller.id,
    username: seller.account.username,
    accountStatus,
    shop: toShopResponse(shop)
});
