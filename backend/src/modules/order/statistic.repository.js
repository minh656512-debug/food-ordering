import prisma from "../../config/prisma.js";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";

// Repository thống kê. Truy vấn tổng hợp dùng SQL thô (nhóm theo ngày, tuần, tháng).
// Mọi giá trị từ người dùng đều đi qua tham số `?`; chỉ các đoạn SQL cố định bên dưới được nối vào câu lệnh.
// Kết quả SUM trả về Decimal, COUNT trả về BigInt: mapper đổi sang Number.

// Biểu thức nhóm thời gian theo ngày đặt đơn. Tuần tính từ thứ Hai, nhãn là ngày đầu tuần.
const PERIOD_SQL = Object.freeze({
    day: "DATE_FORMAT(o.NgayDat, '%Y-%m-%d')",
    week: "DATE_FORMAT(DATE_SUB(DATE(o.NgayDat), INTERVAL WEEKDAY(o.NgayDat) DAY), '%Y-%m-%d')",
    month: "DATE_FORMAT(o.NgayDat, '%Y-%m')"
});

// Doanh thu chỉ tính đơn COMPLETED và đã thanh toán (PAID). Đơn đã hoàn tiền có thanh toán REFUNDED nên tự bị loại.
// filters: { shopId, from, to } (from gồm, to loại trừ)
export const buildRevenueWhere = ({ shopId, from, to } = {}) => {
    let sql =
        "o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) AND NOT EXISTS (SELECT 1 FROM THANH_TOAN tr WHERE tr.DON_HANGMaDonHang = o.MaDonHang AND tr.TrangThai = 'REFUNDED')";
    const params = [ORDER_STATUS.COMPLETED, PAYMENT_STATUS.PAID];
    if (shopId) {
        sql += " AND o.CUA_HANGMaCuaHang = ?";
        params.push(shopId);
    }
    if (from) {
        sql += " AND o.NgayDat >= ?";
        params.push(from);
    }
    if (to) {
        sql += " AND o.NgayDat < ?";
        params.push(to);
    }
    return { sql, params };
};

const ORDER_CONFIRMED_REFUND_AMOUNT_SQL =
    "(SELECT COALESCE(SUM(COALESCE(NULLIF(ht.SoTienDuyet, 0), ht.SoTien)), 0) FROM HOAN_TIEN ht JOIN THANH_TOAN ht_pay ON ht_pay.MaThanhToan = ht.THANH_TOANMaThanhToan WHERE ht_pay.DON_HANGMaDonHang = o.MaDonHang AND ht.TrangThai = 'REFUNDED')";
const ORDER_NET_TOTAL_SQL = `GREATEST(0, o.TongTien - ${ORDER_CONFIRMED_REFUND_AMOUNT_SQL})`;

const STORE_CONFIRMED_REFUND_COMM_BASE_SQL =
    "(SELECT COALESCE(SUM(CASE WHEN COALESCE(ht.DoanhThuMonHoanTinhHoaHong, 0) > 0 THEN ht.DoanhThuMonHoanTinhHoaHong WHEN COALESCE(ht.TienMonHoan, 0) > 0 THEN ht.TienMonHoan ELSE COALESCE(NULLIF(ht.SoTienDuyet, 0), ht.SoTien) END), 0) FROM HOAN_TIEN ht JOIN THANH_TOAN ht_pay ON ht_pay.MaThanhToan = ht.THANH_TOANMaThanhToan WHERE ht_pay.DON_HANGMaDonHang = o.MaDonHang AND ht.TrangThai = 'REFUNDED' AND (ht.CUA_HANGMaCuaHang IS NULL OR ht.CUA_HANGMaCuaHang = o.CUA_HANGMaCuaHang))";
const STORE_CONFIRMED_REFUND_FOOD_SQL =
    "(SELECT COALESCE(SUM(CASE WHEN COALESCE(ht.TienMonHoan, 0) > 0 THEN ht.TienMonHoan ELSE COALESCE(NULLIF(ht.SoTienDuyet, 0), ht.SoTien) END), 0) FROM HOAN_TIEN ht JOIN THANH_TOAN ht_pay ON ht_pay.MaThanhToan = ht.THANH_TOANMaThanhToan WHERE ht_pay.DON_HANGMaDonHang = o.MaDonHang AND ht.TrangThai = 'REFUNDED' AND (ht.CUA_HANGMaCuaHang IS NULL OR ht.CUA_HANGMaCuaHang = o.CUA_HANGMaCuaHang))";
const STORE_COMMISSIONABLE_SQL = `GREATEST(0, (CASE WHEN COALESCE(o.TamTinhMonAn, 0) > 0 THEN o.TamTinhMonAn - COALESCE(o.GiamGiaCuaHang, 0) ELSE o.TongTien + COALESCE(o.GiamGiaSan, 0) - COALESCE(o.PhiGiaoHang, 0) END) - ${STORE_CONFIRMED_REFUND_COMM_BASE_SQL})`;
const STORE_COMMISSION_SQL = `ROUND(${STORE_COMMISSIONABLE_SQL} * COALESCE(o.TyLeHoaHong, 3.00) / 100)`;
const STORE_NET_REVENUE_SQL = `GREATEST(0, ${STORE_COMMISSIONABLE_SQL} - ${STORE_COMMISSION_SQL} - COALESCE(o.PhiDichVu, 0))`;

// Doanh thu và số đơn theo từng ngày/tuần/tháng. groupBy: day | week | month
// Khi lọc theo shopId (doanh thu cửa hàng), tính tiền thực nhận của cửa hàng (không bị trừ voucher sàn).
export const findRevenueSeries = (filters, groupBy, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    const revenueExpr = filters?.shopId
        ? `COALESCE(SUM(${STORE_NET_REVENUE_SQL}), 0)`
        : `GREATEST(0, COALESCE(SUM(o.TongTien), 0) - COALESCE(SUM(LEAST(o.TongTien, ${ORDER_CONFIRMED_REFUND_AMOUNT_SQL})), 0))`;
    return db.$queryRawUnsafe(
        `SELECT ${PERIOD_SQL[groupBy]} AS period, ${revenueExpr} AS revenue, COUNT(*) AS orders
         FROM DON_HANG o WHERE ${sql} GROUP BY period ORDER BY period ASC`,
        ...params
    );
};

// Tổng doanh thu và số đơn của một khoảng (không nhóm)
export const findRevenueTotals = async (filters, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    const rows = await db.$queryRawUnsafe(
        `SELECT GREATEST(0, COALESCE(SUM(o.TongTien), 0) - COALESCE(SUM(LEAST(o.TongTien, ${ORDER_CONFIRMED_REFUND_AMOUNT_SQL})), 0)) AS revenue, COUNT(*) AS orders FROM DON_HANG o WHERE ${sql}`,
        ...params
    );
    return rows[0];
};

// Món bán chạy nhất (theo số lượng) trong các đơn tính doanh thu
export const findTopDishes = (filters, limit, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    return db.$queryRawUnsafe(
        `SELECT m.MaMonAn AS dishId, m.TenMonAn AS name,
                SUM(ct.SoLuong) AS quantity, SUM(ct.SoLuong * ct.DonGia) AS revenue
         FROM CHITIET_DON_HANG ct
         JOIN DON_HANG o ON o.MaDonHang = ct.DON_HANGMaDonHang
         JOIN MON_AN m ON m.MaMonAn = ct.MON_ANMaMonAn
         WHERE ${sql}
         GROUP BY m.MaMonAn, m.TenMonAn
         ORDER BY quantity DESC, revenue DESC
         LIMIT ${Number(limit)}`,
        ...params
    );
};

// Cửa hàng có doanh thu cao nhất (cho thống kê hệ thống)
export const findTopShops = (filters, limit, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    return db.$queryRawUnsafe(
        `SELECT s.MaCuaHang AS shopId, s.TenCuaHang AS name,
                COALESCE(SUM(${ORDER_NET_TOTAL_SQL}), 0) AS revenue, COUNT(*) AS orders
         FROM DON_HANG o JOIN CUA_HANG s ON s.MaCuaHang = o.CUA_HANGMaCuaHang
         WHERE ${sql}
         GROUP BY s.MaCuaHang, s.TenCuaHang
         ORDER BY revenue DESC
         LIMIT ${Number(limit)}`,
        ...params
    );
};

const buildShopDateWhere = ({ shopId, from, to } = {}) => {
    const clauses = ["1 = 1"];
    const params = [];
    if (shopId) {
        clauses.push("o.CUA_HANGMaCuaHang = ?");
        params.push(shopId);
    }
    if (from) {
        clauses.push("o.NgayDat >= ?");
        params.push(from);
    }
    if (to) {
        clauses.push("o.NgayDat < ?");
        params.push(to);
    }
    return { sql: clauses.join(" AND "), params };
};

// Tổng số đơn và số đơn hủy/từ chối của cửa hàng trong khoảng thời gian (tính tỷ lệ hủy đồng bộ với UI & Excel)
export const findShopOrderCounts = async (filters, db = prisma) => {
    const { sql, params } = buildShopDateWhere(filters);
    const rows = await db.$queryRawUnsafe(
        `SELECT COUNT(*) AS totalAllOrders,
                COALESCE(SUM(CASE WHEN o.TrangThai IN (?, ?) THEN 1 ELSE 0 END), 0) AS cancelledOrders
         FROM DON_HANG o
         WHERE ${sql}`,
        ORDER_STATUS.CANCELLED,
        ORDER_STATUS.REJECTED,
        ...params
    );
    return rows?.[0] || { totalAllOrders: 0, cancelledOrders: 0 };
};

// Chi tiết theo ngày: tổng đơn, đơn thành công (đã thanh toán), đơn hủy và doanh thu thuần của cửa hàng
export const findDailyOrderBreakdown = (filters, db = prisma) => {
    const { sql, params } = buildShopDateWhere(filters);
    return db.$queryRawUnsafe(
        `SELECT DATE_FORMAT(o.NgayDat, '%Y-%m-%d') AS period,
                COUNT(*) AS totalOrders,
                COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN 1 ELSE 0 END), 0) AS successfulOrders,
                COALESCE(SUM(CASE WHEN o.TrangThai IN (?, ?) THEN 1 ELSE 0 END), 0) AS cancelledOrders,
                COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN ${STORE_NET_REVENUE_SQL} ELSE 0 END), 0) AS revenue
         FROM DON_HANG o
         WHERE ${sql}
         GROUP BY period
         ORDER BY period ASC`,
        ORDER_STATUS.COMPLETED,
        PAYMENT_STATUS.PAID,
        ORDER_STATUS.CANCELLED,
        ORDER_STATUS.REJECTED,
        ORDER_STATUS.COMPLETED,
        PAYMENT_STATUS.PAID,
        ...params
    );
};

// Tổng hợp chi phí voucher cửa hàng tài trợ, hoa hồng sàn 3% & doanh thu món ăn của cửa hàng (đã trừ hoàn tiền REFUNDED)
export const findShopVoucherCostBreakdown = async (filters, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    const { sql: shopDateSql, params: shopDateParams } = buildShopDateWhere(filters);
    const [rows, refundRows] = await Promise.all([
        db.$queryRawUnsafe(
            `SELECT
                COALESCE(SUM(GREATEST(0, (CASE WHEN COALESCE(o.TamTinhMonAn, 0) > 0 THEN o.TamTinhMonAn ELSE (o.TongTien + COALESCE(o.TongGiamGia, 0) - COALESCE(o.PhiGiaoHang, 0)) END) - ${STORE_CONFIRMED_REFUND_FOOD_SQL})), 0) AS grossFoodRevenue,
                COALESCE(SUM(COALESCE(o.GiamGiaCuaHang, 0)), 0) AS storeDiscountCost,
                COALESCE(SUM(${STORE_COMMISSIONABLE_SQL}), 0) AS commissionableRevenue,
                COALESCE(SUM(${STORE_COMMISSION_SQL}), 0) AS platformCommission,
                COALESCE(SUM(${STORE_NET_REVENUE_SQL}), 0) AS storeNetRevenue
             FROM DON_HANG o
             WHERE ${sql}`,
            ...params
        ),
        db
            .$queryRawUnsafe(
                `SELECT
                    COALESCE(SUM(COALESCE(NULLIF(r.SoTienDuyet, 0), r.SoTien)), 0) AS refundedAmount,
                    COALESCE(SUM(COALESCE(r.TienCuaHangPhaiHoan, 0)), 0) AS storeRefundedAmount,
                    COALESCE(SUM(COALESCE(r.HoaHongDieuChinh, 0)), 0) AS commissionAdjusted,
                    COUNT(*) AS refundCount
                 FROM HOAN_TIEN r
                 JOIN THANH_TOAN t ON t.MaThanhToan = r.THANH_TOANMaThanhToan
                 JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
                 WHERE r.TrangThai = 'REFUNDED' AND ${shopDateSql}`,
                ...shopDateParams
            )
            .catch(() => [])
    ]);
    const r = rows?.[0] || {};
    const rf = refundRows?.[0] || {};
    return {
        grossFoodRevenue: Number(r.grossFoodRevenue ?? 0),
        storeDiscountCost: Number(r.storeDiscountCost ?? 0),
        commissionableRevenue: Number(r.commissionableRevenue ?? 0),
        platformCommission: Number(r.platformCommission ?? 0),
        storeNetRevenue: Number(r.storeNetRevenue ?? 0),
        refundedAmount: Number(rf.refundedAmount ?? 0),
        storeRefundedAmount: Number(rf.storeRefundedAmount ?? 0),
        commissionAdjusted: Number(rf.commissionAdjusted ?? 0),
        refundCount: Number(rf.refundCount ?? 0)
    };
};

// Lấy danh sách hoàn tiền một phần đã xác nhận REFUNDED để điều chỉnh thống kê món bán chạy nhất của cửa hàng
export const findShopConfirmedPartialRefunds = async (filters, db = prisma) => {
    const { sql, params } = buildRevenueWhere(filters);
    const rows = await db
        .$queryRawUnsafe(
            `SELECT o.MaDonHang AS orderId,
                    r.DanhSachMonHoan AS refundItemsJson,
                    COALESCE(NULLIF(r.TienMonHoan, 0), COALESCE(NULLIF(r.SoTienDuyet, 0), r.SoTien)) AS refundFoodAmount,
                    o.TamTinhMonAn AS orderFoodSubtotal
             FROM HOAN_TIEN r
             JOIN THANH_TOAN t ON t.MaThanhToan = r.THANH_TOANMaThanhToan
             JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
             WHERE r.TrangThai = 'REFUNDED'
               AND (r.CUA_HANGMaCuaHang IS NULL OR r.CUA_HANGMaCuaHang = o.CUA_HANGMaCuaHang)
               AND ${sql}`,
            ...params
        )
        .catch(() => []);
    return Array.isArray(rows) ? rows : [];
};

// Tổng hợp chi phí tài trợ voucher toàn hệ thống cho Admin (bọc an toàn khi chạy với mock cũ)
export const findSystemVoucherCostSummary = async ({ from, to } = {}, db = prisma) => {
    if (!db?.voucherUsage || typeof db.voucherUsage.groupBy !== "function") {
        return {
            platformSubsidyCost: 0,
            storeDiscountCost: 0,
            platformVoucherUsages: 0,
            storeVoucherUsages: 0
        };
    }
    try {
        const where = {
            status: "APPLIED",
            ...(from || to
                ? {
                      usedAt: {
                          ...(from && { gte: from }),
                          ...(to && { lt: to })
                      }
                  }
                : {})
        };
        const grouped = await db.voucherUsage.groupBy({
            by: ["fundingSource"],
            where,
            _sum: { discountAmount: true },
            _count: { _all: true }
        });
        const map = new Map((grouped || []).map((g) => [g.fundingSource, g]));
        const p = map.get("PLATFORM");
        const s = map.get("STORE");
        return {
            platformSubsidyCost: Number(p?._sum?.discountAmount || 0),
            storeDiscountCost: Number(s?._sum?.discountAmount || 0),
            platformVoucherUsages: Number(p?._count?._all || 0),
            storeVoucherUsages: Number(s?._count?._all || 0)
        };
    } catch {
        return {
            platformSubsidyCost: 0,
            storeDiscountCost: 0,
            platformVoucherUsages: 0,
            storeVoucherUsages: 0
        };
    }
};

// Danh sách đầy đủ đơn hàng thuộc cửa hàng trong khoảng thời gian để xuất Sheet Chi tiết đơn hàng
export const findShopOrdersForExport = ({ shopId, from, to }, db = prisma) => {
    const where = { shopId };
    if (from || to) {
        where.createdAt = {
            ...(from && { gte: from }),
            ...(to && { lt: to })
        };
    }
    return db.order.findMany({
        where,
        include: {
            customer: { select: { id: true, fullName: true } },
            items: { select: { quantity: true, price: true } },
            payments: {
                orderBy: { id: "desc" },
                select: {
                    id: true,
                    method: true,
                    status: true,
                    amount: true,
                    refunds: { where: { status: "REFUNDED" }, orderBy: { id: "desc" } }
                }
            }
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
};

// ---- Đếm theo nhóm cho thống kê hệ thống ----

export const countAccountsByRole = (db = prisma) =>
    db.account.groupBy({ by: ["role"], _count: { _all: true } });

export const countShopsByStatus = (db = prisma) =>
    db.shop.groupBy({ by: ["status"], _count: { _all: true } });

export const countOrdersByStatus = (db = prisma) =>
    db.order.groupBy({ by: ["status"], _count: { _all: true } });

export const sumRefunds = (db = prisma) =>
    db.refund.aggregate({
        where: { status: "REFUNDED" },
        _sum: { amount: true },
        _count: { _all: true }
    });

// ---- Truy vấn mở rộng cho Thống kê hệ thống Admin ----

const buildSystemOrderDateWhere = ({ from, to } = {}, alias = "o") => {
    const clauses = ["1 = 1"];
    const params = [];
    if (from) {
        clauses.push(`${alias}.NgayDat >= ?`);
        params.push(from);
    }
    if (to) {
        clauses.push(`${alias}.NgayDat < ?`);
        params.push(to);
    }
    return { sql: clauses.join(" AND "), params };
};

export const findSystemRevenueBreakdown = async ({ from, to } = {}, db = prisma) => {
    const { sql: dateSql, params: dateParams } = buildSystemOrderDateWhere({ from, to }, "o");
    const rows = await db.$queryRawUnsafe(
        `SELECT
            COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN ${ORDER_NET_TOTAL_SQL} ELSE 0 END), 0) AS netRevenue,
            COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN 1 ELSE 0 END), 0) AS completedPaidOrders,
            COALESCE(SUM(CASE WHEN o.TrangThai NOT IN (?, ?) AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN ${ORDER_NET_TOTAL_SQL} ELSE 0 END), 0) AS paidRevenue
         FROM DON_HANG o
         WHERE ${dateSql}`,
        ORDER_STATUS.COMPLETED,
        PAYMENT_STATUS.PAID,
        ORDER_STATUS.COMPLETED,
        PAYMENT_STATUS.PAID,
        ORDER_STATUS.CANCELLED,
        ORDER_STATUS.REJECTED,
        PAYMENT_STATUS.PAID,
        ...dateParams
    );

    const refundRows = await db.$queryRawUnsafe(
        `SELECT COALESCE(SUM(COALESCE(NULLIF(r.SoTienDuyet, 0), r.SoTien)), 0) AS totalRefunded, COUNT(*) AS refundCount
         FROM HOAN_TIEN r
         JOIN THANH_TOAN t ON t.MaThanhToan = r.THANH_TOANMaThanhToan
         JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
         WHERE r.TrangThai = 'REFUNDED' AND ${dateSql}`,
        ...dateParams
    );

    const rev = rows?.[0] || {};
    const ref = refundRows?.[0] || {};
    return {
        netRevenue: Number(rev.netRevenue ?? 0),
        completedPaidOrders: Number(rev.completedPaidOrders ?? 0),
        paidRevenue: Number(rev.paidRevenue ?? 0),
        totalRefunded: Number(ref.totalRefunded ?? 0),
        refundCount: Number(ref.refundCount ?? 0)
    };
};

export const findSystemDailyBreakdown = async ({ from, to } = {}, db = prisma) => {
    const { sql: dateSql, params: dateParams } = buildSystemOrderDateWhere({ from, to }, "o");
    const [orderRows, refundRows] = await Promise.all([
        db.$queryRawUnsafe(
            `SELECT DATE_FORMAT(o.NgayDat, '%Y-%m-%d') AS period,
                    COUNT(*) AS totalOrders,
                    COALESCE(SUM(CASE WHEN o.TrangThai = ? THEN 1 ELSE 0 END), 0) AS completedOrders,
                    COALESCE(SUM(CASE WHEN o.TrangThai IN (?, ?) THEN 1 ELSE 0 END), 0) AS cancelledOrders,
                    COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN ${ORDER_NET_TOTAL_SQL} ELSE 0 END), 0) AS netRevenue
             FROM DON_HANG o
             WHERE ${dateSql}
             GROUP BY period
             ORDER BY period ASC`,
            ORDER_STATUS.COMPLETED,
            ORDER_STATUS.CANCELLED,
            ORDER_STATUS.REJECTED,
            ORDER_STATUS.COMPLETED,
            PAYMENT_STATUS.PAID,
            ...dateParams
        ),
        db.$queryRawUnsafe(
            `SELECT DATE_FORMAT(o.NgayDat, '%Y-%m-%d') AS period,
                    COALESCE(SUM(COALESCE(NULLIF(r.SoTienDuyet, 0), r.SoTien)), 0) AS refundedAmount
             FROM HOAN_TIEN r
             JOIN THANH_TOAN t ON t.MaThanhToan = r.THANH_TOANMaThanhToan
             JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
             WHERE r.TrangThai = 'REFUNDED' AND ${dateSql}
             GROUP BY period`,
            ...dateParams
        )
    ]);

    const refundByDay = new Map(
        (refundRows || []).map((r) => [r.period, Number(r.refundedAmount ?? 0)])
    );

    return (orderRows || []).map((row) => {
        const netRevenue = Number(row.netRevenue ?? 0);
        const refundedAmount = refundByDay.get(row.period) ?? 0;
        return {
            period: row.period,
            totalOrders: Number(row.totalOrders ?? 0),
            completedOrders: Number(row.completedOrders ?? 0),
            cancelledOrders: Number(row.cancelledOrders ?? 0),
            grossRevenue: netRevenue + refundedAmount,
            refundedAmount,
            netRevenue
        };
    });
};

export const findSystemOrderCountsByStatus = ({ from, to } = {}, db = prisma) => {
    const where = {};
    if (from || to) {
        where.createdAt = {
            ...(from && { gte: from }),
            ...(to && { lt: to })
        };
    }
    return db.order.groupBy({ by: ["status"], where, _count: { _all: true } });
};

export const findSystemPaymentStats = async ({ from, to } = {}, db = prisma) => {
    const { sql: dateSql, params: dateParams } = buildSystemOrderDateWhere({ from, to }, "o");
    const [statusRows, methodRows] = await Promise.all([
        db.$queryRawUnsafe(
            `SELECT t.TrangThai AS status, COUNT(*) AS totalCount, COALESCE(SUM(t.SoTien), 0) AS totalAmount
             FROM THANH_TOAN t
             JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
             WHERE ${dateSql}
             GROUP BY t.TrangThai`,
            ...dateParams
        ),
        db.$queryRawUnsafe(
            `SELECT t.PhuongThuc AS method,
                    COUNT(*) AS totalCount,
                    COALESCE(SUM(t.SoTien), 0) AS totalAmount,
                    COALESCE(SUM(CASE WHEN t.TrangThai = ? THEN GREATEST(0, t.SoTien - ${ORDER_CONFIRMED_REFUND_AMOUNT_SQL}) ELSE 0 END), 0) AS paidAmount,
                    COALESCE(SUM(CASE WHEN t.TrangThai = ? THEN 1 ELSE 0 END), 0) AS paidCount
             FROM THANH_TOAN t
             JOIN DON_HANG o ON o.MaDonHang = t.DON_HANGMaDonHang
             WHERE ${dateSql}
             GROUP BY t.PhuongThuc`,
            PAYMENT_STATUS.PAID,
            PAYMENT_STATUS.PAID,
            ...dateParams
        )
    ]);

    return {
        byStatus: (statusRows || []).map((r) => ({
            status: r.status,
            count: Number(r.totalCount ?? 0),
            amount: Number(r.totalAmount ?? 0)
        })),
        byMethod: (methodRows || []).map((r) => ({
            method: r.method,
            count: Number(r.totalCount ?? 0),
            amount: Number(r.totalAmount ?? 0),
            paidAmount: Number(r.paidAmount ?? 0),
            paidCount: Number(r.paidCount ?? 0)
        }))
    };
};

export const findSystemAccountStats = async ({ from, to } = {}, db = prisma) => {
    const createdWhere =
        from || to
            ? {
                  createdAt: {
                      ...(from && { gte: from }),
                      ...(to && { lt: to })
                  }
              }
            : {};

    const [allGrouped, newGrouped] = await Promise.all([
        db.account.groupBy({ by: ["role", "status"], _count: { _all: true } }),
        db.account.groupBy({ by: ["role"], where: createdWhere, _count: { _all: true } })
    ]);

    return {
        allGrouped: allGrouped || [],
        newGrouped: newGrouped || []
    };
};

export const findSystemShopStats = async ({ from, to } = {}, db = prisma) => {
    const shopCreatedWhere =
        from || to
            ? {
                  createdAt: {
                      ...(from && { gte: from }),
                      ...(to && { lt: to })
                  }
              }
            : {};

    const [grouped, lockedShops, newShopsGrouped] = await Promise.all([
        db.shop.groupBy({ by: ["status"], _count: { _all: true } }),
        db.shop.count({ where: { seller: { account: { status: "LOCKED" } } } }),
        db.shop.groupBy({ by: ["status"], where: shopCreatedWhere, _count: { _all: true } })
    ]);

    const newMap = Object.fromEntries(
        (newShopsGrouped || []).map((r) => [r.status, Number(r._count?._all ?? 0)])
    );
    const newInPeriod = Object.values(newMap).reduce((s, n) => s + n, 0);
    const approvedInPeriod = (newMap.OPEN ?? 0) + (newMap.CLOSED ?? 0);

    return {
        grouped: grouped || [],
        lockedShops: Number(lockedShops ?? 0),
        newInPeriod,
        approvedInPeriod
    };
};

export const findTopStoresDetailed = async (
    { from, to, search, sort = "revenue_desc", limit = 20 } = {},
    db = prisma
) => {
    const { sql: dateSql, params: dateParams } = buildSystemOrderDateWhere({ from, to }, "o");
    const searchTrim = String(search || "").trim();
    const hasSearch = searchTrim.length > 0;
    const likeTerm = `%${searchTrim}%`;

    const orderClause =
        sort === "revenue_asc"
            ? "revenue ASC, completedOrders DESC"
            : sort === "orders_desc"
              ? "totalOrders DESC, revenue DESC"
              : "revenue DESC, completedOrders DESC";

    const limitClause = limit ? `LIMIT ${Number(limit)}` : "";

    return db.$queryRawUnsafe(
        `SELECT s.MaCuaHang AS shopId,
                s.TenCuaHang AS name,
                s.TrangThai AS status,
                a.TrangThai AS accountStatus,
                nb.HoTen AS sellerName,
                COALESCE(ord.totalOrders, 0) AS totalOrders,
                COALESCE(ord.completedOrders, 0) AS completedOrders,
                COALESCE(ord.revenue, 0) AS revenue,
                COALESCE(rev.avgRating, 0) AS averageRating,
                COALESCE(rev.reviewCount, 0) AS reviewCount
         FROM CUA_HANG s
         JOIN NGUOI_BAN nb ON nb.MaNguoiBan = s.NGUOI_BANMaNguoiBan
         JOIN TAI_KHOAN a ON a.MaTaiKhoan = nb.TAI_KHOANMaTaiKhoan
         LEFT JOIN (
             SELECT o.CUA_HANGMaCuaHang AS shopId,
                    COUNT(*) AS totalOrders,
                    COALESCE(SUM(CASE WHEN o.TrangThai = ? THEN 1 ELSE 0 END), 0) AS completedOrders,
                    COALESCE(SUM(CASE WHEN o.TrangThai = ? AND EXISTS (SELECT 1 FROM THANH_TOAN t WHERE t.DON_HANGMaDonHang = o.MaDonHang AND t.TrangThai = ?) THEN ${ORDER_NET_TOTAL_SQL} ELSE 0 END), 0) AS revenue
             FROM DON_HANG o
             WHERE ${dateSql}
             GROUP BY o.CUA_HANGMaCuaHang
         ) ord ON ord.shopId = s.MaCuaHang
         LEFT JOIN (
             SELECT m.CUA_HANGMaCuaHang AS shopId,
                    ROUND(AVG(dg.SoSao), 1) AS avgRating,
                    COUNT(*) AS reviewCount
             FROM DANH_GIA dg
             JOIN MON_AN m ON m.MaMonAn = dg.MON_ANMaMonAn
             GROUP BY m.CUA_HANGMaCuaHang
         ) rev ON rev.shopId = s.MaCuaHang
         ${hasSearch ? "WHERE s.TenCuaHang LIKE ? OR nb.HoTen LIKE ?" : ""}
         ORDER BY ${orderClause}
         ${limitClause}`,
        ORDER_STATUS.COMPLETED,
        ORDER_STATUS.COMPLETED,
        PAYMENT_STATUS.PAID,
        ...dateParams,
        ...(hasSearch ? [likeTerm, likeTerm] : [])
    );
};

export const findSystemOrdersPage = async (
    { from, to, status, paymentMethod, search, page = 1, limit = 10 } = {},
    db = prisma
) => {
    const where = {};
    if (status) where.status = status;
    if (from || to) {
        where.createdAt = {
            ...(from && { gte: from }),
            ...(to && { lt: to })
        };
    }
    if (paymentMethod) {
        where.payments = { some: { method: paymentMethod } };
    }
    const q = String(search || "").trim().replace(/^#/, "");
    if (q) {
        const numericId = Number(q);
        where.OR = [
            ...(Number.isInteger(numericId) && numericId > 0 ? [{ id: numericId }] : []),
            { receiverName: { contains: q } },
            { customer: { fullName: { contains: q } } },
            { shop: { name: { contains: q } } }
        ];
    }

    const [rows, total] = await Promise.all([
        db.order.findMany({
            where,
            include: {
                customer: { select: { id: true, fullName: true } },
                shop: { select: { id: true, name: true } },
                payments: {
                    orderBy: { id: "desc" },
                    take: 1,
                    select: { id: true, method: true, status: true, amount: true }
                }
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit
        }),
        db.order.count({ where })
    ]);

    return { rows, total };
};

export const findSystemOrdersForExport = ({ from, to } = {}, db = prisma) => {
    const where = {};
    if (from || to) {
        where.createdAt = {
            ...(from && { gte: from }),
            ...(to && { lt: to })
        };
    }
    return db.order.findMany({
        where,
        include: {
            customer: { select: { id: true, fullName: true } },
            shop: { select: { id: true, name: true } },
            items: { select: { quantity: true, price: true } },
            payments: {
                orderBy: { id: "desc" },
                include: { refunds: { orderBy: { id: "desc" } } }
            }
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
};

export const findSystemOrdersForCommission = (
    { from, to, shopId, orderId, status, search } = {},
    db = prisma
) => {
    const where = {};
    if (status) where.status = status;
    if (shopId) where.shopId = Number(shopId);
    if (orderId) where.id = Number(orderId);
    if (from || to) {
        where.createdAt = {
            ...(from && { gte: from }),
            ...(to && { lt: to })
        };
    }
    const q = String(search || "").trim().replace(/^#/, "");
    if (q) {
        const numericId = Number(q);
        where.OR = [
            ...(Number.isInteger(numericId) && numericId > 0 ? [{ id: numericId }] : []),
            { receiverName: { contains: q } },
            { customer: { fullName: { contains: q } } },
            { shop: { name: { contains: q } } }
        ];
    }

    return db.order.findMany({
        where,
        include: {
            customer: { select: { id: true, fullName: true } },
            shop: { select: { id: true, name: true, status: true } },
            items: { select: { quantity: true, price: true } },
            payments: {
                orderBy: { id: "desc" },
                include: { refunds: { orderBy: { id: "desc" } } }
            }
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
};

export const findAllShopsForCommission = (db = prisma) => {
    if (typeof db?.shop?.findMany !== "function") return Promise.resolve([]);
    return db.shop.findMany({
        include: {
            seller: {
                select: {
                    fullName: true,
                    account: { select: { status: true } }
                }
            }
        },
        orderBy: { id: "asc" }
    });
};

export const findSystemTransactionsPage = async (
    { from, to, status, paymentMethod, page = 1, limit = 10 } = {},
    db = prisma
) => {
    const where = {};
    if (status) where.status = status;
    if (paymentMethod) where.method = paymentMethod;
    if (from || to) {
        where.order = {
            createdAt: {
                ...(from && { gte: from }),
                ...(to && { lt: to })
            }
        };
    }

    const [rows, total] = await Promise.all([
        db.payment.findMany({
            where,
            include: {
                refunds: { orderBy: { id: "desc" } },
                order: {
                    select: {
                        id: true,
                        status: true,
                        totalAmount: true,
                        receiverName: true,
                        createdAt: true,
                        customer: { select: { id: true, fullName: true } },
                        shop: { select: { id: true, name: true } }
                    }
                }
            },
            orderBy: { id: "desc" },
            skip: (page - 1) * limit,
            take: limit
        }),
        db.payment.count({ where })
    ]);

    return { rows, total };
};

export const findSystemTransactionsForExport = ({ from, to } = {}, db = prisma) => {
    const where = {};
    if (from || to) {
        where.order = {
            createdAt: {
                ...(from && { gte: from }),
                ...(to && { lt: to })
            }
        };
    }
    return db.payment.findMany({
        where,
        include: {
            refunds: { orderBy: { id: "desc" } },
            order: {
                select: {
                    id: true,
                    status: true,
                    totalAmount: true,
                    receiverName: true,
                    createdAt: true,
                    customer: { select: { id: true, fullName: true } },
                    shop: { select: { id: true, name: true } }
                }
            }
        },
        orderBy: { id: "desc" }
    });
};
