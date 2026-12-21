import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import { errorHandler, notFoundHandler } from "./common/middlewares/errorHandler.js";
import { realtimeBroadcastMiddleware } from "./common/realtime/realtimeMiddleware.js";
import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { swaggerSpec } from "./config/swagger.js";
import routes from "./routes.js";
import restaurantRoutes from "./modules/menu/restaurant.routes.js";
import favoriteRoutes from "./modules/menu/favorite.routes.js";
import {
    adminPromotionRoutes,
    promotionRoutes,
    sellerPromotionRoutes,
    userVoucherRoutes,
    voucherRoutes
} from "./modules/promotion/promotion.routes.js";
import { ROLES } from "./common/constants/roles.js";
import auth from "./common/middlewares/auth.js";
import authorize from "./common/middlewares/authorize.js";
import { sellerRevenueRoutes, adminStatisticRoutes } from "./modules/order/statistic.routes.js";
import { handleSepayWebhook } from "./modules/order/sepay.controller.js";

const app = express();

// Tài liệu API tại /api-docs. Đặt trước helmet vì CSP mặc định của helmet làm hỏng giao diện Swagger.
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Bảo mật HTTP headers tương thích mạng LAN HTTP (không chặn Tailwind CDN, ảnh QR ngoài, Google Fonts, hay HTTP IP LAN)
app.use(
    helmet({
        contentSecurityPolicy: false,
        crossOriginResourcePolicy: { policy: "cross-origin" },
        crossOriginOpenerPolicy: false,
        strictTransportSecurity: false
    })
);

// Cấu hình CORS
app.use(cors(corsOptions));

// Middleware xử lý dữ liệu
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: true, limit: "8mb" }));

// Tự động phát sự kiện SSE khi bất kỳ API nào cập nhật dữ liệu thành công
app.use(realtimeBroadcastMiddleware);

// Ghi log request
app.use(morgan("dev"));

// Phục vụ ảnh món ăn tĩnh từ thư mục database/anh và ảnh đánh giá từ uploads/reviews
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use("/database/anh", express.static(path.resolve(__dirname, "../../database/anh")));
app.use("/uploads/reviews", express.static(path.resolve(__dirname, "../uploads/reviews")));
app.use("/uploads/refunds", express.static(path.resolve(__dirname, "../uploads/refunds")));
app.use("/uploads/media", express.static(path.resolve(__dirname, "../uploads/media")));

// ---------------------------------------------------------------------
// Endpoint nhận Webhook từ SePay (Công khai, không yêu cầu JWT)
// Hỗ trợ mọi biến thể đường dẫn phổ biến mà người dùng có thể cấu hình
// ---------------------------------------------------------------------
const sepayWebhookPaths = [
    "/api/payment/sepay/webhook",
    "/api/payments/sepay/webhook",
    "/api/sepay/webhook",
    "/api/payment/sepay",
    "/api/payments/sepay",
    "/payment/sepay/webhook",
    "/payments/sepay/webhook",
    "/sepay/webhook",
    "/api/v1/payment/sepay/webhook",
    "/api/v1/payments/sepay/webhook"
];

sepayWebhookPaths.forEach((path) => {
    // Xử lý POST webhook chính thức (có và không có dấu gạch chéo cuối)
    app.post(path, handleSepayWebhook);
    app.post(path + "/", handleSepayWebhook);

    // Hỗ trợ GET để SePay ping kiểm tra URL hoạt động khi tạo Webhook
    app.get(path, (req, res) => {
        res.status(200).json({ success: true, message: "SePay webhook endpoint is active" });
    });
    app.get(path + "/", (req, res) => {
        res.status(200).json({ success: true, message: "SePay webhook endpoint is active" });
    });
});

// Xử lý trường hợp người dùng chỉ dán URL gốc của ngrok vào SePay (POST /)
app.post("/", (req, res, next) => {
    if (req.body?.transferType || req.body?.gateway || req.body?.accountNumber || req.body?.code) {
        return handleSepayWebhook(req, res, next);
    }
    next();
});

// Hỗ trợ cả /api/restaurants/*, /api/favorites/*, /api/promotions/*, /api/vouchers/*, /api/users/*, /api/seller/revenue/*, /api/admin/statistics/* và /api/v1/*
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/promotions", promotionRoutes);
app.use("/api/vouchers", voucherRoutes);
app.use("/api/users", userVoucherRoutes);
app.use("/api/admin/promotions", auth, authorize(ROLES.ADMIN), adminPromotionRoutes);
app.use("/api/seller/promotions", auth, authorize(ROLES.SELLER), sellerPromotionRoutes);
app.use("/api/seller/revenue", sellerRevenueRoutes);
app.use("/api/admin/statistics", adminStatisticRoutes);

export const FRONTEND_DIST_DIR = path.resolve(__dirname, "../../frontend/dist");

/**
 * Phục vụ bản build frontend (SPA) trực tiếp từ Express (chế độ LAN 1 cổng).
 * Dùng middleware thay vì app.get("*") để tương thích Express 5 (path-to-regexp v8).
 */
export const attachFrontendSpa = (targetApp, distDir = FRONTEND_DIST_DIR) => {
    const indexFile = path.join(distDir, "index.html");
    if (!fs.existsSync(indexFile)) {
        return false;
    }

    targetApp.use(express.static(distDir));
    targetApp.use((req, res, next) => {
        if (req.method !== "GET") return next();
        if (
            req.path.startsWith("/api") ||
            req.path.startsWith("/uploads") ||
            req.path.startsWith("/database")
        ) {
            return next();
        }
        if (path.extname(req.path)) return next();
        return res.sendFile(indexFile);
    });

    return true;
};

// Toàn bộ API nằm dưới /api/v1
app.use("/api/v1", routes);

// Khi bật SERVE_FRONTEND=true hoặc cờ --serve-frontend, phục vụ giao diện đã build ngay trên cổng backend
if (env.serveFrontend) {
    attachFrontendSpa(app, FRONTEND_DIST_DIR);
}

// Hai middleware này phải đứng cuối cùng: 404 cho route lạ, rồi xử lý mọi lỗi
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
