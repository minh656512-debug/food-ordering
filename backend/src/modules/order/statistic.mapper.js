import { getPaymentRefunds, isConfirmedRefund } from "./refund.rules.js";
import { toNumber } from "./order.mapper.js";

export const toSeriesPoint = (row) => ({
    period: row.period,
    revenue: toNumber(row.revenue),
    orders: toNumber(row.orders)
});

export const toTopDish = (row) => {
    const quantity = toNumber(row.quantity) ?? 0;
    const revenue = toNumber(row.revenue) ?? 0;
    return {
        dishId: toNumber(row.dishId),
        name: row.name,
        quantity,
        revenue,
        averagePrice: quantity > 0 ? Math.round(revenue / quantity) : 0
    };
};

export const toTopShop = (row) => ({
    shopId: toNumber(row.shopId),
    name: row.name,
    revenue: toNumber(row.revenue),
    orders: toNumber(row.orders)
});

export const toDailyBreakdownRow = (row) => {
    const totalOrders = toNumber(row.totalOrders) ?? 0;
    const successfulOrders = toNumber(row.successfulOrders) ?? 0;
    const cancelledOrders = toNumber(row.cancelledOrders) ?? 0;
    const revenue = toNumber(row.revenue) ?? 0;
    return {
        period: row.period,
        totalOrders,
        successfulOrders,
        cancelledOrders,
        revenue,
        averageOrderValue: successfulOrders > 0 ? Math.round(revenue / successfulOrders) : 0
    };
};

// Tổng hợp từ chuỗi theo kỳ (bổ sung tỷ lệ hủy nếu có orderCounts)
export const toSummary = (series, orderCounts = null) => {
    const totalRevenue = series.reduce((sum, point) => sum + point.revenue, 0);
    const totalOrders = series.reduce((sum, point) => sum + point.orders, 0);
    const base = {
        totalRevenue,
        totalOrders,
        averageOrderValue: totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0
    };
    if (!orderCounts) return base;
    const totalAllOrders = toNumber(orderCounts.totalAllOrders) ?? 0;
    const cancelledOrders = toNumber(orderCounts.cancelledOrders) ?? 0;
    return {
        ...base,
        totalAllOrders,
        cancelledOrders,
        cancelRate:
            totalAllOrders > 0 ? Number(((cancelledOrders / totalAllOrders) * 100).toFixed(1)) : 0
    };
};

// [{ role: "CUSTOMER", _count: { _all: 3 } }] -> { CUSTOMER: 3 }
export const toCountMap = (rows, key) =>
    Object.fromEntries(rows.map((row) => [row[key], row._count._all]));

export const toDetailedTopShop = (row) => {
    const completedOrders = toNumber(row.completedOrders) ?? 0;
    const totalOrders = toNumber(row.totalOrders) ?? 0;
    const revenue = toNumber(row.revenue) ?? 0;
    const effectiveStatus = row.accountStatus === "LOCKED" ? "LOCKED" : row.status;
    return {
        shopId: toNumber(row.shopId),
        name: row.name,
        sellerName: row.sellerName || "—",
        totalOrders,
        completedOrders,
        orders: completedOrders,
        revenue,
        averageRating: row.reviewCount > 0 ? toNumber(row.averageRating) : null,
        reviewCount: toNumber(row.reviewCount) ?? 0,
        status: effectiveStatus,
        rawStatus: row.status
    };
};

export const toAdminOrderRow = (order) => {
    const payment = order.payments?.[0] ?? null;
    return {
        id: order.id,
        status: order.status,
        totalAmount: toNumber(order.totalAmount) ?? 0,
        createdAt: order.createdAt ? order.createdAt.toISOString() : null,
        customerName: order.customer?.fullName || order.receiverName || "Khách lẻ",
        receiverName: order.receiverName,
        shop: order.shop ? { id: order.shop.id, name: order.shop.name } : null,
        paymentMethod: payment?.method ?? null,
        paymentStatus: payment?.status ?? "UNPAID"
    };
};

export const toAdminTransactionRow = (payment) => {
    const ord = payment.order;
    const confirmedRefunds = getPaymentRefunds(payment).filter(isConfirmedRefund);
    const refundAmount = confirmedRefunds.reduce(
        (s, r) => s + (toNumber(r.approvedAmount ?? r.amount) ?? 0),
        0
    );
    const latestRefund = confirmedRefunds[0] || null;
    return {
        id: payment.id,
        transactionCode: payment.transactionId || `GD-${payment.id}`,
        transactionId: payment.transactionId || null,
        orderId: ord?.id ?? payment.orderId,
        customerName: ord?.customer?.fullName || ord?.receiverName || "Khách lẻ",
        shopName: ord?.shop?.name || "—",
        method: payment.method,
        amount: toNumber(payment.amount) ?? 0,
        status: payment.status,
        createdAt: (payment.paidAt || payment.confirmedAt || ord?.createdAt)?.toISOString?.() ?? null,
        refundAmount,
        refundedAt: latestRefund?.refundedAt?.toISOString?.() ?? null
    };
};
