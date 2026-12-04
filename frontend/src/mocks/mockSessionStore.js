import { initialMockDb, orders as seedOrders, payments as seedPayments, refunds as seedRefunds } from '../mocks/mockDatabase.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

let state = null;

/**
 * Kho dữ liệu mẫu dùng chung (mutable in-memory) giúp thao tác trên 5 trang Admin
 * và màn Seller giữ nguyên trạng thái khi chuyển qua lại giữa các trang.
 */
export function getMockAdminStore() {
  if (!state) {
    state = {
      accounts: clone(initialMockDb.accounts),
      customers: clone(initialMockDb.customers),
      sellers: clone(initialMockDb.sellers),
      shops: clone(initialMockDb.shops),
      categories: clone(initialMockDb.categories),
      dishes: clone(initialMockDb.dishes),
      orders: clone(seedOrders),
      payments: clone(seedPayments),
      refunds: clone(seedRefunds),
      localApprovedRefunds: {}, // { [orderId]: { amount, reason, refundedAt } }
      localRejectedSellers: {}, // { [sellerId]: application }
    };
  }
  return state;
}

/**
 * Phân biệt lỗi nghiệp vụ HTTP từ backend (4xx/5xx đã được axiosClient unwrap)
 * với lỗi kết nối mạng (backend chưa chạy / offline).
 */
export function isNetworkFallbackError(err) {
  if (!err) return true;
  if (err.response) return false;
  if (err.success === false || err.errorCode) return false;
  if (typeof err.status === 'number' && err.status >= 400) return false;
  return true;
}

export function createMockHttpError(status, message, errorCode = 'MOCK_ERROR') {
  const err = new Error(message);
  err.response = { status, data: { success: false, errorCode, message } };
  err.errorCode = errorCode;
  err.success = false;
  return err;
}
