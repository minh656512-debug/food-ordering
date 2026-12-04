import axiosClient, { USE_MOCK } from './axiosClient.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';

export const orderApi = {
  async placeOrder(payload) {
    if (USE_MOCK) return { success: true, message: 'Đặt hàng thành công', data: { orderId: 10, status: 'PENDING', ...payload } };
    return axiosClient.post('/orders', payload);
  },
  async getMyOrders() {
    if (USE_MOCK) return { success: true, data: [] };
    return axiosClient.get('/orders/my');
  },
  async getOrderDetail(orderId) {
    return withFallback(
      async () => {
        const res = await axiosClient.get(`/orders/${orderId}`);
        return { ...res, success: res?.success ?? true, data: normalizeOrder(res?.data) };
      },
      () => ({ success: true, data: buildMockOrder(findMock(orderId)) })
    );
  },
  async getPaymentStatus(paymentId) {
    if (USE_MOCK) return { success: true, data: { status: 'PAID' } };
    return axiosClient.get(`/payments/${paymentId}/status`);
  },
  async confirmScanSuccess(paymentId, receivedAmount) {
    if (USE_MOCK) return { success: true, data: { status: 'PAID' } };
    return axiosClient.patch(`/payments/${paymentId}/scan-success`, { receivedAmount });
  },
  async sendWebhook(payload) {
    if (USE_MOCK) return { success: true };
    return axiosClient.post('/payments/webhook', payload);
  },
  async sendSepayWebhook(payload, apiKey = '') {
    if (USE_MOCK) return { success: true };
    const headers = apiKey ? { Authorization: `Apikey ${apiKey}` } : {};
    return axiosClient.post('/payment/sepay/webhook', payload, { headers });
  },
  async cancelOrder(orderId, reason) {
    if (USE_MOCK) return { success: true, data: { orderId, status: 'CANCELLED', reason } };
    return axiosClient.patch(`/orders/${orderId}/cancel`, { reason });
  },
  async rejectOrder(orderId, reason) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch(`/orders/${orderId}/reject`, { reason });
        return res;
      },
      () => ({ success: true, data: mockReject(orderId, reason) })
    );
  },
  async createPayment(payload) {
    if (USE_MOCK) return { success: true, data: { ...payload, status: 'PAID' } };
    return axiosClient.post('/payments', payload);
  },
  async getShopRevenue(shopId, params) {
    if (USE_MOCK) return { success: true, data: { totalRevenue: 230000 } };
    return axiosClient.get(`/shops/${shopId}/statistics/revenue`, { params });
  },
  getSellerOrders: (params) => getSellerOrders(params),
  getAdminOrders: (params) => getAdminOrders(params),
  getAdminTransactions: (params) => getAdminTransactions(params),
  updateOrderStatus: (orderId, action) => updateOrderStatus(orderId, action),
  approveRefund: (orderId) => approveRefund(orderId),
};

// ---------------------------------------------------------------------------
// Chuẩn hóa + fallback mock cho màn người bán / quản trị
// ---------------------------------------------------------------------------
const MOCK_SELLER_SHOP_ID = 1;

export function resolveMockSellerShopId() {
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user) return MOCK_SELLER_SHOP_ID;
    const s = getMockAdminStore();
    const seller = s.sellers.find((se) => se.accountId === user.accountId) ||
      s.sellers.find((se) => {
        const acc = s.accounts.find((a) => a.username === user.username);
        return acc && se.accountId === acc.id;
      });
    if (!seller) return MOCK_SELLER_SHOP_ID;
    const shop = s.shops.find((sh) => sh.sellerId === seller.id);
    return shop?.id || MOCK_SELLER_SHOP_ID;
  } catch {
    return MOCK_SELLER_SHOP_ID;
  }
}

const toPayment = (p) => (p ? {
  id: p.id ?? null,
  method: p.method ?? null,
  status: p.status ?? null,
  amount: p.amount ?? null,
  transactionId: p.transactionId ?? null,
  paidAt: p.paidAt ?? null,
} : null);

const toRefund = (r) => (r ? {
  id: r.id ?? null,
  amount: r.amount ?? null,
  reason: r.reason ?? null,
  refundedAt: r.refundedAt ?? null,
} : null);

// Nhận đơn dạng order (có payment) HOẶC dòng giao dịch (payment + order lồng bên trong)
export function normalizeOrder(raw) {
  if (!raw) return null;
  const isTx = raw.order && typeof raw.order === 'object';
  const o = isTx ? raw.order : raw;
  const payment = isTx
    ? toPayment(raw)
    : toPayment(o.payment ?? (o.paymentStatus || o.paymentMethod ? { status: o.paymentStatus, method: o.paymentMethod } : null));
  const refund = toRefund(isTx ? raw.refund : o.refund);
  return {
    id: o.id,
    status: o.status,
    totalAmount: o.totalAmount ?? payment?.amount ?? 0,
    receiverName: o.receiverName ?? null,
    receiverPhone: o.receiverPhone ?? null,
    deliveryAddress: o.deliveryAddress ?? null,
    note: o.note ?? null,
    reason: o.reason ?? null,
    createdAt: o.createdAt ?? null,
    updatedAt: o.updatedAt ?? o.createdAt ?? null,
    customer: o.customer ? { ...o.customer, id: o.customer.id ?? null } : null,
    shop: o.shop ? { ...o.shop } : null,
    items: (o.items ?? []).map((it) => ({
      id: it.id,
      dishId: it.dishId,
      dishName: it.dishName ?? null,
      image: it.image ?? null,
      quantity: it.quantity,
      price: it.price,
      subtotal: it.subtotal ?? it.price * it.quantity,
      ...(it.note ? { note: it.note } : {}),
    })),
    payment,
    refund,
    ...(Array.isArray(o.itemNames) ? { itemNames: o.itemNames, itemCount: o.itemCount } : {}),
  };
}

const applyLocalRefundOverlay = (row) => {
  const override = getMockAdminStore().localApprovedRefunds[row?.id];
  if (!override) return row;
  return {
    ...row,
    payment: row.payment ? { ...row.payment, status: 'REFUNDED' } : row.payment,
    refund: row.refund || override,
  };
};

const normalizePage = (data, mapRow = normalizeOrder) => {
  const rows = Array.isArray(data) ? data : data?.items ?? [];
  const items = rows.map((r) => applyLocalRefundOverlay(mapRow(r)));
  return {
    items,
    pagination: data?.pagination ?? { page: 1, limit: items.length || 10, total: items.length, totalPages: 1 },
  };
};

export function buildMockOrder(raw) {
  const s = getMockAdminStore();
  const c = s.customers.find((x) => x.id === raw.customerId);
  const shop = s.shops.find((x) => x.id === raw.shopId);
  const payment = s.payments.find((p) => p.orderId === raw.id) ?? null;
  const refund = payment ? s.refunds.find((r) => r.paymentId === payment.id) ?? null : null;
  return applyLocalRefundOverlay(
    normalizeOrder({
      ...raw,
      customer: c ? { id: c.id, fullName: c.fullName, phone: c.phone } : null,
      shop: shop ? { id: shop.id, name: shop.name, address: shop.address, phone: shop.phone } : null,
      items: raw.items.map((it) => ({ ...it, dishName: s.dishes.find((d) => d.id === it.dishId)?.name ?? null })),
      payment,
      refund,
    })
  );
}

const mockList = (params = {}, forcedShopId) => {
  const { status, method, page = 1, limit = 10, customerId, from, to } = params;
  const shopId = forcedShopId ?? (params.shopId ? Number(params.shopId) : undefined);
  let rows = getMockAdminStore().orders
    .filter((o) => (shopId ? o.shopId === shopId : true))
    .filter((o) => (status ? o.status === status : true))
    .filter((o) => (customerId ? o.customerId === Number(customerId) : true))
    .filter((o) => (from ? new Date(o.createdAt) >= new Date(from) : true))
    .filter((o) => (to ? new Date(o.createdAt) <= new Date(to) : true))
    .map(buildMockOrder);
  if (params.paymentStatus) rows = rows.filter((o) => o.payment?.status === params.paymentStatus);
  if (method) rows = rows.filter((o) => o.payment?.method === method);
  rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const p = Number(page) || 1;
  const l = Number(limit) || 10;
  return {
    items: rows.slice((p - 1) * l, p * l),
    pagination: { page: p, limit: l, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / l)) },
  };
};

const findMock = (orderId) => {
  const o = getMockAdminStore().orders.find((x) => x.id === Number(orderId));
  if (!o) throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
  return o;
};

const NEXT = {
  confirm: ['PENDING', 'CONFIRMED'],
  prepare: ['CONFIRMED', 'PREPARING'],
  deliver: ['PREPARING', 'DELIVERING'],
  complete: ['DELIVERING', 'COMPLETED'],
};

const mockUpdateStatus = (orderId, action) => {
  const step = NEXT[action];
  if (!step) throw createMockHttpError(400, 'Hành động không hợp lệ', 'INVALID_ACTION');
  const o = findMock(orderId);
  if (o.status !== step[0]) throw createMockHttpError(409, 'Trạng thái đơn hàng không cho phép thao tác này', 'INVALID_ORDER_STATUS');
  o.status = step[1];
  o.updatedAt = new Date().toISOString();
  if (action === 'complete') {
    const p = getMockAdminStore().payments.find((x) => x.orderId === o.id);
    if (p && p.method === 'COD' && p.status === 'UNPAID') {
      p.status = 'PAID';
      p.paidAt = o.updatedAt;
    }
  }
  return buildMockOrder(o);
};

const mockRefund = (o, reason) => {
  const s = getMockAdminStore();
  const p = s.payments.find((x) => x.orderId === o.id);
  if (!p || p.status === 'REFUNDED') return;
  if (p.status === 'PAID') {
    s.refunds.push({
      id: s.refunds.reduce((m, r) => Math.max(m, r.id), 0) + 1,
      paymentId: p.id,
      orderId: o.id,
      amount: p.amount,
      reason: reason ?? o.reason,
      refundedAt: new Date().toISOString(),
    });
    p.status = 'REFUNDED';
  }
};

const mockReject = (orderId, reason) => {
  const o = findMock(orderId);
  if (o.status !== 'PENDING') throw createMockHttpError(409, 'Chỉ từ chối được đơn đang chờ xác nhận', 'ORDER_NOT_REJECTABLE');
  o.status = 'REJECTED';
  o.reason = reason ?? null;
  o.updatedAt = new Date().toISOString();
  mockRefund(o, reason);
  return buildMockOrder(o);
};

// Gọi backend thật trước; chỉ dùng mock khi USE_MOCK hoặc lỗi mạng
async function withFallback(real, mock) {
  if (USE_MOCK) return { ...mock(), fromMock: true };
  try {
    return await real();
  } catch (err) {
    if (!isNetworkFallbackError(err)) throw err;
    return { ...mock(), fromMock: true };
  }
}

const listResult = (res, mapRow) => ({
  ...res,
  success: res?.success ?? true,
  data: normalizePage(res?.data, mapRow),
});

export const getSellerOrders = (params = {}) => withFallback(
  async () => {
    const query = { ...params };
    const isHistoryOnly = ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(query.status);
    const fetchActive = !query.status || !isHistoryOnly;
    const fetchHistory = !query.status || isHistoryOnly;

    const [activeRes, histRes] = await Promise.all([
      fetchActive ? axiosClient.get('/seller/orders', { params: query }) : Promise.resolve(null),
      fetchHistory
        ? axiosClient.get('/seller/orders/history', {
            params: {
              page: query.page || 1,
              limit: query.limit || 50,
              ...(query.status ? { status: query.status } : {}),
            },
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    const mergedMap = new Map();
    [...(activeRes?.data?.items || []), ...(histRes?.data?.items || [])].forEach((row) => {
      if (row?.id && !mergedMap.has(row.id)) mergedMap.set(row.id, row);
    });
    const combined = [...mergedMap.values()];

    // Bổ sung thông tin chi tiết (món ăn, SĐT, địa chỉ) cho tối đa 25 đơn mới nhất nếu summary thiếu items
    const enriched = await Promise.all(
      combined.map(async (row, idx) => {
        if ((row.items && row.items.length > 0) || idx >= 25) return normalizeOrder(row);
        try {
          const detailRes = await axiosClient.get(`/orders/${row.id}`);
          return normalizeOrder(detailRes?.data || row);
        } catch {
          return normalizeOrder(row);
        }
      })
    );

    return {
      success: true,
      data: {
        items: enriched,
        pagination: {
          page: Number(query.page) || 1,
          limit: Number(query.limit) || 50,
          total: enriched.length,
          totalPages: 1,
        },
      },
    };
  },
  () => ({ success: true, data: mockList(params, resolveMockSellerShopId()) })
);

export const getAdminOrders = (params = {}) => withFallback(
  async () => listResult(await axiosClient.get('/admin/orders', { params })),
  () => ({ success: true, data: mockList(params) })
);

export const getAdminTransactions = (params = {}) => withFallback(
  async () => {
    const [txRes, ordRes] = await Promise.all([
      axiosClient.get('/admin/transactions', { params }),
      axiosClient.get('/admin/orders', { params: { page: params.page || 1, limit: params.limit || 50 } }).catch(() => null),
    ]);
    const orderById = new Map((ordRes?.data?.items || []).map((o) => [o.id, o]));
    const normalized = listResult(txRes);
    normalized.data.items = normalized.data.items.map((row) => {
      const ord = orderById.get(row.id);
      if (!ord) return row;
      return {
        ...row,
        receiverName: row.receiverName || ord.receiverName || null,
        customer: row.customer || (ord.receiverName ? { id: null, fullName: ord.receiverName } : null),
        itemCount: ord.itemCount,
        itemNames: ord.itemNames,
      };
    });
    return normalized;
  },
  () => ({ success: true, data: mockList(params) })
);

export const updateOrderStatus = (orderId, action) => withFallback(
  async () => {
    if (!NEXT[action]) throw createMockHttpError(400, 'Hành động không hợp lệ', 'INVALID_ACTION');
    const res = await axiosClient.patch(`/orders/${orderId}/${action}`);
    return { ...res, success: res?.success ?? true, data: normalizeOrder(res?.data) };
  },
  () => ({ success: true, data: mockUpdateStatus(orderId, action) })
);

// Backend chưa có endpoint duyệt hoàn tiền của admin -> xử lý trên mock + session overlay
export const approveRefund = async (orderId, fallbackAmount = null, fallbackReason = null) => {
  const s = getMockAdminStore();
  const existing = s.orders.find((x) => x.id === Number(orderId));
  if (existing) {
    const p = s.payments.find((x) => x.orderId === existing.id);
    if (!p || p.status === 'UNPAID' || p.status === 'FAILED') {
      throw createMockHttpError(409, 'Đơn hàng không có khoản thanh toán để hoàn tiền', 'NO_PAID_PAYMENT');
    }
    mockRefund(existing, existing.reason || fallbackReason);
    return { success: true, data: buildMockOrder(existing), fromMock: true };
  }

  const now = new Date().toISOString();
  const record = {
    id: Date.now(),
    amount: Number(fallbackAmount) || 0,
    reason: fallbackReason || 'Quản trị viên duyệt hoàn tiền',
    refundedAt: now,
  };
  s.localApprovedRefunds[Number(orderId)] = record;
  return { success: true, data: { id: Number(orderId), refund: record }, fromMock: true };
};
