import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_METHOD, PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import {
    ACTIVE_REFUND_STATUSES,
    REFUND_SETTLEMENT_MODE,
    REFUND_STATUS
} from "../../common/constants/refundStatus.js";

export const DEFAULT_COMMISSION_RATE = 3;

// Hỗ trợ cả mảng `payment.refunds` (schema mới) lẫn `payment.refund` (test mock cũ)
export const getPaymentRefunds = (payment) => {
    if (!payment) return [];
    if (Array.isArray(payment.refunds)) return payment.refunds.filter(Boolean);
    if (payment.refund) return [payment.refund];
    return [];
};

export const isConfirmedRefund = (refund) => {
    if (!refund) return false;
    return !refund.status || refund.status === REFUND_STATUS.REFUNDED;
};

export const isActiveRefund = (refund) =>
    Boolean(refund && ACTIVE_REFUND_STATUSES.includes(refund.status));

export const getOrderRefunds = (order) => {
    const map = new Map();
    for (const r of order?.refunds || []) {
        if (r?.id) map.set(r.id, r);
    }
    for (const p of order?.payments || []) {
        for (const r of getPaymentRefunds(p)) {
            if (r?.id && !map.has(r.id)) map.set(r.id, r);
        }
    }
    return [...map.values()].sort((a, b) => (b.id || 0) - (a.id || 0));
};

// Xác định chế độ đối soát 97%/3% vs tiền QR đang do Sàn giữ:
// - Chỉ áp dụng công thức 97% cửa hàng hoàn / 3% sàn điều chỉnh khi đơn đã COMPLETED và đã PAID
//   (hoặc đơn COD đã thu tiền PAID) — tức sàn đã ghi nhận 3% hoa hồng & cửa hàng đã nhận 97%.
// - Với đơn thanh toán QR/Online (SEPAY, VIETQR, MOMO, VNPAY, MOCK) nhưng CHƯA COMPLETED,
//   tiền vẫn do Sàn giữ nên không khấu trừ 3% hoa hồng giả.
export const resolveSettlementMode = (order, payment) => {
    if (!order || !payment) return REFUND_SETTLEMENT_MODE.PLATFORM_HELD;
    if (order.status === ORDER_STATUS.COMPLETED && payment.status === PAYMENT_STATUS.PAID) {
        return REFUND_SETTLEMENT_MODE.SETTLED_97_3;
    }
    if (payment.method === PAYMENT_METHOD.COD && payment.status === PAYMENT_STATUS.PAID) {
        return REFUND_SETTLEMENT_MODE.SETTLED_97_3;
    }
    return REFUND_SETTLEMENT_MODE.PLATFORM_HELD;
};

const safeParseJson = (raw) => {
    if (!raw) return null;
    if (typeof raw === "object") return raw;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
};

const allocateByWeight = (total, weights) => {
    const safeTotal = Math.max(0, Math.round(Number(total) || 0));
    const sumW = weights.reduce((s, w) => s + Math.max(0, Number(w) || 0), 0);
    if (safeTotal === 0 || sumW === 0) return weights.map(() => 0);

    const rows = weights.map((w, idx) => {
        const exact = (safeTotal * Math.max(0, Number(w) || 0)) / sumW;
        const floored = Math.floor(exact);
        return { idx, floored, rem: exact - floored };
    });
    let left = safeTotal - rows.reduce((s, r) => s + r.floored, 0);
    const sorted = [...rows].sort((a, b) => b.rem - a.rem);
    for (const r of sorted) {
        if (left <= 0) break;
        r.floored += 1;
        left -= 1;
    }
    const out = new Array(weights.length).fill(0);
    rows.forEach((r) => {
        out[r.idx] = r.floored;
    });
    return out;
};

// Tách đơn hàng thành từng lát cắt theo cửa hàng (hỗ trợ cả đơn 1 cửa hàng lẫn đơn nhiều cửa hàng)
export const extractStoreSlices = (order) => {
    if (!order) return [];
    const items = Array.isArray(order.items) ? order.items : [];
    const allocations = Array.isArray(order.costAllocations)
        ? order.costAllocations.filter((a) => !a.status || a.status === "ACTIVE")
        : [];

    const itemsByShop = new Map();
    for (const it of items) {
        const sid = Number(it.dish?.shopId || order.shopId);
        if (!itemsByShop.has(sid)) itemsByShop.set(sid, []);
        itemsByShop.get(sid).push(it);
    }

    if (allocations.length > 0) {
        return allocations.map((a) => {
            const sid = Number(a.shopId);
            const shopItems = itemsByShop.get(sid) || (sid === Number(order.shopId) ? items : []);
            const foodSubtotal = Math.max(0, Math.round(Number(a.foodSubtotal || 0)));
            const storeDiscountAmount = Math.max(0, Math.round(Number(a.storeDiscountAmount || 0)));
            const platformDiscountAmount = Math.max(0, Math.round(Number(a.platformDiscountAmount || 0)));
            const shippingFee = Math.max(0, Math.round(Number(a.shippingFee || 0)));
            const customerPayableAmount = Math.max(
                0,
                Math.round(
                    Number(
                        a.customerPayableAmount ??
                            Math.max(0, foodSubtotal + shippingFee - storeDiscountAmount - platformDiscountAmount)
                    )
                )
            );
            const foodCustomerPaid = Math.max(0, customerPayableAmount - shippingFee);
            return {
                shopId: sid,
                shopName: a.shop?.name || (sid === Number(order.shopId) ? order.shop?.name : null) || `Cửa hàng #${sid}`,
                items: shopItems,
                foodSubtotal,
                storeDiscountAmount,
                platformDiscountAmount,
                shippingFee,
                customerPayableAmount,
                foodCustomerPaid,
                commissionableFood: Math.max(0, foodSubtotal - storeDiscountAmount)
            };
        });
    }

    const shopIds = [...itemsByShop.keys()];
    if (shopIds.length <= 1) {
        const sid = Number(shopIds[0] || order.shopId);
        const itemsSum = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0);
        const shippingFee = Math.max(0, Math.round(Number(order.shippingFee || 0)));
        const storeDiscountAmount = Math.max(0, Math.round(Number(order.storeDiscountAmount || 0)));
        const platformDiscountAmount = Math.max(0, Math.round(Number(order.platformDiscountAmount || 0)));
        const foodSubtotal =
            Number(order.foodSubtotal || 0) > 0
                ? Math.round(Number(order.foodSubtotal))
                : itemsSum > 0
                  ? Math.round(itemsSum)
                  : Math.max(0, Math.round(Number(order.totalAmount || 0)) + storeDiscountAmount + platformDiscountAmount - shippingFee);
        const totalAmount = Math.max(
            0,
            Math.round(
                Number(
                    order.totalAmount ??
                        Math.max(0, foodSubtotal + shippingFee - storeDiscountAmount - platformDiscountAmount)
                )
            )
        );
        const foodCustomerPaid = Math.max(0, totalAmount - shippingFee);
        return [
            {
                shopId: sid,
                shopName: order.shop?.name || `Cửa hàng #${sid}`,
                items,
                foodSubtotal,
                storeDiscountAmount,
                platformDiscountAmount,
                shippingFee,
                customerPayableAmount: totalAmount,
                foodCustomerPaid,
                commissionableFood: Math.max(0, foodSubtotal - storeDiscountAmount)
            }
        ];
    }

    // Trường hợp đơn nhiều cửa hàng nhưng không có OrderCostAllocation: phân bổ theo tỷ trọng giá trị món ăn
    const subtotals = shopIds.map((sid) =>
        (itemsByShop.get(sid) || []).reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0)
    );
    const storeDiscs = allocateByWeight(order.storeDiscountAmount || 0, subtotals);
    const platDiscs = allocateByWeight(order.platformDiscountAmount || 0, subtotals);
    const shipShares = allocateByWeight(order.shippingFee || 0, subtotals);

    return shopIds.map((sid, idx) => {
        const foodSubtotal = Math.round(subtotals[idx]);
        const storeDiscountAmount = storeDiscs[idx];
        const platformDiscountAmount = platDiscs[idx];
        const shippingFee = shipShares[idx];
        const customerPayableAmount = Math.max(
            0,
            foodSubtotal + shippingFee - storeDiscountAmount - platformDiscountAmount
        );
        const foodCustomerPaid = Math.max(0, customerPayableAmount - shippingFee);
        const shopItems = itemsByShop.get(sid) || [];
        return {
            shopId: sid,
            shopName: shopItems[0]?.dish?.shop?.name || (sid === Number(order.shopId) ? order.shop?.name : null) || `Cửa hàng #${sid}`,
            items: shopItems,
            foodSubtotal,
            storeDiscountAmount,
            platformDiscountAmount,
            shippingFee,
            customerPayableAmount,
            foodCustomerPaid,
            commissionableFood: Math.max(0, foodSubtotal - storeDiscountAmount)
        };
    });
};

// Tính toán chi tiết số tiền hoàn, hoa hồng 3% cần điều chỉnh & phần cửa hàng phải hoàn (97%)
export const calculateRefundBreakdown = ({
    slice,
    requestedAmount,
    alreadyRefundedFood = 0,
    alreadyRefundedShipping = 0,
    alreadyCommissionableRefunded = 0,
    alreadyPlatformVoucherAdjusted = 0,
    commissionRate = DEFAULT_COMMISSION_RATE,
    settlementMode = REFUND_SETTLEMENT_MODE.SETTLED_97_3
}) => {
    const req = Math.round(Number(requestedAmount) || 0);
    if (!Number.isFinite(req) || req <= 0) {
        return { ok: false, message: "Số tiền yêu cầu hoàn phải lớn hơn 0" };
    }

    const remainingFoodCustomerPaid = Math.max(0, slice.foodCustomerPaid - Math.round(Number(alreadyRefundedFood) || 0));
    const remainingShipping = Math.max(0, slice.shippingFee - Math.round(Number(alreadyRefundedShipping) || 0));
    const remainingPayable = remainingFoodCustomerPaid + remainingShipping;

    if (req > remainingPayable) {
        return {
            ok: false,
            message: `Số tiền hoàn (${req.toLocaleString("vi-VN")}đ) vượt quá số tiền còn lại đủ điều kiện hoàn (${remainingPayable.toLocaleString("vi-VN")}đ)`
        };
    }

    const refundFoodAmount = Math.min(req, remainingFoodCustomerPaid);
    const refundShippingAmount = Math.max(0, req - refundFoodAmount);

    const foodRatio = slice.foodCustomerPaid > 0 ? refundFoodAmount / slice.foodCustomerPaid : 0;
    const remainingPlatformVoucher = Math.max(
        0,
        slice.platformDiscountAmount - Math.round(Number(alreadyPlatformVoucherAdjusted) || 0)
    );
    const platformVoucherAdjustment =
        refundFoodAmount === remainingFoodCustomerPaid
            ? remainingPlatformVoucher
            : Math.min(remainingPlatformVoucher, Math.round(slice.platformDiscountAmount * foodRatio));

    const storeVoucherAdjustment = Math.min(
        slice.storeDiscountAmount,
        Math.round(slice.storeDiscountAmount * foodRatio)
    );

    const remainingCommissionable = Math.max(
        0,
        slice.commissionableFood - Math.round(Number(alreadyCommissionableRefunded) || 0)
    );
    // Giá trị món tính hoa hồng đã loại giảm giá cửa hàng, không cộng trùng giảm giá;
    // với đơn có voucher sàn, cộng lại phần voucher sàn tương ứng vì hoa hồng 3% ban đầu thu trên (foodSubtotal - storeDiscount).
    const commissionableRefundBase = Math.min(
        remainingCommissionable,
        refundFoodAmount + platformVoucherAdjustment
    );

    const safeRate = Number.isFinite(Number(commissionRate)) && Number(commissionRate) >= 0
        ? Number(commissionRate)
        : DEFAULT_COMMISSION_RATE;

    if (settlementMode === REFUND_SETTLEMENT_MODE.PLATFORM_HELD) {
        return {
            ok: true,
            requestedAmount: req,
            approvedAmount: req,
            refundFoodAmount,
            refundShippingAmount,
            commissionRate: safeRate,
            commissionableRefundBase,
            commissionAdjustment: 0,
            storeRefundAmount: req,
            platformRefundAmount: 0,
            platformVoucherAdjustment,
            storeVoucherAdjustment,
            settlementMode,
            platformPayableAdjustment: req,
            remainingPayableBefore: remainingPayable
        };
    }

    // Chế độ đã đối soát 97%/3%:
    // - Cửa hàng đã thực nhận 97% giá trị tính hoa hồng; sàn đã thu 3%.
    // - Khách đã trả `refundFoodAmount` (tiền món) + `refundShippingAmount` (phí ship, 0% hoa hồng).
    // - Phần hoa hồng 3% trên số tiền món hoàn cho khách được sàn hoàn/điều chỉnh; cửa hàng hoàn 97%.
    const commissionOnCustomerPaid = Math.round((refundFoodAmount * safeRate) / 100);
    const commissionAdjustment = Math.round((commissionableRefundBase * safeRate) / 100);
    const storeRefundAmount = Math.max(0, refundFoodAmount - commissionOnCustomerPaid);
    const platformRefundAmount = Math.max(0, req - storeRefundAmount);
    const extraCommissionOnPlatformVoucher = Math.max(0, commissionAdjustment - commissionOnCustomerPaid);
    const platformPayableAdjustment = Math.max(
        0,
        platformVoucherAdjustment - extraCommissionOnPlatformVoucher
    );

    return {
        ok: true,
        requestedAmount: req,
        approvedAmount: req,
        refundFoodAmount,
        refundShippingAmount,
        commissionRate: safeRate,
        commissionableRefundBase,
        commissionAdjustment,
        storeRefundAmount,
        platformRefundAmount,
        platformVoucherAdjustment,
        storeVoucherAdjustment,
        settlementMode,
        platformPayableAdjustment,
        remainingPayableBefore: remainingPayable
    };
};

// Kiểm tra yêu cầu mới có trùng với yêu cầu đang xử lý trên cùng cửa hàng / món ăn không
export const hasOverlappingRefundItems = (existingActiveRefunds = [], requestedItems = [], shopId) => {
    const scoped = existingActiveRefunds.filter((r) => {
        if (!isActiveRefund(r)) return false;
        if (shopId && r.shopId && Number(r.shopId) !== Number(shopId)) return false;
        return true;
    });
    if (scoped.length === 0) return { overlap: false };

    const hasFullActive = scoped.some((r) => !r.refundScope || r.refundScope === "FULL");
    if (hasFullActive) {
        return {
            overlap: true,
            message: "Đơn hàng này đang có yêu cầu hoàn tiền toàn bộ đang được xử lý"
        };
    }

    if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        return {
            overlap: true,
            message: "Đang có yêu cầu hoàn tiền khác đang xử lý cho cửa hàng này"
        };
    }

    const reqDishIds = new Set(requestedItems.map((it) => Number(it.dishId)));
    for (const r of scoped) {
        const prevItems = safeParseJson(r.refundItemsJson);
        if (!Array.isArray(prevItems) || prevItems.length === 0) {
            return {
                overlap: true,
                message: "Đang có yêu cầu hoàn tiền khác đang xử lý cho đơn hàng này"
            };
        }
        for (const pi of prevItems) {
            if (reqDishIds.has(Number(pi.dishId))) {
                return {
                    overlap: true,
                    message: "Món ăn bạn chọn đã nằm trong một yêu cầu hoàn tiền đang xử lý"
                };
            }
        }
    }
    return { overlap: false };
};

export const REFUND_TRANSITIONS = Object.freeze({
    [REFUND_STATUS.PENDING_STORE]: [
        REFUND_STATUS.STORE_APPROVED,
        REFUND_STATUS.STORE_REJECTED,
        REFUND_STATUS.CANCELLED
    ],
    [REFUND_STATUS.STORE_APPROVED]: [REFUND_STATUS.PENDING_ADMIN],
    [REFUND_STATUS.ADMIN_NEEDS_EVIDENCE]: [REFUND_STATUS.PENDING_ADMIN, REFUND_STATUS.ADMIN_REJECTED],
    [REFUND_STATUS.PENDING_ADMIN]: [
        REFUND_STATUS.REFUNDED,
        REFUND_STATUS.ADMIN_NEEDS_EVIDENCE,
        REFUND_STATUS.ADMIN_REJECTED
    ],
    [REFUND_STATUS.STORE_REJECTED]: [],
    [REFUND_STATUS.ADMIN_REJECTED]: [],
    [REFUND_STATUS.REFUNDED]: [],
    [REFUND_STATUS.CANCELLED]: []
});

export const canTransitionRefund = (fromStatus, toStatus) =>
    (REFUND_TRANSITIONS[fromStatus] || []).includes(toStatus);
