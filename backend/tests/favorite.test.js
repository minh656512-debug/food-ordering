import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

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
  },
  {
    id: 2,
    name: "Phở Gia Truyền",
    address: "102 Xuân Thủy",
    phone: "0243000002",
    description: "Phở bò tái",
    openingHours: "06:00 - 22:00",
    status: "OPEN",
  },
];

const mockDishes = Array.from({ length: 12 }, (_, idx) => {
  const id = idx + 1;
  const shopId = id <= 6 ? 1 : 2;
  const shop = mockShops.find((s) => s.id === shopId);
  return {
    id,
    name: `Món số ${id}`,
    description: `Mô tả món ${id}`,
    price: String(20000 + id * 5000),
    image: null,
    status: "AVAILABLE",
    categoryId: (id % 3) + 1,
    shopId,
    category: { id: (id % 3) + 1, name: `Danh mục ${(id % 3) + 1}` },
    shop,
  };
});

let favoriteRows = [];
let nextFavId = 1;
let tick = 1000;

const matchesPublicFilters = (dish, filters = {}) => {
  if (dish.status !== "AVAILABLE") return false;
  if (dish.shop?.status !== "OPEN") return false;
  if (filters.categoryId && dish.categoryId !== Number(filters.categoryId)) return false;
  if (filters.shopId && dish.shopId !== Number(filters.shopId)) return false;
  if (filters.keyword && !dish.name.toLowerCase().includes(String(filters.keyword).toLowerCase())) {
    return false;
  }
  return true;
};

mock.module("../src/modules/menu/favorite.repository.js", {
  namedExports: {
    findEntriesByCustomerId: async (customerId) =>
      favoriteRows
        .filter((r) => r.customerId === Number(customerId))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
        .map((r) => ({ dishId: r.dishId, createdAt: r.createdAt })),
    findDetailedByCustomerId: async (customerId) =>
      favoriteRows
        .filter((r) => r.customerId === Number(customerId))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
        .map((r) => ({
          ...r,
          dish: mockDishes.find((d) => d.id === r.dishId) || null,
        })),
    findOne: async (customerId, dishId) =>
      favoriteRows.find(
        (r) => r.customerId === Number(customerId) && r.dishId === Number(dishId)
      ) || null,
    upsertFavorite: async (customerId, dishId) => {
      tick += 100;
      const createdAt = new Date(Date.UTC(2026, 11, 10, 10, 0, 0, tick));
      const existing = favoriteRows.find(
        (r) => r.customerId === Number(customerId) && r.dishId === Number(dishId)
      );
      if (existing) {
        existing.createdAt = createdAt;
        return existing;
      }
      const created = {
        id: nextFavId++,
        customerId: Number(customerId),
        dishId: Number(dishId),
        createdAt,
      };
      favoriteRows.push(created);
      return created;
    },
    removeFavorite: async (customerId, dishId) => {
      favoriteRows = favoriteRows.filter(
        (r) => !(r.customerId === Number(customerId) && r.dishId === Number(dishId))
      );
    },
  },
});

mock.module("../src/modules/menu/dish.repository.js", {
  namedExports: {
    getDishById: async (id) => mockDishes.find((d) => d.id === Number(id)) || null,
    findPublicById: async (id) =>
      mockDishes.find((d) => d.id === Number(id) && d.shop?.status === "OPEN") || null,
    searchPublic: async (filters, skip, take) => {
      const matched = mockDishes.filter((d) => matchesPublicFilters(d, filters));
      return { rows: matched.slice(skip, skip + take), total: matched.length };
    },
    findPublicByIds: async (filters, ids = []) => {
      const set = new Set(ids.map(Number));
      return mockDishes.filter((d) => set.has(d.id) && matchesPublicFilters(d, filters));
    },
    countPublicExcludingIds: async (filters, excludeIds = []) => {
      const set = new Set(excludeIds.map(Number));
      return mockDishes.filter((d) => !set.has(d.id) && matchesPublicFilters(d, filters)).length;
    },
    searchPublicExcludingIds: async (filters, excludeIds = [], skip = 0, take = 10) => {
      const set = new Set(excludeIds.map(Number));
      const matched = mockDishes.filter((d) => !set.has(d.id) && matchesPublicFilters(d, filters));
      return matched.slice(skip, skip + take);
    },
    findAll: async () => mockDishes,
    create: async () => ({}),
    update: async () => ({}),
    remove: async () => ({}),
  },
});

mock.module("../src/modules/menu/restaurant.repository.js", {
  namedExports: {
    findPublicById: async (id) => mockShops.find((s) => s.id === Number(id)) || null,
    findDishesByShopId: async (shopId, filters = {}) =>
      mockDishes.filter((d) => {
        if (d.shopId !== Number(shopId)) return false;
        if (filters.categoryId && d.categoryId !== Number(filters.categoryId)) return false;
        if (filters.inStockOnly && d.status !== "AVAILABLE") return false;
        if (filters.keyword && !d.name.toLowerCase().includes(filters.keyword.toLowerCase())) {
          return false;
        }
        return true;
      }),
    findDishSalesByShopId: async () => [{ dishId: 1, _sum: { quantity: 30 } }],
    findDishReviewStatsByShopId: async () => [],
    findCategoriesByShopId: async () => [],
    findReviewsByShopId: async () => [],
    findCompletedOrdersForReview: async () => [],
    findOrderForReview: async () => null,
    createReview: async () => ({}),
  },
});

const favoriteService = await import("../src/modules/menu/favorite.service.js");
const dishService = await import("../src/modules/menu/dish.service.js");
const restaurantService = await import("../src/modules/menu/restaurant.service.js");

beforeEach(() => {
  favoriteRows = [];
  nextFavId = 1;
  tick = 1000;
});

test("sortDishesByFavoriteOrder đưa món mới thả tim nhất lên đầu và giữ nguyên thứ tự phần còn lại", () => {
  const input = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  assert.deepEqual(
    favoriteService.sortDishesByFavoriteOrder(input, []).map((d) => d.id),
    [1, 2, 3, 4, 5]
  );
  assert.deepEqual(
    favoriteService.sortDishesByFavoriteOrder(input, [4, 2]).map((d) => d.id),
    [4, 2, 1, 3, 5]
  );
});

test("thả tim, bỏ tim, nhảy lên đầu danh sách mới nhất và báo 404 khi món không tồn tại", async () => {
  await assert.rejects(
    () => favoriteService.addFavoriteDish(1, 9999),
    (e) => e.status === 404 && e.errorCode === "DISH_NOT_FOUND"
  );

  const first = await favoriteService.toggleFavoriteDish(1, 5);
  assert.equal(first.isFavorite, true);
  assert.deepEqual(first.dishIds, [5]);

  const second = await favoriteService.toggleFavoriteDish(1, 9);
  assert.equal(second.isFavorite, true);
  assert.deepEqual(second.dishIds, [9, 5]);

  // Bỏ tim món 5 rồi thả tim lại -> món 5 nhảy lên đầu trước món 9
  await favoriteService.toggleFavoriteDish(1, 5);
  const reAdded = await favoriteService.toggleFavoriteDish(1, 5);
  assert.deepEqual(reAdded.dishIds, [5, 9]);

  const removed = await favoriteService.removeFavoriteDish(1, 5);
  assert.equal(removed.isFavorite, false);
  assert.deepEqual(removed.dishIds, [9]);
});

test("cô lập hoàn toàn danh sách yêu thích giữa các tài khoản khách hàng", async () => {
  await favoriteService.addFavoriteDish(1, 10);
  await favoriteService.addFavoriteDish(1, 12);
  await favoriteService.addFavoriteDish(2, 3);

  const cust1 = await favoriteService.getCustomerFavorites(1);
  const cust2 = await favoriteService.getCustomerFavorites(2);
  const cust3 = await favoriteService.getCustomerFavorites(3);

  assert.deepEqual(cust1.dishIds, [12, 10]);
  assert.deepEqual(cust2.dishIds, [3]);
  assert.deepEqual(cust3.dishIds, []);
});

test("dishService.searchDishes: món ở trang 2 khi được khách hàng thả tim sẽ nhảy lên đầu trang 1 riêng cho khách đó", async () => {
  await favoriteService.addFavoriteDish(1, 10);
  await favoriteService.addFavoriteDish(1, 12);
  await favoriteService.addFavoriteDish(2, 9);

  // Khách vãng lai giữ nguyên phân trang mặc định
  const guestP1 = await dishService.searchDishes({ page: 1, limit: 8 }, null);
  assert.deepEqual(
    guestP1.items.map((d) => d.id),
    [1, 2, 3, 4, 5, 6, 7, 8]
  );

  // Khách 1 thấy 12, 10 ở đầu trang 1 và không trùng ở trang 2
  const c1P1 = await dishService.searchDishes({ page: 1, limit: 8 }, 1);
  const c1P2 = await dishService.searchDishes({ page: 2, limit: 8 }, 1);
  assert.deepEqual(
    c1P1.items.map((d) => d.id),
    [12, 10, 1, 2, 3, 4, 5, 6]
  );
  assert.equal(c1P1.items[0].isFavorite, true);
  assert.equal(c1P1.items[1].isFavorite, true);
  assert.equal(c1P1.items[2].isFavorite, false);
  assert.deepEqual(
    c1P2.items.map((d) => d.id),
    [7, 8, 9, 11]
  );
  assert.deepEqual(c1P1.pagination, { page: 1, limit: 8, total: 12, totalPages: 2 });

  // Khách 2 chỉ thấy món 9 lên đầu trang 1
  const c2P1 = await dishService.searchDishes({ page: 1, limit: 8 }, 2);
  assert.deepEqual(
    c2P1.items.map((d) => d.id),
    [9, 1, 2, 3, 4, 5, 6, 7]
  );
});

test("restaurantService.getRestaurantDishes: ưu tiên món yêu thích lên đầu theo từng khách hàng ngay cả khi sắp xếp theo giá", async () => {
  await favoriteService.addFavoriteDish(1, 5);
  await favoriteService.addFavoriteDish(1, 3);
  await favoriteService.addFavoriteDish(2, 6);

  const guestDishes = await restaurantService.getRestaurantDishes(1, { sort: "price_asc" }, null);
  assert.deepEqual(
    guestDishes.map((d) => d.id),
    [1, 2, 3, 4, 5, 6]
  );

  const cust1Dishes = await restaurantService.getRestaurantDishes(1, { sort: "price_asc" }, 1);
  assert.deepEqual(
    cust1Dishes.map((d) => d.id),
    [3, 5, 1, 2, 4, 6]
  );
  assert.equal(cust1Dishes[0].isFavorite, true);
  assert.equal(cust1Dishes[1].isFavorite, true);
  assert.equal(cust1Dishes[2].isFavorite, false);

  const cust2Dishes = await restaurantService.getRestaurantDishes(1, { sort: "popular" }, 2);
  assert.equal(cust2Dishes[0].id, 6);
  assert.equal(cust2Dishes[0].isFavorite, true);
});
