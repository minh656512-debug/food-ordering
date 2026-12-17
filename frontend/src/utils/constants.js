export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
};

export const ACCOUNT_STATUS = {
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
};

export const SHOP_STATUS = {
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
  REJECTED: 'REJECTED',
};

export const DISH_STATUS = {
  AVAILABLE: 'AVAILABLE',
  UNAVAILABLE: 'UNAVAILABLE',
};

export const ORDER_STATUS = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  PREPARING: 'PREPARING',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  REJECTED: 'REJECTED',
};

export const PAYMENT_STATUS = {
  UNPAID: 'UNPAID',
  PAID: 'PAID',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
};

export const REFUND_STATUS = {
  PENDING_STORE: 'PENDING_STORE',
  STORE_APPROVED: 'STORE_APPROVED',
  STORE_REJECTED: 'STORE_REJECTED',
  PENDING_ADMIN: 'PENDING_ADMIN',
  ADMIN_NEEDS_EVIDENCE: 'ADMIN_NEEDS_EVIDENCE',
  ADMIN_REJECTED: 'ADMIN_REJECTED',
  REFUNDED: 'REFUNDED',
  CANCELLED: 'CANCELLED',
};

export const REFUND_REASON_OPTIONS = [
  { value: 'STORE_NOT_CONFIRMED', label: 'Cửa hàng không xác nhận đơn' },
  { value: 'STORE_CANCELLED', label: 'Cửa hàng hủy đơn' },
  { value: 'WRONG_ITEM', label: 'Giao sai món' },
  { value: 'MISSING_ITEM', label: 'Thiếu món' },
  { value: 'NOT_AS_DESCRIBED', label: 'Món ăn không đúng mô tả' },
  { value: 'QUALITY_ISSUE', label: 'Món ăn có vấn đề về chất lượng' },
  { value: 'DELIVERY_FAILED', label: 'Đơn hàng giao không thành công' },
  { value: 'CUSTOMER_CANCEL', label: 'Khách muốn hủy đơn' },
  { value: 'OTHER', label: 'Lý do khác' },
];
