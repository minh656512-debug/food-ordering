import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test";

let state;

const resetState = () => {
    state = {
        orderCreated: false,
        paymentCreated: false,
        orders: [
            {
                id: 1,
                customerId: 10,
                shopId: 1,
                status: "COMPLETED",
                shop: { id: 1, name: "Cơm Tấm Cô Ba", status: "OPEN", seller: { account: { status: "ACTIVE" } } },
                items: [
                    { id: 1, dishId: 1, quantity: 2, price: "40000" },
                    { id: 2, dishId: 2, quantity: 1, price: "15000" }
                ]
            },
            {
                id: 2,
                customerId: 10,
                shopId: 1,
                status: "COMPLETED",
                shop: { id: 1, name: "Cơm Tấm Cô Ba", status: "OPEN", seller: { account: { status: "ACTIVE" } } },
                items: [
                    { id: 3, dishId: 1, quantity: 2, price: "45000" }, // còn bán
                    { id: 4, dishId: 3, quantity: 1, price: "50000" }, // hết hàng
                    { id: 5, dishId: 999, quantity: 1, price: "30000" } // không còn tồn tại
                ]
            },
            {
                id: 3,
                customerId: 10,
                shopId: 2,
                status: "COMPLETED",
                shop: { id: 2, name: "Quán Đóng Cửa", status: "CLOSED", seller: { account: { status: "ACTIVE" } } },
                items: [{ id: 6, dishId: 11, quantity: 1, price: "55000" }]
            },
            {
                id: 4,
                customerId: 10,
                shopId: 1,
                status: "CANCELLED",
                shop: { id: 1, name: "Cơm Tấm Cô Ba", status: "OPEN", seller: { account: { status: "ACTIVE" } } },
                items: [{ id: 7, dishId: 1, quantity: 1, price: "45000" }]
            },
            {
                id: 5,
                customerId: 99,
                shopId: 1,
                status: "COMPLETED",
                shop: { id: 1, name: "Cơm Tấm Cô Ba", status: "OPEN", seller: { account: { status: "ACTIVE" } } },
                items: [{ id: 8, dishId: 1, quantity: 1, price: "45000" }]
            },
            {
                id: 6,
                customerId: 10,
                shopId: 1,
                status: "COMPLETED",
                shop: { id: 1, name: "Cơm Tấm Cô Ba", status: "OPEN", seller: { account: { status: "ACTIVE" } } },
                items: [{ id: 9, dishId: 4, quantity: 5, price: "25000" }] // stock chỉ còn 3
            }
        ],
        dishes: [
            { id: 1, name: "Cơm tấm sườn", price: "45000", status: "AVAILABLE", shopId: 1 }, // tăng giá 40k -> 45k
            { id: 2, name: "Nước chanh", price: "15000", status: "AVAILABLE", shopId: 1 },
            { id: 3, name: "Bún riêu", price: "50000", status: "UNAVAILABLE", shopId: 1 },
            { id: 4, name: "Chè khúc bạch", price: "25000", status: "AVAILABLE", shopId: 1, stock: 3 },
            { id: 11, name: "Phở bò", price: "55000", status: "AVAILABLE", shopId: 2 }
        ],
        carts: new Map()
    };
};

resetState();

mock.module("../src/config/prisma.js", {
    defaultExport: {
        $transaction: async (fn) => fn({ __tx: true })
    }
});

mock.module("../src/modules/order/order.repository.js", {
    namedExports: {
        findOrderForReorder: async (id) => state.orders.find((o) => o.id === Number(id)) || null,
        findCartWithItems: async (customerId) => {
            const cart = state.carts.get(Number(customerId));
            if (!cart) return null;
            return {
                ...cart,
                items: cart.items.map((it) => ({
                    ...it,
                    dish: state.dishes.find((d) => d.id === it.dishId) || null
                }))
            };
        },
        createCart: async (customerId) => {
            const cart = { id: 100 + Number(customerId), customerId: Number(customerId), subtotal: 0, items: [] };
            state.carts.set(Number(customerId), cart);
            return cart;
        },
        findDishesByIds: async (ids) => state.dishes.filter((d) => ids.includes(d.id)),
        upsertCartItem: async (cartId, dishId, quantity) => {
            for (const cart of state.carts.values()) {
                if (cart.id === Number(cartId)) {
                    const existing = cart.items.find((it) => it.dishId === Number(dishId));
                    if (existing) existing.quantity += Number(quantity);
                    else cart.items.push({ id: cart.items.length + 1, dishId: Number(dishId), quantity: Number(quantity) });
                    return existing || cart.items[cart.items.length - 1];
                }
            }
        },
        updateCartSubtotal: async (cartId, subtotal) => {
            for (const cart of state.carts.values()) {
                if (cart.id === Number(cartId)) cart.subtotal = Number(subtotal);
            }
        },
        create: async () => {
            state.orderCreated = true;
            return {};
        }
    }
});

mock.module("../src/modules/order/payment.repository.js", {
    namedExports: {
        createPayment: async () => {
            state.paymentCreated = true;
            return {};
        }
    }
});

const orderService = await import("../src/modules/order/order.service.js");

test("1. Mua lại đơn đầy đủ món còn bán: dùng giá hiện tại DB, cảnh báo đổi giá, không tự tạo đơn/thanh toán", async () => {
    resetState();
    const res = await orderService.reorderOrder(10, 1);
    assert.equal(res.addedItems.length, 2);
    assert.equal(res.addedItems[0].price, 45000);
    assert.equal(res.priceChangedItems.length, 1);
    assert.deepEqual(res.priceChangedItems[0], {
        dishId: 1,
        dishName: "Cơm tấm sườn",
        oldPrice: 40000,
        currentPrice: 45000
    });
    assert.equal(res.cart.totalQuantity, 3);
    assert.equal(res.cart.subtotal, 45000 * 2 + 15000);
    assert.equal(state.orderCreated, false);
    assert.equal(state.paymentCreated, false);
});

test("2. Mua lại đơn có món hết hàng & món không tồn tại: vẫn thêm món hợp lệ và báo rõ món bỏ qua", async () => {
    resetState();
    const res = await orderService.reorderOrder(10, 2);
    assert.equal(res.addedItems.length, 1);
    assert.equal(res.addedItems[0].dishId, 1);
    assert.equal(res.skippedItems.length, 2);
    assert.equal(res.skippedItems[0].reason, "OUT_OF_STOCK");
    assert.equal(res.skippedItems[1].reason, "NOT_FOUND");
    assert.ok(res.warnings.includes("Một số món đã hết hàng"));
    assert.ok(res.warnings.includes("Một số món ăn không còn tồn tại"));
});

test("3. Cửa hàng ngừng hoạt động -> 409 SHOP_CLOSED", async () => {
    resetState();
    await assert.rejects(
        () => orderService.reorderOrder(10, 3),
        (err) => err.status === 409 && err.errorCode === "SHOP_CLOSED"
    );
});

test("4. Giỏ hàng đã có sản phẩm: cùng quán thì cộng dồn không mất món cũ; khác quán thì chặn 409 và giữ nguyên giỏ", async () => {
    resetState();
    // Cùng quán: giỏ đang có 1 Cơm tấm sườn (dish 1) -> mua lại đơn 1 (+2 dish 1, +1 dish 2) -> thành 3 dish 1 + 1 dish 2
    state.carts.set(10, { id: 110, customerId: 10, subtotal: 45000, items: [{ id: 1, dishId: 1, quantity: 1 }] });
    const merged = await orderService.reorderOrder(10, 1);
    assert.equal(merged.cart.totalQuantity, 4);
    assert.equal(state.carts.get(10).items.find((i) => i.dishId === 1).quantity, 3);
    assert.equal(state.carts.get(10).items.find((i) => i.dishId === 2).quantity, 1);

    // Khác quán: giỏ đang có món shop 2 -> mua lại đơn 1 (shop 1) -> 409 INVALID_SHOP, giỏ giữ nguyên
    state.carts.set(10, { id: 110, customerId: 10, subtotal: 55000, items: [{ id: 1, dishId: 11, quantity: 1 }] });
    await assert.rejects(
        () => orderService.reorderOrder(10, 1),
        (err) => err.status === 409 && err.errorCode === "INVALID_SHOP"
    );
    assert.equal(state.carts.get(10).items.length, 1);
    assert.equal(state.carts.get(10).items[0].dishId, 11);
});

test("5. Phân quyền & trạng thái: không mua lại đơn của khách khác (404) hoặc đơn đã hủy (409)", async () => {
    resetState();
    await assert.rejects(
        () => orderService.reorderOrder(10, 5),
        (err) => err.status === 404 && err.errorCode === "ORDER_NOT_FOUND"
    );
    await assert.rejects(
        () => orderService.reorderOrder(10, 4),
        (err) => err.status === 409 && err.errorCode === "ORDER_NOT_REORDERABLE"
    );
});

test("6. Giới hạn tồn kho: không thêm vượt quá stock hiện tại và báo điều chỉnh", async () => {
    resetState();
    const res = await orderService.reorderOrder(10, 6);
    assert.equal(res.addedItems[0].quantity, 3);
    assert.equal(res.adjustedItems[0].requestedQty, 5);
    assert.equal(res.adjustedItems[0].addedQty, 3);
});
