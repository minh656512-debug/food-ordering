// Kiểm thử API công khai của món ăn và cửa hàng (BE2) bằng repository giả, không cần MySQL.
import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test";

// Chặn việc nạp Prisma thật (chưa cần chạy prisma generate)
mock.module("../src/config/prisma.js", { defaultExport: {} });

let lastDishArgs;
mock.module("../src/modules/menu/dish.repository.js", {
    namedExports: {
        searchPublic: async (filters, skip, take) => {
            lastDishArgs = { filters, skip, take };
            return {
                rows: [{ id: 1, name: "Cơm tấm", description: null, price: "45000", image: null, status: "AVAILABLE",
                    category: { id: 1, name: "Cơm" }, shop: { id: 2, name: "Quán A", address: "x", openingHours: null } }],
                total: 25
            };
        },
        findPublicById: async (id) => (id === 1 ? { id: 1, name: "Cơm tấm", price: "45000", status: "AVAILABLE", category: null, shop: null } : null),
        getDishById: async () => null,
        findAll: async () => [], create: async () => ({}), update: async () => ({}), remove: async () => ({})
    }
});
mock.module("../src/modules/account/shop.repository.js", {
    namedExports: {
        searchOpen: async () => ({
            rows: [{ id: 2, name: "Quán A", address: "a", phone: "p", description: null, openingHours: null, status: "OPEN", sellerId: 9, rejectReason: "x" }],
            total: 1
        }),
        findOpenById: async (id) => (id === 2 ? { id: 2, name: "Quán A", address: "a", phone: "p", status: "OPEN", sellerId: 9 } : null),
        create: async () => ({}), findById: async () => null, findLatestBySellerId: async () => null
    }
});
mock.module("../src/modules/menu/category.repository.js", {
    namedExports: {
        findAll: async () => [
            { id: 1, name: "Cơm", description: null, parentId: null },
            { id: 101, name: "Cơm tấm", description: null, parentId: 1 },
            { id: 201, name: "Cơm tấm sườn", description: null, parentId: 101 }
        ]
    }
});

const dishService = await import("../src/modules/menu/dish.service.js");
const shopService = await import("../src/modules/account/shop.service.js");
const categoryService = await import("../src/modules/menu/category.service.js");
const { searchDishQuerySchema, searchShopQuerySchema } = await import("../src/modules/menu/dish.schema.js");

test("danh mục cây: dựng cây 3 cấp và thu thập đệ quy danh mục con", () => {
    const flat = [
        { id: 1, name: "Cơm", description: null, parentId: null },
        { id: 101, name: "Cơm tấm", description: null, parentId: 1 },
        { id: 102, name: "Cơm gà", description: null, parentId: 1 },
        { id: 201, name: "Cơm tấm sườn", description: null, parentId: 101 },
        { id: 2, name: "Đồ uống", description: null, parentId: null }
    ];
    const tree = categoryService.buildCategoryTree(flat);
    assert.equal(tree.length, 2);
    assert.equal(tree[0].level, 1);
    assert.equal(tree[0].children.length, 2);
    assert.equal(tree[0].children[0].level, 2);
    assert.equal(tree[0].children[0].children[0].id, 201);
    assert.equal(tree[0].children[0].children[0].level, 3);

    // Chọn danh mục cha 1 -> gồm 1, 101, 102, 201
    assert.deepEqual(categoryService.collectDescendantIds(flat, [1]).sort((a, b) => a - b), [1, 101, 102, 201]);
    // Chọn riêng con 201 -> chỉ 201
    assert.deepEqual(categoryService.collectDescendantIds(flat, [201]), [201]);
});

test("query món ăn: mặc định page=1, limit=10, bỏ qua giá trị rỗng", () => {
    const q = searchDishQuerySchema.parse({ keyword: "", categoryId: "", storeId: "", minPrice: "", maxPrice: "", status: "" });
    assert.equal(q.page, 1);
    assert.equal(q.limit, 10);
    assert.equal(q.keyword, undefined);
    assert.equal(q.categoryId, undefined);
    assert.equal(q.storeId, undefined);
    assert.equal(q.minPrice, undefined);
    assert.equal(q.maxPrice, undefined);
    assert.equal(q.status, undefined);
});

test("query món ăn: ép kiểu số và từ chối giá trị sai", () => {
    const q = searchDishQuerySchema.parse({
        categoryId: "3",
        storeId: "2",
        minPrice: "30000",
        maxPrice: "100000",
        status: "unavailable",
        page: "2",
        limit: "5"
    });
    assert.deepEqual([q.categoryId, q.storeId, q.minPrice, q.maxPrice, q.status, q.page, q.limit], [3, 2, 30000, 100000, "UNAVAILABLE", 2, 5]);
    assert.equal(searchDishQuerySchema.safeParse({ page: "0" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ limit: "999" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ categoryId: "abc" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ minPrice: "-1000" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ minPrice: "80000", maxPrice: "30000" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ status: "INVALID" }).success, false);
    assert.equal(searchShopQuerySchema.safeParse({ page: "-1" }).success, false);
});

test("tìm món: tính skip theo trang, giá trả về là số, có phân trang và nhận đủ 4 bộ lọc", async () => {
    const res = await dishService.searchDishes({
        keyword: "cơm",
        categoryId: 1,
        storeId: 2,
        minPrice: 30000,
        maxPrice: 100000,
        status: "UNAVAILABLE",
        page: 3,
        limit: 10
    });
    assert.equal(lastDishArgs.skip, 20);
    assert.equal(lastDishArgs.take, 10);
    assert.equal(lastDishArgs.filters.keyword, "cơm");
    assert.deepEqual(lastDishArgs.filters.categoryIds.sort((a, b) => a - b), [1, 101, 201]);
    assert.equal(lastDishArgs.filters.shopId, 2);
    assert.equal(lastDishArgs.filters.minPrice, 30000);
    assert.equal(lastDishArgs.filters.maxPrice, 100000);
    assert.equal(lastDishArgs.filters.status, "UNAVAILABLE");
    assert.equal(res.items[0].price, 45000);
    assert.deepEqual(res.pagination, { page: 3, limit: 10, total: 25, totalPages: 3 });
});

test("query món ăn: hỗ trợ categoryIds dạng chuỗi và sort", () => {
    const q = searchDishQuerySchema.parse({ categoryIds: "1, 102, 201, 102", sort: "PRICE_ASC" });
    assert.deepEqual(q.categoryIds, [1, 102, 201]);
    assert.equal(q.sort, "price_asc");
    assert.equal(searchDishQuerySchema.safeParse({ categoryIds: "1,abc" }).success, false);
    assert.equal(searchDishQuerySchema.safeParse({ sort: "random" }).success, false);
});

test("chi tiết món: không có thì 404 DISH_NOT_FOUND", async () => {
    assert.equal((await dishService.getDishDetail(1)).id, 1);
    await assert.rejects(() => dishService.getDishDetail(99), (e) => e.status === 404 && e.errorCode === "DISH_NOT_FOUND");
});

test("cửa hàng công khai: không lộ sellerId / lý do từ chối; không thấy thì 404", async () => {
    const list = await shopService.searchShops({ page: 1, limit: 10 });
    assert.equal(list.items[0].name, "Quán A");
    assert.equal("sellerId" in list.items[0], false);
    assert.equal("rejectReason" in list.items[0], false);
    assert.equal((await shopService.getShopDetail(2)).id, 2);
    await assert.rejects(() => shopService.getShopDetail(99), (e) => e.status === 404 && e.errorCode === "SHOP_NOT_FOUND");
});
