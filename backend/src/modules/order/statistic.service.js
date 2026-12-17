import { getSellerShop } from "./order.access.js";
import AppError from "../../common/utils/AppError.js";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { ROLES } from "../../common/constants/roles.js";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import { buildAdminSystemExcelWorkbook } from "./statistic.admin.excel.js";
import { buildRevenueExcelWorkbook } from "./statistic.excel.js";
import * as statisticMapper from "./statistic.mapper.js";
import * as statisticRepository from "./statistic.repository.js";
import {
    aggregateCommissionAnalytics,
    DEFAULT_COMMISSION_RATE,
    ensureCommissionColumn
} from "./statistic.commission.js";
import { ensureRefundSchema } from "./refund.repository.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = { day: 30, week: 84, month: 365 };
const ADMIN_DEFAULT_RANGE_DAYS = { day: 7, week: 84, month: 365 };
const TOP_LIMIT = 5;

const isoDate = (date) => date.toISOString().slice(0, 10);

// Đổi from/to (YYYY-MM-DD, "to" tính cả ngày đó) thành khoảng [from, toExclusive).
// Bỏ trống thì lấy khoảng mặc định kết thúc ở hết ngày hôm nay.
const resolveRange = ({ groupBy = "day", from, to }, defaults = DEFAULT_RANGE_DAYS) => {
    const toExclusive = to
        ? new Date(new Date(`${to}T00:00:00.000Z`).getTime() + DAY_MS)
        : new Date(new Date(`${isoDate(new Date())}T00:00:00.000Z`).getTime() + DAY_MS);
    const fromDate = from
        ? new Date(`${from}T00:00:00.000Z`)
        : new Date(toExclusive.getTime() - defaults[groupBy] * DAY_MS);
    return {
        from: fromDate,
        to: toExclusive,
        label: { from: isoDate(fromDate), to: isoDate(new Date(toExclusive.getTime() - DAY_MS)) }
    };
};

const resolveAdminRange = (query = {}) => {
    const groupBy = query.groupBy || query.period || "day";
    const from = query.startDate || query.from;
    const to = query.endDate || query.to;
    const range = resolveRange({ groupBy, from, to }, ADMIN_DEFAULT_RANGE_DAYS);
    return { groupBy, range };
};

const getPreviousRange = (range) => {
    const durationMs = Math.max(DAY_MS, range.to.getTime() - range.from.getTime());
    const prevFrom = new Date(range.from.getTime() - durationMs);
    const prevTo = new Date(range.from.getTime());
    return {
        from: prevFrom,
        to: prevTo,
        label: { from: isoDate(prevFrom), to: isoDate(new Date(prevTo.getTime() - DAY_MS)) }
    };
};

const calcGrowthPercent = (current, previous) => {
    if (previous === null || previous === undefined || Number(previous) <= 0) return null;
    return Number((((Number(current) - Number(previous)) / Number(previous)) * 100).toFixed(1));
};

const buildAccountSummary = ({ allGrouped = [], newGrouped = [] }) => {
    const byRoleMap = new Map();
    [ROLES.CUSTOMER, ROLES.SELLER, ROLES.ADMIN].forEach((r) => {
        byRoleMap.set(r, { role: r, total: 0, newInPeriod: 0, active: 0, locked: 0, pendingApproval: 0 });
    });

    allGrouped.forEach((row) => {
        const entry = byRoleMap.get(row.role) || {
            role: row.role,
            total: 0,
            newInPeriod: 0,
            active: 0,
            locked: 0,
            pendingApproval: 0
        };
        const cnt = Number(row._count?._all ?? 0);
        entry.total += cnt;
        if (row.status === "ACTIVE") entry.active += cnt;
        else if (row.status === "LOCKED") entry.locked += cnt;
        else if (row.status === "PENDING_APPROVAL") entry.pendingApproval += cnt;
        byRoleMap.set(row.role, entry);
    });

    newGrouped.forEach((row) => {
        const entry = byRoleMap.get(row.role);
        if (entry) entry.newInPeriod += Number(row._count?._all ?? 0);
    });

    const byRole = [...byRoleMap.values()];
    const cust = byRoleMap.get(ROLES.CUSTOMER);
    const sel = byRoleMap.get(ROLES.SELLER);
    const adm = byRoleMap.get(ROLES.ADMIN);

    return {
        total: byRole.reduce((s, r) => s + r.total, 0),
        customers: cust.total,
        sellers: sel.total,
        admins: adm.total,
        active: byRole.reduce((s, r) => s + r.active, 0),
        locked: byRole.reduce((s, r) => s + r.locked, 0),
        pendingApproval: byRole.reduce((s, r) => s + r.pendingApproval, 0),
        newInPeriod: byRole.reduce((s, r) => s + r.newInPeriod, 0),
        newCustomersInPeriod: cust.newInPeriod,
        newSellersInPeriod: sel.newInPeriod,
        byRole
    };
};

const buildOrderBreakdown = (orderRows = []) => {
    const counts = statisticMapper.toCountMap(orderRows, "status");
    const byStatus = Object.fromEntries(
        Object.values(ORDER_STATUS).map((status) => [status, Number(counts[status] ?? 0)])
    );
    const completed = byStatus[ORDER_STATUS.COMPLETED] ?? 0;
    const cancelled = byStatus[ORDER_STATUS.CANCELLED] ?? 0;
    const rejected = byStatus[ORDER_STATUS.REJECTED] ?? 0;
    const processing =
        (byStatus[ORDER_STATUS.PENDING] ?? 0) +
        (byStatus[ORDER_STATUS.CONFIRMED] ?? 0) +
        (byStatus[ORDER_STATUS.PREPARING] ?? 0) +
        (byStatus[ORDER_STATUS.DELIVERING] ?? 0);
    const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

    return { total, completed, processing, cancelled, rejected, byStatus };
};

const buildPaymentSummary = (paymentStats, totalRefunded) => {
    const statusMap = Object.fromEntries(
        (paymentStats?.byStatus || []).map((r) => [r.status, r.count])
    );
    const paid = statusMap.PAID ?? 0;
    const failed = statusMap.FAILED ?? 0;
    const pending = statusMap.UNPAID ?? 0;
    const refunded = statusMap.REFUNDED ?? 0;
    const total = (paymentStats?.byStatus || []).reduce((s, r) => s + r.count, 0);
    return {
        total,
        paid,
        failed,
        pending,
        refunded,
        totalRefunded,
        byMethod: paymentStats?.byMethod || []
    };
};

const buildShopSummary = (shopStats) => {
    const counts = statisticMapper.toCountMap(shopStats?.grouped || [], "status");
    return {
        total: Object.values(counts).reduce((a, b) => a + b, 0),
        open: counts[SHOP_STATUS.OPEN] ?? 0,
        closed: counts[SHOP_STATUS.CLOSED] ?? 0,
        pendingApproval: counts[SHOP_STATUS.PENDING_APPROVAL] ?? 0,
        rejected: counts[SHOP_STATUS.REJECTED] ?? 0,
        locked: Number(shopStats?.lockedShops ?? 0),
        newInPeriod: Number(shopStats?.newInPeriod ?? 0),
        approvedInPeriod: Number(shopStats?.approvedInPeriod ?? 0)
    };
};

// Điều chỉnh món bán chạy khi có hoàn tiền một phần đã xác minh (có danh sách món hoàn)
const applyPartialRefundsToTopDishes = (mappedDishes, partialRefunds = []) => {
    if (!Array.isArray(partialRefunds) || partialRefunds.length === 0) return mappedDishes;
    const dishMap = new Map(mappedDishes.map((d) => [Number(d.dishId), { ...d }]));
    let adjusted = false;

    for (const rf of partialRefunds) {
        let items = [];
        try {
            const raw = rf?.refundItemsJson;
            items = typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : [];
        } catch {
            items = [];
        }
        if (!Array.isArray(items) || items.length === 0) continue;
        for (const it of items) {
            const did = Number(it.dishId);
            const entry = dishMap.get(did);
            if (!entry) continue;
            const qty = Math.max(0, Number(it.quantity || 0));
            const amt =
                Number(it.amount || 0) > 0
                    ? Number(it.amount)
                    : Math.max(0, Number(it.unitPrice || entry.averagePrice || 0) * qty);
            entry.quantity = Math.max(0, entry.quantity - qty);
            entry.revenue = Math.max(0, entry.revenue - amt);
            entry.averagePrice = entry.quantity > 0 ? Math.round(entry.revenue / entry.quantity) : 0;
            adjusted = true;
        }
    }

    if (!adjusted) return mappedDishes;
    return [...dishMap.values()]
        .filter((d) => d.quantity > 0 || d.revenue > 0)
        .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue);
};

// Hàm dùng chung cho cả API xem thống kê và API xuất Excel để đảm bảo đồng bộ 100% số liệu.
export const buildShopRevenueReport = async (
    shop,
    query = {},
    { includeExportDetails = false } = {}
) => {
    await ensureCommissionColumn();
    await ensureRefundSchema();
    const groupBy = query.groupBy || "day";
    const range = resolveRange({ groupBy, from: query.from, to: query.to });
    const filters = { shopId: shop.id, from: range.from, to: range.to };

    const tasks = [
        statisticRepository.findRevenueSeries(filters, groupBy),
        statisticRepository.findTopDishes(filters, TOP_LIMIT),
        statisticRepository.findShopOrderCounts(filters),
        typeof statisticRepository.findShopVoucherCostBreakdown === "function"
            ? statisticRepository.findShopVoucherCostBreakdown(filters).catch(() => null)
            : Promise.resolve(null),
        typeof statisticRepository.findShopConfirmedPartialRefunds === "function"
            ? statisticRepository.findShopConfirmedPartialRefunds(filters).catch(() => [])
            : Promise.resolve([])
    ];

    if (includeExportDetails) {
        tasks.push(
            statisticRepository.findDailyOrderBreakdown(filters),
            statisticRepository.findShopOrdersForExport(filters)
        );
    }

    const [
        seriesRows,
        topDishes,
        orderCounts,
        voucherBreakdown,
        partialRefunds,
        dailyBreakdownRows,
        orders
    ] = await Promise.all(tasks);
    const series = seriesRows.map(statisticMapper.toSeriesPoint);
    const baseSummary = statisticMapper.toSummary(series, orderCounts);
    const adjustedTopDishes = applyPartialRefundsToTopDishes(
        topDishes.map(statisticMapper.toTopDish),
        partialRefunds
    );

    return {
        shopId: shop.id,
        shopName: shop.name,
        groupBy,
        range: range.label,
        summary: {
            ...baseSummary,
            commissionRate: DEFAULT_COMMISSION_RATE,
            ...(voucherBreakdown
                ? {
                      grossFoodRevenue: voucherBreakdown.grossFoodRevenue,
                      storeDiscountCost: voucherBreakdown.storeDiscountCost,
                      commissionableRevenue: voucherBreakdown.commissionableRevenue,
                      platformCommission: voucherBreakdown.platformCommission,
                      refundedAmount: voucherBreakdown.refundedAmount ?? 0,
                      storeRefundedAmount: voucherBreakdown.storeRefundedAmount ?? 0,
                      commissionAdjusted: voucherBreakdown.commissionAdjusted ?? 0,
                      refundCount: voucherBreakdown.refundCount ?? 0
                  }
                : {})
        },
        series,
        topDishes: adjustedTopDishes,
        ...(includeExportDetails
            ? {
                  dailyBreakdown: (dailyBreakdownRows || []).map(statisticMapper.toDailyBreakdownRow),
                  orders: orders || []
              }
            : {})
    };
};

// Thống kê doanh thu của một cửa hàng. Người bán chỉ xem được cửa hàng của mình.
export const getShopRevenue = async (sellerId, shopId, query) => {
    const shop = await getSellerShop(sellerId);
    if (shop.id !== shopId) {
        throw new AppError(403, "FORBIDDEN", "Bạn chỉ xem được thống kê của cửa hàng mình");
    }

    return buildShopRevenueReport(shop, query);
};

// Xuất báo cáo doanh thu Excel (.xlsx 4 sheet) cho cửa hàng của người bán đang đăng nhập.
export const exportShopRevenue = async (sellerId, query = {}) => {
    const shop = await getSellerShop(sellerId);
    if (query.shopId && Number(query.shopId) !== shop.id) {
        throw new AppError(403, "FORBIDDEN", "Bạn chỉ được xuất báo cáo của cửa hàng mình");
    }

    const from = query.startDate || query.from;
    const to = query.endDate || query.to;
    const report = await buildShopRevenueReport(
        shop,
        { groupBy: "day", from, to },
        { includeExportDetails: true }
    );

    if (report.orders.length === 0 && report.summary.totalOrders === 0) {
        throw new AppError(
            404,
            "NO_EXPORT_DATA",
            "Không có dữ liệu để xuất trong khoảng thời gian này"
        );
    }

    return buildRevenueExcelWorkbook(report, { preset: query.preset });
};

// Thống kê toàn hệ thống cho quản trị viên: tổng hợp doanh thu, hoa hồng 3%, đơn hàng, cửa hàng, người dùng, giao dịch & tăng trưởng
export const getSystemStatistics = async (query = {}) => {
    await ensureCommissionColumn();
    await ensureRefundSchema();
    const { groupBy, range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const rangeFilters = { from: range.from, to: range.to };
    const prevFilters = { from: previousRange.from, to: previousRange.to };

    const [
        currRev,
        prevRev,
        allTimeRev,
        currOrderRows,
        prevOrderRows,
        shopStats,
        prevShopStats,
        accountStats,
        prevAccountStats,
        paymentStats,
        seriesRows,
        dailyBreakdown,
        topShopRows,
        recentOrdersPage,
        recentTxPage,
        voucherCostSummary,
        currCommissionOrders,
        prevCommissionOrders,
        allShops
    ] = await Promise.all([
        statisticRepository.findSystemRevenueBreakdown(rangeFilters),
        statisticRepository.findSystemRevenueBreakdown(prevFilters),
        statisticRepository.findRevenueTotals({}),
        statisticRepository.findSystemOrderCountsByStatus(rangeFilters),
        statisticRepository.findSystemOrderCountsByStatus(prevFilters),
        statisticRepository.findSystemShopStats(rangeFilters),
        statisticRepository.findSystemShopStats(prevFilters),
        statisticRepository.findSystemAccountStats(rangeFilters),
        statisticRepository.findSystemAccountStats(prevFilters),
        statisticRepository.findSystemPaymentStats(rangeFilters),
        statisticRepository.findRevenueSeries(rangeFilters, groupBy),
        statisticRepository.findSystemDailyBreakdown(rangeFilters),
        statisticRepository.findTopStoresDetailed({
            ...rangeFilters,
            search: query.search,
            sort: query.sort,
            limit: 10
        }),
        statisticRepository.findSystemOrdersPage({
            ...rangeFilters,
            status: query.status,
            paymentMethod: query.paymentMethod,
            page: 1,
            limit: 8
        }),
        statisticRepository.findSystemTransactionsPage({
            ...rangeFilters,
            page: 1,
            limit: 8
        }),
        typeof statisticRepository.findSystemVoucherCostSummary === "function"
            ? statisticRepository.findSystemVoucherCostSummary(rangeFilters)
            : Promise.resolve({
                  platformSubsidyCost: 0,
                  storeDiscountCost: 0,
                  platformVoucherUsages: 0,
                  storeVoucherUsages: 0
              }),
        typeof statisticRepository.findSystemOrdersForCommission === "function"
            ? statisticRepository.findSystemOrdersForCommission(rangeFilters)
            : Promise.resolve([]),
        typeof statisticRepository.findSystemOrdersForCommission === "function"
            ? statisticRepository.findSystemOrdersForCommission(prevFilters)
            : Promise.resolve([]),
        typeof statisticRepository.findAllShopsForCommission === "function"
            ? statisticRepository.findAllShopsForCommission()
            : Promise.resolve([])
    ]);

    const currCommission = aggregateCommissionAnalytics(currCommissionOrders || [], {
        shops: allShops || [],
        groupBy
    });
    const prevCommission = aggregateCommissionAnalytics(prevCommissionOrders || [], {
        shops: allShops || [],
        groupBy
    });

    const commissionSeriesMap = new Map(
        (currCommission.series || []).map((pt) => [pt.period, pt])
    );
    const rawSeries = (seriesRows || []).map(statisticMapper.toSeriesPoint);
    const series =
        rawSeries.length > 0
            ? rawSeries.map((pt) => {
                  const cm = commissionSeriesMap.get(pt.period);
                  return {
                      ...pt,
                      foodRevenue: cm?.foodRevenue ?? pt.revenue,
                      commissionableRevenue: cm?.commissionableRevenue ?? pt.revenue,
                      platformCommission:
                          cm?.platformCommission ??
                          Math.round((pt.revenue * DEFAULT_COMMISSION_RATE) / 100),
                      storeNetEarnings:
                          cm?.storeNetEarnings ??
                          Math.max(
                              0,
                              pt.revenue - Math.round((pt.revenue * DEFAULT_COMMISSION_RATE) / 100)
                          ),
                      eligibleOrders: cm?.eligibleOrders ?? pt.orders
                  };
              })
            : currCommission.series;

    const commissionDailyMap = new Map(
        (currCommission.dailyBreakdown || []).map((d) => [d.period, d])
    );
    const enrichedDailyBreakdown = (dailyBreakdown || []).map((d) => {
        const cm = commissionDailyMap.get(d.period);
        return {
            ...d,
            eligibleOrders: cm?.eligibleOrders ?? d.completedOrders ?? 0,
            foodRevenue: cm?.foodRevenue ?? 0,
            commissionableRevenue: cm?.commissionableRevenue ?? 0,
            platformCommission: cm?.platformCommission ?? 0,
            storeNetEarnings: cm?.storeNetEarnings ?? 0
        };
    });

    const orders = buildOrderBreakdown(currOrderRows);
    const prevOrders = buildOrderBreakdown(prevOrderRows);
    const shops = buildShopSummary(shopStats);
    const prevShops = buildShopSummary(prevShopStats);
    const users = buildAccountSummary(accountStats);
    const prevUsers = buildAccountSummary(prevAccountStats);
    const payments = buildPaymentSummary(paymentStats, currRev.totalRefunded);

    const grossRevenue = currRev.netRevenue + currRev.totalRefunded;
    const revenueGrowth = calcGrowthPercent(currRev.netRevenue, prevRev.netRevenue);
    const ordersGrowth = calcGrowthPercent(orders.total, prevOrders.total);
    const shopsGrowth = calcGrowthPercent(shops.newInPeriod, prevShops.newInPeriod);
    const customersGrowth = calcGrowthPercent(
        users.newCustomersInPeriod,
        prevUsers.newCustomersInPeriod
    );

    const rangeSummary = statisticMapper.toSummary(series);

    return {
        users: {
            ...users,
            previousNewCustomersInPeriod: prevUsers.newCustomersInPeriod,
            customerGrowthPercent: customersGrowth
        },
        shops: {
            ...shops,
            previousNewInPeriod: prevShops.newInPeriod,
            growthPercent: shopsGrowth
        },
        orders: {
            ...orders,
            previousTotal: prevOrders.total,
            growthPercent: ordersGrowth
        },
        revenue: {
            grossRevenue,
            paidRevenue: currRev.paidRevenue,
            totalRefunded: currRev.totalRefunded,
            refundCount: currRev.refundCount,
            netRevenue: currRev.netRevenue,
            totalRevenue: grossRevenue,
            completedOrders: currRev.completedPaidOrders,
            allTimeRevenue: Number(allTimeRev?.revenue ?? 0),
            previousNetRevenue: prevRev.netRevenue,
            growthPercent: revenueGrowth
        },
        commission: {
            ...currCommission.overview,
            totalRefunded:
                currCommission.overview.totalRefunded > 0
                    ? currCommission.overview.totalRefunded
                    : currRev.totalRefunded,
            refundCount:
                currCommission.overview.refundCount > 0
                    ? currCommission.overview.refundCount
                    : currRev.refundCount,
            previousPlatformCommission: prevCommission.overview.platformCommission,
            previousCommissionableRevenue: prevCommission.overview.commissionableRevenue,
            commissionGrowthPercent: calcGrowthPercent(
                currCommission.overview.platformCommission,
                prevCommission.overview.platformCommission
            )
        },
        commissionSeries: currCommission.series,
        storeCommissions: currCommission.stores.slice(0, 10),
        payments,
        voucherSubsidy: voucherCostSummary,
        growth: {
            revenue: revenueGrowth,
            orders: ordersGrowth,
            shops: shopsGrowth,
            customers: customersGrowth,
            commission: calcGrowthPercent(
                currCommission.overview.platformCommission,
                prevCommission.overview.platformCommission
            ),
            previousRange: previousRange.label
        },
        groupBy,
        range: range.label,
        previousRange: previousRange.label,
        rangeSummary,
        previousSeriesSummary: {
            totalRevenue: prevRev.netRevenue,
            totalOrders: prevRev.completedPaidOrders
        },
        series,
        dailyBreakdown: enrichedDailyBreakdown,
        topShops: (topShopRows || []).map(statisticMapper.toDetailedTopShop),
        recentOrders: (recentOrdersPage?.rows || []).map(statisticMapper.toAdminOrderRow),
        recentOrdersPagination: {
            page: 1,
            limit: 8,
            total: recentOrdersPage?.total ?? 0,
            totalPages: Math.max(1, Math.ceil((recentOrdersPage?.total ?? 0) / 8))
        },
        recentTransactions: (recentTxPage?.rows || []).map(statisticMapper.toAdminTransactionRow),
        recentTransactionsPagination: {
            page: 1,
            limit: 8,
            total: recentTxPage?.total ?? 0,
            totalPages: Math.max(1, Math.ceil((recentTxPage?.total ?? 0) / 8))
        }
    };
};

export const getAdminRevenueStats = async (query = {}) => {
    await ensureRefundSchema();
    const { groupBy, range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const rangeFilters = { from: range.from, to: range.to };
    const [currRev, prevRev, seriesRows, dailyBreakdown] = await Promise.all([
        statisticRepository.findSystemRevenueBreakdown(rangeFilters),
        statisticRepository.findSystemRevenueBreakdown({
            from: previousRange.from,
            to: previousRange.to
        }),
        statisticRepository.findRevenueSeries(rangeFilters, groupBy),
        statisticRepository.findSystemDailyBreakdown(rangeFilters)
    ]);
    const series = (seriesRows || []).map(statisticMapper.toSeriesPoint);
    const grossRevenue = currRev.netRevenue + currRev.totalRefunded;
    return {
        groupBy,
        range: range.label,
        previousRange: previousRange.label,
        revenue: {
            grossRevenue,
            paidRevenue: currRev.paidRevenue,
            totalRefunded: currRev.totalRefunded,
            refundCount: currRev.refundCount,
            netRevenue: currRev.netRevenue,
            completedOrders: currRev.completedPaidOrders,
            previousNetRevenue: prevRev.netRevenue,
            growthPercent: calcGrowthPercent(currRev.netRevenue, prevRev.netRevenue)
        },
        rangeSummary: statisticMapper.toSummary(series),
        previousSeriesSummary: {
            totalRevenue: prevRev.netRevenue,
            totalOrders: prevRev.completedPaidOrders
        },
        series,
        dailyBreakdown
    };
};

export const getAdminOrderStats = async (query = {}) => {
    const { range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const [currRows, prevRows] = await Promise.all([
        statisticRepository.findSystemOrderCountsByStatus({ from: range.from, to: range.to }),
        statisticRepository.findSystemOrderCountsByStatus({
            from: previousRange.from,
            to: previousRange.to
        })
    ]);
    const orders = buildOrderBreakdown(currRows);
    const prevOrders = buildOrderBreakdown(prevRows);
    return {
        range: range.label,
        ...orders,
        previousTotal: prevOrders.total,
        growthPercent: calcGrowthPercent(orders.total, prevOrders.total)
    };
};

export const getAdminStoreStats = async (query = {}) => {
    const { range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const [currStats, prevStats] = await Promise.all([
        statisticRepository.findSystemShopStats({ from: range.from, to: range.to }),
        statisticRepository.findSystemShopStats({ from: previousRange.from, to: previousRange.to })
    ]);
    const shops = buildShopSummary(currStats);
    const prevShops = buildShopSummary(prevStats);
    return {
        range: range.label,
        ...shops,
        previousNewInPeriod: prevShops.newInPeriod,
        growthPercent: calcGrowthPercent(shops.newInPeriod, prevShops.newInPeriod)
    };
};

export const getAdminUserStats = async (query = {}) => {
    const { range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const [currStats, prevStats] = await Promise.all([
        statisticRepository.findSystemAccountStats({ from: range.from, to: range.to }),
        statisticRepository.findSystemAccountStats({ from: previousRange.from, to: previousRange.to })
    ]);
    const users = buildAccountSummary(currStats);
    const prevUsers = buildAccountSummary(prevStats);
    return {
        range: range.label,
        ...users,
        previousNewCustomersInPeriod: prevUsers.newCustomersInPeriod,
        customerGrowthPercent: calcGrowthPercent(
            users.newCustomersInPeriod,
            prevUsers.newCustomersInPeriod
        )
    };
};

export const getAdminPaymentStats = async (query = {}) => {
    await ensureRefundSchema();
    const { range } = resolveAdminRange(query);
    const rangeFilters = { from: range.from, to: range.to };
    const [paymentStats, revStats, pageResult] = await Promise.all([
        statisticRepository.findSystemPaymentStats(rangeFilters),
        statisticRepository.findSystemRevenueBreakdown(rangeFilters),
        statisticRepository.findSystemTransactionsPage({
            ...rangeFilters,
            status: query.status,
            paymentMethod: query.paymentMethod,
            page: query.page || 1,
            limit: query.limit || 10
        })
    ]);
    const summary = buildPaymentSummary(paymentStats, revStats.totalRefunded);
    const page = query.page || 1;
    const limit = query.limit || 10;
    return {
        range: range.label,
        ...summary,
        items: (pageResult?.rows || []).map(statisticMapper.toAdminTransactionRow),
        pagination: {
            page,
            limit,
            total: pageResult?.total ?? 0,
            totalPages: Math.max(1, Math.ceil((pageResult?.total ?? 0) / limit))
        }
    };
};

export const getAdminTopStores = async (query = {}) => {
    await ensureRefundSchema();
    const { range } = resolveAdminRange(query);
    const rows = await statisticRepository.findTopStoresDetailed({
        from: range.from,
        to: range.to,
        search: query.search,
        sort: query.sort || "revenue_desc",
        limit: query.limit || 20
    });
    return {
        range: range.label,
        items: (rows || []).map(statisticMapper.toDetailedTopShop)
    };
};

export const getAdminRecentOrders = async (query = {}) => {
    const { range } = resolveAdminRange(query);
    const page = query.page || 1;
    const limit = query.limit || 10;
    const { rows, total } = await statisticRepository.findSystemOrdersPage({
        from: range.from,
        to: range.to,
        status: query.status,
        paymentMethod: query.paymentMethod,
        search: query.search,
        page,
        limit
    });
    return {
        range: range.label,
        items: (rows || []).map(statisticMapper.toAdminOrderRow),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit))
        }
    };
};

export const getAdminCommissionStats = async (query = {}) => {
    await ensureCommissionColumn();
    await ensureRefundSchema();
    const { groupBy, range } = resolveAdminRange(query);
    const previousRange = getPreviousRange(range);
    const rangeFilters = { from: range.from, to: range.to };
    const prevFilters = { from: previousRange.from, to: previousRange.to };

    const [currOrders, prevOrders, allShops] = await Promise.all([
        statisticRepository.findSystemOrdersForCommission(rangeFilters),
        statisticRepository.findSystemOrdersForCommission(prevFilters),
        statisticRepository.findAllShopsForCommission()
    ]);

    const curr = aggregateCommissionAnalytics(currOrders || [], {
        shops: allShops || [],
        groupBy
    });
    const prev = aggregateCommissionAnalytics(prevOrders || [], {
        shops: allShops || [],
        groupBy
    });

    return {
        commissionRate: DEFAULT_COMMISSION_RATE,
        groupBy,
        range: range.label,
        previousRange: previousRange.label,
        overview: {
            ...curr.overview,
            previousPlatformCommission: prev.overview.platformCommission,
            previousCommissionableRevenue: prev.overview.commissionableRevenue,
            commissionGrowthPercent: calcGrowthPercent(
                curr.overview.platformCommission,
                prev.overview.platformCommission
            )
        },
        series: curr.series,
        dailyBreakdown: curr.dailyBreakdown
    };
};

export const getAdminStoreCommissions = async (query = {}) => {
    await ensureCommissionColumn();
    await ensureRefundSchema();
    const { range } = resolveAdminRange(query);
    const rangeFilters = { from: range.from, to: range.to };

    const [orders, allShops] = await Promise.all([
        statisticRepository.findSystemOrdersForCommission(rangeFilters),
        statisticRepository.findAllShopsForCommission()
    ]);

    const analytics = aggregateCommissionAnalytics(orders || [], {
        shops: allShops || [],
        groupBy: "day"
    });

    const q = String(query.search || "").trim().toLowerCase();
    let stores = analytics.stores;
    if (q) {
        stores = stores.filter(
            (st) =>
                st.name.toLowerCase().includes(q) ||
                st.sellerName.toLowerCase().includes(q) ||
                String(st.shopId) === q
        );
    }

    const sort = query.sort || "commission_desc";
    stores = [...stores].sort((a, b) => {
        if (sort === "commission_asc") return a.platformCommission - b.platformCommission;
        if (sort === "revenue_desc") return b.commissionableRevenue - a.commissionableRevenue;
        if (sort === "revenue_asc") return a.commissionableRevenue - b.commissionableRevenue;
        if (sort === "orders_desc") return b.eligibleOrders - a.eligibleOrders || b.platformCommission - a.platformCommission;
        return b.platformCommission - a.platformCommission || b.commissionableRevenue - a.commissionableRevenue;
    });

    const page = Number(query.page || 1);
    const limit = Number(query.limit || 10);
    const total = stores.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;

    return {
        range: range.label,
        commissionRate: DEFAULT_COMMISSION_RATE,
        summary: analytics.overview,
        items: stores.slice(startIdx, startIdx + limit),
        pagination: {
            page: safePage,
            limit,
            total,
            totalPages
        }
    };
};

export const getAdminOrderCommissions = async (query = {}) => {
    await ensureCommissionColumn();
    await ensureRefundSchema();
    const { range } = resolveAdminRange(query);
    const orders = await statisticRepository.findSystemOrdersForCommission({
        from: range.from,
        to: range.to,
        shopId: query.shopId,
        orderId: query.orderId,
        status: query.status,
        search: query.search
    });

    const analytics = aggregateCommissionAnalytics(orders || [], { groupBy: "day" });

    let rows = analytics.orderRows;
    if (query.onlyEligible) {
        rows = rows.filter((r) => r.isEligible);
    }
    if (query.shopId) {
        const sid = Number(query.shopId);
        rows = rows.filter((r) => r.shopId === sid);
    }
    if (query.orderId) {
        const oid = Number(query.orderId);
        rows = rows.filter((r) => r.id === oid);
    }
    if (query.status) {
        rows = rows.filter((r) => r.status === query.status);
    }
    const q = String(query.search || "").trim().replace(/^#/, "").toLowerCase();
    if (q) {
        rows = rows.filter(
            (r) =>
                String(r.id).includes(q) ||
                r.shopName.toLowerCase().includes(q) ||
                r.customerName.toLowerCase().includes(q)
        );
    }

    const page = Number(query.page || 1);
    const limit = Number(query.limit || 10);
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;

    return {
        range: range.label,
        commissionRate: DEFAULT_COMMISSION_RATE,
        summary: analytics.overview,
        items: rows.slice(startIdx, startIdx + limit),
        pagination: {
            page: safePage,
            limit,
            total,
            totalPages
        }
    };
};

export const exportSystemStatisticsExcel = async (query = {}) => {
    await ensureCommissionColumn();
    const { range } = resolveAdminRange(query);
    const rangeFilters = { from: range.from, to: range.to };
    const [systemStats, allStores, ordersForExport, allShopsForCommission] = await Promise.all([
        getSystemStatistics(query),
        statisticRepository.findTopStoresDetailed({ ...rangeFilters, sort: "revenue_desc", limit: null }),
        statisticRepository.findSystemOrdersForExport(rangeFilters),
        typeof statisticRepository.findAllShopsForCommission === "function"
            ? statisticRepository.findAllShopsForCommission()
            : Promise.resolve([])
    ]);

    const commissionAnalytics = aggregateCommissionAnalytics(ordersForExport || [], {
        shops: allShopsForCommission || [],
        groupBy: "day"
    });

    return buildAdminSystemExcelWorkbook(
        {
            ...systemStats,
            commission: commissionAnalytics.overview,
            storeCommissions: commissionAnalytics.stores,
            orderCommissions: commissionAnalytics.orderRows,
            commissionDaily: commissionAnalytics.dailyBreakdown,
            allStores: (allStores || []).map(statisticMapper.toDetailedTopShop),
            ordersForExport: ordersForExport || []
        },
        { preset: query.preset }
    );
};
