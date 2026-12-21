// Kiểm thử các luồng kết nối DB mới (upload/media, admin sellers/accounts, avatar, categories, seller dishes, follow, cart ownership).
import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test-secret";

mock.module("../src/config/prisma.js", {
    defaultExport: {
        $transaction: async (fn) => fn({})
    }
});

let updatedAvatarArgs = null;
const mockAccount = {
    id: 2,
    username: "kh_an",
    role: "CUSTOMER",
    status: "ACTIVE",
    avatar: null,
    createdAt: new Date("2026-10-01T00:00:00.000Z")
};

mock.module("../src/modules/account/auth.repository.js", {
    namedExports: {
        findById: async (id) => (Number(id) === 2 ? mockAccount : null),
        findByUsername: async () => null,
        create: async () => mockAccount,
        updatePassword: async () => mockAccount,
        updateStatusIf: async () => 1,
        updateAvatar: async (id, avatar) => {
            updatedAvatarArgs = { id, avatar };
            return { ...mockAccount, avatar };
        }
    }
});

let lastSellerAppArgs = null;
mock.module("../src/modules/account/seller.repository.js", {
    namedExports: {
        findByAccountId: async (accountId) =>
            Number(accountId) === 5 ? { id: 1, accountId: 5, fullName: "Phạm Quốc Hùng" } : null,
        findById: async (id) => ({ id, accountId: 5, fullName: "Phạm Quốc Hùng", account: { status: "ACTIVE", username: "nb_hung" } }),
        findPendingPage: async () => ({ rows: [], total: 0 }),
        findAllApplicationsPage: async (filters, skip, take) => {
            lastSellerAppArgs = { filters, skip, take };
            return {
                rows: [
                    {
                        id: 1,
                        accountId: 5,
                        fullName: "Phạm Quốc Hùng",
                        email: "hung@shop.vn",
                        phone: "0901112223",
                        account: { id: 5, username: "nb_hung", status: "ACTIVE", avatar: "/uploads/media/a.jpg" },
                        shops: [
                            {
                                id: 1,
                                name: "Cơm Tấm Cô Ba",
                                address: "123 Cầu Giấy",
                                phone: "0901112223",
                                description: "Ngon",
                                openingHours: "07:00 - 21:00",
                                status: "OPEN",
                                avatar: "/uploads/media/shop-a.jpg",
                                coverImage: "/uploads/media/shop-c.jpg",
                                cuisineType: "Cơm & Món mặn",
                                licenseImage: "/uploads/media/lic.jpg",
                                rejectReason: null,
                                createdAt: new Date("2026-10-01T00:00:00.000Z")
                            }
                        ]
                    },
                    {
                        id: 3,
                        accountId: 7,
                        fullName: "Lê Minh",
                        email: "minh@shop.vn",
                        phone: "0909998887",
                        account: { id: 7, username: "nb_minh", status: "PENDING_APPROVAL", avatar: null },
                        shops: []
                    }
                ],
                total: 2
            };
        }
    }
});

mock.module("../src/modules/account/shop.repository.js", {
    namedExports: {
        findLatestBySellerId: async (sellerId) =>
            Number(sellerId) === 1 ? { id: 1, sellerId: 1, status: "CLOSED", name: "Cơm Tấm Cô Ba" } : null,
        findById: async (id) => (Number(id) === 1 ? { id: 1, status: "OPEN" } : { id: Number(id), status: "CLOSED" }),
        findOpenById: async () => null,
        searchOpen: async () => ({ rows: [], total: 0 }),
        create: async () => ({}),
        updateStatusIf: async () => 1
    }
});

let lastCategoryFindAllOpts = null;
let categoryRows = [
    { id: 1, name: "Cơm", description: "Các món cơm", icon: "utensils", status: "VISIBLE", parentId: null, _count: { dishes: 4 } },
    { id: 2, name: "Ẩn thử", description: "Đang ẩn", icon: "tag", status: "HIDDEN", parentId: null, _count: { dishes: 0 } }
];
mock.module("../src/modules/menu/category.repository.js", {
    namedExports: {
        findAll: async (opts = {}) => {
            lastCategoryFindAllOpts = opts;
            return opts.includeHidden ? categoryRows : categoryRows.filter((c) => c.status === "VISIBLE");
        },
        create: async (data) => ({ id: 99, ...data, _count: { dishes: 0 } }),
        update: async (id, data) => ({ id, name: "Updated", ...data, _count: { dishes: 0 } }),
        countDishes: async (id) => (Number(id) === 1 ? 4 : 0),
        remove: async (id) => ({ id })
    }
});

const sellerDishes = [
    { id: 1, shopId: 1, name: "Cơm sườn", price: "45000", status: "AVAILABLE", image: null, categoryId: 1, category: { id: 1, name: "Cơm" }, shop: { id: 1, name: "Cơm Tấm Cô Ba" } },
    { id: 21, shopId: 1, name: "Bún riêu", price: "40000", status: "UNAVAILABLE", image: "/uploads/media/bun.jpg", categoryId: 1, category: { id: 1, name: "Cơm" }, shop: { id: 1, name: "Cơm Tấm Cô Ba" } }
];
const foreignDish = { id: 50, shopId: 2, name: "Phở bò", price: "50000", status: "AVAILABLE", image: null, categoryId: 1 };

mock.module("../src/modules/menu/dish.repository.js", {
    namedExports: {
        findByShopIdForSeller: async (shopId) => sellerDishes.filter((d) => d.shopId === shopId),
        findByIdWithRelations: async (id) => sellerDishes.find((d) => d.id === id) || null,
        getDishById: async (id) =>
            sellerDishes.find((d) => d.id === Number(id)) || (Number(id) === 50 ? foreignDish : null),
        create: async (data) => ({ id: 99, ...data }),
        update: async (id, data) => ({ id, shopId: 1, ...data }),
        remove: async (id) => {
            if (Number(id) === 1) {
                const err = new Error("FK constraint");
                err.code = "P2003";
                throw err;
            }
            return { id };
        },
        searchPublic: async () => ({ rows: [], total: 0 }),
        findPublicById: async () => null,
        findAll: async () => []
    }
});

const followState = new Set();
mock.module("../src/modules/menu/restaurant.repository.js", {
    namedExports: {
        findPublicById: async (id) =>
            Number(id) === 1
                ? {
                      id: 1,
                      name: "Cơm Tấm Cô Ba",
                      address: "123 Cầu Giấy",
                      phone: "0901112223",
                      description: "Ngon",
                      openingHours: "07:00 - 21:00",
                      cuisineType: "Cơm",
                      avatar: "/uploads/media/a.jpg",
                      coverImage: "/uploads/media/c.jpg",
                      status: "OPEN"
                  }
                : null,
        findDishesByShopId: async () => [],
        findReviewsByShopId: async () => [],
        countFollowers: async () => followState.size,
        findFollow: async (customerId, shopId) =>
            followState.has(`${customerId}:${shopId}`) ? { customerId, shopId } : null,
        createFollow: async (customerId, shopId) => {
            followState.add(`${customerId}:${shopId}`);
            return { customerId, shopId };
        },
        deleteFollow: async (customerId, shopId) => {
            followState.delete(`${customerId}:${shopId}`);
            return { customerId, shopId };
        },
        findFollowedShops: async (customerId) =>
            [...followState]
                .filter((k) => k.startsWith(`${customerId}:`))
                .map((k) => ({
                    shopId: Number(k.split(":")[1]),
                    createdAt: new Date("2026-10-01T00:00:00.000Z"),
                    shop: {
                        id: Number(k.split(":")[1]),
                        name: "Cơm Tấm Cô Ba",
                        address: "123 Cầu Giấy",
                        phone: "0901112223",
                        description: "Ngon",
                        openingHours: "07:00 - 21:00",
                        avatar: "/uploads/media/a.jpg",
                        coverImage: "/uploads/media/c.jpg",
                        cuisineType: "Cơm",
                        status: "OPEN"
                    }
                }))
    }
});

mock.module("../src/modules/menu/cart.repository.js", {
    namedExports: {
        getCartByUserId: async () => ({ id: 1, customerId: 1, items: [] }),
        findCartItemById: async (id) =>
            Number(id) === 10
                ? { id: 10, cartId: 1, cart: { id: 1, customerId: 1 } }
                : null,
        updateCartItemQuantity: async (id, qty) => ({ id, quantity: qty }),
        removeCartItem: async (id) => ({ id }),
        addCartItem: async () => ({}),
        createCart: async () => ({ id: 1, items: [] }),
        clearCartItems: async () => ({})
    }
});

const { toAccountResponse } = await import("../src/modules/account/account.admin.mapper.js");
const { toPublicShop } = await import("../src/modules/account/shop.public.mapper.js");
const sellerAdminService = await import("../src/modules/account/seller.admin.service.js");
const authService = await import("../src/modules/account/auth.service.js");
const categoryService = await import("../src/modules/menu/category.service.js");
const dishService = await import("../src/modules/menu/dish.service.js");
const restaurantService = await import("../src/modules/menu/restaurant.service.js");
const cartService = await import("../src/modules/menu/cart.service.js");

test("account.admin.mapper trả về avatar, address, loyaltyPoints, shopName và null-safe", () => {
    const cust = toAccountResponse({
        id: 2,
        username: "kh_an",
        role: "CUSTOMER",
        status: "ACTIVE",
        avatar: "/uploads/media/u2.jpg",
        customer: { fullName: "Nguyễn Văn An", email: "an@x.vn", phone: "0901", address: "HN", loyaltyPoints: 120 },
        seller: null,
        createdAt: new Date("2026-10-01T00:00:00.000Z")
    });
    assert.equal(cust.avatar, "/uploads/media/u2.jpg");
    assert.equal(cust.address, "HN");
    assert.equal(cust.loyaltyPoints, 120);
    assert.equal(cust.shopName, null);

    const admin = toAccountResponse({
        id: 1,
        username: "admin",
        role: "ADMIN",
        status: "ACTIVE",
        customer: null,
        seller: null,
        createdAt: new Date("2026-10-01T00:00:00.000Z")
    });
    assert.equal(admin.avatar, null);
    assert.equal(admin.loyaltyPoints, null);
    assert.equal(admin.shopName, null);
});

test("shop.public.mapper trả về media nhưng KHÔNG lộ sellerId, rejectReason, licenseImage", () => {
    const pub = toPublicShop({
        id: 1,
        name: "Quán A",
        address: "HN",
        phone: "0901",
        description: "desc",
        openingHours: "07:00 - 21:00",
        avatar: "/uploads/media/a.jpg",
        coverImage: "/uploads/media/c.jpg",
        cuisineType: "Cơm",
        licenseImage: "/uploads/media/secret-license.jpg",
        sellerId: 99,
        rejectReason: "secret reason",
        status: "OPEN"
    });
    assert.equal(pub.avatar, "/uploads/media/a.jpg");
    assert.equal(pub.coverImage, "/uploads/media/c.jpg");
    assert.equal(pub.logoImage, "/uploads/media/a.jpg");
    assert.equal(pub.cover, "/uploads/media/c.jpg");
    assert.equal(pub.cuisineType, "Cơm");
    assert.equal("sellerId" in pub, false);
    assert.equal("rejectReason" in pub, false);
    assert.equal("licenseImage" in pub, false);
});

test("seller.admin.service.listAllSellers hỗ trợ phân trang, lọc status và null-safe shop", async () => {
    const res = await sellerAdminService.listAllSellers({ status: "OPEN", page: 1, limit: 10 });
    assert.deepEqual(lastSellerAppArgs, { filters: { status: "OPEN" }, skip: 0, take: 10 });
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].accountId, 5);
    assert.equal(res.items[0].avatar, "/uploads/media/a.jpg");
    assert.equal(res.items[0].shop.coverImage, "/uploads/media/shop-c.jpg");
    assert.equal(res.items[1].shop, null);
});

test("auth.service.updateAvatar cập nhật và gỡ avatar", async () => {
    await authService.updateAvatar(2, "/uploads/media/new.jpg");
    assert.deepEqual(updatedAvatarArgs, { id: 2, avatar: "/uploads/media/new.jpg" });
    await authService.updateAvatar(2, null);
    assert.deepEqual(updatedAvatarArgs, { id: 2, avatar: null });
});

test("category.service xử lý icon, status, includeHidden, dishCount và 409 CATEGORY_IN_USE", async () => {
    const publicList = await categoryService.getAllCategories({ flat: true });
    assert.equal(lastCategoryFindAllOpts.includeHidden, false);
    assert.equal(publicList.length, 1);
    assert.equal(publicList[0].dishCount, 4);

    const adminList = await categoryService.getAllCategories({ flat: true, includeHidden: true });
    assert.equal(lastCategoryFindAllOpts.includeHidden, true);
    assert.equal(adminList.length, 2);
    assert.equal(adminList[1].status, "HIDDEN");

    const created = await categoryService.createCategory({ name: "Tráng miệng", icon: "cake", status: "HIDDEN" });
    assert.equal(created.icon, "cake");
    assert.equal(created.status, "HIDDEN");

    await assert.rejects(() => categoryService.deleteCategory(1), (err) => err.status === 409 && err.errorCode === "CATEGORY_IN_USE");
});

test("dish.service trả đủ món AVAILABLE+UNAVAILABLE khi shop CLOSED, kiểm tra quyền sở hữu và P2003", async () => {
    const list = await dishService.getSellerDishes(5);
    assert.equal(list.length, 2);
    assert.equal(list.some((d) => d.status === "UNAVAILABLE" && d.id === 21), true);

    await assert.rejects(
        () => dishService.updateSellerDish(5, 50, { name: "Hack" }),
        (err) => err.status === 403 && err.errorCode === "FORBIDDEN"
    );
    await assert.rejects(
        () => dishService.deleteSellerDish(5, 1),
        (err) => err.status === 409 && err.errorCode === "DISH_IN_USE"
    );
});

test("restaurant.service toggleFollow, getFollowedRestaurants và getRestaurantDetail đồng bộ", async () => {
    const before = await restaurantService.getRestaurantDetail(1, 77);
    assert.equal(before.isFollowed, false);
    assert.equal(before.followerCount, 0);

    const t1 = await restaurantService.toggleFollowRestaurant(1, 77);
    assert.equal(t1.isFollowed, true);
    assert.equal(t1.followerCount, 1);

    const followed = await restaurantService.getFollowedRestaurants(77);
    assert.equal(followed.length, 1);
    assert.equal(followed[0].shopId, 1);

    const after = await restaurantService.getRestaurantDetail(1, 77);
    assert.equal(after.isFollowed, true);
    assert.equal(after.followerCount, 1);

    const t2 = await restaurantService.toggleFollowRestaurant(1, 77);
    assert.equal(t2.isFollowed, false);
    assert.equal(t2.followerCount, 0);
});

test("cart.service chặn khách khác sửa/xóa món trong giỏ", async () => {
    await assert.rejects(
        () => cartService.updateItemQuantity(10, 3, 999),
        (err) => err.status === 403 && err.errorCode === "FORBIDDEN"
    );
    await assert.rejects(
        () => cartService.removeItem(10, 999),
        (err) => err.status === 403 && err.errorCode === "FORBIDDEN"
    );
    const ok = await cartService.updateItemQuantity(10, 3, 1);
    assert.equal(ok.quantity, 3);
});
