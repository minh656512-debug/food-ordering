export const ORDER_STATUS_META = {
  PENDING: { label: 'Chờ xác nhận', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  CONFIRMED: { label: 'Đã xác nhận', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  PREPARING: { label: 'Đang chuẩn bị', badge: 'bg-orange-100 text-orange-800 border-orange-300' },
  DELIVERING: { label: 'Đang giao', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  COMPLETED: { label: 'Hoàn thành', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'Đã hủy', badge: 'bg-gray-100 text-gray-600 border-gray-200' },
  REJECTED: { label: 'Đã từ chối', badge: 'bg-red-50 text-red-700 border-red-200' },
};

export const PAYMENT_STATUS_META = {
  UNPAID: { label: 'Chờ thanh toán', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  PAID: { label: 'Đã thanh toán', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  FAILED: { label: 'Thất bại', badge: 'bg-red-50 text-red-700 border-red-200' },
  REFUNDED: { label: 'Đã hoàn tiền', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
};

export const PAYMENT_METHOD_META = {
  SEPAY: { label: 'SePay VietQR', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  COD: { label: 'Tiền mặt (COD)', badge: 'bg-gray-50 text-gray-700 border-gray-200' },
  MOMO: { label: 'MoMo', badge: 'bg-pink-50 text-pink-700 border-pink-200' },
  VNPAY: { label: 'VNPay', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  MOCK: { label: 'Thanh toán thử', badge: 'bg-gray-50 text-gray-600 border-gray-200' },
};

export const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// 'NONE' | 'REQUESTED' | 'REFUNDED'
export const orderRefundState = (order) => {
  if (!order) return 'NONE';
  if (order.refund || order.payment?.status === 'REFUNDED') return 'REFUNDED';
  if ((order.status === 'CANCELLED' || order.status === 'REJECTED') && order.payment?.status === 'PAID') {
    return 'REQUESTED';
  }
  return 'NONE';
};
