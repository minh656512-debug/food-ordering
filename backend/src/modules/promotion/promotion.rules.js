export const PROMOTION_TYPES = Object.freeze({
  PERCENTAGE: "PERCENTAGE",
  FIXED_AMOUNT: "FIXED_AMOUNT",
  FREE_SHIPPING: "FREE_SHIPPING",
  DISH_DISCOUNT: "DISH_DISCOUNT",
  COMBO_DISCOUNT: "COMBO_DISCOUNT",
  NEW_USER: "NEW_USER"
});

export const DISCOUNT_MODES = Object.freeze({
  PERCENT: "PERCENT",
  FIXED: "FIXED",
  SHIPPING: "SHIPPING"
});

export const FUNDING_SOURCES = Object.freeze({
  PLATFORM: "PLATFORM",
  STORE: "STORE"
});

export const CREATOR_ROLES = Object.freeze({
  ADMIN: "ADMIN",
  SELLER: "SELLER"
});

export const APPLICABLE_SCOPES = Object.freeze({
  ALL_PLATFORM: "ALL_PLATFORM",
  SELECTED_SHOPS: "SELECTED_SHOPS",
  SELECTED_CATEGORIES: "SELECTED_CATEGORIES",
  SHOP_ALL: "SHOP_ALL",
  SELECTED_DISHES: "SELECTED_DISHES"
});

export const PROMOTION_STATUS = Object.freeze({
  DRAFT: "DRAFT",
  SCHEDULED: "SCHEDULED",
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  EXPIRED: "EXPIRED"
});

export const USER_VOUCHER_STATUS = Object.freeze({
  SAVED: "SAVED",
  USED: "USED",
  EXPIRED: "EXPIRED"
});

export const USAGE_STATUS = Object.freeze({
  APPLIED: "APPLIED",
  RELEASED: "RELEASED"
});

export const ALLOCATION_STATUS = Object.freeze({
  ACTIVE: "ACTIVE",
  REVERSED: "REVERSED"
});

const formatVnd = (amount) => `${Number(amount || 0).toLocaleString("vi-VN")}đ`;

export const parseIdList = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return [...new Set(value.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
      }
    } catch {
      return [
        ...new Set(
          trimmed
            .split(",")
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      ];
    }
  }
  return [];
};

export const resolvePromotionFundingSource = (promotion) => {
  if (promotion?.fundingSource === FUNDING_SOURCES.STORE) return FUNDING_SOURCES.STORE;
  if (promotion?.fundingSource === FUNDING_SOURCES.PLATFORM) return FUNDING_SOURCES.PLATFORM;
  if (promotion?.shopId !== null && promotion?.shopId !== undefined && Number(promotion.shopId) > 0) {
    return FUNDING_SOURCES.STORE;
  }
  return FUNDING_SOURCES.PLATFORM;
};

export const resolveApplicableScope = (promotion) => {
  const fundingSource = resolvePromotionFundingSource(promotion);
  const rawScope = promotion?.applicableScope;
  if (rawScope && Object.values(APPLICABLE_SCOPES).includes(rawScope)) {
    return rawScope;
  }
  if (fundingSource === FUNDING_SOURCES.STORE) {
    const dishes = parseIdList(promotion?.applicableDishIds);
    return dishes.length > 0 || promotion?.dishId ? APPLICABLE_SCOPES.SELECTED_DISHES : APPLICABLE_SCOPES.SHOP_ALL;
  }
  const shops = parseIdList(promotion?.applicableShopIds);
  if (shops.length > 0 || promotion?.shopId) return APPLICABLE_SCOPES.SELECTED_SHOPS;
  const cats = parseIdList(promotion?.applicableCategoryIds);
  if (cats.length > 0) return APPLICABLE_SCOPES.SELECTED_CATEGORIES;
  return APPLICABLE_SCOPES.ALL_PLATFORM;
};

export const getEffectiveApplicableShopIds = (promotion) => {
  const list = parseIdList(promotion?.applicableShopIds);
  if (list.length > 0) return list;
  if (promotion?.shopId) return [Number(promotion.shopId)];
  return [];
};

export const getEffectiveApplicableCategoryIds = (promotion) =>
  parseIdList(promotion?.applicableCategoryIds);

export const getEffectiveApplicableDishIds = (promotion) => {
  const list = parseIdList(promotion?.applicableDishIds);
  if (list.length > 0) return list;
  if (promotion?.dishId) return [Number(promotion.dishId)];
  return [];
};

export const isVoucherOutOfStock = (promotion, voucher) => {
  const vExhausted =
    voucher?.usageLimit !== null &&
    voucher?.usageLimit !== undefined &&
    Number(voucher.usedCount || 0) >= Number(voucher.usageLimit);
  const pExhausted =
    promotion?.usageLimit !== null &&
    promotion?.usageLimit !== undefined &&
    Number(promotion.usedCount || 0) >= Number(promotion.usageLimit);
  return vExhausted || pExhausted;
};

export const computePromotionLifecycleStatus = (promotion, now = new Date()) => {
  const raw = promotion?.status || PROMOTION_STATUS.ACTIVE;
  if (raw === PROMOTION_STATUS.DRAFT) return PROMOTION_STATUS.DRAFT;
  if (raw === PROMOTION_STATUS.PAUSED) return PROMOTION_STATUS.PAUSED;
  const endDate = promotion?.endDate ? new Date(promotion.endDate) : null;
  if (raw === PROMOTION_STATUS.EXPIRED || (endDate && now > endDate)) {
    return PROMOTION_STATUS.EXPIRED;
  }
  const startDate = promotion?.startDate ? new Date(promotion.startDate) : null;
  if (raw === PROMOTION_STATUS.SCHEDULED || (startDate && now < startDate)) {
    return PROMOTION_STATUS.SCHEDULED;
  }
  return PROMOTION_STATUS.ACTIVE;
};

export const computeVoucherStatus = ({ promotion, voucher, userVoucher, now = new Date() }) => {
  if (userVoucher?.status === USER_VOUCHER_STATUS.USED) {
    return "USED";
  }
  const lifecycle = computePromotionLifecycleStatus(promotion, now);
  if (lifecycle === PROMOTION_STATUS.EXPIRED) {
    return "EXPIRED";
  }
  if (lifecycle === PROMOTION_STATUS.DRAFT || lifecycle === PROMOTION_STATUS.PAUSED) {
    return "INACTIVE";
  }
  if (
    voucher?.status &&
    voucher.status !== PROMOTION_STATUS.ACTIVE &&
    voucher.status !== PROMOTION_STATUS.SCHEDULED
  ) {
    return voucher.status === PROMOTION_STATUS.EXPIRED ? "EXPIRED" : "INACTIVE";
  }
  if (isVoucherOutOfStock(promotion, voucher)) {
    return "OUT_OF_STOCK";
  }
  if (lifecycle === PROMOTION_STATUS.SCHEDULED) {
    return "NOT_STARTED";
  }
  if (userVoucher?.status === USER_VOUCHER_STATUS.SAVED) {
    return "SAVED";
  }
  return "AVAILABLE";
};

const getItemDishId = (item) => Number(item?.dishId ?? item?.dish?.id ?? item?.id ?? 0);
const getItemCategoryId = (item) =>
  Number(item?.categoryId ?? item?.dish?.categoryId ?? item?.dish?.category?.id ?? 0);
const getItemPrice = (item) => Number(item?.price ?? item?.dish?.price ?? 0);
const getItemQty = (item) => Number(item?.quantity ?? 1);
const getItemSubtotal = (item) => Math.max(0, Math.round(getItemPrice(item) * getItemQty(item)));

export const calculateDiscountForBase = ({ promotion, baseAmount, shippingFee = 0, maxAllowedDiscount = null }) => {
  const safeBase = Math.max(0, Math.round(Number(baseAmount) || 0));
  const safeShipping = Math.max(0, Math.round(Number(shippingFee) || 0));
  const discountVal = Math.max(0, Math.round(Number(promotion?.discountValue) || 0));
  const maxDiscount =
    promotion?.maxDiscount !== null && promotion?.maxDiscount !== undefined
      ? Math.max(0, Math.round(Number(promotion.maxDiscount)))
      : null;

  let rawDiscount = 0;
  if (promotion?.discountMode === DISCOUNT_MODES.PERCENT) {
    rawDiscount = Math.floor((safeBase * discountVal) / 100);
    if (maxDiscount !== null && maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, maxDiscount);
    }
    rawDiscount = Math.min(rawDiscount, safeBase);
  } else if (promotion?.discountMode === DISCOUNT_MODES.SHIPPING) {
    const capBase = safeShipping > 0 ? safeShipping : safeBase;
    rawDiscount = Math.min(discountVal, capBase);
    if (maxDiscount !== null && maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, maxDiscount);
    }
  } else {
    rawDiscount = Math.min(discountVal, safeBase);
    if (maxDiscount !== null && maxDiscount > 0) {
      rawDiscount = Math.min(rawDiscount, maxDiscount);
    }
  }

  if (maxAllowedDiscount !== null && maxAllowedDiscount !== undefined) {
    rawDiscount = Math.min(rawDiscount, Math.max(0, Math.round(Number(maxAllowedDiscount))));
  }

  return Math.max(0, Math.round(rawDiscount));
};

export const evaluateVoucherEligibility = ({
  promotion,
  voucher,
  subtotal = 0,
  shippingFee = 0,
  items = [],
  shopId = null,
  now = new Date(),
  userUsedCount = 0,
  customerOrderCount = 0,
  maxAllowedDiscount = null
}) => {
  if (!promotion || !voucher) {
    return {
      ok: false,
      statusCode: 404,
      errorCode: "VOUCHER_NOT_FOUND",
      message: "Mã giảm giá không tồn tại hoặc đã bị gỡ"
    };
  }

  const startDate = promotion.startDate ? new Date(promotion.startDate) : null;
  const endDate = promotion.endDate ? new Date(promotion.endDate) : null;

  if (promotion.status === PROMOTION_STATUS.EXPIRED || (endDate && now > endDate)) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_EXPIRED",
      message: "Mã giảm giá đã hết hạn sử dụng"
    };
  }

  if (promotion.status === PROMOTION_STATUS.DRAFT) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_INACTIVE",
      message: "Mã giảm giá hiện đang ở trạng thái nháp, chưa phát hành"
    };
  }

  if (promotion.status === PROMOTION_STATUS.PAUSED || voucher.status === PROMOTION_STATUS.PAUSED) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_INACTIVE",
      message: "Mã giảm giá hiện đang tạm ngừng áp dụng"
    };
  }

  if (
    promotion.status === PROMOTION_STATUS.SCHEDULED ||
    (startDate && now < startDate)
  ) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_NOT_STARTED",
      message: "Chương trình ưu đãi này chưa đến thời gian bắt đầu"
    };
  }

  if (
    promotion.status !== PROMOTION_STATUS.ACTIVE ||
    (voucher.status !== PROMOTION_STATUS.ACTIVE && voucher.status !== PROMOTION_STATUS.SCHEDULED)
  ) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_INACTIVE",
      message: "Mã giảm giá hiện đang tạm ngừng áp dụng"
    };
  }

  if (isVoucherOutOfStock(promotion, voucher)) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_OUT_OF_STOCK",
      message: "Mã giảm giá đã hết lượt sử dụng"
    };
  }

  const perUserLimit =
    voucher.perUserLimit !== null && voucher.perUserLimit !== undefined
      ? Number(voucher.perUserLimit)
      : 1;
  if (Number(userUsedCount) >= perUserLimit) {
    return {
      ok: false,
      statusCode: 409,
      errorCode: "VOUCHER_USER_LIMIT_REACHED",
      message: "Bạn đã sử dụng hết lượt áp dụng cho mã giảm giá này"
    };
  }

  if (
    promotion.promotionType === PROMOTION_TYPES.NEW_USER &&
    Number(customerOrderCount) > 0
  ) {
    return {
      ok: false,
      statusCode: 403,
      errorCode: "VOUCHER_NEW_USER_ONLY",
      message: "Mã ưu đãi này chỉ dành cho đơn hàng đầu tiên của khách hàng mới"
    };
  }

  const fundingSource = resolvePromotionFundingSource(promotion);
  const scope = resolveApplicableScope(promotion);
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const safeShipping = Math.max(0, Math.round(Number(shippingFee) || 0));

  let eligibleBaseAmount = safeSubtotal;

  if (fundingSource === FUNDING_SOURCES.STORE) {
    const storeId = promotion.shopId ? Number(promotion.shopId) : null;
    if (!storeId || !shopId || Number(shopId) !== storeId) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: "VOUCHER_WRONG_SHOP",
        message: "Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định"
      };
    }

    const dishIds = getEffectiveApplicableDishIds(promotion);
    if (scope === APPLICABLE_SCOPES.SELECTED_DISHES || dishIds.length > 0) {
      const matchedItems = (items || []).filter((it) => dishIds.includes(getItemDishId(it)));
      if (matchedItems.length === 0) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_MISSING_DISH",
          message: "Giỏ hàng chưa có món ăn thuộc chương trình ưu đãi này"
        };
      }
      // Nếu là phạm vi chọn nhiều món của quán, giảm giá tính trên phần tiền của các món được chọn (hoặc tổng nếu item chưa có price)
      const matchedSum = matchedItems.reduce((sum, it) => sum + getItemSubtotal(it), 0);
      if (matchedSum > 0 && scope === APPLICABLE_SCOPES.SELECTED_DISHES && !promotion.dishId) {
        eligibleBaseAmount = Math.min(safeSubtotal, matchedSum);
      }
    }
  } else {
    // Voucher sàn (PLATFORM)
    if (scope === APPLICABLE_SCOPES.SELECTED_SHOPS) {
      const allowedShops = getEffectiveApplicableShopIds(promotion);
      if (allowedShops.length > 0 && (!shopId || !allowedShops.includes(Number(shopId)))) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_WRONG_SHOP",
          message: "Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định"
        };
      }
    } else if (scope === APPLICABLE_SCOPES.SELECTED_CATEGORIES) {
      const allowedCats = getEffectiveApplicableCategoryIds(promotion);
      const matchedItems = (items || []).filter((it) => allowedCats.includes(getItemCategoryId(it)));
      if (allowedCats.length > 0 && matchedItems.length === 0) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_WRONG_CATEGORY",
          message: "Giỏ hàng chưa có món thuộc danh mục áp dụng của voucher sàn"
        };
      }
      const matchedSum = matchedItems.reduce((sum, it) => sum + getItemSubtotal(it), 0);
      if (matchedSum > 0) {
        eligibleBaseAmount = Math.min(safeSubtotal, matchedSum);
      }
    } else if (promotion.shopId !== null && promotion.shopId !== undefined) {
      if (!shopId || Number(shopId) !== Number(promotion.shopId)) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_WRONG_SHOP",
          message: "Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định"
        };
      }
    }

    if (promotion.dishId !== null && promotion.dishId !== undefined) {
      const hasDish = (items || []).some((it) => getItemDishId(it) === Number(promotion.dishId));
      if (!hasDish) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_MISSING_DISH",
          message: "Giỏ hàng chưa có món ăn thuộc chương trình ưu đãi này"
        };
      }
    }
  }

  const minOrder = Math.max(0, Math.round(Number(promotion.minOrderValue) || 0));
  if (safeSubtotal < minOrder) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: "VOUCHER_MIN_ORDER_NOT_MET",
      message: `Đơn hàng tối thiểu ${formatVnd(minOrder)} để áp dụng mã này`
    };
  }

  const discountAmount = calculateDiscountForBase({
    promotion,
    baseAmount: eligibleBaseAmount,
    shippingFee: safeShipping,
    maxAllowedDiscount
  });

  const totalBeforeDiscount = safeSubtotal + safeShipping;
  const finalTotal = Math.max(0, totalBeforeDiscount - discountAmount);

  return {
    ok: true,
    fundingSource,
    applicableScope: scope,
    subtotal: safeSubtotal,
    eligibleBaseAmount,
    shippingFee: safeShipping,
    discountAmount,
    finalTotal
  };
};

/**
 * Kết hợp tối đa 1 Voucher sàn (PLATFORM) + 1 Voucher cửa hàng (STORE) trên 1 đơn hàng của 1 cửa hàng.
 * - Mỗi nguồn tối đa 1 voucher.
 * - Store voucher giảm trực tiếp vào doanh thu cửa hàng; Platform voucher do sàn tài trợ, không trừ doanh thu quán.
 */
export const evaluateCombinedVouchersForOrder = ({
  subtotal = 0,
  shippingFee = 0,
  serviceFee = 0,
  items = [],
  shopId = null,
  candidates = [],
  customerOrderCount = 0,
  now = new Date()
}) => {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const safeShipping = Math.max(0, Math.round(Number(shippingFee) || 0));
  const safeServiceFee = Math.max(0, Math.round(Number(serviceFee) || 0));

  let platformCandidate = null;
  let storeCandidate = null;

  for (const cand of candidates) {
    if (!cand?.voucher || !cand?.promotion) continue;
    const src = resolvePromotionFundingSource(cand.promotion);
    if (src === FUNDING_SOURCES.PLATFORM) {
      if (platformCandidate) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_DUPLICATE_FUNDING_SOURCE",
          message: "Mỗi đơn hàng chỉ được áp dụng tối đa 1 voucher sàn"
        };
      }
      platformCandidate = cand;
    } else {
      if (storeCandidate) {
        return {
          ok: false,
          statusCode: 409,
          errorCode: "VOUCHER_DUPLICATE_FUNDING_SOURCE",
          message: "Mỗi đơn hàng chỉ được áp dụng tối đa 1 voucher cửa hàng"
        };
      }
      storeCandidate = cand;
    }
  }

  let storeDiscountAmount = 0;
  let storeResult = null;

  if (storeCandidate) {
    storeResult = evaluateVoucherEligibility({
      promotion: storeCandidate.promotion,
      voucher: storeCandidate.voucher,
      subtotal: safeSubtotal,
      shippingFee: safeShipping,
      items,
      shopId,
      now,
      userUsedCount: storeCandidate.userUsedCount || 0,
      customerOrderCount,
      maxAllowedDiscount: safeSubtotal
    });
    if (!storeResult.ok) return storeResult;
    storeDiscountAmount = storeResult.discountAmount;
  }

  let platformDiscountAmount = 0;
  let platformResult = null;

  if (platformCandidate) {
    const isShippingPromo = platformCandidate.promotion.discountMode === DISCOUNT_MODES.SHIPPING;
    const remainingCap = isShippingPromo
      ? safeShipping > 0
        ? safeShipping
        : Math.max(0, safeSubtotal - storeDiscountAmount)
      : Math.max(0, safeSubtotal - storeDiscountAmount);

    platformResult = evaluateVoucherEligibility({
      promotion: platformCandidate.promotion,
      voucher: platformCandidate.voucher,
      subtotal: safeSubtotal,
      shippingFee: safeShipping,
      items,
      shopId,
      now,
      userUsedCount: platformCandidate.userUsedCount || 0,
      customerOrderCount,
      maxAllowedDiscount: remainingCap
    });
    if (!platformResult.ok) return platformResult;
    platformDiscountAmount = platformResult.discountAmount;
  }

  const totalDiscountAmount = platformDiscountAmount + storeDiscountAmount;
  const finalTotal = Math.max(0, safeSubtotal + safeShipping - totalDiscountAmount);
  const storeNetRevenue = Math.max(0, safeSubtotal - storeDiscountAmount - safeServiceFee);

  const appliedVouchers = [];
  if (platformCandidate && platformResult) {
    appliedVouchers.push({
      fundingSource: FUNDING_SOURCES.PLATFORM,
      voucher: platformCandidate.voucher,
      promotion: platformCandidate.promotion,
      discountAmount: platformDiscountAmount
    });
  }
  if (storeCandidate && storeResult) {
    appliedVouchers.push({
      fundingSource: FUNDING_SOURCES.STORE,
      voucher: storeCandidate.voucher,
      promotion: storeCandidate.promotion,
      discountAmount: storeDiscountAmount
    });
  }

  return {
    ok: true,
    foodSubtotal: safeSubtotal,
    subtotal: safeSubtotal,
    shippingFee: safeShipping,
    serviceFee: safeServiceFee,
    platformDiscountAmount,
    storeDiscountAmount,
    totalDiscountAmount,
    discountAmount: totalDiscountAmount,
    finalTotal,
    storeNetRevenue,
    platformSubsidy: platformDiscountAmount,
    platformVoucher: platformCandidate
      ? {
          voucher: platformCandidate.voucher,
          promotion: platformCandidate.promotion,
          discountAmount: platformDiscountAmount
        }
      : null,
    storeVoucher: storeCandidate
      ? {
          voucher: storeCandidate.voucher,
          promotion: storeCandidate.promotion,
          discountAmount: storeDiscountAmount
        }
      : null,
    appliedVouchers,
    storeAllocations: shopId
      ? [
          {
            shopId: Number(shopId),
            foodSubtotal: safeSubtotal,
            storeDiscountAmount,
            platformDiscountAmount,
            totalDiscountAmount,
            shippingFee: safeShipping,
            serviceFee: safeServiceFee,
            customerPayableAmount: finalTotal,
            storeNetRevenue
          }
        ]
      : []
  };
};

/**
 * Phân bổ chi phí voucher khi đơn hàng gồm nhiều cửa hàng:
 * - Mỗi cửa hàng tối đa 1 voucher cửa hàng đúng shopId, trừ vào doanh thu của riêng cửa hàng đó.
 * - Tối đa 1 voucher sàn áp trên tổng giỏ hàng hợp lệ, phân bổ tỷ lệ theo subtotal từng cửa hàng (largest remainder)
 *   và ghi nhận là chi phí tài trợ của Sàn (KHÔNG trừ vào storeNetRevenue của từng cửa hàng).
 */
export const allocateVouchersAcrossStores = ({
  storeGroups = [],
  platformCandidate = null,
  customerOrderCount = 0,
  now = new Date()
}) => {
  if (!Array.isArray(storeGroups) || storeGroups.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      errorCode: "CART_EMPTY",
      message: "Giỏ hàng đang trống"
    };
  }

  // Bước 1: xử lý voucher riêng từng cửa hàng
  const preparedGroups = [];
  for (const grp of storeGroups) {
    const shopId = Number(grp.shopId);
    const subtotal = Math.max(0, Math.round(Number(grp.subtotal) || 0));
    const shippingFee = Math.max(0, Math.round(Number(grp.shippingFee) || 0));
    const serviceFee = Math.max(0, Math.round(Number(grp.serviceFee) || 0));
    const items = grp.items || [];
    const storeCand = grp.storeCandidate || null;

    let storeDiscountAmount = 0;
    if (storeCand?.voucher && storeCand?.promotion) {
      if (resolvePromotionFundingSource(storeCand.promotion) !== FUNDING_SOURCES.STORE) {
        return {
          ok: false,
          statusCode: 400,
          errorCode: "INVALID_STORE_VOUCHER",
          message: "Voucher cửa hàng không hợp lệ cho nhóm cửa hàng"
        };
      }
      const res = evaluateVoucherEligibility({
        promotion: storeCand.promotion,
        voucher: storeCand.voucher,
        subtotal,
        shippingFee,
        items,
        shopId,
        now,
        userUsedCount: storeCand.userUsedCount || 0,
        customerOrderCount,
        maxAllowedDiscount: subtotal
      });
      if (!res.ok) return res;
      storeDiscountAmount = res.discountAmount;
    }

    preparedGroups.push({
      shopId,
      items,
      foodSubtotal: subtotal,
      shippingFee,
      serviceFee,
      storeDiscountAmount,
      storeCandidate: storeCand,
      platformDiscountAmount: 0
    });
  }

  const totalFoodSubtotal = preparedGroups.reduce((s, g) => s + g.foodSubtotal, 0);
  const totalShippingFee = preparedGroups.reduce((s, g) => s + g.shippingFee, 0);
  const totalStoreDiscount = preparedGroups.reduce((s, g) => s + g.storeDiscountAmount, 0);
  const totalServiceFee = preparedGroups.reduce((s, g) => s + g.serviceFee, 0);

  let totalPlatformDiscount = 0;

  // Bước 2: xử lý voucher sàn trên tập các cửa hàng đủ điều kiện
  if (platformCandidate?.voucher && platformCandidate?.promotion) {
    const promo = platformCandidate.promotion;
    if (resolvePromotionFundingSource(promo) !== FUNDING_SOURCES.PLATFORM) {
      return {
        ok: false,
        statusCode: 400,
        errorCode: "INVALID_PLATFORM_VOUCHER",
        message: "Mã giảm giá được chọn không phải voucher sàn"
      };
    }

    const scope = resolveApplicableScope(promo);
    const allowedShops = getEffectiveApplicableShopIds(promo);
    const allowedCats = getEffectiveApplicableCategoryIds(promo);

    const eligibleWeights = preparedGroups.map((g) => {
      if (scope === APPLICABLE_SCOPES.SELECTED_SHOPS && allowedShops.length > 0) {
        if (!allowedShops.includes(g.shopId)) return 0;
      }
      if (scope === APPLICABLE_SCOPES.SELECTED_CATEGORIES && allowedCats.length > 0) {
        const matched = g.items
          .filter((it) => allowedCats.includes(getItemCategoryId(it)))
          .reduce((s, it) => s + getItemSubtotal(it), 0);
        return matched;
      }
      return g.foodSubtotal;
    });

    const eligibleSubtotal = eligibleWeights.reduce((s, w) => s + w, 0);
    if (eligibleSubtotal <= 0) {
      return {
        ok: false,
        statusCode: 409,
        errorCode: scope === APPLICABLE_SCOPES.SELECTED_CATEGORIES ? "VOUCHER_WRONG_CATEGORY" : "VOUCHER_WRONG_SHOP",
        message: "Voucher sàn không áp dụng cho các cửa hàng hoặc danh mục món trong giỏ"
      };
    }

    const combinedItems = preparedGroups.flatMap((g) => g.items);
    const isShipping = promo.discountMode === DISCOUNT_MODES.SHIPPING;
    const maxRemaining = isShipping
      ? totalShippingFee > 0
        ? totalShippingFee
        : Math.max(0, totalFoodSubtotal - totalStoreDiscount)
      : Math.max(0, totalFoodSubtotal - totalStoreDiscount);

    // Đánh giá điều kiện chung của voucher sàn (minOrderValue, hạn dùng, lượt dùng, new user...)
    const check = evaluateVoucherEligibility({
      promotion: promo,
      voucher: platformCandidate.voucher,
      subtotal: totalFoodSubtotal,
      shippingFee: totalShippingFee,
      items: combinedItems,
      shopId: preparedGroups.find((_, idx) => eligibleWeights[idx] > 0)?.shopId || preparedGroups[0].shopId,
      now,
      userUsedCount: platformCandidate.userUsedCount || 0,
      customerOrderCount,
      maxAllowedDiscount: maxRemaining
    });
    if (!check.ok) return check;

    totalPlatformDiscount = calculateDiscountForBase({
      promotion: promo,
      baseAmount: eligibleSubtotal,
      shippingFee: totalShippingFee,
      maxAllowedDiscount: maxRemaining
    });

    // Phân bổ largest-remainder theo tỷ trọng eligibleWeights (tổng khớp chính xác 100%)
    if (totalPlatformDiscount > 0 && eligibleSubtotal > 0) {
      const exactShares = eligibleWeights.map((w, idx) => {
        const cap = Math.max(0, preparedGroups[idx].foodSubtotal - preparedGroups[idx].storeDiscountAmount);
        const exact = (totalPlatformDiscount * w) / eligibleSubtotal;
        const floored = Math.min(cap, Math.floor(exact));
        return { idx, floored, remainder: exact - Math.floor(exact), cap };
      });
      let remaining = totalPlatformDiscount - exactShares.reduce((s, x) => s + x.floored, 0);
      const sorted = [...exactShares].sort((a, b) => b.remainder - a.remainder);
      for (const entry of sorted) {
        if (remaining <= 0) break;
        if (entry.floored < entry.cap) {
          entry.floored += 1;
          remaining -= 1;
        }
      }
      exactShares.forEach((entry) => {
        preparedGroups[entry.idx].platformDiscountAmount = entry.floored;
      });
      totalPlatformDiscount = exactShares.reduce((s, x) => s + x.floored, 0);
    }
  }

  const storeAllocations = preparedGroups.map((g) => {
    const totalDisc = g.storeDiscountAmount + g.platformDiscountAmount;
    const customerPayableAmount = Math.max(0, g.foodSubtotal + g.shippingFee - totalDisc);
    // Doanh thu thực nhận của cửa hàng KHÔNG bao giờ bị trừ phần voucher sàn tài trợ
    const storeNetRevenue = Math.max(0, g.foodSubtotal - g.storeDiscountAmount - g.serviceFee);
    return {
      shopId: g.shopId,
      foodSubtotal: g.foodSubtotal,
      storeDiscountAmount: g.storeDiscountAmount,
      platformDiscountAmount: g.platformDiscountAmount,
      totalDiscountAmount: totalDisc,
      shippingFee: g.shippingFee,
      serviceFee: g.serviceFee,
      customerPayableAmount,
      storeNetRevenue
    };
  });

  const totalDiscountAmount = totalPlatformDiscount + totalStoreDiscount;
  const finalTotal = Math.max(0, totalFoodSubtotal + totalShippingFee - totalDiscountAmount);
  const totalStoreNetRevenue = storeAllocations.reduce((s, a) => s + a.storeNetRevenue, 0);

  return {
    ok: true,
    foodSubtotal: totalFoodSubtotal,
    shippingFee: totalShippingFee,
    serviceFee: totalServiceFee,
    platformDiscountAmount: totalPlatformDiscount,
    storeDiscountAmount: totalStoreDiscount,
    totalDiscountAmount,
    finalTotal,
    storeNetRevenue: totalStoreNetRevenue,
    platformSubsidy: totalPlatformDiscount,
    storeAllocations
  };
};
