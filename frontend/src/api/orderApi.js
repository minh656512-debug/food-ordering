import axiosClient, { USE_MOCK } from './axiosClient.js';
import { menuApi } from './menuApi.js';
import { getMockRefundsForOrder } from './refundApi.js';
import { consumeMockVouchersForOrder, releaseMockVoucherForOrder } from './promotionApi.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';

export const orderApi = {
  async placeOrder(payload) {
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const cartRes = await menuApi.getCart();
      const cartItems = cartRes?.data?.items || [];
      const subtotal = cartItems.reduce(
        (sum, it) => sum + Number(it.dish?.price || it.price || 0) * Number(it.quantity || 1),
        0
      );
      const shopId = cartItems[0]?.dish?.shopId || cartItems[0]?.dish?.shop?.id || 1;
      const nextId = s.orders.reduce((m, o) => Math.max(m, o.id), 0) + 1;

      let platformDiscountAmount = 0;
      let storeDiscountAmount = 0;
      let totalDiscountAmount = 0;
      let platformVoucher = null;
      let storeVoucher = null;
      let vouchers = [];
      let voucherSummary = null;

      const hasVouchers = Boolean(
        payload?.voucherCode ||
          payload?.platformVoucherCode ||
          payload?.storeVoucherCode ||
          (Array.isArray(payload?.voucherCodes) && payload.voucherCodes.length > 0)
      );

      if (hasVouchers && cartItems.length > 0) {
        const applied = consumeMockVouchersForOrder({
          code: payload.voucherCode,
          platformVoucherCode: payload.platformVoucherCode,
          storeVoucherCode: payload.storeVoucherCode,
          voucherCodes: payload.voucherCodes,
          subtotal,
          shippingFee: Number(payload?.shippingFee || 0),
          items: cartItems,
          shopId,
          orderId: nextId,
        });
        platformDiscountAmount = applied.platformDiscountAmount || 0;
        storeDiscountAmount = applied.storeDiscountAmount || 0;
        totalDiscountAmount = applied.totalDiscountAmount || 0;
        platformVoucher = applied.platformVoucher
          ? {
              voucherCode: applied.platformVoucher.code,
              promotionName: applied.platformVoucher.name,
              fundingSource: 'PLATFORM',
              sponsorLabel: 'Sàn FoodOrder VN tài trợ',
              discountAmount: platformDiscountAmount,
              status: 'APPLIED',
            }
          : null;
        storeVoucher = applied.storeVoucher
          ? {
              voucherCode: applied.storeVoucher.code,
              promotionName: applied.storeVoucher.name,
              fundingSource: 'STORE',
              sponsorLabel: 'Cửa hàng tài trợ',
              discountAmount: storeDiscountAmount,
              status: 'APPLIED',
            }
          : null;
        vouchers = [platformVoucher, storeVoucher].filter(Boolean);
        voucherSummary = vouchers[0] || null;
      }

      const shippingFee = Number(payload?.shippingFee || 0);
      const finalTotal = Math.max(0, subtotal + shippingFee - totalDiscountAmount);
      const storeNetRevenue = Math.max(0, subtotal - storeDiscountAmount);
      const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
      const cust = s.customers.find((c) => c.accountId === user?.accountId) || s.customers[0];
      const nowIso = new Date().toISOString();
      const createdOrder = {
        id: nextId,
        customerId: cust?.id || 1,
        shopId,
        subtotal,
        foodSubtotal: subtotal,
        shippingFee,
        platformDiscountAmount,
        storeDiscountAmount,
        totalDiscountAmount,
        discountAmount: totalDiscountAmount,
        storeNetRevenue,
        voucherCode: voucherSummary?.voucherCode || null,
        voucher: voucherSummary,
        platformVoucher,
        storeVoucher,
        vouchers,
        totalAmount: finalTotal,
        status: 'PENDING',
        receiverName: payload.receiverName,
        receiverPhone: payload.receiverPhone,
        deliveryAddress: payload.deliveryAddress,
        note: payload.note || null,
        createdAt: nowIso,
        updatedAt: nowIso,
        items: cartItems.map((it, idx) => ({
          id: idx + 1,
          dishId: it.dishId || it.dish?.id,
          quantity: Number(it.quantity || 1),
          price: Number(it.dish?.price || it.price || 0),
        })),
      };
      s.orders.unshift(createdOrder);
      s.payments.push({
        id: s.payments.reduce((m, p) => Math.max(m, p.id), 0) + 1,
        orderId: nextId,
        method: payload.paymentMethod || 'COD',
        status: 'UNPAID',
        amount: finalTotal,
        transactionId: null,
        paidAt: null,
      });
      await menuApi.clearCart().catch(() => {});

      return {
        success: true,
        message: 'Đặt hàng thành công',
        data: { ...buildMockOrder(createdOrder), orderId: nextId },
      };
    }
    return axiosClient.post('/orders', payload);
  },
  async getMyOrders() {
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
      const cust = s.customers.find((c) => c.accountId === user?.accountId);
      if (!cust) return { success: true, data: { items: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } } };
      return { success: true, data: mockList({ customerId: cust.id, limit: 50 }) };
    }
    return axiosClient.get('/orders/my');
  },
  async reorderOrder(orderId) {
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
      const cust = s.customers.find((c) => c.accountId === user?.accountId);
      const order = s.orders.find((x) => x.id === Number(orderId));
      if (!order || !cust || Number(order.customerId) !== Number(cust.id)) {
        throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'COMPLETED') {
        throw createMockHttpError(409, 'Chỉ có thể mua lại các đơn hàng đã hoàn thành', 'ORDER_NOT_REORDERABLE');
      }
      const shop = s.shops.find((sh) => sh.id === order.shopId);
      const seller = shop ? s.sellers?.find((sel) => sel.id === shop.sellerId) : null;
      const sellerAcc = seller ? s.accounts?.find((acc) => acc.id === seller.accountId) : null;
      if (!shop || shop.status !== 'OPEN' || (sellerAcc && sellerAcc.status !== 'ACTIVE')) {
        throw createMockHttpError(409, 'Cửa hàng đã ngừng hoạt động', 'SHOP_CLOSED');
      }

      const cartRes = await menuApi.getCart();
      const cartItems = cartRes?.data?.items || [];
      if (cartItems.length > 0) {
        const existingShopId = cartItems[0]?.dish?.shopId ?? cartItems[0]?.dish?.shop?.id;
        if (existingShopId && Number(existingShopId) !== Number(order.shopId)) {
          throw createMockHttpError(
            409,
            'Giỏ hàng hiện đang có món từ cửa hàng khác. Vui lòng hoàn tất hoặc xóa giỏ hàng hiện tại trước khi mua lại.',
            'INVALID_SHOP'
          );
        }
      }

      const MAX_QTY = 99;
      const existingQtyMap = new Map(cartItems.map((it) => [Number(it.dishId), Number(it.quantity) || 0]));
      const addedItems = [];
      const skippedItems = [];
      const adjustedItems = [];
      const priceChangedItems = [];

      for (const item of order.items || []) {
        const dishId = Number(item.dishId);
        const dish = s.dishes.find((d) => d.id === dishId);
        if (!dish || Number(dish.shopId) !== Number(order.shopId)) {
          skippedItems.push({ dishId, dishName: `Món #${dishId}`, reason: 'NOT_FOUND', message: 'Món ăn không còn tồn tại' });
          continue;
        }
        const hasStock = typeof dish.stock === 'number';
        const availStock = hasStock ? Math.max(0, Number(dish.stock)) : MAX_QTY;
        if (dish.status !== 'AVAILABLE' || (hasStock && availStock <= 0)) {
          skippedItems.push({ dishId, dishName: dish.name, reason: 'OUT_OF_STOCK', message: 'Món ăn đã hết hàng' });
          continue;
        }
        const currentInCart = existingQtyMap.get(dishId) || 0;
        const maxAddable = Math.max(0, Math.min(MAX_QTY, availStock) - currentInCart);
        const reqQty = Math.max(1, Number(item.quantity) || 1);
        if (maxAddable <= 0) {
          skippedItems.push({ dishId, dishName: dish.name, reason: 'INSUFFICIENT_STOCK', message: 'Số lượng trong giỏ đã đạt giới hạn tồn kho' });
          continue;
        }
        const finalAddQty = Math.min(reqQty, maxAddable);
        if (finalAddQty < reqQty) {
          adjustedItems.push({ dishId, dishName: dish.name, requestedQty: reqQty, addedQty: finalAddQty });
        }
        if (Number(item.price) !== Number(dish.price)) {
          priceChangedItems.push({ dishId, dishName: dish.name, oldPrice: Number(item.price), currentPrice: Number(dish.price) });
        }

        await menuApi.addToCart({ dishId, quantity: finalAddQty });
        existingQtyMap.set(dishId, currentInCart + finalAddQty);
        addedItems.push({ dishId, dishName: dish.name, quantity: finalAddQty, price: Number(dish.price) });
      }

      if (addedItems.length === 0) {
        const allNotFound = skippedItems.every((it) => it.reason === 'NOT_FOUND');
        throw createMockHttpError(
          409,
          allNotFound ? 'Món ăn trong đơn không còn tồn tại' : 'Các món ăn trong đơn hiện đã hết hàng hoặc không đủ tồn kho',
          'NO_VALID_ITEMS'
        );
      }

      const refreshed = await menuApi.getCart();
      const refreshedItems = refreshed?.data?.items || [];
      const totalQuantity = refreshedItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
      const subtotal = refreshedItems.reduce((sum, it) => sum + Number(it.dish?.price || 0) * (Number(it.quantity) || 1), 0);

      const warnings = [];
      if (skippedItems.some((it) => it.reason === 'OUT_OF_STOCK')) warnings.push('Một số món đã hết hàng');
      if (skippedItems.some((it) => it.reason === 'NOT_FOUND')) warnings.push('Một số món ăn không còn tồn tại');
      if (skippedItems.some((it) => it.reason === 'INSUFFICIENT_STOCK') || adjustedItems.length > 0) {
        warnings.push('Một số món được điều chỉnh số lượng theo giới hạn tồn kho');
      }
      if (priceChangedItems.length > 0) warnings.push('Giá món ăn đã thay đổi');

      const message = warnings.length > 0 ? warnings.join('. ') : 'Mua lại thành công';
      return {
        success: true,
        message,
        data: {
          orderId: order.id,
          shop: { id: shop.id, name: shop.name },
          addedItems,
          skippedItems,
          adjustedItems,
          priceChangedItems,
          warnings,
          cart: { id: 1, totalQuantity, subtotal },
        },
      };
    }
    return axiosClient.post(`/orders/${orderId}/reorder`);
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
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const id = Number(paymentId);
      const payment =
        s.payments.find((p) => p.id === id) ||
        s.payments.find((p) => p.orderId === id);
      if (!payment) {
        throw createMockHttpError(404, 'Không tìm thấy giao dịch', 'PAYMENT_NOT_FOUND');
      }
      const order = s.orders.find((o) => o.id === payment.orderId) || null;
      const amount = Math.round(Number(payment.amount ?? order?.totalAmount ?? 0));
      const qrUrl = `https://qr.sepay.vn/img?acc=0966517360&bank=MBBank&amount=${amount}&des=DH${payment.orderId}`;
      return {
        success: true,
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          orderStatus: order?.status ?? null,
          method: payment.method,
          status: payment.status,
          amount,
          transactionId: payment.transactionId ?? null,
          paidAt: payment.paidAt ?? null,
          qrUrl,
          qrCodeUrl: qrUrl,
        },
      };
    }
    return axiosClient.get(`/payments/${paymentId}/status`);
  },
  async confirmScanSuccess(paymentId, receivedAmount) {
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const id = Number(paymentId);
      const payment =
        s.payments.find((p) => p.id === id) ||
        s.payments.find((p) => p.orderId === id);
      if (!payment) {
        throw createMockHttpError(404, 'Không tìm thấy giao dịch', 'PAYMENT_NOT_FOUND');
      }
      const order = s.orders.find((o) => o.id === payment.orderId) || null;
      const required = Number(order?.totalAmount ?? payment.amount ?? 0);
      if (receivedAmount !== undefined && receivedAmount !== null && Number(receivedAmount) < required) {
        throw createMockHttpError(
          400,
          `Số tiền chuyển chưa đủ: nhận ${Number(receivedAmount).toLocaleString('vi-VN')}đ, cần ${required.toLocaleString('vi-VN')}đ`,
          'INSUFFICIENT_AMOUNT'
        );
      }
      const nowIso = new Date().toISOString();
      payment.status = 'PAID';
      payment.paidAt = nowIso;
      if (!payment.transactionId) {
        payment.transactionId = `SEPAY-${payment.id}-${Date.now()}`;
      }
      if (order && order.status === 'PENDING') {
        order.status = 'CONFIRMED';
        order.updatedAt = nowIso;
      }
      return {
        success: true,
        data: {
          payment: toPayment(payment),
          order: order ? { id: order.id, status: order.status } : null,
          status: 'PAID',
        },
      };
    }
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
    if (USE_MOCK) {
      const o = getMockAdminStore().orders.find((x) => x.id === Number(orderId));
      if (o) {
        o.status = 'CANCELLED';
        o.reason = reason || 'Khách hàng hủy đơn';
        o.updatedAt = new Date().toISOString();
      }
      releaseMockVoucherForOrder(orderId);
      return { success: true, data: { orderId: Number(orderId), status: 'CANCELLED', reason } };
    }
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
    if (USE_MOCK) {
      const s = getMockAdminStore();
      const orderId = Number(payload?.orderId);
      const order = s.orders.find((o) => o.id === orderId);
      if (!order) {
        throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'PENDING') {
        throw createMockHttpError(409, 'Chỉ thanh toán được đơn đang chờ xác nhận', 'ORDER_NOT_PAYABLE');
      }
      let payment = s.payments.find((p) => p.orderId === order.id);
      if (!payment) {
        payment = {
          id: s.payments.reduce((m, p) => Math.max(m, p.id), 0) + 1,
          orderId: order.id,
          method: payload?.method || 'SEPAY',
          status: 'UNPAID',
          amount: order.totalAmount,
          transactionId: null,
          paidAt: null,
        };
        s.payments.push(payment);
      }
      if (payment.status === 'PAID') {
        throw createMockHttpError(409, 'Đơn hàng đã được thanh toán', 'ALREADY_PAID');
      }
      if (payment.status === 'REFUNDED') {
        throw createMockHttpError(409, 'Đơn hàng đã được hoàn tiền', 'ORDER_NOT_PAYABLE');
      }
      const method = payload?.method || payment.method || 'SEPAY';
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      payment.method = method;
      payment.status = 'UNPAID';
      payment.paidAt = null;
      payment.expiresAt = expiresAt;
      payment.transactionId = `SEPAY-${payment.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const amount = Math.round(Number(payment.amount ?? order.totalAmount ?? 0));
      const qrUrl = `https://qr.sepay.vn/img?acc=0966517360&bank=MBBank&amount=${amount}&des=DH${order.id}`;
      return {
        success: true,
        message: 'Đã tạo mã QR thanh toán SePay',
        data: {
          payment: toPayment(payment),
          order: { id: order.id, status: order.status },
          qrUrl,
          qrCodeUrl: qrUrl,
          expiresAt,
          bankInfo: {
            bankName: 'MBBank',
            accountNumber: '0966517360',
            accountName: 'PHAN HOAI NAM',
            transferContent: `DH${order.id}`,
          },
        },
      };
    }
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
  refundCode: r.refundCode ?? null,
  status: r.status ?? 'REFUNDED',
  amount: r.amount ?? null,
  requestedAmount: r.requestedAmount ?? r.amount ?? null,
  approvedAmount: r.approvedAmount ?? r.amount ?? null,
  reasonCode: r.reasonCode ?? null,
  reasonLabel: r.reasonLabel ?? r.reason ?? null,
  reason: r.reason ?? null,
  description: r.description ?? null,
  storeNote: r.storeNote ?? null,
  adminNote: r.adminNote ?? null,
  commissionAdjustment: r.commissionAdjustment ?? 0,
  storeRefundAmount: r.storeRefundAmount ?? 0,
  settlementMode: r.settlementMode ?? 'SETTLED_97_3',
  transferredAmount: r.transferredAmount ?? null,
  transferBankName: r.transferBankName ?? null,
  transferTransactionCode: r.transferTransactionCode ?? null,
  transferredAt: r.transferredAt ?? null,
  transferReceiptImage: r.transferReceiptImage ?? null,
  refundedAt: r.refundedAt ?? null,
  createdAt: r.createdAt ?? r.refundedAt ?? null,
  shopId: r.shopId ?? null,
  shopName: r.shopName ?? null,
  histories: Array.isArray(r.histories) ? r.histories : [],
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
  const foodSubtotal = o.foodSubtotal ?? o.subtotal ?? o.totalAmount ?? payment?.amount ?? 0;
  const storeDiscountAmount = o.storeDiscountAmount ?? o.storeVoucher?.discountAmount ?? 0;
  const platformDiscountAmount = o.platformDiscountAmount ?? o.platformVoucher?.discountAmount ?? 0;
  const totalDiscountAmount =
    o.totalDiscountAmount ?? o.discountAmount ?? (platformDiscountAmount + storeDiscountAmount || o.voucher?.discountAmount || 0);
  const storeNetRevenue = o.storeNetRevenue ?? Math.max(0, Number(foodSubtotal) - Number(storeDiscountAmount));

  return {
    id: o.id,
    status: o.status,
    subtotal: foodSubtotal,
    foodSubtotal,
    shippingFee: o.shippingFee ?? 0,
    serviceFee: o.serviceFee ?? 0,
    platformDiscountAmount,
    storeDiscountAmount,
    totalDiscountAmount,
    discountAmount: totalDiscountAmount,
    storeNetRevenue,
    voucherCode: o.voucherCode ?? o.voucher?.voucherCode ?? null,
    voucher: o.voucher ?? null,
    platformVoucher: o.platformVoucher ?? null,
    storeVoucher: o.storeVoucher ?? null,
    vouchers: Array.isArray(o.vouchers) ? o.vouchers : o.voucher ? [o.voucher] : [],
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
    paymentStatus: payment?.status ?? o.paymentStatus ?? null,
    paymentMethod: payment?.method ?? o.paymentMethod ?? null,
    qrUrl: o.qrUrl ?? null,
    refund,
    refunds: Array.isArray(o.refunds) ? o.refunds.map(toRefund) : refund ? [refund] : [],
    refundSummary: o.refundSummary ?? null,
    ...(Array.isArray(o.itemNames) ? { itemNames: o.itemNames, itemCount: o.itemCount } : {}),
  };
}

const applyLocalRefundOverlay = (row) => {
  if (!USE_MOCK) return row;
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
  const mockWorkflowRefunds = getMockRefundsForOrder(raw.id);

  if (mockWorkflowRefunds.length === 0) {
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

  const mergedRefunds = [...mockWorkflowRefunds, ...(refund ? [refund] : [])];
  const paidAmount =
    payment && (payment.status === 'PAID' || payment.status === 'REFUNDED')
      ? Math.max(0, Number(payment.amount ?? raw.totalAmount ?? 0))
      : 0;
  const totalRefundedAmount = mergedRefunds
    .filter((r) => !r.status || r.status === 'REFUNDED')
    .reduce((sum, r) => sum + Math.max(0, Number(r.approvedAmount ?? r.amount ?? 0)), 0);
  const activeRequests = mergedRefunds.filter((r) =>
    ['PENDING_STORE', 'STORE_APPROVED', 'PENDING_ADMIN', 'ADMIN_NEEDS_EVIDENCE'].includes(r.status)
  );
  const remainingRefundableAmount = Math.max(0, paidAmount - totalRefundedAmount);
  const latest = mergedRefunds[0] || null;
  const refundSummary = {
    totalPaidAmount: paidAmount,
    totalRefundedAmount,
    activeLockedAmount: activeRequests.reduce(
      (sum, r) => sum + Math.max(0, Number(r.requestedAmount ?? r.amount ?? 0)),
      0
    ),
    remainingRefundableAmount,
    activeRefundCount: activeRequests.length,
    canRequestRefund:
      paidAmount > 0 &&
      remainingRefundableAmount > 0 &&
      payment?.status !== 'REFUNDED' &&
      activeRequests.length === 0,
    latestRefundStatus: latest?.status ?? null,
    latestRefundCode: latest?.refundCode ?? null,
  };

  return applyLocalRefundOverlay(
    normalizeOrder({
      ...raw,
      customer: c ? { id: c.id, fullName: c.fullName, phone: c.phone } : null,
      shop: shop ? { id: shop.id, name: shop.name, address: shop.address, phone: shop.phone } : null,
      items: raw.items.map((it) => ({ ...it, dishName: s.dishes.find((d) => d.id === it.dishId)?.name ?? null })),
      payment,
      refund: latest,
      refunds: mergedRefunds,
      refundSummary,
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
  releaseMockVoucherForOrder(o.id);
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

export const approveRefund = async (orderId, fallbackAmount = null, fallbackReason = null) => {
  if (!USE_MOCK) {
    try {
      const res = await axiosClient.post(`/admin/orders/${orderId}/refund`, {
        reason: fallbackReason || 'Quản trị viên duyệt hoàn tiền',
      });
      return { ...res, success: res?.success ?? true, data: normalizeOrder(res?.data) };
    } catch (err) {
      if (!isNetworkFallbackError(err)) throw err;
    }
  }

  const s = getMockAdminStore();
  const existing = s.orders.find((x) => x.id === Number(orderId));
  if (existing) {
    const p = s.payments.find((x) => x.orderId === existing.id);
    if (!p || p.status === 'UNPAID' || p.status === 'FAILED') {
      throw createMockHttpError(409, 'Đơn hàng không có khoản thanh toán để hoàn tiền', 'NO_PAID_PAYMENT');
    }
    mockRefund(existing, existing.reason || fallbackReason);
    releaseMockVoucherForOrder(existing.id);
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
