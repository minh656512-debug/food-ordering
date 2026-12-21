import { publishRealtimeEvent } from "./realtimeHub.js";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const normalizeApiPath = (req) => {
    const raw = String(req?.originalUrl || req?.url || "").split("?")[0];
    const withoutV1 = raw.replace(/^\/api\/v1(?=\/|$)/i, "/api");
    const trimmed = withoutV1.replace(/\/+$/, "");
    return (trimmed || "/").toLowerCase();
};

const extractNumericId = (pathname, pattern) => {
    const match = pathname.match(pattern);
    if (!match) return null;
    const id = Number(match[1]);
    return Number.isInteger(id) && id > 0 ? id : null;
};

const isSepayRootWebhook = (req, pathname) => {
    if (pathname !== "/" || req.method !== "POST") return false;
    const body = req.body;
    return Boolean(
        body &&
            (body.transferType || body.gateway || body.accountNumber || body.code)
    );
};

/**
 * Xác định thông tin broadcast realtime tương ứng với request vừa xử lý thành công.
 * Trả về null nếu request chỉ đọc hoặc không làm thay đổi dữ liệu miền.
 */
export const resolveMutationBroadcast = (req) => {
    const method = String(req?.method || "").toUpperCase();
    const pathname = normalizeApiPath(req);
    const actorAccountId = req?.user?.accountId ?? null;

    // GET chỉ phát sự kiện ở các callback thanh toán VNPay/MoMo có thể cập nhật trạng thái
    if (method === "GET") {
        if (
            pathname === "/api/payments/vnpay-return" ||
            pathname === "/api/payments/momo-return"
        ) {
            return {
                topics: ["payments", "orders", "statistics"],
                action: "payment.updated",
                label: "Trạng thái thanh toán vừa được cập nhật",
                scope: "roles",
                targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
            };
        }
        return null;
    }

    if (!MUTATING_METHODS.has(method)) return null;

    // Bỏ qua các endpoint không đổi dữ liệu nghiệp vụ hoặc chỉ tải file tạm
    if (
        pathname === "/api/auth/login" ||
        pathname === "/api/auth/logout" ||
        pathname === "/api/promotions/validate" ||
        pathname === "/api/reviews/upload" ||
        pathname === "/api/refunds/upload" ||
        pathname.startsWith("/api/uploads") ||
        pathname.startsWith("/api/realtime")
    ) {
        return null;
    }

    // 1. Hoàn tiền (Refunds)
    if (pathname.includes("/refunds") || pathname.includes("/refund")) {
        return {
            topics: ["refunds", "orders", "payments", "statistics"],
            action: "refund.updated",
            label: "Yêu cầu hoàn tiền vừa có cập nhật",
            scope: "roles",
            targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
        };
    }

    // 2. Đơn hàng (Orders)
    if (
        pathname.startsWith("/api/orders") ||
        pathname.startsWith("/api/seller/orders") ||
        pathname.startsWith("/api/admin/orders")
    ) {
        if (method === "POST") {
            return {
                topics: ["orders", "statistics", "cart", "promotions"],
                action: "order.created",
                label: "Có đơn hàng mới vừa được đặt",
                scope: "roles",
                targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
            };
        }
        return {
            topics: ["orders", "statistics", "payments"],
            action: "order.updated",
            label: "Trạng thái đơn hàng vừa được cập nhật",
            scope: "roles",
            targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
        };
    }

    // 3. Thanh toán & Webhook SePay
    if (
        pathname.startsWith("/api/payments") ||
        pathname.startsWith("/api/payment") ||
        pathname.startsWith("/payment/sepay") ||
        pathname.startsWith("/payments/sepay") ||
        pathname.startsWith("/sepay") ||
        isSepayRootWebhook(req, pathname)
    ) {
        return {
            topics: ["payments", "orders", "statistics"],
            action: "payment.updated",
            label: "Trạng thái thanh toán vừa được cập nhật",
            scope: "roles",
            targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
        };
    }

    // 4. Thực đơn / Món ăn
    if (pathname.startsWith("/api/dishes") || pathname.startsWith("/api/seller/dishes")) {
        return {
            topics: ["dishes", "restaurants"],
            action: "dish.updated",
            label: "Thực đơn món ăn vừa được cập nhật",
            scope: "public"
        };
    }

    // 5. Danh mục
    if (pathname.startsWith("/api/categories")) {
        return {
            topics: ["categories", "dishes"],
            action: "category.updated",
            label: "Danh mục món ăn vừa được cập nhật",
            scope: "public"
        };
    }

    // 6. Admin duyệt/từ chối người bán & cửa hàng
    if (pathname.startsWith("/api/admin/sellers")) {
        return {
            topics: ["sellers", "shops", "restaurants", "accounts", "statistics"],
            action: "seller.updated",
            label: "Trạng thái duyệt cửa hàng vừa được cập nhật",
            scope: "public"
        };
    }

    // 7. Đánh giá (Reviews) - đặt trước /restaurants để không bị nuốt
    if (
        pathname.startsWith("/api/reviews") ||
        pathname.startsWith("/api/seller/reviews") ||
        pathname.startsWith("/api/admin/reviews") ||
        /^\/api\/restaurants\/\d+\/reviews(\/|$)/.test(pathname)
    ) {
        return {
            topics: ["reviews", "restaurants", "dishes"],
            action: "review.updated",
            label: "Đánh giá mới vừa được cập nhật",
            scope: "public"
        };
    }

    // 7b. Theo dõi nhà hàng
    if (/^\/api\/restaurants\/\d+\/follow(\/|$)/.test(pathname)) {
        return {
            topics: ["restaurants", "shops"],
            action: "restaurant.follow.updated",
            label: "",
            scope: "account",
            targetAccountIds: actorAccountId !== null ? [actorAccountId] : []
        };
    }

    // 8. Cửa hàng (Seller / Shop)
    if (pathname.startsWith("/api/seller/shop") || pathname.startsWith("/api/shops")) {
        return {
            topics: ["shops", "restaurants", "sellers", "statistics"],
            action: "shop.updated",
            label: "Thông tin cửa hàng vừa được cập nhật",
            scope: "public"
        };
    }

    // 9. Khách lưu voucher cá nhân
    if (/^\/api\/users\/(me|\d+)\/vouchers(\/|$)/.test(pathname)) {
        if (actorAccountId !== null) {
            return {
                topics: ["vouchers", "promotions"],
                action: "voucher.saved",
                label: "",
                scope: "account",
                targetAccountIds: [actorAccountId]
            };
        }
        return {
            topics: ["vouchers", "promotions"],
            action: "voucher.saved",
            label: "",
            scope: "roles",
            targetRoles: ["ADMIN", "SELLER", "CUSTOMER"]
        };
    }

    // 10. Khuyến mãi & Voucher
    if (
        pathname.startsWith("/api/promotions") ||
        pathname.startsWith("/api/vouchers") ||
        pathname.startsWith("/api/admin/promotions") ||
        pathname.startsWith("/api/seller/promotions")
    ) {
        return {
            topics: ["promotions", "vouchers"],
            action: "promotion.updated",
            label: "Khuyến mãi vừa được cập nhật",
            scope: "public"
        };
    }

    // 11. Admin khóa / mở khóa tài khoản
    if (pathname.startsWith("/api/admin/accounts")) {
        const targetId = extractNumericId(pathname, /^\/api\/admin\/accounts\/(\d+)/);
        return {
            topics: ["accounts", "sellers", "statistics"],
            action: "account.updated",
            label: "Trạng thái tài khoản vừa được cập nhật",
            scope: "roles",
            targetRoles: ["ADMIN"],
            targetAccountIds: targetId ? [targetId] : []
        };
    }

    // 12. Đăng ký tài khoản mới
    if (pathname === "/api/auth/register") {
        return {
            topics: ["accounts", "sellers", "statistics"],
            action: "account.registered",
            label: "Có tài khoản mới vừa đăng ký",
            scope: "roles",
            targetRoles: ["ADMIN"]
        };
    }

    // 13. Cập nhật hồ sơ cá nhân
    if (
        pathname.startsWith("/api/customers/me") ||
        pathname.startsWith("/api/sellers/me") ||
        pathname.startsWith("/api/accounts/me")
    ) {
        return {
            topics: ["profile", "accounts"],
            action: "profile.updated",
            label: "",
            scope: "roles",
            targetRoles: ["ADMIN"],
            targetAccountIds: actorAccountId !== null ? [actorAccountId] : []
        };
    }

    // 14. Giỏ hàng
    if (pathname.startsWith("/api/cart") || pathname.startsWith("/api/carts")) {
        return {
            topics: ["cart"],
            action: "cart.updated",
            label: "",
            scope: "account",
            targetAccountIds: actorAccountId !== null ? [actorAccountId] : []
        };
    }

    // 15. Yêu thích món ăn
    if (pathname.startsWith("/api/favorites")) {
        return {
            topics: ["favorites"],
            action: "favorites.updated",
            label: "",
            scope: "account",
            targetAccountIds: actorAccountId !== null ? [actorAccountId] : []
        };
    }

    return null;
};

/**
 * Middleware tự động phát sự kiện SSE sau khi request thay đổi dữ liệu hoàn tất thành công.
 * Đánh giá trong sự kiện `finish` để `req.user` (được middleware auth gắn sau đó) luôn đầy đủ.
 */
export const realtimeBroadcastMiddleware = (req, res, next) => {
    res.on("finish", () => {
        const status = res.statusCode;
        const isCallbackGet = req.method === "GET" && status >= 200 && status < 400;
        const isSuccessMutation = req.method !== "GET" && status >= 200 && status < 300;
        if (!isCallbackGet && !isSuccessMutation) return;

        const spec = resolveMutationBroadcast(req);
        if (!spec) return;

        const actorClientId = req.headers?.["x-realtime-client-id"] || null;
        const actorAccountId = req.user?.accountId ?? null;

        publishRealtimeEvent({
            ...spec,
            actorAccountId,
            actorClientId,
            meta: {
                method: req.method,
                path: normalizeApiPath(req)
            }
        });
    });

    next();
};
