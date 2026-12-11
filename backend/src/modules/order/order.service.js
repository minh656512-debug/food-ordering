import prisma from "../../config/prisma.js";
import { ORDER_STATUS } from "../../common/constants/orderStatus.js";
import { PAYMENT_STATUS } from "../../common/constants/paymentStatus.js";
import { ROLES } from "../../common/constants/roles.js";
import { SHOP_STATUS } from "../../common/constants/shopStatus.js";
import AppError from "../../common/utils/AppError.js";
import {
    assertCustomerOwnsOrder,
    assertSellerOwnsOrder,
    getSellerShop,
    orderNotFound
} from "./order.access.js";
import { awardLoyaltyPoints } from "../account/customer.service.js";
import * as orderMapper from "./order.mapper.js";
import * as orderRepository from "./order.repository.js";
import {
    ACTIVE_STATUSES,
    calculateTotal,
    CUSTOMER_CANCELLABLE,
    DISH_AVAILABLE,
    HISTORY_STATUSES,
    PAYMENT_METHOD,
    SELLER_TRANSITIONS
} from "./order.rules.js";
import * as paymentRepository from "./payment.repository.js";
import { refundIfPaid } from "./refund.service.js";
import {
    commitVouchersUsageForOrder,
    getOrderVoucherDetails,
    releaseVouchersForOrder,
    validateAndPrepareVouchersForOrder
} from "../promotion/promotion.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// "YYYY-MM-DD" -> đầu ngày (UTC, cùng cách Prisma lưu DateTime)
const startOfDay = (value) => new Date(`${value}T00:00:00.000Z`);
// Ngày kết thúc tính cả ngày đó -> mốc loại trừ là đầu ngày hôm sau
const endExclusive = (value) => new Date(startOfDay(value).getTime() + DAY_MS);

export const dateFilters = ({ from, to }) => ({
    from: from ? startOfDay(from) : undefined,
    to: to ? endExclusive(to) : undefined
});

// ---------------------------------------------------------------------
// Khách hàng
// ---------------------------------------------------------------------

// Đặt hàng: lấy giỏ hàng của khách, kiểm tra, sao chép sang đơn kèm đơn giá tại thời điểm đặt,
// xóa giỏ, tất cả trong một giao dịch. Đơn mới ở PENDING, thanh toán mới ở UNPAID.
export const createOrder = async (customerId, data) => {
    const order = await prisma.$transaction(async (tx) => {
        const cart = await orderRepository.findCartWithItems(customerId, tx);
        if (!cart || cart.items.length === 0) {
            throw new AppError(400, "CART_EMPTY", "Giỏ hàng đang trống");
        }

        const shopIds = new Set(cart.items.map((item) => item.dish.shopId));
        if (shopIds.size > 1) {
            throw new AppError(
                400,
                "CART_MULTIPLE_SHOPS",
                "Giỏ hàng chỉ được chứa món của một cửa hàng"
            );
        }

        const { shop } = cart.items[0].dish;
        if (shop.status !== SHOP_STATUS.OPEN) {
            throw new AppError(409, "SHOP_CLOSED", `Cửa hàng "${shop.name}" hiện không nhận đơn`);
        }

        const unavailable = cart.items.find((item) => item.dish.status !== DISH_AVAILABLE);
        if (unavailable) {
            throw new AppError(
                409,
                "DISH_OUT_OF_STOCK",
                `Món "${unavailable.dish.name}" đã hết hàng`
            );
        }

        const items = cart.items.map((item) => ({
            dishId: item.dishId,
            quantity: item.quantity,
            price: item.dish.price // đơn giá chốt tại thời điểm đặt
        }));
        const subtotal = calculateTotal(items);
        const shippingFee = Math.max(0, Math.round(Number(data.shippingFee || 0)));

        const hasVoucherInput = Boolean(
            data.voucherCode ||
                data.platformVoucherCode ||
                data.storeVoucherCode ||
                (Array.isArray(data.voucherCodes) && data.voucherCodes.length > 0)
        );

        const voucherPrep = hasVoucherInput
            ? await validateAndPrepareVouchersForOrder(
                  {
                      customerId,
                      voucherCode: data.voucherCode,
                      platformVoucherCode: data.platformVoucherCode,
                      storeVoucherCode: data.storeVoucherCode,
                      voucherCodes: data.voucherCodes,
                      shopId: shop.id,
                      items: cart.items,
                      subtotal,
                      shippingFee,
                      serviceFee: 0
                  },
                  tx
              )
            : {
                  appliedVouchers: [],
                  platformVoucherPrep: null,
                  storeVoucherPrep: null,
                  platformDiscountAmount: 0,
                  storeDiscountAmount: 0,
                  totalDiscountAmount: 0,
                  discountAmount: 0,
                  storeNetRevenue: subtotal,
                  finalTotal: subtotal + shippingFee
              };

        const platformDiscountAmount = voucherPrep.platformDiscountAmount || 0;
        const storeDiscountAmount = voucherPrep.storeDiscountAmount || 0;
        const totalDiscountAmount = voucherPrep.totalDiscountAmount || 0;
        const serviceFee = 0;
        const storeNetRevenue = Math.max(0, subtotal - storeDiscountAmount - serviceFee);
        const totalAmount = Math.max(0, subtotal + shippingFee - totalDiscountAmount);

        // Xóa giỏ trước khi tạo đơn. Nếu hai request đặt hàng chạy cùng lúc, request thứ hai
        // sẽ chờ khóa dòng rồi xóa được 0 món và bị từ chối, nên không bao giờ tạo hai đơn từ một giỏ.
        const deleted = await orderRepository.deleteCartItems(cart.id, tx);
        if (deleted.count !== items.length) {
            throw new AppError(409, "CART_CHANGED", "Giỏ hàng vừa thay đổi, vui lòng thử lại");
        }
        await orderRepository.resetCartSubtotal(cart.id, tx);

        const createdOrder = await orderRepository.create(
            {
                customerId,
                shopId: shop.id,
                foodSubtotal: subtotal,
                shippingFee,
                platformDiscountAmount,
                storeDiscountAmount,
                totalDiscountAmount,
                serviceFee,
                storeNetRevenue,
                totalAmount,
                status: ORDER_STATUS.PENDING,
                receiverName: data.receiverName,
                receiverPhone: data.receiverPhone,
                deliveryAddr: data.deliveryAddress,
                note: data.note,
                items: { create: items },
                payments: {
                    create: {
                        method: data.paymentMethod,
                        amount: totalAmount,
                        status: PAYMENT_STATUS.UNPAID
                    }
                }
            },
            tx
        );

        if (voucherPrep.appliedVouchers.length > 0) {
            await commitVouchersUsageForOrder(
                {
                    customerId,
                    orderId: createdOrder.id,
                    shopId: shop.id,
                    foodSubtotal: subtotal,
                    shippingFee,
                    serviceFee,
                    platformDiscountAmount,
                    storeDiscountAmount,
                    totalDiscountAmount,
                    totalAmount,
                    storeNetRevenue,
                    appliedVouchers: voucherPrep.appliedVouchers
                },
                tx
            );
        }

        const formatVoucherBrief = (entry, fundingSource) =>
            entry?.voucher
                ? {
                      voucherId: entry.voucher.id,
                      voucherCode: entry.voucher.code,
                      promotionId: entry.promotion?.id ?? null,
                      promotionName: entry.promotion?.name ?? null,
                      fundingSource,
                      sponsorLabel:
                          fundingSource === "STORE"
                              ? `Cửa hàng ${shop.name} tài trợ`
                              : "Sàn FoodOrder VN tài trợ",
                      discountAmount: entry.discountAmount,
                      status: "APPLIED"
                  }
                : null;

        const platformVoucher = formatVoucherBrief(voucherPrep.platformVoucherPrep, "PLATFORM");
        const storeVoucher = formatVoucherBrief(voucherPrep.storeVoucherPrep, "STORE");
        const vouchers = [platformVoucher, storeVoucher].filter(Boolean);

        return {
            createdOrder,
            voucherDetails: {
                platformVoucher,
                storeVoucher,
                vouchers,
                legacySummary: vouchers[0]
                    ? {
                          voucherCode: vouchers[0].voucherCode,
                          promotionName: vouchers[0].promotionName,
                          discountAmount: totalDiscountAmount,
                          status: "APPLIED"
                      }
                    : null
            }
        };
    });

    return orderMapper.toOrderResponse(order.createdOrder, order.voucherDetails, ROLES.CUSTOMER);
};

export const listMyOrders = async (customerId, query) => {
    const { rows, total } = await orderRepository.findPage(
        { customerId, statuses: query.status ? [query.status] : undefined },
        { page: query.page, limit: query.limit }
    );
    return orderMapper.toPage(rows, total, query.page, query.limit, orderMapper.toOrderSummary);
};

// Mua lại từ đơn hàng đã hoàn thành: kiểm tra chủ sở hữu, cửa hàng, trạng thái món, tồn kho và giá hiện tại từ DB.
// Không tạo đơn hàng hoặc thanh toán tự động; gộp vào giỏ hàng hiện tại theo đúng quy tắc 1 cửa hàng.
export const reorderOrder = async (customerId, orderId) => {
    const MAX_CART_QTY_PER_DISH = 99;

    return prisma.$transaction(async (tx) => {
        const order = await orderRepository.findOrderForReorder(orderId, tx);
        assertCustomerOwnsOrder(customerId, order);

        if (order.status !== ORDER_STATUS.COMPLETED) {
            throw new AppError(409, "ORDER_NOT_REORDERABLE", "Chỉ có thể mua lại các đơn hàng đã hoàn thành");
        }

        const sellerLocked = order.shop?.seller?.account && order.shop.seller.account.status !== "ACTIVE";
        if (!order.shop || order.shop.status !== SHOP_STATUS.OPEN || sellerLocked) {
            throw new AppError(409, "SHOP_CLOSED", "Cửa hàng đã ngừng hoạt động");
        }

        if (!order.items || order.items.length === 0) {
            throw new AppError(409, "NO_VALID_ITEMS", "Đơn hàng không có món ăn nào để mua lại");
        }

        let cart = await orderRepository.findCartWithItems(customerId, tx);
        if (!cart) {
            cart = await orderRepository.createCart(customerId, tx);
            cart.items = [];
        } else if (cart.items && cart.items.length > 0) {
            const existingShopId = cart.items[0]?.dish?.shopId;
            if (existingShopId && existingShopId !== order.shopId) {
                throw new AppError(
                    409,
                    "INVALID_SHOP",
                    "Giỏ hàng hiện đang có món từ cửa hàng khác. Vui lòng hoàn tất hoặc xóa giỏ hàng hiện tại trước khi mua lại."
                );
            }
        }

        const dishIds = Array.from(new Set(order.items.map((it) => Number(it.dishId))));
        const currentDishes = await orderRepository.findDishesByIds(dishIds, tx);
        const dishMap = new Map(currentDishes.map((d) => [Number(d.id), d]));
        const existingQtyMap = new Map((cart.items || []).map((it) => [Number(it.dishId), Number(it.quantity) || 0]));

        const addedItems = [];
        const skippedItems = [];
        const adjustedItems = [];
        const priceChangedItems = [];

        for (const item of order.items) {
            const dishId = Number(item.dishId);
            const dish = dishMap.get(dishId);

            if (!dish || Number(dish.shopId) !== Number(order.shopId)) {
                skippedItems.push({
                    dishId,
                    dishName: `Món #${dishId}`,
                    reason: "NOT_FOUND",
                    message: "Món ăn không còn tồn tại"
                });
                continue;
            }

            const hasNumericStock = typeof dish.stock === "number";
            const availableStock = hasNumericStock ? Math.max(0, Number(dish.stock)) : MAX_CART_QTY_PER_DISH;

            if (dish.status !== DISH_AVAILABLE || (hasNumericStock && availableStock <= 0)) {
                skippedItems.push({
                    dishId,
                    dishName: dish.name,
                    reason: "OUT_OF_STOCK",
                    message: "Món ăn đã hết hàng"
                });
                continue;
            }

            const currentQtyInCart = existingQtyMap.get(dishId) || 0;
            const maxAllowedTotal = Math.min(MAX_CART_QTY_PER_DISH, availableStock);
            const maxAddable = Math.max(0, maxAllowedTotal - currentQtyInCart);
            const requestedQty = Math.max(1, Number(item.quantity) || 1);

            if (maxAddable <= 0) {
                skippedItems.push({
                    dishId,
                    dishName: dish.name,
                    reason: "INSUFFICIENT_STOCK",
                    message: "Số lượng trong giỏ đã đạt giới hạn tồn kho"
                });
                continue;
            }

            const finalAddQty = Math.min(requestedQty, maxAddable);
            if (finalAddQty < requestedQty) {
                adjustedItems.push({
                    dishId,
                    dishName: dish.name,
                    requestedQty,
                    addedQty: finalAddQty
                });
            }

            const oldPrice = Number(item.price);
            const currentPrice = Number(dish.price);
            if (oldPrice !== currentPrice) {
                priceChangedItems.push({
                    dishId,
                    dishName: dish.name,
                    oldPrice,
                    currentPrice
                });
            }

            await orderRepository.upsertCartItem(cart.id, dishId, finalAddQty, tx);
            existingQtyMap.set(dishId, currentQtyInCart + finalAddQty);
            addedItems.push({
                dishId,
                dishName: dish.name,
                quantity: finalAddQty,
                price: currentPrice
            });
        }

        if (addedItems.length === 0) {
            const allNotFound = skippedItems.every((it) => it.reason === "NOT_FOUND");
            const msg = allNotFound
                ? "Món ăn trong đơn không còn tồn tại"
                : "Các món ăn trong đơn hiện đã hết hàng hoặc không đủ tồn kho";
            throw new AppError(409, "NO_VALID_ITEMS", msg, skippedItems);
        }

        const refreshedCart = await orderRepository.findCartWithItems(customerId, tx);
        const subtotal = (refreshedCart?.items || []).reduce(
            (sum, it) => sum + Number(it.dish?.price || 0) * (Number(it.quantity) || 1),
            0
        );
        const totalQuantity = (refreshedCart?.items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
        await orderRepository.updateCartSubtotal(cart.id, subtotal, tx);

        const warnings = [];
        if (skippedItems.some((it) => it.reason === "OUT_OF_STOCK")) {
            warnings.push("Một số món đã hết hàng");
        }
        if (skippedItems.some((it) => it.reason === "NOT_FOUND")) {
            warnings.push("Một số món ăn không còn tồn tại");
        }
        if (skippedItems.some((it) => it.reason === "INSUFFICIENT_STOCK") || adjustedItems.length > 0) {
            warnings.push("Một số món được điều chỉnh số lượng theo giới hạn tồn kho");
        }
        if (priceChangedItems.length > 0) {
            warnings.push("Giá món ăn đã thay đổi");
        }

        return {
            orderId: order.id,
            shop: { id: order.shop.id, name: order.shop.name },
            addedItems,
            skippedItems,
            adjustedItems,
            priceChangedItems,
            warnings,
            cart: {
                id: cart.id,
                totalQuantity,
                subtotal
            }
        };
    });
};

// Xem chi tiết/theo dõi: khách xem đơn của mình, người bán xem đơn của cửa hàng mình, quản trị viên xem tất cả.
// viewer = { role, customerId? , sellerId? }
export const getOrderDetail = async (viewer, orderId) => {
    const order = await orderRepository.findDetailById(orderId);
    if (!order) throw orderNotFound();

    if (viewer.role === ROLES.CUSTOMER) assertCustomerOwnsOrder(viewer.customerId, order);
    else if (viewer.role === ROLES.SELLER) await assertSellerOwnsOrder(viewer.sellerId, order);

    const voucherDetails = await getOrderVoucherDetails(order.id);
    return orderMapper.toOrderResponse(order, voucherDetails, viewer.role);
};

// Khách hủy đơn khi còn PENDING. Đã thanh toán thì đi qua luồng hoàn tiền.
export const cancelOrder = async (customerId, orderId, reason) => {
    const order = await prisma.$transaction(async (tx) => {
        const current = await orderRepository.findDetailById(orderId, tx);
        assertCustomerOwnsOrder(customerId, current);

        const notCancellable = new AppError(
            409,
            "ORDER_NOT_CANCELLABLE",
            "Chỉ hủy được đơn đang chờ xác nhận"
        );
        if (!CUSTOMER_CANCELLABLE.includes(current.status)) throw notCancellable;

        const finalReason = reason || "Khách hủy đơn";
        const changed = await orderRepository.updateStatusIf(
            orderId,
            CUSTOMER_CANCELLABLE,
            { status: ORDER_STATUS.CANCELLED, reason: finalReason },
            tx
        );
        if (changed === 0) throw notCancellable;

        await refundIfPaid(current.payments[0], `Khách hủy đơn: ${finalReason}`, tx);
        await releaseVouchersForOrder(orderId, tx);
        return orderRepository.findDetailById(orderId, tx);
    });

    return orderMapper.toOrderResponse(order);
};

// ---------------------------------------------------------------------
// Người bán
// ---------------------------------------------------------------------

// Đơn đang xử lý của cửa hàng (cũ nhất lên đầu để xử lý theo thứ tự)
export const listSellerOrders = async (sellerId, query) => {
    const shop = await getSellerShop(sellerId);
    const { rows, total } = await orderRepository.findPage(
        { shopId: shop.id, statuses: query.status ? [query.status] : ACTIVE_STATUSES },
        { page: query.page, limit: query.limit, sort: "asc" }
    );
    return orderMapper.toPage(rows, total, query.page, query.limit, orderMapper.toOrderSummary);
};

// Lịch sử đơn đã kết thúc: hoàn tất, bị từ chối, bị hủy
export const listSellerHistory = async (sellerId, query) => {
    const shop = await getSellerShop(sellerId);
    const { rows, total } = await orderRepository.findPage(
        {
            shopId: shop.id,
            statuses: query.status ? [query.status] : HISTORY_STATUSES,
            ...dateFilters(query)
        },
        { page: query.page, limit: query.limit }
    );
    return orderMapper.toPage(rows, total, query.page, query.limit, orderMapper.toOrderSummary);
};

// Chuyển trạng thái theo thứ tự PENDING -> CONFIRMED -> PREPARING -> DELIVERING -> COMPLETED.
// action: confirm | prepare | deliver | complete
export const changeOrderStatus = async (sellerId, orderId, action) => {
    const rule = SELLER_TRANSITIONS[action];

    const order = await prisma.$transaction(async (tx) => {
        const current = await orderRepository.findDetailById(orderId, tx);
        await assertSellerOwnsOrder(sellerId, current);

        const wrongStatus = new AppError(
            409,
            "INVALID_ORDER_STATUS",
            `Đơn đang ở trạng thái ${current.status}, không thể ${rule.label} (cần ${rule.from})`
        );
        if (current.status !== rule.from) throw wrongStatus;

        // Đơn thanh toán online phải trả tiền xong người bán mới nhận; đơn COD thì thu khi giao
        if (action === "confirm") {
            const payment = current.payments[0];
            const settled =
                payment &&
                (payment.status === PAYMENT_STATUS.PAID || payment.method === PAYMENT_METHOD.COD);
            if (!settled) {
                throw new AppError(
                    409,
                    "ORDER_NOT_PAID",
                    "Đơn chưa được thanh toán, chưa thể xác nhận"
                );
            }
        }

        const changed = await orderRepository.updateStatusIf(
            orderId,
            [rule.from],
            { status: rule.to },
            tx
        );
        if (changed === 0) throw wrongStatus;

       
if (action === "complete") {
            await paymentRepository.markCodPaidByOrderId(orderId, tx);
            // Cộng điểm tích lũy (hàm của BE1). Đơn chỉ sang COMPLETED được một lần nên chỉ cộng một lần.
            await awardLoyaltyPoints(current.customerId, current.totalAmount, tx);
        }

        return orderRepository.findDetailById(orderId, tx);
    });

    return orderMapper.toOrderResponse(order);
};

// ---------------------------------------------------------------------
// Quản trị viên: giám sát (chỉ xem)
// ---------------------------------------------------------------------

export const listAllOrders = async (query) => {
    const { rows, total } = await orderRepository.findPage(
        {
            shopId: query.shopId,
            customerId: query.customerId,
            statuses: query.status ? [query.status] : undefined,
            ...dateFilters(query)
        },
        { page: query.page, limit: query.limit }
    );
    return orderMapper.toPage(rows, total, query.page, query.limit, orderMapper.toOrderSummary);
};
