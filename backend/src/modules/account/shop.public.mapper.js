// Cửa hàng hiển thị công khai: không lộ sellerId, lý do từ chối, giấy phép kinh doanh...
export const toPublicShop = (shop) => ({
    id: shop.id,
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    description: shop.description,
    openingHours: shop.openingHours,
    avatar: shop.avatar ?? null,
    cover: shop.coverImage ?? null,
    coverImage: shop.coverImage ?? null,
    logoImage: shop.avatar ?? null,
    cuisineType: shop.cuisineType ?? null,
    status: shop.status
});
