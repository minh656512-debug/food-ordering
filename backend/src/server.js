import app from "./app.js";
import { env } from "./config/env.js";
import prisma from "./config/prisma.js";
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
        console.log("Database connected");

        app.listen(env.port, () => {
            console.log(`Server running at http://localhost:${env.port}`);
            console.log(`API docs at http://localhost:${env.port}/api-docs`);
        });
    } catch (error) {
        console.error("Không thể khởi động server:", error.message);
        process.exit(1);
    }
};

start();
