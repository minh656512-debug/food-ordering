import axiosClient, { USE_MOCK } from './axiosClient.js';
import { getMockAdminStore, createMockHttpError } from '../mocks/mockSessionStore.js';
import { REFUND_REASON_OPTIONS } from '../utils/constants.js';

const REASON_MAP = Object.fromEntries(REFUND_REASON_OPTIONS.map((r) => [r.value, r.label]));

const mockRefundStore = {
  nextId: 500,
  refunds: [],
  notifications: [],
};

export const resetMockRefundStore = () => {
  mockRefundStore.nextId = 500;
  mockRefundStore.refunds = [];
  mockRefundStore.notifications = [];
};

export const getMockRefundsForOrder = (orderId) =>
  mockRefundStore.refunds.filter((r) => r.orderId === Number(orderId));

const getMockUserContext = () => {
  const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
  const s = getMockAdminStore();
  const customer = user ? s.customers.find((c) => c.accountId === user.accountId) : null;
  const seller = user ? s.sellers.find((se) => se.accountId === user.accountId) : null;
  const shop = seller ? s.shops.find((sh) => sh.sellerId === seller.id) : null;
  return { user, s, customer, seller, shop };
};

const buildMockPreview = (orderId) => {
  const { s, customer } = getMockUserContext();
  const order = s.orders.find((o) => o.id === Number(orderId));
  if (!order || !customer || order.customerId !== customer.id) {
    throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
  }
  const payment = s.payments.find((p) => p.orderId === order.id);
  const shop = s.shops.find((sh) => sh.id === order.shopId);
  const isPaid = payment?.status === 'PAID';
  const existing = mockRefundStore.refunds.filter((r) => r.orderId === order.id);
  const confirmedAmt = existing
    .filter((r) => r.status === 'REFUNDED')
    .reduce((sum, r) => sum + Number(r.approvedAmount || r.amount || 0), 0);
  const hasActive = existing.some((r) =>
    ['PENDING_STORE', 'STORE_APPROVED', 'PENDING_ADMIN', 'ADMIN_NEEDS_EVIDENCE'].includes(r.status)
  );
  const totalPaid = isPaid || payment?.status === 'REFUNDED' ? Number(payment.amount ?? order.totalAmount) : 0;
  const remaining = Math.max(0, totalPaid - confirmedAmt);
  const settlementMode =
    order.status === 'COMPLETED' && isPaid ? 'SETTLED_97_3' : 'PLATFORM_HELD';
  const commAdj = settlementMode === 'SETTLED_97_3' ? Math.round((remaining * 3) / 100) : 0;
  const storeRef = Math.max(0, remaining - commAdj);

  return {
    success: true,
    data: {
      orderId: order.id,
      orderStatus: order.status,
      paymentId: payment?.id || null,
      paymentMethod: payment?.method || null,
      paymentStatus: payment?.status || null,
      totalPaidAmount: totalPaid,
      totalRemainingRefundable: remaining,
      settlementMode,
      commissionRate: 3,
      canRequest: isPaid && remaining > 0 && !hasActive,
      stores: [
        {
          shopId: order.shopId,
          shopName: shop?.name || 'Cửa hàng',
          foodSubtotal: Number(order.foodSubtotal || order.totalAmount),
          storeDiscountAmount: Number(order.storeDiscountAmount || 0),
          platformDiscountAmount: Number(order.platformDiscountAmount || 0),
          shippingFee: Number(order.shippingFee || 0),
          customerPayableAmount: totalPaid,
          alreadyRefundedAmount: confirmedAmt,
          remainingPayableAmount: remaining,
          hasActiveRequest: hasActive,
          items: (order.items || []).map((it) => ({
            ...it,
            dishName: s.dishes.find((d) => d.id === it.dishId)?.name || `Món #${it.dishId}`,
            subtotal: Number(it.price) * Number(it.quantity),
          })),
          sampleFullBreakdown: {
            requestedAmount: remaining,
            storeRefundAmount: storeRef,
            commissionAdjustment: commAdj,
            settlementMode,
          },
        },
      ],
      existingRefunds: existing,
    },
  };
};

export const refundApi = {
  async uploadImages(files) {
    if (USE_MOCK) {
      const arr = Array.from(files || []);
      return {
        success: true,
        data: {
          urls: arr.map((_, idx) => `/uploads/refunds/mock_${Date.now()}_${idx}.png`),
        },
      };
    }
    const formData = new FormData();
    Array.from(files).forEach((f) => formData.append('images', f));
    return axiosClient.post('/refunds/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  async getOrderRefundPreview(orderId) {
    if (USE_MOCK) return buildMockPreview(orderId);
    return axiosClient.get(`/orders/${orderId}/refund-preview`);
  },

  async createRefund(orderId, payload) {
    if (USE_MOCK) {
      const preview = buildMockPreview(orderId).data;
      if (!preview.canRequest) {
        throw createMockHttpError(409, 'Đơn hàng chưa đủ điều kiện hoặc đang có yêu cầu hoàn tiền', 'DUPLICATE_REFUND_REQUEST');
      }
      const { s, customer } = getMockUserContext();
      const order = s.orders.find((o) => o.id === Number(orderId));
      const shop = s.shops.find((sh) => sh.id === order.shopId);
      const reqAmt = Number(payload.requestedAmount || preview.totalRemainingRefundable);
      if (reqAmt <= 0 || reqAmt > preview.totalRemainingRefundable) {
        throw createMockHttpError(400, 'Số tiền yêu cầu hoàn không hợp lệ', 'INVALID_REFUND_AMOUNT');
      }
      const settlementMode = preview.settlementMode;
      const commissionAdjustment =
        settlementMode === 'SETTLED_97_3' ? Math.round((reqAmt * 3) / 100) : 0;
      const storeRefundAmount =
        settlementMode === 'SETTLED_97_3' ? Math.max(0, reqAmt - commissionAdjustment) : reqAmt;
      const id = mockRefundStore.nextId++;
      const now = new Date().toISOString();
      const reasonLabel = REASON_MAP[payload.reasonCode] || payload.reasonCode;
      const created = {
        id,
        refundCode: `RF-${order.id}-${id}`,
        orderId: order.id,
        shopId: order.shopId,
        customerId: customer.id,
        status: 'PENDING_STORE',
        reasonCode: payload.reasonCode,
        reasonLabel,
        reason: payload.description ? `${reasonLabel}: ${payload.description}` : reasonLabel,
        description: payload.description || '',
        evidenceImages: payload.evidenceImages || [],
        refundScope: reqAmt >= preview.totalRemainingRefundable ? 'FULL' : 'PARTIAL',
        refundItems: payload.refundItems || [],
        amount: reqAmt,
        requestedAmount: reqAmt,
        approvedAmount: reqAmt,
        refundFoodAmount: reqAmt,
        refundShippingAmount: 0,
        commissionRate: 3,
        commissionableRefundBase: reqAmt,
        commissionAdjustment,
        storeRefundAmount,
        platformRefundAmount: Math.max(0, reqAmt - storeRefundAmount),
        settlementMode,
        receiveMethod: payload.receiveMethod,
        bankInfo: {
          receiveMethod: payload.receiveMethod,
          bankName: payload.bankName || null,
          bankAccountNumber: payload.bankAccountNumber || null,
          bankAccountHolder: payload.bankAccountHolder || null,
          receiveQrImage: payload.receiveQrImage || null,
        },
        customer: { id: customer.id, fullName: customer.fullName, phone: customer.phone },
        shop: { id: shop.id, name: shop.name },
        order: {
          id: order.id,
          status: order.status,
          totalAmount: order.totalAmount,
          items: preview.stores[0].items,
        },
        createdAt: now,
        updatedAt: now,
        histories: [
          {
            id: id * 10 + 1,
            fromStatus: null,
            toStatus: 'PENDING_STORE',
            action: 'CREATE_REQUEST',
            actorRole: 'CUSTOMER',
            actorName: customer.fullName,
            note: payload.description || reasonLabel,
            createdAt: now,
          },
        ],
      };
      mockRefundStore.refunds.unshift(created);
      return { success: true, data: created };
    }
    return axiosClient.post(`/orders/${orderId}/refunds`, payload);
  },

  async getMyRefunds(params = {}) {
    if (USE_MOCK) {
      const { customer } = getMockUserContext();
      const items = mockRefundStore.refunds.filter(
        (r) =>
          (!customer || r.customerId === customer.id) &&
          (!params.orderId || r.orderId === Number(params.orderId))
      );
      return { success: true, data: { items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } } };
    }
    return axiosClient.get('/refunds/my', { params });
  },

  async getRefundDetail(refundId) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item) throw createMockHttpError(404, 'Không tìm thấy yêu cầu hoàn tiền', 'REFUND_NOT_FOUND');
      return { success: true, data: item };
    }
    return axiosClient.get(`/refunds/${refundId}`);
  },

  async cancelRefund(refundId, note) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || item.status !== 'PENDING_STORE') {
        throw createMockHttpError(409, 'Không thể hủy yêu cầu hoàn tiền này', 'REFUND_NOT_CANCELLABLE');
      }
      const now = new Date().toISOString();
      item.status = 'CANCELLED';
      item.updatedAt = now;
      item.histories.push({
        id: Date.now(),
        fromStatus: 'PENDING_STORE',
        toStatus: 'CANCELLED',
        action: 'CUSTOMER_CANCEL',
        actorRole: 'CUSTOMER',
        actorName: item.customer?.fullName || 'Khách hàng',
        note: note || 'Khách hàng hủy yêu cầu hoàn tiền',
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/refunds/${refundId}/cancel`, { note });
  },

  async getSellerRefunds(params = {}) {
    if (USE_MOCK) {
      const { shop } = getMockUserContext();
      let items = mockRefundStore.refunds.filter((r) => !shop || r.shopId === shop.id);
      if (params.status) items = items.filter((r) => r.status === params.status);
      if (params.search) {
        const q = params.search.trim().toLowerCase();
        items = items.filter(
          (r) =>
            r.refundCode.toLowerCase().includes(q) ||
            String(r.orderId).includes(q) ||
            (r.customer?.fullName || '').toLowerCase().includes(q)
        );
      }
      return {
        success: true,
        data: { items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 }, statusCounts: {} },
      };
    }
    return axiosClient.get('/seller/refunds', { params });
  },

  async approveByStore(refundId, note) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || item.status !== 'PENDING_STORE') {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const now = new Date().toISOString();
      item.status = 'STORE_APPROVED';
      item.storeReviewedAt = now;
      item.storeNote = note || 'Cửa hàng đã chấp nhận yêu cầu hoàn tiền';
      item.histories.push({
        id: Date.now(),
        fromStatus: 'PENDING_STORE',
        toStatus: 'STORE_APPROVED',
        action: 'STORE_APPROVE',
        actorRole: 'SELLER',
        actorName: item.shop?.name || 'Cửa hàng',
        note: item.storeNote,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/seller/refunds/${refundId}/approve`, { note });
  },

  async rejectByStore(refundId, reason) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || item.status !== 'PENDING_STORE') {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const now = new Date().toISOString();
      item.status = 'STORE_REJECTED';
      item.storeReviewedAt = now;
      item.storeNote = reason;
      item.histories.push({
        id: Date.now(),
        fromStatus: 'PENDING_STORE',
        toStatus: 'STORE_REJECTED',
        action: 'STORE_REJECT',
        actorRole: 'SELLER',
        actorName: item.shop?.name || 'Cửa hàng',
        note: reason,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/seller/refunds/${refundId}/reject`, { reason });
  },

  async submitTransferProof(refundId, payload) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || !['STORE_APPROVED', 'ADMIN_NEEDS_EVIDENCE'].includes(item.status)) {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const prev = item.status;
      const now = new Date().toISOString();
      item.status = 'PENDING_ADMIN';
      item.transferredAmount = Number(payload.transferredAmount);
      item.transferBankName = payload.transferBankName;
      item.transferTransactionCode = payload.transferTransactionCode;
      item.transferredAt = payload.transferredAt;
      item.transferReceiptImage = payload.transferReceiptImage;
      item.transferNote = payload.transferNote || null;
      item.transferSubmittedAt = now;
      item.histories.push({
        id: Date.now(),
        fromStatus: prev,
        toStatus: 'PENDING_ADMIN',
        action: 'SUBMIT_TRANSFER_PROOF',
        actorRole: 'SELLER',
        actorName: item.shop?.name || 'Cửa hàng',
        note: `Mã GD: ${payload.transferTransactionCode}`,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/seller/refunds/${refundId}/transfer-proof`, payload);
  },

  async getAdminRefunds(params = {}) {
    if (USE_MOCK) {
      let items = [...mockRefundStore.refunds];
      if (params.status) items = items.filter((r) => r.status === params.status);
      if (params.search) {
        const q = params.search.trim().toLowerCase();
        items = items.filter(
          (r) =>
            r.refundCode.toLowerCase().includes(q) ||
            String(r.orderId).includes(q) ||
            (r.customer?.fullName || '').toLowerCase().includes(q) ||
            (r.shop?.name || '').toLowerCase().includes(q)
        );
      }
      return {
        success: true,
        data: { items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 }, statusCounts: {} },
      };
    }
    return axiosClient.get('/admin/refunds', { params });
  },

  async verifyByAdmin(refundId, note) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || item.status !== 'PENDING_ADMIN') {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const now = new Date().toISOString();
      item.status = 'REFUNDED';
      item.adminVerifiedAt = now;
      item.refundedAt = now;
      item.reconciledAt = now;
      item.adminNote = note || 'Admin đã xác minh hoàn tiền thành công';
      const s = getMockAdminStore();
      const pay = s.payments.find((p) => p.orderId === item.orderId);
      const totalConfirmedForOrder = mockRefundStore.refunds
        .filter((r) => r.orderId === item.orderId && r.status === 'REFUNDED')
        .reduce((sum, r) => sum + Math.max(0, Number(r.approvedAmount ?? r.amount ?? 0)), 0);
      if (pay && totalConfirmedForOrder >= Number(pay.amount || 0)) {
        pay.status = 'REFUNDED';
      }
      item.histories.push({
        id: Date.now(),
        fromStatus: 'PENDING_ADMIN',
        toStatus: 'REFUNDED',
        action: 'ADMIN_VERIFY_REFUND',
        actorRole: 'ADMIN',
        actorName: 'Quản trị viên',
        note: item.adminNote,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/admin/refunds/${refundId}/verify`, { note });
  },

  async requestEvidenceByAdmin(refundId, note) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || item.status !== 'PENDING_ADMIN') {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const now = new Date().toISOString();
      item.status = 'ADMIN_NEEDS_EVIDENCE';
      item.adminNote = note;
      item.histories.push({
        id: Date.now(),
        fromStatus: 'PENDING_ADMIN',
        toStatus: 'ADMIN_NEEDS_EVIDENCE',
        action: 'ADMIN_REQUEST_EVIDENCE',
        actorRole: 'ADMIN',
        actorName: 'Quản trị viên',
        note,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/admin/refunds/${refundId}/request-evidence`, { note });
  },

  async rejectByAdmin(refundId, reason) {
    if (USE_MOCK) {
      const item = mockRefundStore.refunds.find((r) => r.id === Number(refundId));
      if (!item || !['PENDING_ADMIN', 'ADMIN_NEEDS_EVIDENCE'].includes(item.status)) {
        throw createMockHttpError(409, 'Trạng thái không hợp lệ', 'INVALID_REFUND_STATUS');
      }
      const prev = item.status;
      const now = new Date().toISOString();
      item.status = 'ADMIN_REJECTED';
      item.adminVerifiedAt = now;
      item.adminNote = reason;
      item.histories.push({
        id: Date.now(),
        fromStatus: prev,
        toStatus: 'ADMIN_REJECTED',
        action: 'ADMIN_REJECT',
        actorRole: 'ADMIN',
        actorName: 'Quản trị viên',
        note: reason,
        createdAt: now,
      });
      return { success: true, data: item };
    }
    return axiosClient.patch(`/admin/refunds/${refundId}/reject`, { reason });
  },

  async getNotifications() {
    if (USE_MOCK) {
      return { success: true, data: { items: mockRefundStore.notifications, unreadCount: 0 } };
    }
    return axiosClient.get('/refunds/notifications');
  },

  async markNotificationRead(id) {
    if (USE_MOCK) return { success: true };
    return axiosClient.patch(`/refunds/notifications/${id}/read`);
  },
};
