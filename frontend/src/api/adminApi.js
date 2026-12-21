import axios from 'axios';
import axiosClient, { USE_MOCK } from './axiosClient.js';
import { resolveApiBaseUrl } from '../utils/apiUrl.js';
import { initialMockDb } from '../mocks/mockDatabase.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';
import { getMockRefundsForOrder } from './refundApi.js';

const CATEGORY_META_KEY = 'foodorder_category_meta';

const readCategoryMeta = () => {
  try {
    const raw = localStorage.getItem(CATEGORY_META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeCategoryMeta = (metaMap) => {
  try {
    localStorage.setItem(CATEGORY_META_KEY, JSON.stringify(metaMap));
  } catch {
    // Bỏ qua lỗi quota / chế độ ẩn danh
  }
};

const DEFAULT_CATEGORY_ICONS = {
  1: 'utensils',
  2: 'soup',
  3: 'coffee',
  4: 'cookie',
  5: 'cake',
};

const enrichCategory = (cat, dishes = [], metaMap = {}) => {
  const m = metaMap[cat.id] || {};
  const dishCount = dishes.filter(
    (d) => (d.categoryId ?? d.category?.id ?? d.DANH_MUCMaDanhMuc) === cat.id
  ).length;
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description || '',
    icon: m.icon || cat.icon || DEFAULT_CATEGORY_ICONS[cat.id] || 'tag',
    status: m.status || cat.status || 'VISIBLE',
    dishCount,
  };
};

async function withFallback(real, mock) {
  if (USE_MOCK) return { ...mock(), fromMock: true };
  try {
    return await real();
  } catch (err) {
    if (!isNetworkFallbackError(err)) throw err;
    return { ...mock(), fromMock: true };
  }
}

// ---------------------------------------------------------------------------
// 1. Thống kê toàn hệ thống (Use Case 24 + Nâng cấp Admin Dashboard & Excel)
// ---------------------------------------------------------------------------
const toLocalIsoDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const ADMIN_DATE_PRESETS = [
  { key: 'today', label: 'Hôm nay' },
  { key: '7days', label: '7 ngày qua' },
  { key: 'this_month', label: 'Tháng này' },
  { key: 'custom', label: 'Chọn ngày' },
];

export const resolveAdminDateRange = (preset = '7days', customRange = {}) => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayIso = toLocalIsoDate(today);

  if (preset === 'custom') {
    const startDate = customRange.startDate || todayIso;
    const endDate = customRange.endDate || todayIso;
    return startDate <= endDate ? { startDate, endDate } : { startDate: endDate, endDate: startDate };
  }
  if (preset === 'today') return { startDate: todayIso, endDate: todayIso };
  if (preset === 'yesterday') {
    const yest = new Date(today);
    yest.setDate(today.getDate() - 1);
    const yestIso = toLocalIsoDate(yest);
    return { startDate: yestIso, endDate: yestIso };
  }
  if (preset === '30days') {
    const start = new Date(today);
    start.setDate(today.getDate() - 29);
    return { startDate: toLocalIsoDate(start), endDate: todayIso };
  }
  if (preset === 'this_week') {
    const dayOfWeek = today.getDay() === 0 ? 7 : today.getDay();
    const start = new Date(today);
    start.setDate(today.getDate() - dayOfWeek + 1);
    return { startDate: toLocalIsoDate(start), endDate: todayIso };
  }
  if (preset === 'this_month') {
    return { startDate: toLocalIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), endDate: todayIso };
  }
  if (preset === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { startDate: toLocalIsoDate(start), endDate: toLocalIsoDate(end) };
  }
  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor(today.getMonth() / 3) * 3;
    return { startDate: toLocalIsoDate(new Date(today.getFullYear(), qStartMonth, 1)), endDate: todayIso };
  }
  if (preset === 'this_year') {
    return { startDate: toLocalIsoDate(new Date(today.getFullYear(), 0, 1)), endDate: todayIso };
  }

  // Mặc định 7 ngày qua
  const start7 = new Date(today);
  start7.setDate(today.getDate() - 6);
  return { startDate: toLocalIsoDate(start7), endDate: todayIso };
};

const formatBucket = (iso, groupBy) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  if (groupBy === 'month') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  if (groupBy === 'week') {
    const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = copy.getUTCDay() || 7;
    copy.setUTCDate(copy.getUTCDate() - day + 1);
    return copy.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
};

const shiftMockDateRange = (startDate, endDate) => {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const days = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const prevEnd = new Date(start.getTime() - 86400000);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86400000);
  return { from: prevStart.toISOString().slice(0, 10), to: prevEnd.toISOString().slice(0, 10) };
};

const calcGrowth = (curr, prev) => {
  if (!prev || Number(prev) <= 0) return null;
  return Number((((Number(curr) - Number(prev)) / Number(prev)) * 100).toFixed(1));
};

const inIsoRange = (isoDateTime, startDate, endDate) => {
  if (!startDate && !endDate) return true;
  const dStr = toLocalIsoDate(new Date(isoDateTime));
  if (startDate && dStr < startDate) return false;
  if (endDate && dStr > endDate) return false;
  return true;
};

const DEFAULT_COMMISSION_RATE = 3;

function getMockPaymentStatus(order, s) {
  if (s.localApprovedRefunds[order.id]) return 'REFUNDED';
  const p = s.payments.find((pay) => pay.orderId === order.id);
  return p?.status || 'UNPAID';
}

function evaluateMockOrderCommission(order, s) {
  const pay = s.payments.find((p) => p.orderId === order.id);
  const paymentStatus = getMockPaymentStatus(order, s);
  const sh = s.shops.find((x) => x.id === order.shopId);
  const cust = s.customers.find((x) => x.id === order.customerId);
  const itemsSum = (order.items || []).reduce(
    (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
    0
  );
  const shippingFee = Math.max(0, Number(order.shippingFee || 0));
  const totalAmount = Math.max(0, Number(order.totalAmount || 0));
  const foodSubtotal =
    Number(order.foodSubtotal || 0) > 0
      ? Number(order.foodSubtotal)
      : itemsSum > 0
        ? itemsSum
        : Math.max(0, totalAmount + Number(order.totalDiscountAmount || 0) - shippingFee);
  const platformDiscountAmount = Math.max(0, Number(order.platformDiscountAmount || 0));
  const storeDiscountAmount =
    order.storeDiscountAmount !== undefined && order.storeDiscountAmount !== null
      ? Math.max(0, Number(order.storeDiscountAmount))
      : itemsSum > 0
        ? Math.max(0, itemsSum + shippingFee - totalAmount - platformDiscountAmount)
        : 0;
  const rawCommissionable = Math.max(0, foodSubtotal - storeDiscountAmount);
  const confirmedWorkflowRefunds = getMockRefundsForOrder(order.id).filter(
    (r) => r.status === 'REFUNDED'
  );
  const ref = s.refunds.find((r) => (pay ? r.paymentId === pay.id : r.orderId === order.id));
  const refundedAmount =
    confirmedWorkflowRefunds.length > 0
      ? confirmedWorkflowRefunds.reduce(
          (sum, r) => sum + Math.max(0, Number(r.approvedAmount ?? r.amount ?? 0)),
          0
        )
      : paymentStatus === 'REFUNDED'
        ? Number(s.localApprovedRefunds[order.id]?.amount ?? ref?.amount ?? totalAmount)
        : 0;
  const confirmedCommissionableRefund = confirmedWorkflowRefunds.reduce(
    (sum, r) =>
      sum +
      Math.max(
        0,
        Number(r.commissionableRefundBase ?? r.refundFoodAmount ?? r.approvedAmount ?? r.amount ?? 0)
      ),
    0
  );
  const confirmedFoodRefund =
    confirmedWorkflowRefunds.length > 0
      ? confirmedWorkflowRefunds.reduce(
          (sum, r) =>
            sum + Math.max(0, Number(r.refundFoodAmount ?? r.approvedAmount ?? r.amount ?? 0)),
          0
        )
      : paymentStatus === 'REFUNDED'
        ? refundedAmount
        : 0;
  const confirmedRefundCount =
    confirmedWorkflowRefunds.length > 0
      ? confirmedWorkflowRefunds.length
      : refundedAmount > 0
        ? 1
        : 0;

  const isEligible = order.status === 'COMPLETED' && paymentStatus === 'PAID';
  const commissionRate =
    order.commissionRate !== undefined && order.commissionRate !== null
      ? Number(order.commissionRate)
      : DEFAULT_COMMISSION_RATE;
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

  return {
    id: order.id,
    createdAt: order.createdAt,
    shopId: order.shopId,
    shopName: sh?.name || '—',
    customerName: cust?.fullName || order.receiverName || 'Khách lẻ',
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
    paymentMethod: pay?.method || null,
    paymentStatus,
    status: order.status,
  };
}

function buildMockCommissionBundle(orders, s, groupBy = 'day') {
  const seen = new Set();
  const orderRows = [];
  for (const o of orders) {
    if (!o || seen.has(o.id)) continue;
    seen.add(o.id);
    orderRows.push(evaluateMockOrderCommission(o, s));
  }
  orderRows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);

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
    commissionRate: DEFAULT_COMMISSION_RATE,
  };
  const seriesMap = new Map();
  const storeMap = new Map();

  s.shops.forEach((sh) => {
    const seller = s.sellers.find((se) => se.id === sh.sellerId);
    const acc = seller ? s.accounts.find((a) => a.id === seller.accountId) : null;
    storeMap.set(sh.id, {
      shopId: sh.id,
      name: sh.name,
      sellerName: seller?.fullName || '—',
      status: acc?.status === 'LOCKED' ? 'LOCKED' : sh.status,
      totalOrders: 0,
      completedOrders: 0,
      eligibleOrders: 0,
      foodRevenue: 0,
      commissionableRevenue: 0,
      commissionRate: DEFAULT_COMMISSION_RATE,
      platformCommission: 0,
      storeNetEarnings: 0,
      totalRefunded: 0,
    });
  });

  orderRows.forEach((r) => {
    if (r.refundedAmount > 0) {
      overview.totalRefunded += r.refundedAmount;
      overview.refundCount += r.confirmedRefundCount || 1;
    }
    if (r.isEligible) {
      overview.totalFoodRevenue += r.netFoodSubtotal;
      overview.commissionableRevenue += r.commissionableRevenue;
      overview.platformCommission += r.platformCommission;
      overview.storeNetEarnings += r.storeNetEarnings;
      overview.eligibleOrders += 1;
      overview.storeDiscountAmount += r.storeDiscountAmount;
      overview.platformDiscountAmount += r.platformDiscountAmount;
    }
    const key = formatBucket(r.createdAt, groupBy);
    const pt = seriesMap.get(key) || {
      period: key,
      foodRevenue: 0,
      commissionableRevenue: 0,
      platformCommission: 0,
      storeNetEarnings: 0,
      revenue: 0,
      orders: 0,
      eligibleOrders: 0,
    };
    if (r.isEligible) {
      pt.foodRevenue += r.netFoodSubtotal;
      pt.commissionableRevenue += r.commissionableRevenue;
      pt.platformCommission += r.platformCommission;
      pt.storeNetEarnings += r.storeNetEarnings;
      pt.revenue += r.commissionableRevenue;
      pt.orders += 1;
      pt.eligibleOrders += 1;
    }
    seriesMap.set(key, pt);

    const st = storeMap.get(r.shopId);
    if (st) {
      st.totalOrders += 1;
      if (r.status === 'COMPLETED') st.completedOrders += 1;
      if (r.isEligible) {
        st.eligibleOrders += 1;
        st.foodRevenue += r.netFoodSubtotal;
        st.commissionableRevenue += r.commissionableRevenue;
        st.platformCommission += r.platformCommission;
        st.storeNetEarnings += r.storeNetEarnings;
      }
      st.totalRefunded += r.refundedAmount;
    }
  });

  return {
    overview,
    series: [...seriesMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
    stores: [...storeMap.values()].sort(
      (a, b) => b.platformCommission - a.platformCommission || b.commissionableRevenue - a.commissionableRevenue
    ),
    orderRows,
  };
}

function computeMockStatistics({ groupBy = 'day', startDate, endDate, from, to, search = '', sort = 'revenue_desc' } = {}) {
  const s = getMockAdminStore();
  const resolved = resolveAdminDateRange('7days');
  const rangeFrom = startDate || from || resolved.startDate;
  const rangeTo = endDate || to || resolved.endDate;
  const prevRange = shiftMockDateRange(rangeFrom, rangeTo);

  const customers = s.accounts.filter((a) => a.role === 'CUSTOMER').length;
  const sellers = s.accounts.filter((a) => a.role === 'SELLER').length;
  const admins = s.accounts.filter((a) => a.role === 'ADMIN').length;
  const activeAcc = s.accounts.filter((a) => a.status === 'ACTIVE').length;
  const lockedAcc = s.accounts.filter((a) => a.status === 'LOCKED').length;

  const newAccInPeriod = s.accounts.filter((a) => inIsoRange(a.createdAt, rangeFrom, rangeTo));
  const prevAccInPeriod = s.accounts.filter((a) => inIsoRange(a.createdAt, prevRange.from, prevRange.to));

  const newCustomersInPeriod = newAccInPeriod.filter((a) => a.role === 'CUSTOMER').length;
  const newSellersInPeriod = newAccInPeriod.filter((a) => a.role === 'SELLER').length;
  const prevCustomersInPeriod = prevAccInPeriod.filter((a) => a.role === 'CUSTOMER').length;

  const byRole = ['CUSTOMER', 'SELLER', 'ADMIN'].map((role) => {
    const roleAcc = s.accounts.filter((a) => a.role === role);
    return {
      role,
      total: roleAcc.length,
      newInPeriod: newAccInPeriod.filter((a) => a.role === role).length,
      active: roleAcc.filter((a) => a.status === 'ACTIVE').length,
      locked: roleAcc.filter((a) => a.status === 'LOCKED').length,
    };
  });

  const shopCounts = s.shops.reduce((acc, sh) => {
    acc[sh.status] = (acc[sh.status] || 0) + 1;
    return acc;
  }, {});
  const lockedShops = s.shops.filter((sh) => {
    const seller = s.sellers.find((se) => se.id === sh.sellerId);
    const acc = seller ? s.accounts.find((a) => a.id === seller.accountId) : null;
    return acc?.status === 'LOCKED';
  }).length;
  const newShopsInPeriod = s.shops.filter((sh) => inIsoRange(sh.createdAt, rangeFrom, rangeTo));
  const prevShopsInPeriod = s.shops.filter((sh) => inIsoRange(sh.createdAt, prevRange.from, prevRange.to));

  const periodOrders = s.orders.filter((o) => inIsoRange(o.createdAt, rangeFrom, rangeTo));
  const prevPeriodOrders = s.orders.filter((o) => inIsoRange(o.createdAt, prevRange.from, prevRange.to));

  const byStatus = {};
  periodOrders.forEach((o) => {
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
  });

  const completedCount = byStatus.COMPLETED || 0;
  const cancelledCount = byStatus.CANCELLED || 0;
  const rejectedCount = byStatus.REJECTED || 0;
  const processingCount =
    (byStatus.PENDING || 0) +
    (byStatus.CONFIRMED || 0) +
    (byStatus.PREPARING || 0) +
    (byStatus.DELIVERING || 0);

  const getConfirmedRefundInfo = (order) => {
    const workflow = getMockRefundsForOrder(order.id).filter((r) => r.status === 'REFUNDED');
    if (workflow.length > 0) {
      return {
        amount: workflow.reduce((sum, r) => sum + Number(r.approvedAmount ?? r.amount ?? 0), 0),
        count: workflow.length,
      };
    }
    if (getMockPaymentStatus(order, s) === 'REFUNDED') {
      const p = s.payments.find((pay) => pay.orderId === order.id);
      const ref = s.refunds.find((r) => (p ? r.paymentId === p.id : r.orderId === order.id));
      return {
        amount: Number(s.localApprovedRefunds[order.id]?.amount ?? ref?.amount ?? order.totalAmount ?? 0),
        count: 1,
      };
    }
    return { amount: 0, count: 0 };
  };

  const summarizeRevenue = (list) => {
    const completedPaid = list.filter(
      (o) => o.status === 'COMPLETED' && getMockPaymentStatus(o, s) === 'PAID'
    );
    const paidValid = list.filter(
      (o) => o.status !== 'CANCELLED' && o.status !== 'REJECTED' && getMockPaymentStatus(o, s) === 'PAID'
    );
    const netRevenue = completedPaid.reduce(
      (sum, o) => sum + Math.max(0, Number(o.totalAmount || 0) - getConfirmedRefundInfo(o).amount),
      0
    );
    const paidRevenue = paidValid.reduce(
      (sum, o) => sum + Math.max(0, Number(o.totalAmount || 0) - getConfirmedRefundInfo(o).amount),
      0
    );
    let totalRefunded = 0;
    let refundCount = 0;
    list.forEach((o) => {
      const info = getConfirmedRefundInfo(o);
      if (info.amount > 0) {
        totalRefunded += info.amount;
        refundCount += info.count;
      }
    });
    return {
      netRevenue,
      paidRevenue,
      totalRefunded,
      refundCount,
      grossRevenue: netRevenue + totalRefunded,
      completedOrders: completedPaid.length,
    };
  };

  const currRev = summarizeRevenue(periodOrders);
  const prevRev = summarizeRevenue(prevPeriodOrders);

  const currCommission = buildMockCommissionBundle(periodOrders, s, groupBy);
  const prevCommission = buildMockCommissionBundle(prevPeriodOrders, s, groupBy);
  const series = currCommission.series;

  const dailyMap = new Map();
  periodOrders.forEach((o) => {
    const day = toLocalIsoDate(new Date(o.createdAt));
    const cur = dailyMap.get(day) || {
      period: day,
      totalOrders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      grossRevenue: 0,
      refundedAmount: 0,
      netRevenue: 0,
    };
    cur.totalOrders += 1;
    if (o.status === 'COMPLETED') cur.completedOrders += 1;
    if (o.status === 'CANCELLED' || o.status === 'REJECTED') cur.cancelledOrders += 1;
    const pStatus = getMockPaymentStatus(o, s);
    const refInfo = getConfirmedRefundInfo(o);
    if (o.status === 'COMPLETED' && pStatus === 'PAID') {
      cur.netRevenue += Math.max(0, Number(o.totalAmount || 0) - refInfo.amount);
    }
    if (refInfo.amount > 0) {
      cur.refundedAmount += refInfo.amount;
    }
    cur.grossRevenue = cur.netRevenue + cur.refundedAmount;
    dailyMap.set(day, cur);
  });
  const dailyBreakdown = [...dailyMap.values()].sort((a, b) => a.period.localeCompare(b.period));

  const txItems = periodOrders
    .map((o) => {
      const p = s.payments.find((pay) => pay.orderId === o.id);
      if (!p) return null;
      const c = s.customers.find((x) => x.id === o.customerId);
      const sh = s.shops.find((x) => x.id === o.shopId);
      const status = s.localApprovedRefunds[o.id] ? 'REFUNDED' : p.status;
      return {
        id: p.id,
        transactionCode: p.transactionId || `GD-${p.id}`,
        orderId: o.id,
        customerName: c?.fullName || o.receiverName || 'Khách lẻ',
        shopName: sh?.name || '—',
        method: p.method,
        amount: Number(p.amount ?? o.totalAmount ?? 0),
        status,
        createdAt: p.paidAt || o.createdAt,
      };
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const methodMap = new Map();
  txItems.forEach((tx) => {
    const cur = methodMap.get(tx.method) || {
      method: tx.method,
      count: 0,
      amount: 0,
      paidAmount: 0,
      paidCount: 0,
    };
    cur.count += 1;
    cur.amount += tx.amount;
    if (tx.status === 'PAID') {
      cur.paidCount += 1;
      cur.paidAmount += tx.amount;
    }
    methodMap.set(tx.method, cur);
  });

  const qSearch = String(search || '').trim().toLowerCase();
  const topShopsAll = s.shops
    .map((sh) => {
      const seller = s.sellers.find((se) => se.id === sh.sellerId);
      const acc = seller ? s.accounts.find((a) => a.id === seller.accountId) : null;
      const shOrders = periodOrders.filter((o) => o.shopId === sh.id);
      const completed = shOrders.filter((o) => o.status === 'COMPLETED');
      const rev = completed
        .filter((o) => getMockPaymentStatus(o, s) === 'PAID')
        .reduce(
          (sum, o) => sum + Math.max(0, Number(o.totalAmount || 0) - getConfirmedRefundInfo(o).amount),
          0
        );
      return {
        shopId: sh.id,
        name: sh.name,
        sellerName: seller?.fullName || '—',
        totalOrders: shOrders.length,
        completedOrders: completed.length,
        orders: completed.length,
        revenue: rev,
        averageRating: sh.id === 1 ? 4.8 : sh.id === 2 ? 4.9 : null,
        reviewCount: sh.id <= 2 ? 12 : 0,
        status: acc?.status === 'LOCKED' ? 'LOCKED' : sh.status,
      };
    })
    .filter((st) => !qSearch || st.name.toLowerCase().includes(qSearch) || st.sellerName.toLowerCase().includes(qSearch));

  topShopsAll.sort((a, b) => {
    if (sort === 'revenue_asc') return a.revenue - b.revenue;
    if (sort === 'orders_desc') return b.totalOrders - a.totalOrders || b.revenue - a.revenue;
    return b.revenue - a.revenue || b.completedOrders - a.completedOrders;
  });

  const recentOrders = [...periodOrders]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8)
    .map((o) => {
      const c = s.customers.find((x) => x.id === o.customerId);
      const sh = s.shops.find((x) => x.id === o.shopId);
      const p = s.payments.find((x) => x.orderId === o.id);
      return {
        id: o.id,
        status: o.status,
        totalAmount: o.totalAmount,
        createdAt: o.createdAt,
        customerName: c?.fullName || o.receiverName || 'Khách lẻ',
        receiverName: c?.fullName || o.receiverName,
        shop: sh ? { id: sh.id, name: sh.name } : null,
        paymentMethod: p?.method || null,
        paymentStatus: getMockPaymentStatus(o, s),
      };
    });

  const revGrowth = calcGrowth(currRev.netRevenue, prevRev.netRevenue);
  const ordGrowth = calcGrowth(periodOrders.length, prevPeriodOrders.length);
  const shopGrowth = calcGrowth(newShopsInPeriod.length, prevShopsInPeriod.length);
  const custGrowth = calcGrowth(newCustomersInPeriod, prevCustomersInPeriod);

  return {
    success: true,
    data: {
      users: {
        total: s.accounts.length,
        customers,
        sellers,
        admins,
        active: activeAcc,
        locked: lockedAcc,
        newInPeriod: newAccInPeriod.length,
        newCustomersInPeriod,
        newSellersInPeriod,
        previousNewCustomersInPeriod: prevCustomersInPeriod,
        customerGrowthPercent: custGrowth,
        byRole,
      },
      shops: {
        total: s.shops.length,
        open: shopCounts.OPEN || 0,
        closed: shopCounts.CLOSED || 0,
        pendingApproval: shopCounts.PENDING_APPROVAL || 0,
        rejected: shopCounts.REJECTED || 0,
        locked: lockedShops,
        newInPeriod: newShopsInPeriod.length,
        approvedInPeriod: newShopsInPeriod.filter((sh) => sh.status === 'OPEN' || sh.status === 'CLOSED').length,
        previousNewInPeriod: prevShopsInPeriod.length,
        growthPercent: shopGrowth,
      },
      orders: {
        total: periodOrders.length,
        completed: completedCount,
        processing: processingCount,
        cancelled: cancelledCount,
        rejected: rejectedCount,
        byStatus,
        previousTotal: prevPeriodOrders.length,
        growthPercent: ordGrowth,
      },
      revenue: {
        ...currRev,
        totalRevenue: currRev.grossRevenue,
        previousNetRevenue: prevRev.netRevenue,
        growthPercent: revGrowth,
      },
      commission: {
        ...currCommission.overview,
        previousPlatformCommission: prevCommission.overview.platformCommission,
        previousCommissionableRevenue: prevCommission.overview.commissionableRevenue,
        commissionGrowthPercent: calcGrowth(
          currCommission.overview.platformCommission,
          prevCommission.overview.platformCommission
        ),
      },
      commissionSeries: currCommission.series,
      storeCommissions: currCommission.stores,
      orderCommissions: currCommission.orderRows,
      payments: {
        total: txItems.length,
        paid: txItems.filter((t) => t.status === 'PAID').length,
        failed: txItems.filter((t) => t.status === 'FAILED').length,
        pending: txItems.filter((t) => t.status === 'UNPAID').length,
        refunded: txItems.filter((t) => t.status === 'REFUNDED').length,
        totalRefunded: currRev.totalRefunded,
        byMethod: [...methodMap.values()],
      },
      growth: {
        revenue: revGrowth,
        orders: ordGrowth,
        shops: shopGrowth,
        customers: custGrowth,
        previousRange: prevRange,
      },
      groupBy,
      range: { from: rangeFrom, to: rangeTo },
      previousRange: prevRange,
      rangeSummary: {
        totalRevenue: series.reduce((a, b) => a + b.revenue, 0),
        totalOrders: series.reduce((a, b) => a + b.orders, 0),
      },
      previousSeriesSummary: {
        totalRevenue: prevRev.netRevenue,
        totalOrders: prevRev.completedOrders,
      },
      series,
      dailyBreakdown,
      topShops: topShopsAll.slice(0, 10),
      recentOrders,
      recentOrdersPagination: { page: 1, limit: 8, total: periodOrders.length, totalPages: Math.max(1, Math.ceil(periodOrders.length / 8)) },
      recentTransactions: txItems.slice(0, 8),
      recentTransactionsPagination: { page: 1, limit: 8, total: txItems.length, totalPages: Math.max(1, Math.ceil(txItems.length / 8)) },
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Duyệt người bán (Use Case 20)
// ---------------------------------------------------------------------------
function buildMockSellerApps() {
  const s = getMockAdminStore();
  return s.shops.map((shop) => {
    const seller = s.sellers.find((x) => x.id === shop.sellerId) || {};
    const acc = s.accounts.find((x) => x.id === seller.accountId) || {};
    return {
      sellerId: seller.id || shop.sellerId,
      accountId: acc.id || seller.accountId,
      username: acc.username || `seller_${shop.sellerId}`,
      fullName: seller.fullName || 'Chủ cửa hàng',
      email: seller.email || '',
      phone: seller.phone || shop.phone || '',
      accountStatus: acc.status || 'PENDING_APPROVAL',
      shop: { ...shop },
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Tài khoản hệ thống (Use Case 21)
// ---------------------------------------------------------------------------
function buildMockAccounts() {
  const s = getMockAdminStore();
  return s.accounts.map((acc) => {
    const customer = s.customers.find((c) => c.accountId === acc.id);
    const seller = s.sellers.find((se) => se.accountId === acc.id);
    const shop = seller ? s.shops.find((sh) => sh.sellerId === seller.id) : null;
    const profile = customer || seller || null;
    return {
      id: acc.id,
      username: acc.username,
      role: acc.role,
      status: acc.status,
      fullName: profile?.fullName || (acc.role === 'ADMIN' ? 'Quản trị viên hệ thống' : acc.username),
      email: profile?.email || (acc.role === 'ADMIN' ? 'admin@foodorder.vn' : ''),
      phone: profile?.phone || '',
      address: customer?.address || shop?.address || '',
      loyaltyPoints: customer ? Number(customer.loyaltyPoints ?? 0) : null,
      shopName: shop?.name || null,
      createdAt: acc.createdAt,
    };
  });
}

const parseDispositionFilename = (disposition, fallback) => {
  if (!disposition) return fallback;
  const utfMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].replace(/["']/g, '').trim());
    } catch {
      return utfMatch[1].replace(/["']/g, '').trim();
    }
  }
  const simpleMatch = disposition.match(/filename="?([^";]+)"?/i);
  return simpleMatch?.[1]?.trim() || fallback;
};

const parseBlobJsonError = async (error) => {
  const data = error?.response?.data;
  if (!data) return null;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      return JSON.parse(await data.text());
    } catch {
      return null;
    }
  }
  return typeof data === 'object' ? data : null;
};

export const adminApi = {
  async getSystemStatistics(params = { groupBy: 'day' }) {
    return withFallback(
      async () => {
        const res = await axiosClient.get('/admin/statistics', { params });
        return { success: true, data: res?.data || {} };
      },
      () => computeMockStatistics(params)
    );
  },

  async getAdminTopStores(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/top-stores', { params }),
      () => {
        const mock = computeMockStatistics(params);
        return { success: true, data: { range: mock.data.range, items: mock.data.topShops } };
      }
    );
  },

  async getAdminCommission(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/commission', { params }),
      () => {
        const mock = computeMockStatistics(params);
        return {
          success: true,
          data: {
            commissionRate: DEFAULT_COMMISSION_RATE,
            groupBy: mock.data.groupBy,
            range: mock.data.range,
            overview: mock.data.commission,
            series: mock.data.commissionSeries,
            dailyBreakdown: mock.data.dailyBreakdown,
          },
        };
      }
    );
  },

  async getAdminStoreCommissions(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/commission/stores', { params }),
      () => {
        const mock = computeMockStatistics(params);
        const { search = '', sort = 'commission_desc', page = 1, limit = 10 } = params;
        const q = String(search || '').trim().toLowerCase();
        let list = [...(mock.data.storeCommissions || [])];
        if (q) {
          list = list.filter(
            (st) => st.name.toLowerCase().includes(q) || (st.sellerName || '').toLowerCase().includes(q)
          );
        }
        list.sort((a, b) => {
          if (sort === 'commission_asc') return a.platformCommission - b.platformCommission;
          if (sort === 'revenue_desc') return b.commissionableRevenue - a.commissionableRevenue;
          if (sort === 'revenue_asc') return a.commissionableRevenue - b.commissionableRevenue;
          return b.platformCommission - a.platformCommission || b.commissionableRevenue - a.commissionableRevenue;
        });
        const total = list.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * limit;
        return {
          success: true,
          data: {
            range: mock.data.range,
            commissionRate: DEFAULT_COMMISSION_RATE,
            summary: mock.data.commission,
            items: list.slice(startIdx, startIdx + limit),
            pagination: { page: safePage, limit, total, totalPages },
          },
        };
      }
    );
  },

  async getAdminOrderCommissions(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/commission/orders', { params }),
      () => {
        const mock = computeMockStatistics(params);
        const {
          shopId = '',
          orderId = '',
          status = '',
          search = '',
          onlyEligible = false,
          page = 1,
          limit = 10,
        } = params;
        const q = String(search || '').trim().replace(/^#/, '').toLowerCase();
        let list = [...(mock.data.orderCommissions || [])];
        if (shopId) list = list.filter((o) => Number(o.shopId) === Number(shopId));
        if (orderId) list = list.filter((o) => Number(o.id) === Number(orderId));
        if (status) list = list.filter((o) => o.status === status);
        if (onlyEligible) list = list.filter((o) => o.isEligible);
        if (q) {
          list = list.filter(
            (o) =>
              String(o.id).includes(q) ||
              (o.shopName || '').toLowerCase().includes(q) ||
              (o.customerName || '').toLowerCase().includes(q)
          );
        }
        const total = list.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * limit;
        return {
          success: true,
          data: {
            range: mock.data.range,
            commissionRate: DEFAULT_COMMISSION_RATE,
            summary: mock.data.commission,
            items: list.slice(startIdx, startIdx + limit),
            pagination: { page: safePage, limit, total, totalPages },
          },
        };
      }
    );
  },

  async getAdminRecentOrders(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/recent-orders', { params }),
      () => {
        const s = getMockAdminStore();
        const { startDate, endDate, status = '', search = '', page = 1, limit = 8 } = params;
        const q = String(search || '').trim().toLowerCase().replace(/^#/, '');
        const rows = s.orders
          .filter((o) => inIsoRange(o.createdAt, startDate, endDate))
          .filter((o) => (status ? o.status === status : true))
          .map((o) => {
            const c = s.customers.find((x) => x.id === o.customerId);
            const sh = s.shops.find((x) => x.id === o.shopId);
            const p = s.payments.find((x) => x.orderId === o.id);
            return {
              id: o.id,
              status: o.status,
              totalAmount: o.totalAmount,
              createdAt: o.createdAt,
              customerName: c?.fullName || o.receiverName || 'Khách lẻ',
              receiverName: c?.fullName || o.receiverName,
              shop: sh ? { id: sh.id, name: sh.name } : null,
              paymentMethod: p?.method || null,
              paymentStatus: getMockPaymentStatus(o, s),
            };
          })
          .filter(
            (o) =>
              !q ||
              String(o.id).includes(q) ||
              o.customerName.toLowerCase().includes(q) ||
              (o.shop?.name || '').toLowerCase().includes(q)
          )
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const total = rows.length;
        const startIdx = (page - 1) * limit;
        return {
          success: true,
          data: {
            items: rows.slice(startIdx, startIdx + limit),
            pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
          },
        };
      }
    );
  },

  async getAdminPayments(params = {}) {
    return withFallback(
      async () => axiosClient.get('/admin/statistics/payments', { params }),
      () => {
        const s = getMockAdminStore();
        const { startDate, endDate, status = '', page = 1, limit = 8 } = params;
        const mock = computeMockStatistics({ startDate, endDate });
        const allTx = s.orders
          .filter((o) => inIsoRange(o.createdAt, startDate, endDate))
          .map((o) => {
            const p = s.payments.find((pay) => pay.orderId === o.id);
            if (!p) return null;
            const c = s.customers.find((x) => x.id === o.customerId);
            const st = getMockPaymentStatus(o, s);
            return {
              id: p.id,
              transactionCode: p.transactionId || `GD-${p.id}`,
              orderId: o.id,
              customerName: c?.fullName || o.receiverName || 'Khách lẻ',
              method: p.method,
              amount: Number(p.amount ?? o.totalAmount ?? 0),
              status: st,
              createdAt: p.paidAt || o.createdAt,
            };
          })
          .filter(Boolean)
          .filter((t) => (status ? t.status === status : true))
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const total = allTx.length;
        const startIdx = (page - 1) * limit;
        return {
          success: true,
          data: {
            ...mock.data.payments,
            items: allTx.slice(startIdx, startIdx + limit),
            pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
          },
        };
      }
    );
  },

  async exportSystemStatisticsExcel({ startDate, endDate, preset } = {}) {
    const baseURL = axiosClient.defaults.baseURL || resolveApiBaseUrl();
    let token = null;
    try {
      token = localStorage.getItem('accessToken');
    } catch {
      token = null;
    }

    try {
      const response = await axios.get(`${baseURL}/admin/statistics/export`, {
        params: {
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(preset ? { preset } : {}),
        },
        responseType: 'blob',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const disposition =
        response?.headers?.['content-disposition'] ||
        response?.headers?.['Content-Disposition'];
      const fallbackDate = endDate || startDate || toLocalIsoDate(new Date());
      const fileName = parseDispositionFilename(
        disposition,
        `BaoCaoThongKeHeThong_FoodOrderVN_${fallbackDate}.xlsx`
      );
      return { blob: response.data, fileName };
    } catch (error) {
      if (error?.response?.status === 401) {
        try {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('currentUser');
        } catch {}
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      const payload = await parseBlobJsonError(error);
      if (payload) {
        throw createMockHttpError(
          error.response?.status || 400,
          payload.message || 'Không thể xuất báo cáo Excel.',
          payload.errorCode || 'EXPORT_ERROR'
        );
      }

      if (!error?.response) {
        throw createMockHttpError(
          503,
          'Không thể kết nối máy chủ để xuất báo cáo Excel. Vui lòng kiểm tra backend và thử lại.',
          'BACKEND_UNREACHABLE'
        );
      }

      throw error;
    }
  },

  async getSellerApplications() {
    return withFallback(
      async () => {
        const [pendingRes, shopsRes, sellerAccRes] = await Promise.all([
          axiosClient.get('/admin/sellers/pending', { params: { page: 1, limit: 50 } }),
          axiosClient.get('/shops', { params: { page: 1, limit: 50 } }).catch(() => null),
          axiosClient.get('/admin/accounts', { params: { role: 'SELLER', page: 1, limit: 50 } }).catch(() => null),
        ]);

        const map = new Map();
        const pendingItems = pendingRes?.data?.items || [];
        pendingItems.forEach((item) => {
          map.set(item.sellerId, { ...item });
        });

        const sellerAccounts = sellerAccRes?.data?.items || [];
        const openShops = shopsRes?.data?.items || [];

        // Ghép các cửa hàng đang mở (OPEN) vào tab Đã duyệt
        openShops.forEach((shop) => {
          if (map.has(shop.sellerId)) return;
          const matchedMock = initialMockDb.sellers.find((x) => x.id === shop.sellerId);
          const matchedAcc = matchedMock
            ? sellerAccounts.find((a) => a.id === matchedMock.accountId)
            : null;
          map.set(shop.sellerId, {
            sellerId: shop.sellerId,
            accountId: matchedAcc?.id ?? matchedMock?.accountId ?? null,
            username: matchedAcc?.username || `seller_${shop.sellerId}`,
            fullName: matchedAcc?.fullName || matchedMock?.fullName || 'Đối tác nhà hàng',
            email: matchedAcc?.email || matchedMock?.email || '—',
            phone: matchedAcc?.phone || matchedMock?.phone || shop.phone,
            accountStatus: matchedAcc?.status || 'ACTIVE',
            shop,
          });
        });

        // Giữ lại các hồ sơ vừa từ chối trong phiên làm việc (vì backend chưa có GET /admin/sellers/rejected)
        const s = getMockAdminStore();
        Object.values(s.localRejectedSellers).forEach((rej) => {
          if (!map.has(rej.sellerId)) {
            map.set(rej.sellerId, rej);
          }
        });

        return { success: true, data: { items: [...map.values()] } };
      },
      () => ({ success: true, data: { items: buildMockSellerApps() } })
    );
  },

  async approveSeller(sellerId) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch(`/admin/sellers/${sellerId}/approve`);
        const s = getMockAdminStore();
        delete s.localRejectedSellers[sellerId];
        return res;
      },
      () => {
        const s = getMockAdminStore();
        const shop = s.shops.find((x) => x.sellerId === Number(sellerId));
        const seller = s.sellers.find((x) => x.id === Number(sellerId));
        if (!seller || !shop) throw createMockHttpError(404, 'Không tìm thấy hồ sơ người bán', 'SELLER_NOT_FOUND');
        if (shop.status !== 'PENDING_APPROVAL') {
          throw createMockHttpError(409, 'Cửa hàng không ở trạng thái chờ duyệt', 'SHOP_NOT_PENDING');
        }
        shop.status = 'OPEN';
        shop.rejectReason = null;
        const acc = s.accounts.find((a) => a.id === seller.accountId);
        if (acc) acc.status = 'ACTIVE';
        return {
          success: true,
          message: 'Đã phê duyệt cửa hàng',
          data: { sellerId: seller.id, accountStatus: 'ACTIVE', shop: { ...shop } },
        };
      }
    );
  },

  async rejectSeller(sellerId, reason, snapshot = null) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch(`/admin/sellers/${sellerId}/reject`, { reason });
        if (snapshot) {
          getMockAdminStore().localRejectedSellers[sellerId] = {
            ...snapshot,
            shop: { ...(snapshot.shop || {}), status: 'REJECTED', rejectReason: reason },
          };
        }
        return res;
      },
      () => {
        const s = getMockAdminStore();
        const shop = s.shops.find((x) => x.sellerId === Number(sellerId));
        const seller = s.sellers.find((x) => x.id === Number(sellerId));
        if (!seller || !shop) throw createMockHttpError(404, 'Không tìm thấy hồ sơ người bán', 'SELLER_NOT_FOUND');
        if (shop.status !== 'PENDING_APPROVAL') {
          throw createMockHttpError(409, 'Cửa hàng không ở trạng thái chờ duyệt', 'SHOP_NOT_PENDING');
        }
        shop.status = 'REJECTED';
        shop.rejectReason = reason;
        return {
          success: true,
          message: 'Đã từ chối hồ sơ cửa hàng',
          data: { sellerId: seller.id, shop: { ...shop } },
        };
      }
    );
  },

  async getAccounts(params = {}) {
    return withFallback(
      async () => {
        let page = 1;
        let all = [];
        let totalPages = 1;
        do {
          const res = await axiosClient.get('/admin/accounts', {
            params: { ...params, page, limit: 50 },
          });
          const data = res?.data;
          all = all.concat(data?.items || []);
          totalPages = Number(data?.pagination?.totalPages) || 1;
          page += 1;
        } while (page <= totalPages && page <= 10);

        const items = all.map((acc) => {
          const mockCust = initialMockDb.customers.find((c) => c.accountId === acc.id);
          return {
            ...acc,
            loyaltyPoints: acc.loyaltyPoints ?? mockCust?.loyaltyPoints ?? null,
            address: acc.address ?? mockCust?.address ?? '',
          };
        });
        return { success: true, data: { items } };
      },
      () => ({ success: true, data: { items: buildMockAccounts() } })
    );
  },

  async lockAccount(accountId) {
    return withFallback(
      async () => axiosClient.patch(`/admin/accounts/${accountId}/lock`),
      () => {
        const s = getMockAdminStore();
        const acc = s.accounts.find((a) => a.id === Number(accountId));
        if (!acc) throw createMockHttpError(404, 'Không tìm thấy tài khoản', 'ACCOUNT_NOT_FOUND');
        if (acc.role === 'ADMIN') throw createMockHttpError(400, 'Không thể tự khóa tài khoản quản trị', 'CANNOT_LOCK_SELF');
        if (acc.status !== 'ACTIVE') {
          throw createMockHttpError(409, 'Chỉ khóa được tài khoản đang hoạt động', 'ACCOUNT_NOT_ACTIVE');
        }
        acc.status = 'LOCKED';
        return { success: true, message: 'Đã khóa tài khoản', data: buildMockAccounts().find((x) => x.id === acc.id) };
      }
    );
  },

  async unlockAccount(accountId) {
    return withFallback(
      async () => axiosClient.patch(`/admin/accounts/${accountId}/unlock`),
      () => {
        const s = getMockAdminStore();
        const acc = s.accounts.find((a) => a.id === Number(accountId));
        if (!acc) throw createMockHttpError(404, 'Không tìm thấy tài khoản', 'ACCOUNT_NOT_FOUND');
        if (acc.status !== 'LOCKED') throw createMockHttpError(409, 'Tài khoản này không bị khóa', 'ACCOUNT_NOT_LOCKED');
        acc.status = 'ACTIVE';
        return { success: true, message: 'Đã mở khóa tài khoản', data: buildMockAccounts().find((x) => x.id === acc.id) };
      }
    );
  },

  async getCategories() {
    return withFallback(
      async () => {
        const [catRes, dishRes] = await Promise.all([
          axiosClient.get('/categories', { params: { flat: 'true' } }),
          axiosClient.get('/dishes', { params: { page: 1, limit: 50 } }).catch(() => null),
        ]);
        const metaMap = readCategoryMeta();
        const rawCats = Array.isArray(catRes?.data) ? catRes.data : catRes?.data?.items || [];
        const dishes = Array.isArray(dishRes?.data) ? dishRes.data : dishRes?.data?.items || [];
        return {
          success: true,
          data: { items: rawCats.map((c) => enrichCategory(c, dishes, metaMap)) },
        };
      },
      () => {
        const s = getMockAdminStore();
        const metaMap = readCategoryMeta();
        return {
          success: true,
          data: { items: s.categories.map((c) => enrichCategory(c, s.dishes, metaMap)) },
        };
      }
    );
  },

  async createCategory({ name, description, icon = 'utensils', status = 'VISIBLE' }) {
    return withFallback(
      async () => {
        // Backend Prisma DANH_MUC chỉ nhận { name, description }; lưu icon & trạng thái hiển thị ở meta local
        const res = await axiosClient.post('/categories', {
          name: name.trim(),
          description: description?.trim() || '',
        });
        const created = res?.data;
        const metaMap = readCategoryMeta();
        if (created?.id) {
          metaMap[created.id] = { icon, status };
          writeCategoryMeta(metaMap);
        }
        return {
          success: true,
          message: 'Đã thêm danh mục mới',
          data: enrichCategory(created, [], metaMap),
        };
      },
      () => {
        const s = getMockAdminStore();
        const cleanName = name.trim();
        if (s.categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
          throw createMockHttpError(409, 'Tên danh mục đã tồn tại', 'CATEGORY_DUPLICATE');
        }
        const nextId = s.categories.reduce((m, c) => Math.max(m, c.id), 0) + 1;
        const created = {
          id: nextId,
          name: cleanName,
          description: description?.trim() || '',
          icon,
          status,
        };
        s.categories.push(created);
        const metaMap = readCategoryMeta();
        metaMap[nextId] = { icon, status };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã thêm danh mục mới',
          data: enrichCategory(created, s.dishes, metaMap),
        };
      }
    );
  },

  async updateCategory(id, { name, description, icon, status }) {
    return withFallback(
      async () => {
        const res = await axiosClient.put(`/categories/${id}`, {
          name: name.trim(),
          description: description?.trim() || '',
        });
        const metaMap = readCategoryMeta();
        metaMap[id] = { ...(metaMap[id] || {}), ...(icon ? { icon } : {}), ...(status ? { status } : {}) };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã cập nhật danh mục',
          data: enrichCategory(res?.data || { id, name, description }, [], metaMap),
        };
      },
      () => {
        const s = getMockAdminStore();
        const cat = s.categories.find((c) => c.id === Number(id));
        if (!cat) throw createMockHttpError(404, 'Không tìm thấy danh mục', 'CATEGORY_NOT_FOUND');
        const cleanName = name.trim();
        if (s.categories.some((c) => c.id !== cat.id && c.name.toLowerCase() === cleanName.toLowerCase())) {
          throw createMockHttpError(409, 'Tên danh mục đã tồn tại', 'CATEGORY_DUPLICATE');
        }
        cat.name = cleanName;
        cat.description = description?.trim() || '';
        if (icon) cat.icon = icon;
        if (status) cat.status = status;
        const metaMap = readCategoryMeta();
        metaMap[cat.id] = { icon: cat.icon, status: cat.status };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã cập nhật danh mục',
          data: enrichCategory(cat, s.dishes, metaMap),
        };
      }
    );
  },

  async deleteCategory(id) {
    return withFallback(
      async () => {
        try {
          const res = await axiosClient.delete(`/categories/${id}`);
          const metaMap = readCategoryMeta();
          delete metaMap[id];
          writeCategoryMeta(metaMap);
          return res;
        } catch (err) {
          if (!isNetworkFallbackError(err)) {
            const msg = err?.message || '';
            if (err?.errorCode === 'FOREIGN_KEY_CONSTRAINT' || /foreign key|constraint/i.test(msg)) {
              throw createMockHttpError(409, 'Không thể xóa danh mục đang có món ăn', 'CATEGORY_IN_USE');
            }
            throw err;
          }
          throw err;
        }
      },
      () => {
        const s = getMockAdminStore();
        const idx = s.categories.findIndex((c) => c.id === Number(id));
        if (idx === -1) throw createMockHttpError(404, 'Không tìm thấy danh mục', 'CATEGORY_NOT_FOUND');
        const hasDishes = s.dishes.some((d) => d.categoryId === Number(id));
        if (hasDishes) {
          throw createMockHttpError(409, 'Không thể xóa danh mục đang chứa món ăn', 'CATEGORY_IN_USE');
        }
        s.categories.splice(idx, 1);
        const metaMap = readCategoryMeta();
        delete metaMap[id];
        writeCategoryMeta(metaMap);
        return { success: true, message: 'Đã xóa danh mục' };
      }
    );
  },
};
