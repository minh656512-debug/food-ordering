import prisma from "../../config/prisma.js";

// Repository của HOAN_TIEN (Refund), LICH_SU_HOAN_TIEN (RefundHistory) và THONG_BAO (Notification).
// Hỗ trợ chạy bên trong prisma.$transaction thông qua tham số `db`.

let ensuredRefundSchema = false;

const SAFE_DDL_STATEMENTS = [
    `ALTER TABLE HOAN_TIEN MODIFY COLUMN NgayHoanTien DATETIME NULL`,
    `CREATE INDEX idx_hoan_tien_thanh_toan ON HOAN_TIEN (THANH_TOANMaThanhToan)`,
    `ALTER TABLE HOAN_TIEN DROP INDEX uq_hoan_tien_thanh_toan`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN MaYeuCau VARCHAR(40) NULL AFTER MaHoanTien`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DON_HANGMaDonHang INT NULL AFTER THANH_TOANMaThanhToan`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN CUA_HANGMaCuaHang INT NULL AFTER DON_HANGMaDonHang`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN KHACH_HANGMaKhachHang INT NULL AFTER CUA_HANGMaCuaHang`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TrangThai VARCHAR(30) NOT NULL DEFAULT 'REFUNDED' AFTER KHACH_HANGMaKhachHang`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN MaLyDo VARCHAR(50) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN MoTaChiTiet TEXT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN AnhMinhChung TEXT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN PhamViHoan VARCHAR(20) NOT NULL DEFAULT 'FULL'`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DanhSachMonHoan TEXT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN SoTienYeuCau DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN SoTienDuyet DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TienMonHoan DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TienShipHoan DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TyLeHoaHong DECIMAL(5, 2) NOT NULL DEFAULT 3.00`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DoanhThuMonHoanTinhHoaHong DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN HoaHongDieuChinh DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TienCuaHangPhaiHoan DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TienSanDieuChinh DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DieuChinhVoucherSan DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DieuChinhVoucherCuaHang DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN CheDoDoiSoat VARCHAR(30) NOT NULL DEFAULT 'SETTLED_97_3'`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN DieuChinhCongNoSan DECIMAL(19, 0) NOT NULL DEFAULT 0`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TrangThaiDonLucYeuCau VARCHAR(30) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayDoiSoat DATETIME NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN PhuongThucNhanTien VARCHAR(20) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN TenNganHangNhan VARCHAR(120) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN SoTaiKhoanNhan VARCHAR(50) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN ChuTaiKhoanNhan VARCHAR(120) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN AnhQrNhanTien VARCHAR(500) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NguoiDuyetCuaHang INT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayDuyetCuaHang DATETIME NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN PhanHoiCuaHang VARCHAR(500) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN SoTienDaChuyen DECIMAL(19, 0) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NganHangChuyen VARCHAR(120) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN MaGiaoDichChuyen VARCHAR(120) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN ThoiGianChuyen DATETIME NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN AnhBienLai VARCHAR(500) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN GhiChuChuyen VARCHAR(500) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NguoiGuiBienLai INT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayGuiBienLai DATETIME NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN AdminXacMinh INT NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayAdminXacMinh DATETIME NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN GhiChuAdmin VARCHAR(500) NULL`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`,
    `ALTER TABLE HOAN_TIEN ADD COLUMN NgayCapNhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
    `UPDATE HOAN_TIEN r
     JOIN THANH_TOAN t ON t.MaThanhToan = r.THANH_TOANMaThanhToan
     JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
     SET
       r.DON_HANGMaDonHang = COALESCE(r.DON_HANGMaDonHang, o.MaDonHang),
       r.CUA_HANGMaCuaHang = COALESCE(r.CUA_HANGMaCuaHang, o.CUA_HANGMaCuaHang),
       r.KHACH_HANGMaKhachHang = COALESCE(r.KHACH_HANGMaKhachHang, o.KHACH_HANGMaKhachHang),
       r.SoTienYeuCau = IF(r.SoTienYeuCau = 0, r.SoTien, r.SoTienYeuCau),
       r.SoTienDuyet = IF(r.SoTienDuyet = 0 AND r.TrangThai = 'REFUNDED', r.SoTien, r.SoTienDuyet),
       r.MaYeuCau = COALESCE(r.MaYeuCau, CONCAT('RF-', LPAD(r.MaHoanTien, 6, '0')))
     WHERE r.MaHoanTien > 0`,
    `ALTER TABLE HOAN_TIEN ADD CONSTRAINT uq_hoan_tien_ma_yeu_cau UNIQUE (MaYeuCau)`,
    `CREATE INDEX idx_hoan_tien_don_trang_thai ON HOAN_TIEN (DON_HANGMaDonHang, TrangThai)`,
    `CREATE INDEX idx_hoan_tien_cua_hang_tt ON HOAN_TIEN (CUA_HANGMaCuaHang, TrangThai)`,
    `CREATE INDEX idx_hoan_tien_khach_ngay ON HOAN_TIEN (KHACH_HANGMaKhachHang, NgayTao)`,
    `CREATE INDEX idx_hoan_tien_trang_thai_ngay ON HOAN_TIEN (TrangThai, NgayTao)`,
    `CREATE TABLE IF NOT EXISTS LICH_SU_HOAN_TIEN (
        MaLichSuHoanTien INT NOT NULL AUTO_INCREMENT,
        HOAN_TIENMaHoanTien INT NOT NULL,
        TrangThaiCu VARCHAR(30) NULL,
        TrangThaiMoi VARCHAR(30) NOT NULL,
        HanhDong VARCHAR(50) NOT NULL,
        TAI_KHOANMaNguoiThucHien INT NULL,
        VaiTro VARCHAR(20) NOT NULL,
        TenNguoiThucHien VARCHAR(120) NULL,
        GhiChu VARCHAR(500) NULL,
        DuLieuBoSung TEXT NULL,
        NgayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (MaLichSuHoanTien),
        INDEX idx_lich_su_hoan_tien_ngay (HOAN_TIENMaHoanTien, NgayTao),
        CONSTRAINT fk_lich_su_hoan_tien FOREIGN KEY (HOAN_TIENMaHoanTien) REFERENCES HOAN_TIEN (MaHoanTien) ON DELETE CASCADE,
        CONSTRAINT fk_lich_su_hoan_tien_actor FOREIGN KEY (TAI_KHOANMaNguoiThucHien) REFERENCES TAI_KHOAN (MaTaiKhoan)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE IF NOT EXISTS THONG_BAO (
        MaThongBao INT NOT NULL AUTO_INCREMENT,
        TAI_KHOANMaNguoiNhan INT NOT NULL,
        VaiTroNhan VARCHAR(20) NOT NULL,
        LoaiThongBao VARCHAR(50) NOT NULL,
        TieuDe VARCHAR(200) NOT NULL,
        NoiDung VARCHAR(500) NOT NULL,
        LoaiDoiTuong VARCHAR(40) NULL,
        MaDoiTuong INT NULL,
        DaDoc TINYINT(1) NOT NULL DEFAULT 0,
        NgayTao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (MaThongBao),
        INDEX idx_thong_bao_nguoi_nhan (TAI_KHOANMaNguoiNhan, DaDoc, NgayTao),
        CONSTRAINT fk_thong_bao_nguoi_nhan FOREIGN KEY (TAI_KHOANMaNguoiNhan) REFERENCES TAI_KHOAN (MaTaiKhoan) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

// Idempotent bootstrap cho DB đang chạy nếu chưa thực thi file 06_admin_commission.sql
export const ensureRefundSchema = async (db = prisma) => {
    if (ensuredRefundSchema) return;
    if (!db || typeof db.$queryRawUnsafe !== "function" || typeof db.$executeRawUnsafe !== "function") {
        ensuredRefundSchema = true;
        return;
    }
    try {
        const cols = await db.$queryRawUnsafe(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'HOAN_TIEN'
               AND COLUMN_NAME = 'MaYeuCau'`
        );
        if (!Array.isArray(cols) || cols.length === 0) {
            for (const stmt of SAFE_DDL_STATEMENTS) {
                try {
                    await db.$executeRawUnsafe(stmt);
                } catch {
                    // Bỏ qua nếu cột/index đã tồn tại
                }
            }
        }
        ensuredRefundSchema = true;
    } catch {
        // Bỏ qua ở môi trường mock test
    }
};

export const refundDetailInclude = {
    customer: { select: { id: true, fullName: true, phone: true, accountId: true } },
    shop: {
        select: {
            id: true,
            name: true,
            phone: true,
            address: true,
            sellerId: true,
            seller: { select: { id: true, fullName: true, accountId: true } }
        }
    },
    payment: {
        select: { id: true, method: true, status: true, amount: true, transactionId: true, paidAt: true }
    },
    order: {
        select: {
            id: true,
            status: true,
            foodSubtotal: true,
            shippingFee: true,
            platformDiscountAmount: true,
            storeDiscountAmount: true,
            totalDiscountAmount: true,
            commissionRate: true,
            storeNetRevenue: true,
            totalAmount: true,
            receiverName: true,
            receiverPhone: true,
            deliveryAddr: true,
            createdAt: true,
            items: {
                include: {
                    dish: { select: { id: true, name: true, image: true, shopId: true } }
                },
                orderBy: { id: "asc" }
            }
        }
    },
    histories: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    }
};

export const create = (data, db = prisma) => db.refund.create({ data });

export const findByPaymentId = (paymentId, db = prisma) =>
    db.refund.findFirst({ where: { paymentId }, orderBy: { id: "desc" } });

export const findDetailById = (id, db = prisma) =>
    db.refund.findUnique({ where: { id }, include: refundDetailInclude });

export const findByOrderId = (orderId, db = prisma) =>
    db.refund.findMany({
        where: { orderId },
        include: refundDetailInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });

export const findByPaymentIds = (paymentIds, db = prisma) =>
    db.refund.findMany({
        where: { paymentId: { in: paymentIds } },
        orderBy: { id: "desc" }
    });

export const update = (id, data, db = prisma) =>
    db.refund.update({ where: { id }, data });

export const updateStatusIf = async (id, fromStatuses, data, db = prisma) => {
    const res = await db.refund.updateMany({
        where: { id, status: { in: fromStatuses } },
        data
    });
    return res.count;
};

const buildListWhere = (filters = {}) => {
    const where = {};
    if (filters.customerId) where.customerId = Number(filters.customerId);
    if (filters.shopId) where.shopId = Number(filters.shopId);
    if (filters.orderId) where.orderId = Number(filters.orderId);
    if (filters.status) where.status = filters.status;
    if (filters.from || filters.to) {
        where.createdAt = {
            ...(filters.from && { gte: filters.from }),
            ...(filters.to && { lt: filters.to })
        };
    }
    const q = String(filters.search || "").trim().replace(/^#/, "");
    if (q) {
        const num = Number(q);
        where.OR = [
            { refundCode: { contains: q } },
            { transferTransactionCode: { contains: q } },
            { customer: { fullName: { contains: q } } },
            { shop: { name: { contains: q } } },
            ...(Number.isInteger(num) && num > 0 ? [{ orderId: num }, { id: num }] : [])
        ];
    }
    return where;
};

export const findPage = async (filters, { page = 1, limit = 10 }, db = prisma) => {
    const where = buildListWhere(filters);
    const [rows, total] = await Promise.all([
        db.refund.findMany({
            where,
            include: refundDetailInclude,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit
        }),
        db.refund.count({ where })
    ]);
    return { rows, total };
};

export const countByStatus = async (filters = {}, db = prisma) => {
    const where = buildListWhere({ ...filters, status: undefined });
    if (typeof db?.refund?.groupBy !== "function") return [];
    return db.refund.groupBy({
        by: ["status"],
        where,
        _count: { _all: true }
    });
};

export const createHistory = (data, db = prisma) =>
    db.refundHistory ? db.refundHistory.create({ data }) : Promise.resolve(null);

export const createNotification = (data, db = prisma) =>
    db.notification ? db.notification.create({ data }) : Promise.resolve(null);

export const findNotificationsByAccount = (accountId, { limit = 20 } = {}, db = prisma) =>
    db.notification
        ? db.notification.findMany({
              where: { recipientAccountId: Number(accountId) },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: limit
          })
        : Promise.resolve([]);

export const countUnreadNotifications = (accountId, db = prisma) =>
    db.notification
        ? db.notification.count({ where: { recipientAccountId: Number(accountId), isRead: false } })
        : Promise.resolve(0);

export const markNotificationRead = (id, accountId, db = prisma) =>
    db.notification
        ? db.notification.updateMany({
              where: { id: Number(id), recipientAccountId: Number(accountId) },
              data: { isRead: true }
          })
        : Promise.resolve({ count: 0 });

export const markAllNotificationsRead = (accountId, db = prisma) =>
    db.notification
        ? db.notification.updateMany({
              where: { recipientAccountId: Number(accountId), isRead: false },
              data: { isRead: true }
          })
        : Promise.resolve({ count: 0 });

export const findAdminAccountIds = async (db = prisma) => {
    if (!db?.account?.findMany) return [];
    const rows = await db.account.findMany({
        where: { role: "ADMIN", status: "ACTIVE" },
        select: { id: true }
    });
    return rows.map((r) => r.id);
};

export const findAccountActorInfo = async (accountId, db = prisma) => {
    if (!accountId || !db?.account?.findUnique) return null;
    const acc = await db.account.findUnique({
        where: { id: Number(accountId) },
        select: {
            id: true,
            username: true,
            role: true,
            customer: { select: { fullName: true } },
            seller: { select: { fullName: true } }
        }
    });
    if (!acc) return null;
    return {
        id: acc.id,
        role: acc.role,
        name:
            acc.customer?.fullName ||
            acc.seller?.fullName ||
            (acc.role === "ADMIN" ? "Quản trị viên" : acc.username)
    };
};
