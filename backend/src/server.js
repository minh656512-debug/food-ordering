import fs from "node:fs";
import path from "node:path";
import app, { FRONTEND_DIST_DIR } from "./app.js";
import { getLanIPv4Addresses } from "./common/utils/network.js";
import { env } from "./config/env.js";
import prisma from "./config/prisma.js";
import { ensureFullAppSchema } from "./config/schemaBootstrap.js";
import { ensureFavoriteDishTable } from "./modules/menu/favorite.bootstrap.js";
import { ensureRefundSchema } from "./modules/order/refund.repository.js";
import { ensureCommissionColumn } from "./modules/order/statistic.commission.js";
import { ensurePromotionTables } from "./modules/promotion/promotion.bootstrap.js";

const ensurePaymentSchema = async () => {
    const columns = [
        "ADD COLUMN MaGiaoDichMoMo VARCHAR(50) NULL",
        "ADD COLUMN LienKetThanhToan VARCHAR(1000) NULL",
        "ADD COLUMN MaQR VARCHAR(1000) NULL",
        "ADD COLUMN HetHanLuc DATETIME NULL",
        "ADD COLUMN NguoiXacNhan INT NULL",
        "ADD COLUMN NgayXacNhan DATETIME NULL"
    ];
    for (const col of columns) {
        try {
            await prisma.$executeRawUnsafe(`ALTER TABLE THANH_TOAN ${col}`);
        } catch {
            // Cột đã tồn tại
        }
    }
    try {
        await prisma.$executeRawUnsafe("ALTER TABLE THANH_TOAN DROP CHECK ck_thanh_toan_phuong_thuc");
    } catch {
        // Check constraint chưa tồn tại
    }
    try {
        await prisma.$executeRawUnsafe(
            "ALTER TABLE THANH_TOAN ADD CONSTRAINT ck_thanh_toan_phuong_thuc CHECK (PhuongThuc IN ('VNPAY', 'COD', 'MOCK', 'MOMO', 'SEPAY', 'VIETQR'))"
        );
    } catch {
        // Đã cập nhật
    }
};

const start = async () => {
    try {
        // Kết nối database ngay khi khởi động để lỗi cấu hình lộ ra sớm
        await prisma.$connect();
        await ensurePaymentSchema();
        await ensureFavoriteDishTable();
        await ensurePromotionTables();
        await ensureCommissionColumn();
        await ensureRefundSchema();
        await ensureFullAppSchema();
        console.log("Database connected");

        app.listen(env.port, env.host, () => {
            const lanIps = getLanIPv4Addresses();
            const frontendReady =
                env.serveFrontend && fs.existsSync(path.join(FRONTEND_DIST_DIR, "index.html"));

            console.log(`Server listening on http://${env.host}:${env.port}`);
            console.log(`Local:    http://localhost:${env.port}`);
            if (lanIps.length > 0) {
                lanIps.forEach((ip) => {
                    console.log(`LAN:      http://${ip}:${env.port}`);
                });
                console.log(`API docs: http://${lanIps[0]}:${env.port}/api-docs`);
            } else {
                console.log("LAN:      (Không phát hiện địa chỉ IPv4 mạng nội bộ)");
            }
            console.log(`API docs: http://localhost:${env.port}/api-docs`);

            if (env.serveFrontend) {
                if (frontendReady) {
                    console.log(`Frontend SPA (LAN 1 cổng): đang phục vụ từ ${FRONTEND_DIST_DIR}`);
                    if (lanIps.length > 0) {
                        console.log(`Website LAN: http://${lanIps[0]}:${env.port}`);
                    }
                } else {
                    console.warn(
                        `[WARN] Đã bật SERVE_FRONTEND nhưng chưa thấy ${path.join(FRONTEND_DIST_DIR, "index.html")}. Hãy chạy: cd frontend && npm run build`
                    );
                }
            }
        });
    } catch (error) {
        console.error("Không thể khởi động server:", error.message);
        process.exit(1);
    }
};

start();
