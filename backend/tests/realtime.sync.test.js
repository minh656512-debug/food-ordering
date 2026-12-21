import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";
import express from "express";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test-secret-realtime";

const { signToken } = await import("../src/common/utils/jwt.js");
const {
    closeAllClients,
    getClientCount,
    publishRealtimeEvent,
    shouldDeliver
} = await import("../src/common/realtime/realtimeHub.js");
const { realtimeBroadcastMiddleware, resolveMutationBroadcast } = await import(
    "../src/common/realtime/realtimeMiddleware.js"
);
const { default: app } = await import("../src/app.js");

let server;
let baseUrl;
let port;

const openSseStream = (streamPort, headers = {}) =>
    new Promise((resolve, reject) => {
        const events = [];
        let buffer = "";

        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: streamPort,
                path: "/api/v1/realtime/stream",
                method: "GET",
                headers: {
                    Accept: "text/event-stream",
                    ...headers
                }
            },
            (res) => {
                if (res.statusCode !== 200) {
                    reject(new Error(`Expected 200, got ${res.statusCode}`));
                    return;
                }

                const parseBuffer = () => {
                    const parts = buffer.split(/\r?\n\r?\n/);
                    buffer = parts.pop() || "";
                    for (const block of parts) {
                        const lines = block.split(/\r?\n/);
                        let event = "message";
                        const dataLines = [];
                        for (const line of lines) {
                            if (!line || line.startsWith(":")) continue;
                            const idx = line.indexOf(":");
                            const field = idx === -1 ? line : line.slice(0, idx);
                            let val = idx === -1 ? "" : line.slice(idx + 1);
                            if (val.startsWith(" ")) val = val.slice(1);
                            if (field === "event") event = val;
                            else if (field === "data") dataLines.push(val);
                        }
                        if (dataLines.length > 0) {
                            events.push({ event, data: JSON.parse(dataLines.join("\n")) });
                        }
                    }
                };

                res.setEncoding("utf8");
                res.on("data", (chunk) => {
                    buffer += chunk;
                    parseBuffer();
                });

                const waitForEvent = (predicate, timeoutMs = 2000) =>
                    new Promise((resWait, rejWait) => {
                        const start = Date.now();
                        const timer = setInterval(() => {
                            const found = events.find(predicate);
                            if (found) {
                                clearInterval(timer);
                                resWait(found);
                                return;
                            }
                            if (Date.now() - start > timeoutMs) {
                                clearInterval(timer);
                                rejWait(new Error("Timed out waiting for SSE event"));
                            }
                        }, 15);
                    });

                const close = () => {
                    req.destroy();
                };

                waitForEvent((e) => e.event === "connected")
                    .then(() => resolve({ events, waitForEvent, close }))
                    .catch(reject);
            }
        );

        req.on("error", reject);
        req.end();
    });

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

before(
    () =>
        new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        })
);

after(
    () =>
        new Promise((resolve) => {
            closeAllClients();
            server.close(() => resolve());
        })
);

test("resolveMutationBroadcast ánh xạ đúng các mutation domain và bỏ qua request chỉ đọc / login", () => {
    assert.equal(resolveMutationBroadcast({ method: "GET", originalUrl: "/api/v1/dishes" }), null);
    assert.equal(
        resolveMutationBroadcast({ method: "POST", originalUrl: "/api/v1/auth/login" }),
        null
    );
    assert.equal(
        resolveMutationBroadcast({ method: "POST", originalUrl: "/api/v1/auth/logout" }),
        null
    );
    assert.equal(
        resolveMutationBroadcast({ method: "POST", originalUrl: "/api/v1/promotions/validate" }),
        null
    );

    const orderCreate = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/orders",
        user: { accountId: 5 }
    });
    assert.equal(orderCreate.action, "order.created");
    assert.ok(orderCreate.topics.includes("orders"));
    assert.ok(orderCreate.topics.includes("statistics"));
    assert.equal(orderCreate.scope, "roles");
    assert.deepEqual(orderCreate.targetRoles, ["ADMIN", "SELLER", "CUSTOMER"]);

    const orderPatch = resolveMutationBroadcast({
        method: "PATCH",
        originalUrl: "/api/v1/seller/orders/12/confirm"
    });
    assert.equal(orderPatch.action, "order.updated");

    const refundCreate = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/orders/12/refunds"
    });
    assert.equal(refundCreate.action, "refund.updated");

    const sepayWebhook = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/payment/sepay/webhook"
    });
    assert.equal(sepayWebhook.action, "payment.updated");

    const sepayRoot = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/",
        body: { transferType: "in", accountNumber: "0966517360" }
    });
    assert.equal(sepayRoot.action, "payment.updated");

    const vnpayReturn = resolveMutationBroadcast({
        method: "GET",
        originalUrl: "/api/v1/payments/vnpay-return?vnp_ResponseCode=00"
    });
    assert.equal(vnpayReturn.action, "payment.updated");

    const dishCreate = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/dishes"
    });
    assert.equal(dishCreate.action, "dish.updated");
    assert.equal(dishCreate.scope, "public");

    const categoryUpdate = resolveMutationBroadcast({
        method: "PUT",
        originalUrl: "/api/v1/categories/3"
    });
    assert.equal(categoryUpdate.action, "category.updated");

    const sellerApprove = resolveMutationBroadcast({
        method: "PATCH",
        originalUrl: "/api/v1/admin/sellers/2/approve"
    });
    assert.equal(sellerApprove.action, "seller.updated");

    const shopUpdate = resolveMutationBroadcast({
        method: "PUT",
        originalUrl: "/api/v1/seller/shop"
    });
    assert.equal(shopUpdate.action, "shop.updated");

    const reviewCreate = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/restaurants/1/reviews"
    });
    assert.equal(reviewCreate.action, "review.updated");

    const promoCreate = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/admin/promotions"
    });
    assert.equal(promoCreate.action, "promotion.updated");

    const accLock = resolveMutationBroadcast({
        method: "PATCH",
        originalUrl: "/api/v1/admin/accounts/9/lock"
    });
    assert.equal(accLock.action, "account.updated");
    assert.deepEqual(accLock.targetAccountIds, [9]);

    const register = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/auth/register"
    });
    assert.equal(register.action, "account.registered");

    const cartAdd = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/cart/items",
        user: { accountId: 7 }
    });
    assert.equal(cartAdd.action, "cart.updated");
    assert.equal(cartAdd.scope, "account");
    assert.deepEqual(cartAdd.targetAccountIds, [7]);

    const favToggle = resolveMutationBroadcast({
        method: "POST",
        originalUrl: "/api/v1/favorites/dishes/1/toggle",
        user: { accountId: 7 }
    });
    assert.equal(favToggle.action, "favorites.updated");
    assert.equal(favToggle.scope, "account");
});

test("shouldDeliver phân quyền chính xác theo scope public / roles / account", () => {
    const admin = { accountId: 1, role: "ADMIN" };
    const seller = { accountId: 2, role: "SELLER" };
    const customer = { accountId: 3, role: "CUSTOMER" };
    const anon = { accountId: null, role: null };

    const pubEvent = { scope: "public" };
    assert.equal(shouldDeliver(admin, pubEvent), true);
    assert.equal(shouldDeliver(anon, pubEvent), true);

    const roleEvent = { scope: "roles", targetRoles: ["ADMIN", "SELLER"] };
    assert.equal(shouldDeliver(admin, roleEvent), true);
    assert.equal(shouldDeliver(seller, roleEvent), true);
    assert.equal(shouldDeliver(customer, roleEvent), false);
    assert.equal(shouldDeliver(anon, roleEvent), false);

    const accEvent = { scope: "account", targetAccountIds: [3] };
    assert.equal(shouldDeliver(customer, accEvent), true);
    assert.equal(shouldDeliver(seller, accEvent), false);
    assert.equal(shouldDeliver(anon, accEvent), false);
});

test("SSE stream giao tiếp realtime đúng RBAC và giải phóng kết nối khi ngắt", async () => {
    const adminToken = signToken({ accountId: 10, role: "ADMIN" });
    const sellerToken = signToken({ accountId: 20, role: "SELLER" });

    const adminClient = await openSseStream(port, {
        Authorization: `Bearer ${adminToken}`,
        "X-Realtime-Client-Id": "tab-admin"
    });
    const sellerClient = await openSseStream(port, {
        Authorization: `Bearer ${sellerToken}`,
        "X-Realtime-Client-Id": "tab-seller"
    });
    const anonClient = await openSseStream(port);

    try {
        const statusRes = await fetch(`${baseUrl}/api/v1/realtime/status`);
        const statusJson = await statusRes.json();
        assert.equal(statusJson.data.connectedClients, 3);

        // Sự kiện đơn hàng chỉ gửi cho role liên quan (ADMIN, SELLER, CUSTOMER), không gửi ẩn danh
        publishRealtimeEvent({
            topics: ["orders", "statistics"],
            action: "order.created",
            scope: "roles",
            targetRoles: ["ADMIN", "SELLER", "CUSTOMER"],
            actorClientId: "tab-customer"
        });

        const adminOrderEvent = await adminClient.waitForEvent(
            (e) => e.event === "update" && e.data.action === "order.created"
        );
        const sellerOrderEvent = await sellerClient.waitForEvent(
            (e) => e.event === "update" && e.data.action === "order.created"
        );
        assert.deepEqual(adminOrderEvent.data.topics, ["orders", "statistics"]);
        assert.equal(sellerOrderEvent.data.actorClientId, "tab-customer");

        // Sự kiện public gửi tới cả khách ẩn danh
        publishRealtimeEvent({
            topics: ["dishes"],
            action: "dish.updated",
            scope: "public"
        });

        await Promise.all([
            adminClient.waitForEvent((e) => e.event === "update" && e.data.action === "dish.updated"),
            sellerClient.waitForEvent((e) => e.event === "update" && e.data.action === "dish.updated"),
            anonClient.waitForEvent((e) => e.event === "update" && e.data.action === "dish.updated")
        ]);

        assert.equal(
            anonClient.events.some((e) => e.data?.action === "order.created"),
            false
        );

        // Test tích hợp realtimeBroadcastMiddleware với route mutation thật
        const mutApp = express();
        mutApp.use(express.json());
        mutApp.use(realtimeBroadcastMiddleware);
        mutApp.post("/api/v1/orders", (req, res) => {
            req.user = { accountId: 99, role: "CUSTOMER" };
            res.status(201).json({ success: true });
        });
        const mutServer = await new Promise((resolve) => {
            const s = mutApp.listen(0, "127.0.0.1", () => resolve(s));
        });
        try {
            const mutPort = mutServer.address().port;
            await fetch(`http://127.0.0.1:${mutPort}/api/v1/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-Realtime-Client-Id": "tab-buyer"
                },
                body: JSON.stringify({})
            });
            const mwEvent = await adminClient.waitForEvent(
                (e) => e.event === "update" && e.data.actorClientId === "tab-buyer"
            );
            assert.equal(mwEvent.data.action, "order.created");
        } finally {
            await new Promise((resolve) => mutServer.close(() => resolve()));
        }
    } finally {
        adminClient.close();
        sellerClient.close();
        anonClient.close();
        await delay(100);
    }

    assert.equal(getClientCount(), 0);
});
