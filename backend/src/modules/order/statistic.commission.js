import prisma from "../../config/prisma.js";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import { getPaymentRefunds, isConfirmedRefund } from "./refund.rules.js";

export const DEFAULT_COMMISSION_RATE = 3;

let ensuredCommissionColumn = false;

/**
 * Đảm bảo cột `TyLeHoaHong` tồn tại trên `DON_HANG` (idempotent, an toàn dưới Prisma mock).
 */
export const ensureCommissionColumn = async (db = prisma) => {
    if (ensuredCommissionColumn) return;
    if (!db || typeof db.$queryRawUnsafe !== "function" || typeof db.$executeRawUnsafe !== "function") {
        ensuredCommissionColumn = true;
        return;
    }

    try {
        const cols = await db.$queryRawUnsafe(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'DON_HANG'
               AND COLUMN_NAME = 'TyLeHoaHong'`
        );
        if (!Array.isArray(cols) || cols.length === 0) {
            await db.$executeRawUnsafe(
                `ALTER TABLE DON_HANG ADD COLUMN TyLeHoaHong DECIMAL(5, 2) NOT NULL DEFAULT 3.00 AFTER PhiDichVu`
            );
        }
        ensuredCommissionColumn = true;
    } catch {
        // Bỏ qua khi chạy với mock test hoặc tài khoản DB không có quyền DDL
    }
};

const toPeriodKey = (value, groupBy = "day") => {
    if (!value) return "";
    const d = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);

    if (groupBy === "month") {
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    }
    if (groupBy === "week") {
        const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
        const day = utc.getUTCDay() || 7;
        utc.setUTCDate(utc.getUTCDate() - day + 1);
        return utc.toISOString().slice(0, 10);
    }
    return d.toISOString().slice(0, 10);
};

/**
 * Đánh giá điều kiện ghi nhận hoa hồng & tính toán số liệu chuẩn cho 1 đơn hàng:
 * - Hợp lệ khi: TrangThai = COMPLETED, có giao dịch PAID, không bị REFUNDED / hoàn tiền.
 * - Doanh thu tính hoa hồng = Giá trị món ăn - Khoản giảm do cửa hàng tài trợ (không tính phí ship, không trừ giảm giá do sàn tài trợ).
 * - Hoa hồng sàn = round(Doanh thu tính hoa hồng * TyLeHoaHong / 100) (mặc định 3%).
 * - Doanh thu cửa hàng được hưởng = Doanh thu tính hoa hồng - Hoa hồng sàn.
 */
export const evaluateOrderCommission = (order) => {
    const payments = Array.isArray(order?.payments) ? order.payments : [];
    const hasPaidPayment = payments.some((p) => p.status === PAYMENT_STATUS.PAID);
    const allRefunds = payments.flatMap((p) => getPaymentRefunds(p));
    const confirmedRefunds = allRefunds.filter(isConfirmedRefund);
    const hasFullRefund = payments.some((p) => p.status === PAYMENT_STATUS.REFUNDED);
    const refundedAmount = confirmedRefunds.length > 0
        ? confirmedRefunds.reduce(
              (sum, r) => sum + Math.max(0, Number(r.approvedAmount ?? r.amount ?? 0)),
              0
          )
        : payments.reduce((sum, p) => {
              if (p.status === PAYMENT_STATUS.REFUNDED) return sum + Math.max(0, Number(p.amount || 0));
              return sum;
          }, 0);
    const confirmedCommissionableRefund = confirmedRefunds.reduce((sum, r) => {
        if (Number(r.commissionableRefundBase || 0) > 0) {
            return sum + Number(r.commissionableRefundBase);
        }
        return sum + Math.max(0, Number(r.refundFoodAmount || r.approvedAmount || r.amount || 0));
    }, 0);

    const resolvedPayment =
        payments.find((p) => p.status === PAYMENT_STATUS.REFUNDED) ||
        payments.find((p) => p.status === PAYMENT_STATUS.PAID) ||
        payments[0] ||
        null;

    const isEligible =
        order?.status === ORDER_STATUS.COMPLETED &&
        (hasPaidPayment || (refundedAmount > 0 && !hasFullRefund)) &&
        !hasFullRefund;

    const itemsSum = (order?.items || []).reduce(
        (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
        0
    );
    const shippingFee = Math.max(0, Number(order?.shippingFee || 0));
    const totalAmount = Math.max(0, Number(order?.totalAmount || 0));
    const hasExplicitFoodSubtotal =
        order?.foodSubtotal !== undefined &&
        order?.foodSubtotal !== null &&
        Number(order.foodSubtotal) > 0;

    const foodSubtotal = hasExplicitFoodSubtotal
        ? Number(order.foodSubtotal)
        : itemsSum > 0
          ? itemsSum
          : Math.max(
                0,
                totalAmount + Number(order?.totalDiscountAmount || 0) - shippingFee
            );

    const platformDiscountAmount = Math.max(0, Number(order?.platformDiscountAmount || 0));
    const storeDiscountAmount =
        order?.storeDiscountAmount !== undefined && order?.storeDiscountAmount !== null
            ? Math.max(0, Number(order.storeDiscountAmount))
            : !hasExplicitFoodSubtotal && itemsSum > 0
              ? Math.max(0, itemsSum + shippingFee - totalAmount - platformDiscountAmount)
              : 0;

    const rawCommissionable = Math.max(0, foodSubtotal - storeDiscountAmount);
    const rawRate =
        order?.commissionRate !== undefined && order?.commissionRate !== null
            ? Number(order.commissionRate)
            : DEFAULT_COMMISSION_RATE;
    const commissionRate = Number.isFinite(rawRate) && rawRate >= 0 ? rawRate : DEFAULT_COMMISSION_RATE;

    const confirmedFoodRefund = confirmedRefunds.reduce((sum, r) => {
        if (Number(r.refundFoodAmount || 0) > 0) {
            return sum + Number(r.refundFoodAmount);
        }
        return sum + Math.max(0, Number(r.approvedAmount ?? r.amount ?? 0));
    }, 0);
    const confirmedRefundCount =
        confirmedRefunds.length > 0 ? confirmedRefunds.length : refundedAmount > 0 ? 1 : 0;

    const commissionableRevenue = isEligible
        ? Math.max(0, rawCommissionable - confirmedCommissionableRefund)
        : 0;
    const netFoodSubtotal = isEligible ? Math.max(0, foodSubtotal - confirmedFoodRefund) : 0;
    const netTotalAmount = isEligible ? Math.max(0, totalAmount - refundedAmount) : 0;
    const platformCommission = isEligible
        ? Math.round((commissionableRevenue * commissionRate) / 100)
        : 0;
    const storeNetEarnings = isEligible
        ? Math.max(0, commissionableRevenue - platformCommission)
        : 0;

    const createdAtIso = order?.createdAt
        ? order.createdAt instanceof Date
            ? order.createdAt.toISOString()
            : new Date(order.createdAt).toISOString()
        : null;

    return {
        id: Number(order?.id),
        createdAt: createdAtIso,
        shopId: order?.shopId ? Number(order.shopId) : order?.shop?.id ? Number(order.shop.id) : null,
        shopName: order?.shop?.name || "—",
        customerName: order?.customer?.fullName || order?.receiverName || "Khách lẻ",
        foodSubtotal,
        netFoodSubtotal,
        storeDiscountAmount,
        platformDiscountAmount,
        shippingFee,
        totalAmount,
        netTotalAmount,
        commissionableRevenue,
        commissionRate,
        platformCommission,
        storeNetEarnings,
        refundedAmount,
        confirmedFoodRefund,
        confirmedRefundCount,
        isEligible,
        paymentMethod: resolvedPayment?.method ?? null,
        paymentStatus:
            resolvedPayment?.status ?? (refundedAmount > 0 ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.UNPAID),
        status: order?.status || "PENDING"
    };
};

/**
 * Tổng hợp toàn bộ số liệu hoa hồng 3%:
 * - Tổng quan KPI (`overview`)
 * - Chuỗi biểu đồ theo ngày / tuần / tháng (`series`)
 * - Bảng theo ngày cho Excel (`dailyBreakdown`)
 * - Bảng phân bổ theo từng cửa hàng (`stores`)
 * - Danh sách chi tiết từng đơn hàng chống trùng lặp (`orderRows`)
 */
export const aggregateCommissionAnalytics = (orders = [], { shops = [], groupBy = "day" } = {}) => {
    const seenOrderIds = new Set();
    const orderRows = [];

    for (const rawOrder of orders || []) {
        if (!rawOrder || rawOrder.id === undefined || rawOrder.id === null) continue;
        const oid = Number(rawOrder.id);
        if (seenOrderIds.has(oid)) continue;
        seenOrderIds.add(oid);
        orderRows.push(evaluateOrderCommission(rawOrder));
    }

    orderRows.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta || b.id - a.id;
    });

    const overview = {
        totalFoodRevenue: 0,
        commissionableRevenue: 0,
        platformCommission: 0,
        storeNetEarnings: 0,
        eligibleOrders: 0,
        totalOrders: orderRows.length,
        totalRefunded: 0,
        refundCount: 0,
        storeDiscountAmount: 0,
        platformDiscountAmount: 0,
        commissionRate: DEFAULT_COMMISSION_RATE
    };

    const seriesMap = new Map();
    const dailyMap = new Map();
    const storeMap = new Map();

    for (const sh of shops || []) {
        const sid = Number(sh.id ?? sh.shopId);
        if (!sid) continue;
        const effectiveStatus =
            sh.seller?.account?.status === "LOCKED" || sh.accountStatus === "LOCKED"
                ? "LOCKED"
                : sh.status || "OPEN";
        storeMap.set(sid, {
            shopId: sid,
            name: sh.name || `Cửa hàng #${sid}`,
            sellerName: sh.seller?.fullName || sh.sellerName || "—",
            status: effectiveStatus,
            totalOrders: 0,
            completedOrders: 0,
            eligibleOrders: 0,
            foodRevenue: 0,
            commissionableRevenue: 0,
            commissionRate: DEFAULT_COMMISSION_RATE,
            platformCommission: 0,
            storeNetEarnings: 0,
            storeDiscountAmount: 0,
            platformDiscountAmount: 0,
            totalRefunded: 0
        });
    }

    for (const row of orderRows) {
        if (row.refundedAmount > 0) {
            overview.totalRefunded += row.refundedAmount;
            overview.refundCount += row.confirmedRefundCount || 1;
        }

        if (row.isEligible) {
            overview.totalFoodRevenue += row.netFoodSubtotal;
            overview.commissionableRevenue += row.commissionableRevenue;
            overview.platformCommission += row.platformCommission;
            overview.storeNetEarnings += row.storeNetEarnings;
            overview.eligibleOrders += 1;
            overview.storeDiscountAmount += row.storeDiscountAmount;
            overview.platformDiscountAmount += row.platformDiscountAmount;
        }

        // Chuỗi theo groupBy (day | week | month)
        const periodKey = toPeriodKey(row.createdAt, groupBy);
        if (periodKey) {
            const pt = seriesMap.get(periodKey) || {
                period: periodKey,
                foodRevenue: 0,
                commissionableRevenue: 0,
                platformCommission: 0,
                storeNetEarnings: 0,
                revenue: 0,
                orders: 0,
                eligibleOrders: 0,
                refundedAmount: 0
            };
            if (row.isEligible) {
                pt.foodRevenue += row.netFoodSubtotal;
                pt.commissionableRevenue += row.commissionableRevenue;
                pt.platformCommission += row.platformCommission;
                pt.storeNetEarnings += row.storeNetEarnings;
                pt.revenue += row.commissionableRevenue;
                pt.orders += 1;
                pt.eligibleOrders += 1;
            }
            pt.refundedAmount += row.refundedAmount;
            seriesMap.set(periodKey, pt);
        }

        // Chi tiết theo từng ngày YYYY-MM-DD (đồng bộ Sheet 4)
        const dayKey = toPeriodKey(row.createdAt, "day");
        if (dayKey) {
            const dPt = dailyMap.get(dayKey) || {
                period: dayKey,
                totalOrders: 0,
                completedOrders: 0,
                eligibleOrders: 0,
                cancelledOrders: 0,
                foodRevenue: 0,
                commissionableRevenue: 0,
                platformCommission: 0,
                storeNetEarnings: 0,
                grossRevenue: 0,
                refundedAmount: 0,
                netRevenue: 0
            };
            dPt.totalOrders += 1;
            if (row.status === ORDER_STATUS.COMPLETED) dPt.completedOrders += 1;
            if (row.status === ORDER_STATUS.CANCELLED || row.status === ORDER_STATUS.REJECTED) {
                dPt.cancelledOrders += 1;
            }
            if (row.isEligible) {
                dPt.eligibleOrders += 1;
                dPt.foodRevenue += row.netFoodSubtotal;
                dPt.commissionableRevenue += row.commissionableRevenue;
                dPt.platformCommission += row.platformCommission;
                dPt.storeNetEarnings += row.storeNetEarnings;
                dPt.netRevenue += row.netTotalAmount;
            }
            dPt.refundedAmount += row.refundedAmount;
            dPt.grossRevenue = dPt.netRevenue + dPt.refundedAmount;
            dailyMap.set(dayKey, dPt);
        }

        // Tổng hợp theo từng cửa hàng
        if (row.shopId) {
            const st = storeMap.get(row.shopId) || {
                shopId: row.shopId,
                name: row.shopName,
                sellerName: "—",
                status: "OPEN",
                totalOrders: 0,
                completedOrders: 0,
                eligibleOrders: 0,
                foodRevenue: 0,
                commissionableRevenue: 0,
                commissionRate: DEFAULT_COMMISSION_RATE,
                platformCommission: 0,
                storeNetEarnings: 0,
                storeDiscountAmount: 0,
                platformDiscountAmount: 0,
                totalRefunded: 0
            };
            st.totalOrders += 1;
            if (row.status === ORDER_STATUS.COMPLETED) st.completedOrders += 1;
            if (row.isEligible) {
                st.eligibleOrders += 1;
                st.foodRevenue += row.netFoodSubtotal;
                st.commissionableRevenue += row.commissionableRevenue;
                st.platformCommission += row.platformCommission;
                st.storeNetEarnings += row.storeNetEarnings;
                st.storeDiscountAmount += row.storeDiscountAmount;
                st.platformDiscountAmount += row.platformDiscountAmount;
            }
            st.totalRefunded += row.refundedAmount;
            storeMap.set(row.shopId, st);
        }
    }

    const series = [...seriesMap.values()].sort((a, b) => a.period.localeCompare(b.period));
    const dailyBreakdown = [...dailyMap.values()].sort((a, b) => a.period.localeCompare(b.period));
    const stores = [...storeMap.values()].sort(
        (a, b) =>
            b.platformCommission - a.platformCommission ||
            b.commissionableRevenue - a.commissionableRevenue ||
            a.shopId - b.shopId
    );

    return { overview, series, dailyBreakdown, stores, orderRows };
};
