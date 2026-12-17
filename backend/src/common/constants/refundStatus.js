// Trạng thái yêu cầu hoàn tiền (cột HOAN_TIEN.TrangThai)
export const REFUND_STATUS = Object.freeze({
    PENDING_STORE: "PENDING_STORE",
    STORE_APPROVED: "STORE_APPROVED",
    STORE_REJECTED: "STORE_REJECTED",
    PENDING_ADMIN: "PENDING_ADMIN",
    ADMIN_NEEDS_EVIDENCE: "ADMIN_NEEDS_EVIDENCE",
    ADMIN_REJECTED: "ADMIN_REJECTED",
    REFUNDED: "REFUNDED",
    CANCELLED: "CANCELLED"
});

// Các trạng thái đang xử lý (chặn gửi trùng lặp cho cùng phần hàng hóa)
export const ACTIVE_REFUND_STATUSES = Object.freeze([
    REFUND_STATUS.PENDING_STORE,
    REFUND_STATUS.STORE_APPROVED,
    REFUND_STATUS.PENDING_ADMIN,
    REFUND_STATUS.ADMIN_NEEDS_EVIDENCE
]);

// Các trạng thái đã kết thúc
export const TERMINAL_REFUND_STATUSES = Object.freeze([
    REFUND_STATUS.STORE_REJECTED,
    REFUND_STATUS.ADMIN_REJECTED,
    REFUND_STATUS.REFUNDED,
    REFUND_STATUS.CANCELLED
]);

// 9 lý do hoàn tiền chuẩn
export const REFUND_REASON_CODES = Object.freeze([
    "STORE_NOT_CONFIRMED",
    "STORE_CANCELLED",
    "WRONG_ITEM",
    "MISSING_ITEM",
    "NOT_AS_DESCRIBED",
    "QUALITY_ISSUE",
    "DELIVERY_FAILED",
    "CUSTOMER_CANCEL",
    "OTHER"
]);

export const REFUND_REASON_LABELS = Object.freeze({
    STORE_NOT_CONFIRMED: "Cửa hàng không xác nhận đơn",
    STORE_CANCELLED: "Cửa hàng hủy đơn",
    WRONG_ITEM: "Giao sai món",
    MISSING_ITEM: "Thiếu món",
    NOT_AS_DESCRIBED: "Món ăn không đúng mô tả",
    QUALITY_ISSUE: "Món ăn có vấn đề về chất lượng",
    DELIVERY_FAILED: "Đơn hàng giao không thành công",
    CUSTOMER_CANCEL: "Khách muốn hủy đơn",
    OTHER: "Lý do khác"
});

export const REFUND_RECEIVE_METHOD = Object.freeze({
    BANK_ACCOUNT: "BANK_ACCOUNT",
    BANK_QR: "BANK_QR"
});

export const REFUND_SETTLEMENT_MODE = Object.freeze({
    SETTLED_97_3: "SETTLED_97_3",
    PLATFORM_HELD: "PLATFORM_HELD"
});
