import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test";

mock.module("../src/config/prisma.js", { defaultExport: {} });

const mockShops = [
  {
    id: 1,
    name: "Cơm Tấm Cô Ba",
    address: "25 Tạ Quang Bửu",
    phone: "0243000001",
    description: "Cơm tấm ngon",
    openingHours: "07:00 - 21:00",
    status: "OPEN",
    sellerId: 1,
    rejectReason: null,
  },
  {
    id: 2,
    name: "Quán Tạm Đóng",
    address: "10 Xuân Thủy",
    phone: "0243000002",
    description: "Đang nghỉ",
    openingHours: "08:00 - 20:00",
    status: "CLOSED",
    sellerId: 2,
    rejectReason: null,
  },
];

const mockDishes = [
  {
    id: 1,
    name: "Cơm tấm sườn",
    description: "Sườn nướng",
    price: "45000",
    image: "/database/anh/com-tam-suon.jpg",
    status: "AVAILABLE",
    categoryId: 1,
    shopId: 1,
    category: { id: 1, name: "Cơm" },
    shop: { id: 1, name: "Cơm Tấm Cô Ba", address: "25 Tạ Quang Bửu", openingHours: "07:00 - 21:00", status: "OPEN" },
  },
  {
    id: 2,
    name: "Nước chanh",
    description: "Chanh tươi",
    price: "15000",
    image: "/database/anh/nuoc-chanh.webp",
    status: "AVAILABLE",
    categoryId: 3,
    shopId: 1,
    category: { id: 3, name: "Đồ uống" },
    shop: { id: 1, name: "Cơm Tấm Cô Ba", address: "25 Tạ Quang Bửu", openingHours: "07:00 - 21:00", status: "OPEN" },
  },
  {
    id: 3,
    name: "Bún bò Huế",
    description: "Hết tạm thời",
    price: "55000",
    image: null,
    status: "UNAVAILABLE",
    categoryId: 2,
    shopId: 1,
    category: { id: 2, name: "Bún - Phở" },
    shop: { id: 1, name: "Cơm Tấm Cô Ba", address: "25 Tạ Quang Bửu", openingHours: "07:00 - 21:00", status: "OPEN" },
  },
  {
    id: 4,
    name: "Món quán đóng",
    description: "Closed shop dish",
    price: "30000",
    image: null,
    status: "AVAILABLE",
    categoryId: 1,
    shopId: 2,
    category: { id: 1, name: "Cơm" },
    shop: { id: 2, name: "Quán Tạm Đóng", address: "10 Xuân Thủy", openingHours: "08:00 - 20:00", status: "CLOSED" },
  },
];

const mockReviews = [
  {
    id: 1,
    rating: 5,
    comment: "Rất ngon",
    createdAt: new Date("2026-10-20T12:00:00Z"),
    orderId: 1,
    customer: { id: 1, fullName: "Nguyễn Văn An" },
    dish: { id: 1, name: "Cơm tấm sườn", image: "/database/anh/com-tam-suon.jpg" },
  },
];

let mockCartState = {
  id: 1,
  customerId: 1,
  items: [{ id: 10, dishId: 1, quantity: 1, dish: { id: 1, shopId: 1 } }],
};

mock.module("../src/modules/menu/restaurant.repository.js", {
  namedExports: {
    findPublicById: async (id) => mockShops.find((s) => s.id === Number(id)) || null,
    findDishesByShopId: async (shopId, filters = {}) =>
      mockDishes.filter((d) => {
        if (d.shopId !== Number(shopId)) return false;
        if (filters.categoryId && d.categoryId !== Number(filters.categoryId)) return false;
        if (filters.inStockOnly && d.status !== "AVAILABLE") return false;
        if (filters.keyword && !d.name.toLowerCase().includes(filters.keyword.toLowerCase())) return false;
        return true;
      }),
    findDishSalesByShopId: async () => [{ dishId: 1, _sum: { quantity: 12 } }],
    findDishReviewStatsByShopId: async () => [{ dishId: 1, _avg: { rating: 5 }, _count: { id: 1 } }],
    findCategoriesByShopId: async () => [
      { id: 1, name: "Cơm", description: "Các món cơm", _count: { dishes: 1 } },
      { id: 3, name: "Đồ uống", description: null, _count: { dishes: 1 } },
    ],
    findReviewsByShopId: async () => mockReviews,
    findCompletedOrdersForReview: async (shopId, customerId) =>
      shopId === 1 && customerId === 1
        ? [
            {
              id: 1,
              createdAt: new Date("2026-10-20T11:30:00Z"),
              items: [
                { dishId: 1, dish: { id: 1, name: "Cơm tấm sườn", image: null } },
                { dishId: 2, dish: { id: 2, name: "Nước chanh", image: null } },
              ],
              reviews: [{ dishId: 1 }],
            },
          ]
        : [],
    findOrderForReview: async (orderId, customerId, shopId) =>
      orderId === 1 && customerId === 1 && shopId === 1
        ? {
            id: 1,
            items: [{ dishId: 1 }, { dishId: 2 }],
            reviews: [{ dishId: 1 }],
          }
        : null,
    createReview: async ({ customerId, dishId, orderId, rating, comment }) => ({
      id: 2,
      rating,
      comment,
      createdAt: new Date("2026-10-21T10:00:00Z"),
      orderId,
      customer: { id: customerId, fullName: "Nguyễn Văn An" },
      dish: { id: dishId, name: "Nước chanh", image: null },
    }),
  },
});

mock.module("../src/modules/menu/dish.repository.js", {
  namedExports: {
    getDishById: async (id) => mockDishes.find((d) => d.id === Number(id)) || null,
    findAll: async () => mockDishes,
    searchPublic: async () => ({ rows: [], total: 0 }),
    findPublicById: async () => null,
    create: async () => ({}),
    update: async () => ({}),
    remove: async () => ({}),
  },
});

mock.module("../src/modules/account/shop.repository.js", {
  namedExports: {
    findById: async (id) => mockShops.find((s) => s.id === Number(id)) || null,
    findOpenById: async (id) => mockShops.find((s) => s.id === Number(id) && s.status === "OPEN") || null,
    searchOpen: async () => ({ rows: [], total: 0 }),
    create: async () => ({}),
    findLatestBySellerId: async () => null,
    update: async () => ({}),
    updateStatusIf: async () => 0,
  },
});

mock.module("../src/modules/menu/cart.repository.js", {
  namedExports: {
    getCartByUserId: async () => mockCartState,
    createCart: async (customerId) => ({ id: 1, customerId, items: [] }),
    addCartItem: async (data) => ({ id: 99, ...data }),
    updateCartItemQuantity: async (id, quantity) => ({ id, quantity }),
    removeCartItem: async () => ({}),
    clearCartItems: async () => {
      mockCartState.items = [];
    },
  },
});

const restaurantService = await import("../src/modules/menu/restaurant.service.js");
const cartService = await import("../src/modules/menu/cart.service.js");

test("getRestaurantDetail: trả về thông tin tổng hợp, ẩn trường nội bộ, hỗ trợ CLOSED, 404 khi không tồn tại", async () => {
  const open = await restaurantService.getRestaurantDetail(1);
  assert.equal(open.name, "Cơm Tấm Cô Ba");
  assert.equal(open.averageRating, 5);
  assert.equal(open.reviewCount, 1);
  assert.equal(open.totalDishes, 3);
  assert.equal(open.availableDishes, 2);
  assert.equal("sellerId" in open, false);
  assert.equal("rejectReason" in open, false);

  const closed = await restaurantService.getRestaurantDetail(2);
  assert.equal(closed.status, "CLOSED");

  await assert.rejects(
    () => restaurantService.getRestaurantDetail(999),
    (e) => e.status === 404 && e.errorCode === "SHOP_NOT_FOUND"
  );
});

test("getRestaurantDishes: lọc và sắp xếp giá chuẩn theo Number", async () => {
  const asc = await restaurantService.getRestaurantDishes(1, { inStockOnly: true, sort: "price_asc" });
  assert.deepEqual(asc.map((d) => d.id), [2, 1]);
  assert.equal(typeof asc[0].price, "number");

  const desc = await restaurantService.getRestaurantDishes(1, { sort: "price_desc" });
  assert.deepEqual(desc.map((d) => d.id), [3, 1, 2]);

  const popular = await restaurantService.getRestaurantDishes(1, { popularOnly: true });
  assert.equal(popular.length, 1);
  assert.equal(popular[0].id, 1);
});

test("reviews: kiểm tra điều kiện mua hàng và chặn đánh giá trùng / không hợp lệ", async () => {
  const data = await restaurantService.getRestaurantReviews(1, 1);
  assert.equal(data.eligibility.canReview, true);
  assert.equal(data.eligibility.eligibleItems.length, 1);
  assert.equal(data.eligibility.eligibleItems[0].dishId, 2);

  const created = await restaurantService.createRestaurantReview(1, 1, {
    orderId: 1,
    dishId: 2,
    rating: 5,
    comment: "Ngon",
  });
  assert.equal(created.rating, 5);

  await assert.rejects(
    () => restaurantService.createRestaurantReview(1, 1, { orderId: 1, dishId: 1, rating: 5 }),
    (e) => e.status === 409 && e.errorCode === "REVIEW_ALREADY_EXISTS"
  );

  await assert.rejects(
    () => restaurantService.createRestaurantReview(1, 99, { orderId: 1, dishId: 2, rating: 5 }),
    (e) => e.status === 403 && e.errorCode === "REVIEW_NOT_ELIGIBLE"
  );
});

test("cartService.addItemToCart: chặn món hết hàng, quán đóng cửa và khác nhà hàng", async () => {
  await assert.rejects(
    () => cartService.addItemToCart(1, 3, 1),
    (e) => e.status === 409 && e.errorCode === "DISH_OUT_OF_STOCK"
  );

  await assert.rejects(
    () => cartService.addItemToCart(1, 4, 1),
    (e) => e.status === 409 && e.errorCode === "SHOP_CLOSED"
  );

  // Giỏ đang có món thuộc shop 1 -> thêm món cùng shop 1 thành công
  const added = await cartService.addItemToCart(1, 2, 2);
  assert.equal(added.dishId, 2);

  // Giả lập thêm món từ shop khác (id 5 thuộc shop 99) -> lỗi 409 INVALID_SHOP
  mockDishes.push({
    id: 5,
    name: "Món quán khác",
    price: "25000",
    status: "AVAILABLE",
    categoryId: 1,
    shopId: 99,
  });
  mockShops.push({ id: 99, name: "Quán Khác", status: "OPEN" });

  await assert.rejects(
    () => cartService.addItemToCart(1, 5, 1),
    (e) => e.status === 409 && e.errorCode === "INVALID_SHOP"
  );
});
