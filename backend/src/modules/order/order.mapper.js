import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import { REFUND_REASON_LABELS } from "../../common/constants/refundStatus.js";
import { buildSepayQrUrl } from "./payment.sepay.js";
import {
    getOrderRefunds,
    getPaymentRefunds,
    isActiveRefund,
    isConfirmedRefund
} from "./refund.rules.js";

// Mapper của module order: quyết định dữ liệu trả về, không bao giờ trả thẳng bản ghi Prisma.
// Decimal -> Number, Date -> chuỗi ISO.

export const toIso = (date) => (date ? (date instanceof Date ? date.toISOString() : new Date(date).toISOString()) : null);
export const toNumber = (value) => (value === null || value === undefined ? null : Number(value));

export const toPaymentInfo = (payment) =>
    payment
        ? {
              id: payment.id,
              method: payment.method,
              status: payment.status,
              amount: toNumber(payment.amount),
              transactionId: payment.transactionId,
              paidAt: toIso(payment.paidAt),
              confirmedAt: toIso(payment.confirmedAt)
          }
        : null;

export const toRefundInfo = (refund) =>
    refund
        ? {
              id: refund.id,
              refundCode: refund.refundCode || `RF-${String(refund.id).padStart(6, "0")}`,
              status: refund.status || "REFUNDED",
              amount: toNumber(refund.amount),
              requestedAmount: toNumber(refund.requestedAmount) ?? toNumber(refund.amount),
              approvedAmount: toNumber(refund.approvedAmount) ?? toNumber(refund.amount),
              reasonCode: refund.reasonCode ?? null,
              reasonLabel: refund.reasonCode
                  ? REFUND_REASON_LABELS[refund.reasonCode] || refund.reason
                  : refund.reason,
              reason: refund.reason,
              description: refund.description ?? null,
              storeNote: refund.storeNote ?? null,
              adminNote: refund.adminNote ?? null,
              commissionAdjustment: toNumber(refund.commissionAdjustment) ?? 0,
              storeRefundAmount: toNumber(refund.storeRefundAmount) ?? 0,
              settlementMode: refund.settlementMode || "SETTLED_97_3",
              transferredAmount: toNumber(refund.transferredAmount),
              transferBankName: refund.transferBankName ?? null,
              transferTransactionCode: refund.transferTransactionCode ?? null,
              transferredAt: toIso(refund.transferredAt),
              transferReceiptImage: refund.transferReceiptImage ?? null,
              refundedAt: toIso(refund.refundedAt),
              createdAt: toIso(refund.createdAt) || toIso(refund.refundedAt),
              shopId: refund.shopId ?? null,
              shopName: refund.shop?.name ?? null,
              histories: Array.isArray(refund.histories)
                  ? refund.histories.map((h) => ({
                        id: h.id,
                        fromStatus: h.fromStatus ?? null,
                        toStatus: h.toStatus,
                        action: h.action,
                        actorRole: h.actorRole,
                        actorName: h.actorName ?? null,
                        note: h.note ?? null,
                        createdAt: toIso(h.createdAt)
                    }))
                  : []
          }
        : null;

const buildRefundSummary = (order, payment) => {
    const refunds = getOrderRefunds({
        refunds: order?.refunds,
        payments: payment ? [payment] : order?.payments
    });
    const paidAmount = payment && (payment.status === PAYMENT_STATUS.PAID || payment.status === PAYMENT_STATUS.REFUNDED)
        ? Math.max(0, Number(payment.amount ?? order?.totalAmount ?? 0))
        : 0;
    const totalRefundedAmount = refunds
        .filter(isConfirmedRefund)
        .reduce((sum, r) => sum + Math.max(0, Number(r.approvedAmount || r.amount || 0)), 0);
    const activeRequests = refunds.filter(isActiveRefund);
    const activeLockedAmount = activeRequests.reduce(
        (sum, r) => sum + Math.max(0, Number(r.requestedAmount || r.amount || 0)),
        0
    );
    const shopIds = new Set(
        (order?.items || [])
            .map((it) => it?.dish?.shopId ?? it?.dish?.shop?.id)
            .filter(Boolean)
            .map(Number)
    );
    if (shopIds.size === 0 && order?.shopId) {
        shopIds.add(Number(order.shopId));
    }
    const activeShopIds = new Set(
        activeRequests.map((r) => Number(r.shopId)).filter(Boolean)
    );
    const hasShopWithoutActive =
        shopIds.size > 1
            ? [...shopIds].some((sid) => !activeShopIds.has(sid))
            : activeRequests.length === 0;

    const remainingRefundableAmount = Math.max(0, paidAmount - totalRefundedAmount);
    const canRequestRefund =
        paidAmount > 0 &&
        remainingRefundableAmount > 0 &&
        payment?.status !== PAYMENT_STATUS.REFUNDED &&
        hasShopWithoutActive;
    const latestRefund = refunds[0] || null;
    return {
        totalPaidAmount: paidAmount,
        totalRefundedAmount,
        activeLockedAmount,
        remainingRefundableAmount,
        activeRefundCount: activeRequests.length,
        canRequestRefund,
        latestRefundStatus: latestRefund?.status ?? null,
        latestRefundCode: latestRefund?.refundCode ?? null
    };
};

export const toOrderItemResponse = (item) => ({
    id: item.id,
    dishId: item.dishId,
    dishName: item.dish?.name ?? null,
    image: item.dish?.image ?? null,
    quantity: item.quantity,
    price: toNumber(item.price),
    subtotal: toNumber(item.price) * item.quantity
});

// Chi tiết một đơn hàng (kèm món, thanh toán mới nhất, hoàn tiền và ưu đãi nếu có)
export const toOrderResponse = (order, voucherData = null, viewerRole = null) => {
    const payment = order.payments?.[0] ?? null;
    const mappedItems = (order.items ?? []).map(toOrderItemResponse);
    const itemsSubtotal = mappedItems.reduce((sum, it) => sum + Number(it.subtotal || 0), 0);
    const foodSubtotal =
        order.foodSubtotal !== undefined && order.foodSubtotal !== null && Number(order.foodSubtotal) > 0
            ? toNumber(order.foodSubtotal)
            : itemsSubtotal;
    const shippingFee = toNumber(order.shippingFee) ?? 0;
    const serviceFee = toNumber(order.serviceFee) ?? 0;

    // Hỗ trợ cả voucherData dạng cũ { voucherCode, discountAmount } lẫn dạng mới { platformVoucher, storeVoucher, vouchers, legacySummary }
    const isStructured = Boolean(
        voucherData &&
            ("vouchers" in voucherData || "platformVoucher" in voucherData || "storeVoucher" in voucherData)
    );
    const platformVoucher = isStructured ? voucherData.platformVoucher ?? null : null;
    const storeVoucher = isStructured ? voucherData.storeVoucher ?? null : null;
    const vouchers = isStructured
        ? voucherData.vouchers ?? []
        : voucherData
          ? [voucherData]
          : [];
    const legacySummary = isStructured ? voucherData.legacySummary ?? null : voucherData;

    const platformDiscountAmount =
        order.platformDiscountAmount !== undefined && order.platformDiscountAmount !== null
            ? toNumber(order.platformDiscountAmount)
            : Number(platformVoucher?.discountAmount ?? 0);
    const storeDiscountAmount =
        order.storeDiscountAmount !== undefined && order.storeDiscountAmount !== null
            ? toNumber(order.storeDiscountAmount)
            : Number(storeVoucher?.discountAmount ?? 0);
    const totalDiscountAmount =
        order.totalDiscountAmount !== undefined &&
        order.totalDiscountAmount !== null &&
        Number(order.totalDiscountAmount) > 0
            ? toNumber(order.totalDiscountAmount)
            : platformDiscountAmount + storeDiscountAmount > 0
              ? platformDiscountAmount + storeDiscountAmount
              : Number(legacySummary?.discountAmount ?? 0);
    const storeNetRevenue =
        order.storeNetRevenue !== undefined &&
        order.storeNetRevenue !== null &&
        Number(order.storeNetRevenue) > 0
            ? toNumber(order.storeNetRevenue)
            : Math.max(0, foodSubtotal - storeDiscountAmount - serviceFee);

    const isSeller = viewerRole === "SELLER";
    const visibleVouchers = isSeller
        ? vouchers.filter((v) => v.fundingSource !== "PLATFORM")
        : vouchers;
    const visibleLegacy = isSeller ? storeVoucher : legacySummary;

    return {
        id: order.id,
        status: order.status,
        subtotal: foodSubtotal,
        foodSubtotal,
        shippingFee,
        serviceFee,
        storeDiscountAmount,
        ...(isSeller ? {} : { platformDiscountAmount }),
        totalDiscountAmount: isSeller ? storeDiscountAmount : totalDiscountAmount,
        discountAmount: isSeller ? storeDiscountAmount : totalDiscountAmount,
        storeNetRevenue,
        voucherCode: visibleLegacy?.voucherCode ?? null,
        voucher: visibleLegacy ?? null,
        ...(isSeller ? {} : { platformVoucher }),
        storeVoucher,
        vouchers: visibleVouchers,
        totalAmount: toNumber(order.totalAmount),
        receiverName: order.receiverName,
        receiverPhone: order.receiverPhone,
        deliveryAddress: order.deliveryAddr,
        note: order.note,
        reason: order.reason,
        createdAt: toIso(order.createdAt),
        updatedAt: toIso(order.updatedAt),
        customer: order.customer
            ? { id: order.customer.id, fullName: order.customer.fullName }
            : null,
        shop: order.shop
            ? {
                  id: order.shop.id,
                  name: order.shop.name,
                  address: order.shop.address,
                  phone: order.shop.phone
              }
            : null,
        items: mappedItems,
        payment: toPaymentInfo(payment),
        paymentStatus: payment?.status ?? null,
        paymentMethod: payment?.method ?? null,
        refund: toRefundInfo(
            getOrderRefunds({ refunds: order.refunds, payments: order.payments })[0] ??
                getPaymentRefunds(payment)[0] ??
                null
        ),
        refunds: getOrderRefunds({ refunds: order.refunds, payments: order.payments }).map(toRefundInfo),
        refundSummary: buildRefundSummary(order, payment),
        qrUrl: (order.id && order.totalAmount) ? buildSepayQrUrl(order.id, order.totalAmount) : null
    };
};

// Bản gọn cho danh sách
export const toOrderSummary = (order) => {
    const payment = order.payments?.[0] ?? null;
    const refundSummary = buildRefundSummary(order, payment);
    return {
        id: order.id,
        status: order.status,
        foodSubtotal: toNumber(order.foodSubtotal) ?? toNumber(order.totalAmount),
        storeDiscountAmount: toNumber(order.storeDiscountAmount) ?? 0,
        storeNetRevenue: toNumber(order.storeNetRevenue) ?? toNumber(order.totalAmount),
        totalAmount: toNumber(order.totalAmount),
        receiverName: order.receiverName,
        deliveryAddress: order.deliveryAddr ?? null,
        createdAt: toIso(order.createdAt),
        shop: order.shop ? { id: order.shop.id, name: order.shop.name } : null,
        itemCount: (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
        itemNames: (order.items ?? []).map((item) => item.dish?.name).filter(Boolean),
        paymentMethod: payment?.method ?? null,
        paymentStatus: payment?.status ?? null,
        refundSummary
    };
};

// Danh sách có phân trang
export const toPage = (rows, total, page, limit, mapRow) => ({
    items: rows.map(mapRow),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
});
