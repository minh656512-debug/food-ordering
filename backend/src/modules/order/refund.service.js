import prisma from "../../config/prisma.js";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import {
    REFUND_REASON_LABELS,
    REFUND_RECEIVE_METHOD,
    REFUND_STATUS
} from "../../common/constants/refundStatus.js";
import { ROLES } from "../../common/constants/roles.js";
import AppError from "../../common/utils/AppError.js";
import {
    assertCustomerOwnsOrder,
    assertSellerOwnsOrder,
    getSellerShop,
    orderNotFound
} from "./order.access.js";
import * as orderMapper from "./order.mapper.js";
import * as orderRepository from "./order.repository.js";
import { SELLER_REJECTABLE } from "./order.rules.js";
import { dateFilters } from "./order.service.js";
import * as paymentRepository from "./payment.repository.js";
import * as refundMapper from "./refund.mapper.js";
import * as refundRepository from "./refund.repository.js";
import {
    calculateRefundBreakdown,
    canTransitionRefund,
    extractStoreSlices,
    getOrderRefunds,
    hasOverlappingRefundItems,
    isActiveRefund,
    isConfirmedRefund,
    resolveSettlementMode
} from "./refund.rules.js";
import { releaseVouchersForOrder } from "../promotion/promotion.service.js";

const MAX_REASON = 255;
const clip = (text) => (text.length > MAX_REASON ? text.slice(0, MAX_REASON) : text);

const refundNotFound = () =>
    new AppError(404, "REFUND_NOT_FOUND", "Không tìm thấy yêu cầu hoàn tiền");

const generateRefundCode = (orderId, suffix = "") => {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `RF-${orderId}-${Date.now().toString().slice(-5)}${suffix ? `-${suffix}` : ""}-${rand}`;
};

const safeParseItems = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const notifySafe = async (data, tx) => {
    if (!data?.recipientAccountId) return null;
    try {
        return await refundRepository.createNotification(data, tx);
    } catch {
        return null;
    }
};

const buildSliceConfirmedTotals = (allRefunds, shopId) => {
    const confirmed = (allRefunds || []).filter(
        (r) => isConfirmedRefund(r) && (!r.shopId || Number(r.shopId) === Number(shopId))
    );
    return confirmed.reduce(
        (acc, r) => {
            const approved = Math.max(0, Number(r.approvedAmount || r.amount || 0));
            const food = Number(r.refundFoodAmount || 0) > 0 ? Number(r.refundFoodAmount) : approved;
            const ship = Number(r.refundShippingAmount || 0);
            const commBase = Number(r.commissionableRefundBase || 0);
            const platVouch = Number(r.platformVoucherAdjustment || 0);
            return {
                alreadyRefundedAmount: acc.alreadyRefundedAmount + approved,
                alreadyRefundedFood: acc.alreadyRefundedFood + food,
                alreadyRefundedShipping: acc.alreadyRefundedShipping + ship,
                alreadyCommissionableRefunded: acc.alreadyCommissionableRefunded + commBase,
                alreadyPlatformVoucherAdjusted: acc.alreadyPlatformVoucherAdjusted + platVouch
            };
        },
        {
            alreadyRefundedAmount: 0,
            alreadyRefundedFood: 0,
            alreadyRefundedShipping: 0,
            alreadyCommissionableRefunded: 0,
            alreadyPlatformVoucherAdjusted: 0
        }
    );
};

// ---------------------------------------------------------------------
// Hoàn tiền tự động nội bộ khi hủy đơn PENDING hoặc từ chối đơn PENDING/CONFIRMED
// (Giữ nguyên tương thích ngược với order.service.test.js & voucher.dual.test.js)
// ---------------------------------------------------------------------

export const refundIfPaid = async (payment, reason, db) => {
    if (!payment || payment.status !== PAYMENT_STATUS.PAID) return null;

    const refund = await refundRepository.create(
        {
            amount: payment.amount,
            requestedAmount: payment.amount,
            approvedAmount: payment.amount,
            reason: clip(reason),
            status: REFUND_STATUS.REFUNDED,
            refundedAt: new Date(),
            paymentId: payment.id,
            ...(payment.orderId ? { orderId: payment.orderId } : {})
        },
        db
    );
    await paymentRepository.update(payment.id, { status: PAYMENT_STATUS.REFUNDED }, db);
    if (payment.orderId) {
        await releaseVouchersForOrder(payment.orderId, db);
    }
    return refund;
};

// Người bán từ chối đơn (PENDING hoặc CONFIRMED) kèm lý do; đơn đã thanh toán thì hoàn tiền đủ số tiền.
export const rejectOrder = async (sellerId, orderId, reason) => {
    const order = await prisma.$transaction(async (tx) => {
        const current = await orderRepository.findDetailById(orderId, tx);
        await assertSellerOwnsOrder(sellerId, current);

        const invalidStatus = new AppError(
            409,
            "ORDER_NOT_REJECTABLE",
            "Chỉ từ chối được đơn đang chờ xác nhận hoặc đã xác nhận"
        );
        if (!SELLER_REJECTABLE.includes(current.status)) throw invalidStatus;

        const changed = await orderRepository.updateStatusIf(
            orderId,
            SELLER_REJECTABLE,
            { status: ORDER_STATUS.REJECTED, reason },
            tx
        );
        if (changed === 0) throw invalidStatus;

        await refundIfPaid(current.payments[0], `Người bán từ chối đơn: ${reason}`, tx);
        await releaseVouchersForOrder(orderId, tx);
        return orderRepository.findDetailById(orderId, tx);
    });

    return orderMapper.toOrderResponse(order);
};

// Quản trị viên hoàn tiền nhanh cho đơn đã thanh toán (giữ tương thích API cũ /admin/orders/:id/refund)
export const adminRefundOrder = async (orderId, reason) => {
    const order = await prisma.$transaction(async (tx) => {
        const current = await orderRepository.findDetailById(orderId, tx);
        if (!current) throw orderNotFound();

        const payment = current.payments?.[0];
        if (!payment || payment.status !== PAYMENT_STATUS.PAID) {
            throw new AppError(
                409,
                "NO_PAID_PAYMENT",
                "Đơn hàng không có khoản thanh toán hợp lệ để hoàn tiền"
            );
        }

        const finalReason = reason?.trim() || "Quản trị viên duyệt hoàn tiền";
        await refundIfPaid(payment, finalReason, tx);
        await releaseVouchersForOrder(orderId, tx);
        return orderRepository.findDetailById(orderId, tx);
    });

    return orderMapper.toOrderResponse(order);
};

// ---------------------------------------------------------------------
// Quy trình hoàn tiền chuẩn: Customer -> Seller -> Admin
// ---------------------------------------------------------------------

export const getOrderRefundPreview = async (customerId, orderId) => {
    await refundRepository.ensureRefundSchema();
    const order = await orderRepository.findDetailById(orderId);
    assertCustomerOwnsOrder(customerId, order);

    const payment = order.payments?.[0] ?? null;
    const isPaid = Boolean(payment && payment.status === PAYMENT_STATUS.PAID);
    const isRefunded = Boolean(payment && payment.status === PAYMENT_STATUS.REFUNDED);
    const existingRefunds = getOrderRefunds(order);
    const activeRefunds = existingRefunds.filter(isActiveRefund);
    const slices = extractStoreSlices(order);
    const settlementMode = resolveSettlementMode(order, payment);
    const commissionRate = Number(order.commissionRate ?? 3);

    const storeBreakdown = slices.map((slice) => {
        const prev = buildSliceConfirmedTotals(existingRefunds, slice.shopId);
        const remainingPayable = Math.max(0, slice.customerPayableAmount - prev.alreadyRefundedAmount);
        const activeForShop = activeRefunds.filter(
            (r) => !r.shopId || Number(r.shopId) === Number(slice.shopId)
        );
        const sample =
            remainingPayable > 0
                ? calculateRefundBreakdown({
                      slice,
                      requestedAmount: remainingPayable,
                      ...prev,
                      commissionRate,
                      settlementMode
                  })
                : null;

        return {
            shopId: slice.shopId,
            shopName: slice.shopName,
            foodSubtotal: slice.foodSubtotal,
            storeDiscountAmount: slice.storeDiscountAmount,
            platformDiscountAmount: slice.platformDiscountAmount,
            shippingFee: slice.shippingFee,
            customerPayableAmount: slice.customerPayableAmount,
            alreadyRefundedAmount: prev.alreadyRefundedAmount,
            remainingPayableAmount: remainingPayable,
            hasActiveRequest: activeForShop.length > 0,
            items: slice.items.map(orderMapper.toOrderItemResponse),
            sampleFullBreakdown: sample?.ok ? sample : null
        };
    });

    const totalRemainingRefundable = storeBreakdown.reduce(
        (s, st) => s + st.remainingPayableAmount,
        0
    );

    const canRequest =
        isPaid &&
        !isRefunded &&
        totalRemainingRefundable > 0 &&
        storeBreakdown.some((st) => st.remainingPayableAmount > 0 && !st.hasActiveRequest);

    return {
        orderId: order.id,
        orderStatus: order.status,
        paymentId: payment?.id ?? null,
        paymentMethod: payment?.method ?? null,
        paymentStatus: payment?.status ?? null,
        totalPaidAmount: isPaid || isRefunded ? Number(payment.amount ?? order.totalAmount) : 0,
        totalRemainingRefundable,
        settlementMode,
        commissionRate,
        canRequest,
        requiresStoreReview: [
            ORDER_STATUS.CONFIRMED,
            ORDER_STATUS.PREPARING,
            ORDER_STATUS.DELIVERING,
            ORDER_STATUS.COMPLETED
        ].includes(order.status),
        stores: storeBreakdown,
        existingRefunds: existingRefunds.map((r) => refundMapper.toRefundRequestResponse(r))
    };
};

const computeItemsRequestedAmount = (slice, requestedItems) => {
    const itemMap = new Map(slice.items.map((it) => [Number(it.dishId), it]));
    let rawSum = 0;
    const normalized = [];

    for (const reqIt of requestedItems) {
        const orderItem = itemMap.get(Number(reqIt.dishId));
        if (!orderItem) {
            throw new AppError(
                400,
                "INVALID_REFUND_ITEM",
                `Món #${reqIt.dishId} không thuộc cửa hàng ${slice.shopName}`
            );
        }
        const qty = reqIt.quantity ? Number(reqIt.quantity) : Number(orderItem.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > Number(orderItem.quantity)) {
            throw new AppError(
                400,
                "INVALID_REFUND_QUANTITY",
                `Số lượng hoàn cho món "${orderItem.dish?.name || orderItem.dishId}" không hợp lệ`
            );
        }
        const linePrice = Number(orderItem.price || 0) * qty;
        rawSum += linePrice;
        normalized.push({
            dishId: Number(orderItem.dishId),
            dishName: orderItem.dish?.name || `Món #${orderItem.dishId}`,
            quantity: qty,
            unitPrice: Number(orderItem.price || 0),
            amount: linePrice
        });
    }

    if (slice.foodSubtotal <= 0) return { amount: 0, normalized };
    const ratio = Math.min(1, rawSum / slice.foodSubtotal);
    const amount = Math.min(
        slice.foodCustomerPaid,
        Math.max(1, Math.round(slice.foodCustomerPaid * ratio))
    );
    return { amount, normalized };
};

export const createRefundRequest = async (customerId, accountId, payload) => {
    await refundRepository.ensureRefundSchema();

    const createdIds = await prisma.$transaction(async (tx) => {
        const orderId = Number(payload.orderId);
        const order = await orderRepository.findDetailById(orderId, tx);
        assertCustomerOwnsOrder(customerId, order);

        const payment = order.payments?.[0];
        if (!payment) {
            throw new AppError(409, "NO_PAID_PAYMENT", "Đơn hàng chưa có giao dịch thanh toán");
        }
        if (payment.status === PAYMENT_STATUS.REFUNDED) {
            throw new AppError(409, "ALREADY_REFUNDED", "Đơn hàng này đã được hoàn tiền toàn bộ");
        }
        if (payment.status !== PAYMENT_STATUS.PAID) {
            throw new AppError(
                409,
                "ORDER_NOT_PAID",
                "Chỉ có thể yêu cầu hoàn tiền cho đơn hàng đã thanh toán thành công"
            );
        }

        const existingRefunds = getOrderRefunds(order);
        const slices = extractStoreSlices(order);
        const settlementMode = resolveSettlementMode(order, payment);
        const commissionRate = Number(order.commissionRate ?? 3);
        const actor = await refundRepository.findAccountActorInfo(accountId, tx);
        const reasonLabel = REFUND_REASON_LABELS[payload.reasonCode] || payload.reasonCode;
        const reasonText = clip(
            payload.description ? `${reasonLabel}: ${payload.description}` : reasonLabel
        );

        let targetEntries = [];
        const requestedItems = Array.isArray(payload.refundItems) ? payload.refundItems : [];

        if (payload.shopId) {
            const slice = slices.find((s) => Number(s.shopId) === Number(payload.shopId));
            if (!slice) {
                throw new AppError(404, "SHOP_NOT_IN_ORDER", "Cửa hàng không thuộc đơn hàng này");
            }
            const prev = buildSliceConfirmedTotals(existingRefunds, slice.shopId);
            const remaining = Math.max(0, slice.customerPayableAmount - prev.alreadyRefundedAmount);
            const scopedItems = requestedItems.filter(
                (it) => !it.shopId || Number(it.shopId) === Number(slice.shopId)
            );
            let amount = payload.requestedAmount ? Number(payload.requestedAmount) : remaining;
            let normItems = [];
            if (scopedItems.length > 0) {
                const computed = computeItemsRequestedAmount(slice, scopedItems);
                normItems = computed.normalized;
                if (!payload.requestedAmount) amount = computed.amount;
            }
            targetEntries.push({ slice, prev, amount, items: normItems });
        } else if (slices.length === 1) {
            const slice = slices[0];
            const prev = buildSliceConfirmedTotals(existingRefunds, slice.shopId);
            const remaining = Math.max(0, slice.customerPayableAmount - prev.alreadyRefundedAmount);
            let amount = payload.requestedAmount ? Number(payload.requestedAmount) : remaining;
            let normItems = [];
            if (requestedItems.length > 0) {
                const computed = computeItemsRequestedAmount(slice, requestedItems);
                normItems = computed.normalized;
                if (!payload.requestedAmount) amount = computed.amount;
            }
            targetEntries.push({ slice, prev, amount, items: normItems });
        } else {
            // Đơn hàng có nhiều cửa hàng: phân chia số tiền và hoa hồng theo từng cửa hàng
            if (requestedItems.length > 0) {
                const dishToSlice = new Map();
                slices.forEach((s) => s.items.forEach((it) => dishToSlice.set(Number(it.dishId), s)));
                const grouped = new Map();
                for (const reqIt of requestedItems) {
                    const sl = dishToSlice.get(Number(reqIt.dishId));
                    if (!sl) {
                        throw new AppError(400, "INVALID_REFUND_ITEM", `Món #${reqIt.dishId} không có trong đơn`);
                    }
                    if (!grouped.has(sl.shopId)) grouped.set(sl.shopId, []);
                    grouped.get(sl.shopId).push(reqIt);
                }
                for (const [sid, grpItems] of grouped.entries()) {
                    const slice = slices.find((s) => s.shopId === sid);
                    const prev = buildSliceConfirmedTotals(existingRefunds, sid);
                    const computed = computeItemsRequestedAmount(slice, grpItems);
                    targetEntries.push({
                        slice,
                        prev,
                        amount: computed.amount,
                        items: computed.normalized
                    });
                }
            } else {
                const totalRemaining = slices.reduce((sum, s) => {
                    const prev = buildSliceConfirmedTotals(existingRefunds, s.shopId);
                    return sum + Math.max(0, s.customerPayableAmount - prev.alreadyRefundedAmount);
                }, 0);
                const reqTotal = payload.requestedAmount ? Number(payload.requestedAmount) : totalRemaining;
                if (reqTotal <= 0 || reqTotal > totalRemaining) {
                    throw new AppError(
                        400,
                        "INVALID_REFUND_AMOUNT",
                        `Số tiền yêu cầu hoàn vượt quá số tiền còn có thể hoàn (${totalRemaining.toLocaleString("vi-VN")}đ)`
                    );
                }
                let remainingToAllocate = reqTotal;
                slices.forEach((slice, idx) => {
                    const prev = buildSliceConfirmedTotals(existingRefunds, slice.shopId);
                    const sliceRemain = Math.max(0, slice.customerPayableAmount - prev.alreadyRefundedAmount);
                    if (sliceRemain <= 0) return;
                    const isLast = idx === slices.length - 1;
                    const share = isLast
                        ? Math.min(sliceRemain, remainingToAllocate)
                        : Math.min(sliceRemain, Math.round((reqTotal * sliceRemain) / totalRemaining));
                    if (share > 0) {
                        remainingToAllocate = Math.max(0, remainingToAllocate - share);
                        targetEntries.push({
                            slice,
                            prev,
                            amount: share,
                            items: slice.items.map((it) => ({
                                dishId: it.dishId,
                                dishName: it.dish?.name || `Món #${it.dishId}`,
                                quantity: it.quantity,
                                unitPrice: Number(it.price || 0),
                                amount: Number(it.price || 0) * Number(it.quantity || 0)
                            }))
                        });
                    }
                });
            }
        }

        if (targetEntries.length === 0) {
            throw new AppError(
                409,
                "NO_REFUNDABLE_AMOUNT",
                "Đơn hàng không còn khoản tiền đủ điều kiện hoàn"
            );
        }

        const results = [];
        for (let idx = 0; idx < targetEntries.length; idx += 1) {
            const { slice, prev, amount, items } = targetEntries[idx];

            const overlapCheck = hasOverlappingRefundItems(existingRefunds, items, slice.shopId);
            if (overlapCheck.overlap) {
                throw new AppError(409, "DUPLICATE_REFUND_REQUEST", overlapCheck.message);
            }

            const breakdown = calculateRefundBreakdown({
                slice,
                requestedAmount: amount,
                alreadyRefundedFood: prev.alreadyRefundedFood,
                alreadyRefundedShipping: prev.alreadyRefundedShipping,
                alreadyCommissionableRefunded: prev.alreadyCommissionableRefunded,
                alreadyPlatformVoucherAdjusted: prev.alreadyPlatformVoucherAdjusted,
                commissionRate,
                settlementMode
            });
            if (!breakdown.ok) {
                throw new AppError(400, "INVALID_REFUND_AMOUNT", breakdown.message);
            }

            const isFullForSlice =
                breakdown.requestedAmount >= breakdown.remainingPayableBefore &&
                items.length === 0;
            const refundScope = payload.refundScope || (isFullForSlice ? "FULL" : "PARTIAL");
            const refundCode = generateRefundCode(order.id, targetEntries.length > 1 ? String(idx + 1) : "");

            const created = await refundRepository.create(
                {
                    refundCode,
                    amount: breakdown.requestedAmount,
                    reason: reasonText,
                    refundedAt: null,
                    paymentId: payment.id,
                    orderId: order.id,
                    shopId: slice.shopId,
                    customerId,
                    status: REFUND_STATUS.PENDING_STORE,
                    reasonCode: payload.reasonCode,
                    description: payload.description || null,
                    evidenceImages:
                        payload.evidenceImages?.length > 0
                            ? JSON.stringify(payload.evidenceImages)
                            : null,
                    refundScope,
                    refundItemsJson: items.length > 0 ? JSON.stringify(items) : null,
                    requestedAmount: breakdown.requestedAmount,
                    approvedAmount: breakdown.approvedAmount,
                    refundFoodAmount: breakdown.refundFoodAmount,
                    refundShippingAmount: breakdown.refundShippingAmount,
                    commissionRate: breakdown.commissionRate,
                    commissionableRefundBase: breakdown.commissionableRefundBase,
                    commissionAdjustment: breakdown.commissionAdjustment,
                    storeRefundAmount: breakdown.storeRefundAmount,
                    platformRefundAmount: breakdown.platformRefundAmount,
                    platformVoucherAdjustment: breakdown.platformVoucherAdjustment,
                    storeVoucherAdjustment: breakdown.storeVoucherAdjustment,
                    settlementMode: breakdown.settlementMode,
                    platformPayableAdjustment: breakdown.platformPayableAdjustment,
                    orderStatusAtRequest: order.status,
                    receiveMethod: payload.receiveMethod,
                    bankName:
                        payload.receiveMethod === REFUND_RECEIVE_METHOD.BANK_ACCOUNT
                            ? payload.bankName
                            : null,
                    bankAccountNumber:
                        payload.receiveMethod === REFUND_RECEIVE_METHOD.BANK_ACCOUNT
                            ? payload.bankAccountNumber
                            : null,
                    bankAccountHolder:
                        payload.receiveMethod === REFUND_RECEIVE_METHOD.BANK_ACCOUNT
                            ? payload.bankAccountHolder
                            : null,
                    receiveQrImage:
                        payload.receiveMethod === REFUND_RECEIVE_METHOD.BANK_QR
                            ? payload.receiveQrImage
                            : null
                },
                tx
            );

            await refundRepository.createHistory(
                {
                    refundId: created.id,
                    fromStatus: null,
                    toStatus: REFUND_STATUS.PENDING_STORE,
                    action: "CREATE_REQUEST",
                    actorAccountId: accountId,
                    actorRole: ROLES.CUSTOMER,
                    actorName: actor?.name || order.customer?.fullName || "Khách hàng",
                    note: reasonText,
                    metadataJson: JSON.stringify({
                        requestedAmount: breakdown.requestedAmount,
                        storeRefundAmount: breakdown.storeRefundAmount,
                        commissionAdjustment: breakdown.commissionAdjustment,
                        settlementMode: breakdown.settlementMode
                    })
                },
                tx
            );

            // Thông báo tới chủ cửa hàng
            const shopDetail = await tx.shop?.findUnique?.({
                where: { id: slice.shopId },
                select: { seller: { select: { accountId: true } } }
            });
            if (shopDetail?.seller?.accountId) {
                await notifySafe(
                    {
                        recipientAccountId: shopDetail.seller.accountId,
                        recipientRole: ROLES.SELLER,
                        type: "REFUND_REQUEST_CREATED",
                        title: `Yêu cầu hoàn tiền mới #${created.refundCode}`,
                        message: `Đơn #${order.id} có yêu cầu hoàn ${breakdown.requestedAmount.toLocaleString("vi-VN")}đ (${reasonLabel}).`,
                        referenceType: "REFUND",
                        referenceId: created.id
                    },
                    tx
                );
            }

            results.push(created.id);
        }

        return results;
    });

    const loaded = await Promise.all(createdIds.map((id) => refundRepository.findDetailById(id)));
    const mapped = loaded.map((r) => refundMapper.toRefundRequestResponse(r));
    return mapped.length === 1 ? mapped[0] : mapped;
};

export const listMyRefunds = async (customerId, query) => {
    await refundRepository.ensureRefundSchema();
    const { rows, total } = await refundRepository.findPage(
        {
            customerId,
            status: query.status,
            orderId: query.orderId,
            search: query.search,
            ...dateFilters(query)
        },
        { page: query.page, limit: query.limit }
    );
    return orderMapper.toPage(rows, total, query.page, query.limit, (r) =>
        refundMapper.toRefundRequestResponse(r)
    );
};

export const getRefundDetail = async (viewer, refundId) => {
    await refundRepository.ensureRefundSchema();
    const refund = await refundRepository.findDetailById(refundId);
    if (!refund) throw refundNotFound();

    if (viewer.role === ROLES.CUSTOMER) {
        const ownerId = refund.customerId ?? refund.order?.customerId;
        if (Number(ownerId) !== Number(viewer.customerId)) {
            throw refundNotFound();
        }
    } else if (viewer.role === ROLES.SELLER) {
        const shop = await getSellerShop(viewer.sellerId);
        const refundShopId = refund.shopId ?? refund.order?.shopId;
        if (Number(refundShopId) !== Number(shop.id)) {
            throw refundNotFound();
        }
    }

    return refundMapper.toRefundRequestResponse(refund, { includeSensitiveBank: true });
};

export const cancelRefundRequest = async (customerId, accountId, refundId, note) => {
    await refundRepository.ensureRefundSchema();
    const updatedId = await prisma.$transaction(async (tx) => {
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current || Number(current.customerId) !== Number(customerId)) {
            throw refundNotFound();
        }
        if (!canTransitionRefund(current.status, REFUND_STATUS.CANCELLED)) {
            throw new AppError(
                409,
                "REFUND_NOT_CANCELLABLE",
                "Chỉ có thể hủy yêu cầu hoàn tiền khi cửa hàng chưa xử lý"
            );
        }

        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_STORE],
            { status: REFUND_STATUS.CANCELLED },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "REFUND_NOT_CANCELLABLE", "Trạng thái yêu cầu đã thay đổi");
        }

        const actor = await refundRepository.findAccountActorInfo(accountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.CANCELLED,
                action: "CUSTOMER_CANCEL",
                actorAccountId: accountId,
                actorRole: ROLES.CUSTOMER,
                actorName: actor?.name || current.customer?.fullName || "Khách hàng",
                note: note || "Khách hàng hủy yêu cầu hoàn tiền"
            },
            tx
        );

        if (current.shop?.seller?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.shop.seller.accountId,
                    recipientRole: ROLES.SELLER,
                    type: "REFUND_CANCELLED",
                    title: `Khách đã hủy yêu cầu hoàn tiền ${current.refundCode}`,
                    message: `Yêu cầu hoàn tiền đơn #${current.orderId} đã được khách hàng hủy.`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }

        return refundId;
    });

    const full = await refundRepository.findDetailById(updatedId);
    return refundMapper.toRefundRequestResponse(full);
};

// ---------------------------------------------------------------------
// Seller
// ---------------------------------------------------------------------

export const listSellerRefunds = async (sellerId, query) => {
    await refundRepository.ensureRefundSchema();
    const shop = await getSellerShop(sellerId);
    const filters = {
        shopId: shop.id,
        status: query.status,
        orderId: query.orderId,
        search: query.search,
        ...dateFilters(query)
    };
    const [{ rows, total }, grouped] = await Promise.all([
        refundRepository.findPage(filters, { page: query.page, limit: query.limit }),
        refundRepository.countByStatus(filters)
    ]);

    const statusCounts = Object.fromEntries(
        Object.values(REFUND_STATUS).map((s) => [s, 0])
    );
    for (const g of grouped || []) {
        statusCounts[g.status] = Number(g._count?._all ?? 0);
    }

    return {
        ...orderMapper.toPage(rows, total, query.page, query.limit, (r) =>
            refundMapper.toRefundRequestResponse(r)
        ),
        statusCounts
    };
};

export const approveRefundByStore = async (sellerId, accountId, refundId, note) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const shop = await getSellerShop(sellerId);
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current || Number(current.shopId) !== Number(shop.id)) {
            throw refundNotFound();
        }
        if (!canTransitionRefund(current.status, REFUND_STATUS.STORE_APPROVED)) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ chấp nhận được yêu cầu đang ở trạng thái chờ cửa hàng xử lý"
            );
        }

        const now = new Date();
        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_STORE],
            {
                status: REFUND_STATUS.STORE_APPROVED,
                storeReviewedBy: accountId,
                storeReviewedAt: now,
                storeNote: note || "Cửa hàng đã chấp nhận yêu cầu hoàn tiền"
            },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "INVALID_REFUND_STATUS", "Yêu cầu đã được xử lý trước đó");
        }

        const actor = await refundRepository.findAccountActorInfo(accountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.STORE_APPROVED,
                action: "STORE_APPROVE",
                actorAccountId: accountId,
                actorRole: ROLES.SELLER,
                actorName: actor?.name || shop.name,
                note: note || "Cửa hàng chấp nhận hoàn tiền"
            },
            tx
        );

        if (current.customer?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.customer.accountId,
                    recipientRole: ROLES.CUSTOMER,
                    type: "REFUND_STORE_APPROVED",
                    title: `Cửa hàng đã chấp nhận yêu cầu ${current.refundCode}`,
                    message: `${shop.name} đã chấp nhận yêu cầu hoàn tiền đơn #${current.orderId} và đang chuẩn bị chuyển khoản.`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

export const rejectRefundByStore = async (sellerId, accountId, refundId, reason) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const shop = await getSellerShop(sellerId);
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current || Number(current.shopId) !== Number(shop.id)) {
            throw refundNotFound();
        }
        if (!canTransitionRefund(current.status, REFUND_STATUS.STORE_REJECTED)) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ từ chối được yêu cầu đang ở trạng thái chờ cửa hàng xử lý"
            );
        }

        const now = new Date();
        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_STORE],
            {
                status: REFUND_STATUS.STORE_REJECTED,
                storeReviewedBy: accountId,
                storeReviewedAt: now,
                storeNote: reason
            },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "INVALID_REFUND_STATUS", "Yêu cầu đã được xử lý trước đó");
        }

        const actor = await refundRepository.findAccountActorInfo(accountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.STORE_REJECTED,
                action: "STORE_REJECT",
                actorAccountId: accountId,
                actorRole: ROLES.SELLER,
                actorName: actor?.name || shop.name,
                note: reason
            },
            tx
        );

        if (current.customer?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.customer.accountId,
                    recipientRole: ROLES.CUSTOMER,
                    type: "REFUND_STORE_REJECTED",
                    title: `Cửa hàng từ chối yêu cầu ${current.refundCode}`,
                    message: `${shop.name} đã từ chối yêu cầu hoàn tiền đơn #${current.orderId}. Lý do: ${reason}`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

export const submitTransferProofByStore = async (sellerId, accountId, refundId, payload) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const shop = await getSellerShop(sellerId);
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current || Number(current.shopId) !== Number(shop.id)) {
            throw refundNotFound();
        }
        if (current.status === REFUND_STATUS.REFUNDED) {
            throw new AppError(
                409,
                "REFUND_RECEIPT_LOCKED",
                "Không thể chỉnh sửa biên lai sau khi Admin đã xác minh hoàn tiền"
            );
        }
        if (!canTransitionRefund(current.status, REFUND_STATUS.PENDING_ADMIN)) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ gửi được thông tin chuyển tiền sau khi cửa hàng đã chấp nhận hoặc Admin yêu cầu bổ sung bằng chứng"
            );
        }

        const now = new Date();
        const allowedFrom = [REFUND_STATUS.STORE_APPROVED, REFUND_STATUS.ADMIN_NEEDS_EVIDENCE];
        const count = await refundRepository.updateStatusIf(
            refundId,
            allowedFrom,
            {
                status: REFUND_STATUS.PENDING_ADMIN,
                transferredAmount: payload.transferredAmount,
                transferBankName: payload.transferBankName,
                transferTransactionCode: payload.transferTransactionCode,
                transferredAt: new Date(payload.transferredAt),
                transferReceiptImage: payload.transferReceiptImage,
                transferNote: payload.transferNote || null,
                transferSubmittedBy: accountId,
                transferSubmittedAt: now
            },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "INVALID_REFUND_STATUS", "Trạng thái yêu cầu vừa thay đổi");
        }

        const actor = await refundRepository.findAccountActorInfo(accountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.PENDING_ADMIN,
                action: "SUBMIT_TRANSFER_PROOF",
                actorAccountId: accountId,
                actorRole: ROLES.SELLER,
                actorName: actor?.name || shop.name,
                note:
                    payload.transferNote ||
                    `Đã chuyển ${Number(payload.transferredAmount).toLocaleString("vi-VN")}đ · Mã GD: ${payload.transferTransactionCode}`,
                metadataJson: JSON.stringify({
                    transferredAmount: payload.transferredAmount,
                    transferBankName: payload.transferBankName,
                    transferTransactionCode: payload.transferTransactionCode,
                    transferReceiptImage: payload.transferReceiptImage
                })
            },
            tx
        );

        const adminIds = await refundRepository.findAdminAccountIds(tx);
        for (const adminId of adminIds) {
            await notifySafe(
                {
                    recipientAccountId: adminId,
                    recipientRole: ROLES.ADMIN,
                    type: "REFUND_PENDING_ADMIN",
                    title: `Chờ xác minh hoàn tiền ${current.refundCode}`,
                    message: `${shop.name} đã gửi biên lai chuyển khoản ${Number(payload.transferredAmount).toLocaleString("vi-VN")}đ cho đơn #${current.orderId}.`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

// ---------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------

export const listAdminRefunds = async (query) => {
    await refundRepository.ensureRefundSchema();
    const filters = {
        status: query.status,
        shopId: query.shopId,
        orderId: query.orderId,
        search: query.search,
        ...dateFilters(query)
    };
    const [{ rows, total }, grouped] = await Promise.all([
        refundRepository.findPage(filters, { page: query.page, limit: query.limit }),
        refundRepository.countByStatus(filters)
    ]);

    const statusCounts = Object.fromEntries(
        Object.values(REFUND_STATUS).map((s) => [s, 0])
    );
    for (const g of grouped || []) {
        statusCounts[g.status] = Number(g._count?._all ?? 0);
    }

    return {
        ...orderMapper.toPage(rows, total, query.page, query.limit, (r) =>
            refundMapper.toRefundRequestResponse(r)
        ),
        statusCounts
    };
};

export const verifyRefundByAdmin = async (adminAccountId, refundId, note) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current) throw refundNotFound();

        if (current.status === REFUND_STATUS.REFUNDED || current.reconciledAt) {
            throw new AppError(
                409,
                "REFUND_ALREADY_VERIFIED",
                "Yêu cầu hoàn tiền này đã được Admin xác minh trước đó"
            );
        }
        if (current.status !== REFUND_STATUS.PENDING_ADMIN) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ xác minh được yêu cầu đang ở trạng thái chờ Admin xác minh"
            );
        }

        if (!current.transferTransactionCode || !current.transferReceiptImage) {
            throw new AppError(
                400,
                "MISSING_TRANSFER_EVIDENCE",
                "Thiếu mã giao dịch hoặc ảnh biên lai chuyển khoản từ cửa hàng"
            );
        }

        const expectedStoreTransfer = Number(current.storeRefundAmount || 0);
        const transferred = Number(current.transferredAmount || 0);
        if (transferred < expectedStoreTransfer) {
            throw new AppError(
                409,
                "TRANSFER_AMOUNT_INSUFFICIENT",
                `Số tiền cửa hàng đã chuyển (${transferred.toLocaleString("vi-VN")}đ) nhỏ hơn số tiền cửa hàng phải hoàn (${expectedStoreTransfer.toLocaleString("vi-VN")}đ)`
            );
        }

        const now = new Date();
        const approvedAmt = Number(current.approvedAmount || current.requestedAmount || current.amount || 0);
        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_ADMIN],
            {
                status: REFUND_STATUS.REFUNDED,
                amount: approvedAmt,
                approvedAmount: approvedAmt,
                adminVerifiedBy: adminAccountId,
                adminVerifiedAt: now,
                adminNote: note || "Admin đã xác minh biên lai và hoàn tất đối soát",
                refundedAt: now,
                reconciledAt: now
            },
            tx
        );
        if (count === 0) {
            throw new AppError(
                409,
                "REFUND_ALREADY_VERIFIED",
                "Yêu cầu hoàn tiền này đã được xử lý trước đó"
            );
        }

        // Đối soát thanh toán & doanh thu: chỉ chuyển THANH_TOAN sang REFUNDED và hoàn lượt voucher
        // khi tổng tiền đã xác nhận hoàn >= tổng tiền khách đã thanh toán.
        const payment = current.payment;
        if (payment) {
            const paymentRefunds = await refundRepository.findByPaymentIds([payment.id], tx);
            const totalConfirmedForPayment = (paymentRefunds || [])
                .filter(isConfirmedRefund)
                .reduce((s, r) => s + Math.max(0, Number(r.approvedAmount || r.amount || 0)), 0);

            if (totalConfirmedForPayment >= Math.max(0, Number(payment.amount || 0))) {
                await paymentRepository.update(payment.id, { status: PAYMENT_STATUS.REFUNDED }, tx);
                if (current.orderId) {
                    await releaseVouchersForOrder(current.orderId, tx);
                }
            }
        }

        const actor = await refundRepository.findAccountActorInfo(adminAccountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.REFUNDED,
                action: "ADMIN_VERIFY_REFUND",
                actorAccountId: adminAccountId,
                actorRole: ROLES.ADMIN,
                actorName: actor?.name || "Quản trị viên",
                note: note || "Xác minh hoàn tiền thành công & cập nhật đối soát doanh thu",
                metadataJson: JSON.stringify({
                    approvedAmount: approvedAmt,
                    storeRefundAmount: Number(current.storeRefundAmount || 0),
                    commissionAdjustment: Number(current.commissionAdjustment || 0),
                    settlementMode: current.settlementMode
                })
            },
            tx
        );

        if (current.customer?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.customer.accountId,
                    recipientRole: ROLES.CUSTOMER,
                    type: "REFUND_COMPLETED",
                    title: `Hoàn tiền thành công ${current.refundCode}`,
                    message: `Yêu cầu hoàn tiền ${approvedAmt.toLocaleString("vi-VN")}đ cho đơn #${current.orderId} đã được Admin xác nhận thành công.`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
        if (current.shop?.seller?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.shop.seller.accountId,
                    recipientRole: ROLES.SELLER,
                    type: "REFUND_COMPLETED",
                    title: `Admin đã xác minh hoàn tiền ${current.refundCode}`,
                    message: `Hoàn tiền đơn #${current.orderId} đã hoàn tất đối soát (điều chỉnh hoa hồng: ${Number(current.commissionAdjustment || 0).toLocaleString("vi-VN")}đ).`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

export const requestEvidenceByAdmin = async (adminAccountId, refundId, note) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current) throw refundNotFound();
        if (!canTransitionRefund(current.status, REFUND_STATUS.ADMIN_NEEDS_EVIDENCE)) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ yêu cầu bổ sung bằng chứng khi giao dịch đang chờ Admin xác minh"
            );
        }

        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_ADMIN],
            {
                status: REFUND_STATUS.ADMIN_NEEDS_EVIDENCE,
                adminVerifiedBy: adminAccountId,
                adminNote: note
            },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "INVALID_REFUND_STATUS", "Trạng thái yêu cầu vừa thay đổi");
        }

        const actor = await refundRepository.findAccountActorInfo(adminAccountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.ADMIN_NEEDS_EVIDENCE,
                action: "ADMIN_REQUEST_EVIDENCE",
                actorAccountId: adminAccountId,
                actorRole: ROLES.ADMIN,
                actorName: actor?.name || "Quản trị viên",
                note
            },
            tx
        );

        if (current.shop?.seller?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.shop.seller.accountId,
                    recipientRole: ROLES.SELLER,
                    type: "REFUND_NEEDS_EVIDENCE",
                    title: `Yêu cầu bổ sung bằng chứng ${current.refundCode}`,
                    message: `Admin yêu cầu bổ sung bằng chứng hoàn tiền cho đơn #${current.orderId}: ${note}`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

export const rejectRefundByAdmin = async (adminAccountId, refundId, reason) => {
    await refundRepository.ensureRefundSchema();
    await prisma.$transaction(async (tx) => {
        const current = await refundRepository.findDetailById(refundId, tx);
        if (!current) throw refundNotFound();
        if (!canTransitionRefund(current.status, REFUND_STATUS.ADMIN_REJECTED)) {
            throw new AppError(
                409,
                "INVALID_REFUND_STATUS",
                "Chỉ từ chối xác minh được khi giao dịch đang chờ Admin xác minh hoặc đang chờ bổ sung"
            );
        }

        const now = new Date();
        const count = await refundRepository.updateStatusIf(
            refundId,
            [REFUND_STATUS.PENDING_ADMIN, REFUND_STATUS.ADMIN_NEEDS_EVIDENCE],
            {
                status: REFUND_STATUS.ADMIN_REJECTED,
                adminVerifiedBy: adminAccountId,
                adminVerifiedAt: now,
                adminNote: reason
            },
            tx
        );
        if (count === 0) {
            throw new AppError(409, "INVALID_REFUND_STATUS", "Trạng thái yêu cầu vừa thay đổi");
        }

        const actor = await refundRepository.findAccountActorInfo(adminAccountId, tx);
        await refundRepository.createHistory(
            {
                refundId,
                fromStatus: current.status,
                toStatus: REFUND_STATUS.ADMIN_REJECTED,
                action: "ADMIN_REJECT",
                actorAccountId: adminAccountId,
                actorRole: ROLES.ADMIN,
                actorName: actor?.name || "Quản trị viên",
                note: reason
            },
            tx
        );

        if (current.shop?.seller?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.shop.seller.accountId,
                    recipientRole: ROLES.SELLER,
                    type: "REFUND_ADMIN_REJECTED",
                    title: `Admin từ chối xác minh ${current.refundCode}`,
                    message: `Giao dịch hoàn tiền đơn #${current.orderId} bị từ chối xác minh. Lý do: ${reason}`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
        if (current.customer?.accountId) {
            await notifySafe(
                {
                    recipientAccountId: current.customer.accountId,
                    recipientRole: ROLES.CUSTOMER,
                    type: "REFUND_ADMIN_REJECTED",
                    title: `Cập nhật xác minh hoàn tiền ${current.refundCode}`,
                    message: `Xác minh hoàn tiền cho đơn #${current.orderId} chưa hợp lệ: ${reason}`,
                    referenceType: "REFUND",
                    referenceId: refundId
                },
                tx
            );
        }
    });

    return refundMapper.toRefundRequestResponse(await refundRepository.findDetailById(refundId));
};

// ---------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------

export const listMyNotifications = async (accountId) => {
    await refundRepository.ensureRefundSchema();
    const [items, unreadCount] = await Promise.all([
        refundRepository.findNotificationsByAccount(accountId, { limit: 30 }),
        refundRepository.countUnreadNotifications(accountId)
    ]);
    return {
        items: (items || []).map(refundMapper.toNotificationResponse),
        unreadCount
    };
};

export const markNotificationRead = async (accountId, notificationId) => {
    await refundRepository.ensureRefundSchema();
    if (notificationId === "all") {
        await refundRepository.markAllNotificationsRead(accountId);
        return { success: true };
    }
    await refundRepository.markNotificationRead(notificationId, accountId);
    return { success: true };
};

export { safeParseItems };
