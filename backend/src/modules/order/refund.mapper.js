import { REFUND_REASON_LABELS } from "../../common/constants/refundStatus.js";
import { toIso, toNumber, toOrderItemResponse, toPaymentInfo, toRefundInfo } from "./order.mapper.js";

const parseJsonSafe = (raw, fallback) => {
    if (!raw) return fallback;
    if (typeof raw !== "string") return raw;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
};

export const toRefundHistoryItem = (h) => ({
    id: h.id,
    refundId: h.refundId,
    fromStatus: h.fromStatus ?? null,
    toStatus: h.toStatus,
    action: h.action,
    actorAccountId: h.actorAccountId ?? null,
    actorRole: h.actorRole,
    actorName: h.actorName ?? null,
    note: h.note ?? null,
    metadata: parseJsonSafe(h.metadataJson, null),
    createdAt: toIso(h.createdAt)
});

export const toRefundRequestResponse = (
    refund,
    { includeSensitiveBank = true } = {}
) => {
    if (!refund) return null;

    const evidenceImages = parseJsonSafe(refund.evidenceImages, []);
    const refundItems = parseJsonSafe(refund.refundItemsJson, []);
    const rawOrderItems = refund.order?.items || [];
    const scopedOrderItems = refund.shopId
        ? rawOrderItems.filter((it) =>
              it.dish?.shopId ? Number(it.dish.shopId) === Number(refund.shopId) : true
          )
        : rawOrderItems;
    const orderItems = (scopedOrderItems.length > 0 ? scopedOrderItems : rawOrderItems).map(
        toOrderItemResponse
    );

    const bankInfo = includeSensitiveBank
        ? {
              receiveMethod: refund.receiveMethod ?? null,
              bankName: refund.bankName ?? null,
              bankAccountNumber: refund.bankAccountNumber ?? null,
              bankAccountHolder: refund.bankAccountHolder ?? null,
              receiveQrImage: refund.receiveQrImage ?? null
          }
        : null;

    const transferInfo = refund.transferTransactionCode || refund.transferReceiptImage || refund.transferredAmount
        ? {
              transferredAmount: toNumber(refund.transferredAmount),
              transferBankName: refund.transferBankName ?? null,
              transferTransactionCode: refund.transferTransactionCode ?? null,
              transferredAt: toIso(refund.transferredAt),
              transferReceiptImage: refund.transferReceiptImage ?? null,
              transferNote: refund.transferNote ?? null,
              transferSubmittedBy: refund.transferSubmittedBy ?? null,
              transferSubmittedAt: toIso(refund.transferSubmittedAt)
          }
        : null;

    return {
        id: refund.id,
        refundCode: refund.refundCode || `RF-${String(refund.id).padStart(6, "0")}`,
        orderId: refund.orderId ?? refund.order?.id ?? null,
        shopId: refund.shopId ?? refund.shop?.id ?? null,
        customerId: refund.customerId ?? refund.customer?.id ?? null,
        paymentId: refund.paymentId,
        status: refund.status || "REFUNDED",
        reasonCode: refund.reasonCode ?? null,
        reasonLabel: refund.reasonCode
            ? REFUND_REASON_LABELS[refund.reasonCode] || refund.reason
            : refund.reason,
        reason: refund.reason,
        description: refund.description ?? null,
        evidenceImages: Array.isArray(evidenceImages) ? evidenceImages : [],
        refundScope: refund.refundScope || "FULL",
        refundItems: Array.isArray(refundItems) ? refundItems : [],
        orderStatusAtRequest: refund.orderStatusAtRequest ?? refund.order?.status ?? null,

        // Số liệu tài chính & hoa hồng 3%
        amount: toNumber(refund.amount) ?? 0,
        requestedAmount: toNumber(refund.requestedAmount) ?? toNumber(refund.amount) ?? 0,
        approvedAmount: toNumber(refund.approvedAmount) ?? toNumber(refund.amount) ?? 0,
        refundFoodAmount: toNumber(refund.refundFoodAmount) ?? 0,
        refundShippingAmount: toNumber(refund.refundShippingAmount) ?? 0,
        commissionRate: toNumber(refund.commissionRate) ?? 3,
        commissionableRefundBase: toNumber(refund.commissionableRefundBase) ?? 0,
        commissionAdjustment: toNumber(refund.commissionAdjustment) ?? 0,
        storeRefundAmount: toNumber(refund.storeRefundAmount) ?? 0,
        platformRefundAmount: toNumber(refund.platformRefundAmount) ?? 0,
        platformVoucherAdjustment: toNumber(refund.platformVoucherAdjustment) ?? 0,
        storeVoucherAdjustment: toNumber(refund.storeVoucherAdjustment) ?? 0,
        settlementMode: refund.settlementMode || "SETTLED_97_3",
        platformPayableAdjustment: toNumber(refund.platformPayableAdjustment) ?? 0,
        reconciledAt: toIso(refund.reconciledAt),

        // Thông tin nhận tiền (chỉ trả cho chủ đơn, chủ cửa hàng liên quan và Admin)
        receiveMethod: includeSensitiveBank ? refund.receiveMethod ?? null : null,
        bankInfo,

        // Xử lý của cửa hàng
        storeReviewedBy: refund.storeReviewedBy ?? null,
        storeReviewedAt: toIso(refund.storeReviewedAt),
        storeNote: refund.storeNote ?? null,

        // Thông tin chuyển tiền & biên lai
        transferredAmount: toNumber(refund.transferredAmount),
        transferBankName: refund.transferBankName ?? null,
        transferTransactionCode: refund.transferTransactionCode ?? null,
        transferredAt: toIso(refund.transferredAt),
        transferReceiptImage: refund.transferReceiptImage ?? null,
        transferNote: refund.transferNote ?? null,
        transferSubmittedBy: refund.transferSubmittedBy ?? null,
        transferSubmittedAt: toIso(refund.transferSubmittedAt),
        transferInfo,

        // Xác minh của Admin
        adminVerifiedBy: refund.adminVerifiedBy ?? null,
        adminVerifiedAt: toIso(refund.adminVerifiedAt),
        adminNote: refund.adminNote ?? null,

        refundedAt: toIso(refund.refundedAt),
        createdAt: toIso(refund.createdAt) || toIso(refund.refundedAt),
        updatedAt: toIso(refund.updatedAt) || toIso(refund.refundedAt),

        customer: refund.customer
            ? {
                  id: refund.customer.id,
                  fullName: refund.customer.fullName,
                  phone: refund.customer.phone ?? null
              }
            : null,
        shop: refund.shop
            ? {
                  id: refund.shop.id,
                  name: refund.shop.name,
                  phone: refund.shop.phone ?? null,
                  address: refund.shop.address ?? null
              }
            : null,
        payment: toPaymentInfo(refund.payment),
        order: refund.order
            ? {
                  id: refund.order.id,
                  status: refund.order.status,
                  foodSubtotal: toNumber(refund.order.foodSubtotal) ?? 0,
                  shippingFee: toNumber(refund.order.shippingFee) ?? 0,
                  platformDiscountAmount: toNumber(refund.order.platformDiscountAmount) ?? 0,
                  storeDiscountAmount: toNumber(refund.order.storeDiscountAmount) ?? 0,
                  totalDiscountAmount: toNumber(refund.order.totalDiscountAmount) ?? 0,
                  commissionRate: toNumber(refund.order.commissionRate) ?? 3,
                  storeNetRevenue: toNumber(refund.order.storeNetRevenue) ?? 0,
                  totalAmount: toNumber(refund.order.totalAmount) ?? 0,
                  receiverName: refund.order.receiverName ?? null,
                  receiverPhone: refund.order.receiverPhone ?? null,
                  deliveryAddress: refund.order.deliveryAddr ?? null,
                  createdAt: toIso(refund.order.createdAt),
                  items: orderItems
              }
            : null,
        histories: (refund.histories || []).map(toRefundHistoryItem)
    };
};

export const toNotificationResponse = (n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    referenceType: n.referenceType ?? null,
    referenceId: n.referenceId ?? null,
    isRead: Boolean(n.isRead),
    createdAt: toIso(n.createdAt)
});

export { toRefundInfo as toRefundResponse };
