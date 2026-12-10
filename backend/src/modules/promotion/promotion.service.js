import AppError from "../../common/utils/AppError.js";
import { getSellerShop } from "../order/order.access.js";
import { ensurePromotionTables } from "./promotion.bootstrap.js";
import * as promotionRepository from "./promotion.repository.js";
import {
  ALLOCATION_STATUS,
  allocateVouchersAcrossStores,
  APPLICABLE_SCOPES,
  computePromotionLifecycleStatus,
  computeVoucherStatus,
  CREATOR_ROLES,
  DISCOUNT_MODES,
  evaluateCombinedVouchersForOrder,
  evaluateVoucherEligibility,
  FUNDING_SOURCES,
  getEffectiveApplicableCategoryIds,
  getEffectiveApplicableDishIds,
  getEffectiveApplicableShopIds,
  PROMOTION_STATUS,
  PROMOTION_TYPES,
  resolveApplicableScope,
  resolvePromotionFundingSource,
  USAGE_STATUS,
  USER_VOUCHER_STATUS
} from "./promotion.rules.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const toNumberOrNull = (v) => (v === null || v === undefined ? null : Number(v));

const defaultPromotionTypeFromMode = (mode) => {
  if (mode === DISCOUNT_MODES.SHIPPING) return PROMOTION_TYPES.FREE_SHIPPING;
  if (mode === DISCOUNT_MODES.FIXED) return PROMOTION_TYPES.FIXED_AMOUNT;
  return PROMOTION_TYPES.PERCENTAGE;
};

const serializeIdList = (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  const clean = [...new Set(ids.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
  return clean.length > 0 ? JSON.stringify(clean) : null;
};

const buildScopeMetadataMaps = async (promotions = []) => {
  const shopIds = new Set();
  const categoryIds = new Set();
  const dishIds = new Set();

  for (const p of promotions) {
    getEffectiveApplicableShopIds(p).forEach((id) => shopIds.add(id));
    getEffectiveApplicableCategoryIds(p).forEach((id) => categoryIds.add(id));
    getEffectiveApplicableDishIds(p).forEach((id) => dishIds.add(id));
  }

  const [shops, categories, dishes] = await Promise.all([
    promotionRepository.findShopsByIds([...shopIds]),
    promotionRepository.findCategoriesByIds([...categoryIds]),
    promotionRepository.findDishesByIds([...dishIds])
  ]);

  return {
    shopMap: new Map((shops || []).map((s) => [s.id, s])),
    categoryMap: new Map((categories || []).map((c) => [c.id, c])),
    dishMap: new Map((dishes || []).map((d) => [d.id, { ...d, price: Number(d.price) }]))
  };
};

const formatPromotionSummaryFields = (promotion, metaMaps = null) => {
  const fundingSource = resolvePromotionFundingSource(promotion);
  const applicableScope = resolveApplicableScope(promotion);
  const applicableShopIds = getEffectiveApplicableShopIds(promotion);
  const applicableCategoryIds = getEffectiveApplicableCategoryIds(promotion);
  const applicableDishIds = getEffectiveApplicableDishIds(promotion);

  const applicableShops = metaMaps
    ? applicableShopIds.map((id) => metaMaps.shopMap.get(id)).filter(Boolean)
    : promotion.shop
      ? [promotion.shop]
      : [];
  const applicableCategories = metaMaps
    ? applicableCategoryIds.map((id) => metaMaps.categoryMap.get(id)).filter(Boolean)
    : [];
  const applicableDishes = metaMaps
    ? applicableDishIds.map((id) => metaMaps.dishMap.get(id)).filter(Boolean)
    : promotion.dish
      ? [{ ...promotion.dish, price: Number(promotion.dish.price) }]
      : [];

  return {
    fundingSource,
    fundingLabel: fundingSource === FUNDING_SOURCES.STORE ? "Voucher cửa hàng" : "Voucher sàn",
    sponsorLabel:
      fundingSource === FUNDING_SOURCES.STORE
        ? promotion.shop?.name
          ? `Cửa hàng ${promotion.shop.name} tài trợ`
          : "Cửa hàng tài trợ"
        : "Sàn FoodOrder VN tài trợ",
    creatorRole:
      promotion.creatorRole ||
      (fundingSource === FUNDING_SOURCES.STORE ? CREATOR_ROLES.SELLER : CREATOR_ROLES.ADMIN),
    createdBy: promotion.createdBy ?? null,
    applicableScope,
    applicableShopIds,
    applicableCategoryIds,
    applicableDishIds,
    applicableShops,
    applicableCategories,
    applicableDishes,
    bannerImage: promotion.bannerImage || null
  };
};

const formatVoucherItem = ({
  promotion,
  voucher,
  userVoucher = null,
  now = new Date(),
  metaMaps = null
}) => {
  const effectiveStatus = computeVoucherStatus({ promotion, voucher, userVoucher, now });
  const usageLimit = voucher.usageLimit ?? promotion.usageLimit ?? null;
  const usedCount = Number(voucher.usedCount ?? promotion.usedCount ?? 0);
  const remainingUses = usageLimit !== null ? Math.max(0, Number(usageLimit) - usedCount) : null;
  const scopeInfo = formatPromotionSummaryFields(promotion, metaMaps);

  return {
    id: voucher.id,
    code: voucher.code,
    promotionId: promotion.id,
    name: promotion.name,
    description: promotion.description || "",
    promotionType: promotion.promotionType,
    discountMode: promotion.discountMode,
    discountValue: Number(promotion.discountValue),
    maxDiscount: toNumberOrNull(promotion.maxDiscount),
    minOrderValue: Number(promotion.minOrderValue || 0),
    startDate: promotion.startDate ? new Date(promotion.startDate).toISOString() : null,
    endDate: promotion.endDate ? new Date(promotion.endDate).toISOString() : null,
    usageLimit: usageLimit !== null ? Number(usageLimit) : null,
    usedCount,
    remainingUses,
    perUserLimit: Number(voucher.perUserLimit || 1),
    terms: promotion.terms || "",
    shopId: promotion.shopId ?? null,
    dishId: promotion.dishId ?? null,
    shop: promotion.shop || null,
    dish: promotion.dish
      ? { ...promotion.dish, price: Number(promotion.dish.price) }
      : null,
    ...scopeInfo,
    isSaved: Boolean(userVoucher && userVoucher.status === USER_VOUCHER_STATUS.SAVED),
    userVoucherId: userVoucher?.id ?? null,
    userVoucherStatus: userVoucher?.status ?? null,
    savedAt: userVoucher?.savedAt ? new Date(userVoucher.savedAt).toISOString() : null,
    usedAt: userVoucher?.usedAt ? new Date(userVoucher.usedAt).toISOString() : null,
    effectiveStatus
  };
};

const matchesCategoryFilter = (item, category) => {
  if (!category || category === "ALL") return true;
  if (category === FUNDING_SOURCES.PLATFORM) return item.fundingSource === FUNDING_SOURCES.PLATFORM;
  if (category === FUNDING_SOURCES.STORE) return item.fundingSource === FUNDING_SOURCES.STORE;
  if (category === "VOUCHER") {
    return (
      item.promotionType === PROMOTION_TYPES.PERCENTAGE ||
      item.promotionType === PROMOTION_TYPES.FIXED_AMOUNT ||
      item.promotionType === PROMOTION_TYPES.NEW_USER
    );
  }
  if (category === "FREE_SHIPPING") return item.promotionType === PROMOTION_TYPES.FREE_SHIPPING;
  if (category === "COMBO") return item.promotionType === PROMOTION_TYPES.COMBO_DISCOUNT;
  if (category === "DISH") {
    return (
      item.promotionType === PROMOTION_TYPES.DISH_DISCOUNT ||
      item.dishId !== null ||
      (item.applicableDishIds || []).length > 0
    );
  }
  if (category === "RESTAURANT") return item.fundingSource === FUNDING_SOURCES.STORE || item.shopId !== null;
  if (category === "SAVED") return item.isSaved;
  return item.promotionType === category;
};

const mapUserVouchersByVoucherId = async (customerId) => {
  if (!customerId) return new Map();
  const savedRows = await promotionRepository.findUserVouchersByCustomer(customerId);
  return new Map(savedRows.map((row) => [row.voucherId, row]));
};

const isVoucherApplicableToShopFilter = (dto, shopId) => {
  if (!shopId) return true;
  const targetShopId = Number(shopId);
  if (dto.fundingSource === FUNDING_SOURCES.STORE) {
    return Number(dto.shopId) === targetShopId;
  }
  if (dto.applicableScope === APPLICABLE_SCOPES.SELECTED_SHOPS) {
    return (dto.applicableShopIds || []).includes(targetShopId);
  }
  return true;
};

export const listPromotions = async (query = {}, customerId = null) => {
  await ensurePromotionTables();
  const now = new Date();
  const [promotions, userVoucherMap] = await Promise.all([
    promotionRepository.findAllPromotions({
      keyword: query.keyword,
      fundingSource: query.fundingSource
    }),
    mapUserVouchersByVoucherId(customerId)
  ]);

  const metaMaps = await buildScopeMetadataMaps(promotions);
  const flatVouchers = [];

  for (const promo of promotions) {
    for (const voucher of promo.vouchers || []) {
      const dto = formatVoucherItem({
        promotion: promo,
        voucher,
        userVoucher: userVoucherMap.get(voucher.id) || null,
        now,
        metaMaps
      });
      if (dto.effectiveStatus !== "EXPIRED" && dto.effectiveStatus !== "INACTIVE") {
        if (isVoucherApplicableToShopFilter(dto, query.shopId)) {
          flatVouchers.push(dto);
        }
      }
    }
  }

  const filtered = flatVouchers.filter((item) => matchesCategoryFilter(item, query.category));
  const platformVouchers = filtered.filter((x) => x.fundingSource === FUNDING_SOURCES.PLATFORM);
  const storeVouchers = filtered.filter((x) => x.fundingSource === FUNDING_SOURCES.STORE);

  const restaurantPromos = [];
  const seenShop = new Set();
  for (const item of flatVouchers) {
    if (
      item.fundingSource === FUNDING_SOURCES.STORE &&
      item.shop &&
      item.shop.status === "OPEN" &&
      !seenShop.has(item.shop.id)
    ) {
      seenShop.add(item.shop.id);
      restaurantPromos.push(item);
    }
  }

  const expiringSoon = [...flatVouchers]
    .filter((v) => v.endDate && new Date(v.endDate) > now && v.effectiveStatus !== "OUT_OF_STOCK")
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
    .slice(0, 6);

  return {
    items: filtered,
    platformVouchers,
    storeVouchers,
    expiringSoon,
    restaurantPromotions: restaurantPromos,
    totalActive: flatVouchers.length
  };
};

export const getPromotionById = async (id, customerId = null) => {
  await ensurePromotionTables();
  const promo = await promotionRepository.findPromotionById(id);
  if (!promo) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  const [userVoucherMap, metaMaps] = await Promise.all([
    mapUserVouchersByVoucherId(customerId),
    buildScopeMetadataMaps([promo])
  ]);
  const now = new Date();
  const vouchers = (promo.vouchers || []).map((v) =>
    formatVoucherItem({
      promotion: promo,
      voucher: v,
      userVoucher: userVoucherMap.get(v.id) || null,
      now,
      metaMaps
    })
  );
  const scopeInfo = formatPromotionSummaryFields(promo, metaMaps);
  return {
    id: promo.id,
    name: promo.name,
    description: promo.description || "",
    promotionType: promo.promotionType,
    discountMode: promo.discountMode,
    discountValue: Number(promo.discountValue),
    maxDiscount: toNumberOrNull(promo.maxDiscount),
    minOrderValue: Number(promo.minOrderValue || 0),
    startDate: promo.startDate?.toISOString() || null,
    endDate: promo.endDate?.toISOString() || null,
    usageLimit: promo.usageLimit,
    usedCount: Number(promo.usedCount || 0),
    status: promo.status,
    effectiveLifecycleStatus: computePromotionLifecycleStatus(promo, now),
    terms: promo.terms || "",
    shopId: promo.shopId ?? null,
    dishId: promo.dishId ?? null,
    shop: promo.shop || null,
    dish: promo.dish ? { ...promo.dish, price: Number(promo.dish.price) } : null,
    ...scopeInfo,
    vouchers
  };
};

export const listVouchers = async (query = {}, customerId = null) => {
  await ensurePromotionTables();
  const now = new Date();
  const [rows, userVoucherMap] = await Promise.all([
    promotionRepository.listVouchers({
      keyword: query.keyword,
      shopId: query.shopId,
      fundingSource: query.fundingSource
    }),
    mapUserVouchersByVoucherId(customerId)
  ]);

  const metaMaps = await buildScopeMetadataMaps(rows.map((r) => r.promotion).filter(Boolean));
  return rows
    .map((v) =>
      formatVoucherItem({
        promotion: v.promotion,
        voucher: v,
        userVoucher: userVoucherMap.get(v.id) || null,
        now,
        metaMaps
      })
    )
    .filter((item) => item.effectiveStatus !== "EXPIRED" && item.effectiveStatus !== "INACTIVE");
};

export const getVoucherByCode = async (code, customerId = null) => {
  await ensurePromotionTables();
  const voucher = await promotionRepository.findVoucherByCode(code);
  if (!voucher || !voucher.promotion) {
    throw new AppError(404, "VOUCHER_NOT_FOUND", "Không tìm thấy mã giảm giá");
  }
  const [userVoucher, metaMaps] = await Promise.all([
    customerId ? promotionRepository.findUserVoucher(customerId, voucher.id) : null,
    buildScopeMetadataMaps([voucher.promotion])
  ]);
  return formatVoucherItem({
    promotion: voucher.promotion,
    voucher,
    userVoucher,
    metaMaps
  });
};

export const saveVoucher = async (customerId, voucherId) => {
  await ensurePromotionTables();
  const voucher = await promotionRepository.findVoucherById(voucherId);
  if (!voucher || !voucher.promotion) {
    throw new AppError(404, "VOUCHER_NOT_FOUND", "Không tìm thấy voucher");
  }

  const existing = await promotionRepository.findUserVoucher(customerId, voucher.id);
  if (existing) {
    throw new AppError(409, "VOUCHER_ALREADY_SAVED", "Bạn đã lưu voucher này rồi");
  }

  const status = computeVoucherStatus({ promotion: voucher.promotion, voucher, now: new Date() });
  if (status === "EXPIRED") {
    throw new AppError(409, "VOUCHER_EXPIRED", "Voucher đã hết hạn sử dụng");
  }
  if (status === "INACTIVE") {
    throw new AppError(409, "VOUCHER_INACTIVE", "Voucher hiện đang tạm ngừng");
  }
  if (status === "OUT_OF_STOCK") {
    throw new AppError(409, "VOUCHER_OUT_OF_STOCK", "Voucher đã hết lượt lưu hoặc sử dụng");
  }

  const created = await promotionRepository.createUserVoucher(customerId, voucher.id);
  return formatVoucherItem({
    promotion: created.voucher.promotion,
    voucher: created.voucher,
    userVoucher: created
  });
};

export const getMyVouchers = async (customerId, query = {}) => {
  await ensurePromotionTables();
  const now = new Date();
  const rows = await promotionRepository.findUserVouchersByCustomer(customerId);
  const metaMaps = await buildScopeMetadataMaps(
    rows.map((r) => r.voucher?.promotion).filter(Boolean)
  );
  const items = rows.map((row) =>
    formatVoucherItem({
      promotion: row.voucher.promotion,
      voucher: row.voucher,
      userVoucher: row,
      now,
      metaMaps
    })
  );

  const tab = String(query.status || "ALL").toUpperCase();
  if (tab === "UNUSED" || tab === "SAVED") {
    return items.filter(
      (x) =>
        x.userVoucherStatus === USER_VOUCHER_STATUS.SAVED &&
        x.effectiveStatus !== "EXPIRED" &&
        x.effectiveStatus !== "USED"
    );
  }
  if (tab === "USED") {
    return items.filter((x) => x.effectiveStatus === "USED");
  }
  if (tab === "EXPIRED") {
    return items.filter((x) => x.effectiveStatus === "EXPIRED");
  }
  return items;
};

export const deleteMyVoucher = async (customerId, id) => {
  await ensurePromotionTables();
  let target = await promotionRepository.findUserVoucherById(id);
  if (!target || target.customerId !== Number(customerId)) {
    const byVoucher = await promotionRepository.findUserVoucher(customerId, id);
    if (!byVoucher) {
      throw new AppError(404, "USER_VOUCHER_NOT_FOUND", "Không tìm thấy voucher đã lưu");
    }
    target = byVoucher;
  }

  if (target.status === USER_VOUCHER_STATUS.USED) {
    throw new AppError(409, "VOUCHER_ALREADY_USED", "Không thể xóa voucher đã sử dụng");
  }

  await promotionRepository.deleteUserVoucher(target.id);
  return { deletedId: target.id };
};

const collectRequestedVoucherCodes = (payload = {}) => {
  const list = [];
  if (payload.code) list.push(payload.code);
  if (payload.voucherCode) list.push(payload.voucherCode);
  if (payload.platformVoucherCode) list.push(payload.platformVoucherCode);
  if (payload.storeVoucherCode) list.push(payload.storeVoucherCode);
  if (Array.isArray(payload.voucherCodes)) list.push(...payload.voucherCodes);
  const clean = [];
  for (const raw of list) {
    const code = String(raw || "").trim().toUpperCase();
    if (code && !clean.includes(code)) clean.push(code);
  }
  return clean;
};

const validateMultiStorePreview = async (customerId, payload) => {
  const storeGroupsInput = payload.storeGroups || [];
  const allDishIds = [
    ...new Set(storeGroupsInput.flatMap((g) => (g.items || []).map((it) => Number(it.dishId))))
  ];
  const dishes = await promotionRepository.findDishesByIds(allDishIds);
  const dishMap = new Map(dishes.map((d) => [d.id, d]));

  const customerOrderCount = await promotionRepository.countCustomerNonCancelledOrders(customerId);

  const storeGroups = [];
  for (const grp of storeGroupsInput) {
    const shopId = Number(grp.shopId);
    const items = (grp.items || []).map((it) => {
      const dish = dishMap.get(Number(it.dishId));
      if (!dish || Number(dish.shopId) !== shopId) {
        throw new AppError(400, "INVALID_STORE_ITEM", "Món ăn không thuộc cửa hàng tương ứng");
      }
      return {
        dishId: dish.id,
        quantity: Number(it.quantity || 1),
        price: Number(dish.price || 0),
        categoryId: dish.categoryId,
        dish
      };
    });
    const subtotal = items.reduce((s, it) => s + Number(it.price) * Number(it.quantity), 0);

    let storeCandidate = null;
    if (grp.storeVoucherCode) {
      const v = await promotionRepository.findVoucherByCode(grp.storeVoucherCode);
      if (!v || !v.promotion) {
        throw new AppError(404, "VOUCHER_NOT_FOUND", `Mã giảm giá ${grp.storeVoucherCode} không tồn tại`);
      }
      const userUsedCount = await promotionRepository.countAppliedVoucherUsageByCustomer(customerId, v.id);
      storeCandidate = { voucher: v, promotion: v.promotion, userUsedCount };
    }

    storeGroups.push({
      shopId,
      items,
      subtotal,
      shippingFee: Number(grp.shippingFee || 0),
      serviceFee: 0,
      storeCandidate
    });
  }

  let platformCandidate = null;
  const platformCode = payload.platformVoucherCode || payload.code;
  if (platformCode) {
    const pv = await promotionRepository.findVoucherByCode(platformCode);
    if (!pv || !pv.promotion) {
      throw new AppError(404, "VOUCHER_NOT_FOUND", `Mã giảm giá ${platformCode} không tồn tại`);
    }
    const userUsedCount = await promotionRepository.countAppliedVoucherUsageByCustomer(customerId, pv.id);
    platformCandidate = { voucher: pv, promotion: pv.promotion, userUsedCount };
  }

  const allocRes = allocateVouchersAcrossStores({
    storeGroups,
    platformCandidate,
    customerOrderCount,
    now: new Date()
  });
  if (!allocRes.ok) {
    throw new AppError(allocRes.statusCode || 400, allocRes.errorCode, allocRes.message);
  }
  return allocRes;
};

export const validateVouchersPreview = async (customerId, payload = {}) => {
  await ensurePromotionTables();

  if (Array.isArray(payload.storeGroups) && payload.storeGroups.length > 0) {
    return validateMultiStorePreview(customerId, payload);
  }

  const codes = collectRequestedVoucherCodes(payload);
  if (codes.length === 0) {
    throw new AppError(400, "VOUCHER_CODE_REQUIRED", "Vui lòng nhập mã giảm giá");
  }

  const cart = await promotionRepository.findCustomerCart(customerId);
  if (!cart || !cart.items || cart.items.length === 0) {
    throw new AppError(400, "CART_EMPTY", "Giỏ hàng đang trống, vui lòng thêm món trước khi áp dụng mã");
  }

  const shopIds = new Set(cart.items.map((it) => it.dish.shopId));
  if (shopIds.size > 1) {
    throw new AppError(400, "CART_MULTIPLE_SHOPS", "Giỏ hàng chỉ được chứa món của một cửa hàng");
  }

  const subtotal = cart.items.reduce(
    (sum, it) => sum + Number(it.dish.price || 0) * Number(it.quantity || 1),
    0
  );
  const shopId = cart.items[0].dish.shopId;
  const shippingFee = Number(payload.shippingFee || 0);
  const customerOrderCount = await promotionRepository.countCustomerNonCancelledOrders(customerId);

  const candidates = [];
  for (const code of codes) {
    const voucher = await promotionRepository.findVoucherByCode(code);
    if (!voucher || !voucher.promotion) {
      throw new AppError(404, "VOUCHER_NOT_FOUND", "Mã giảm giá không tồn tại");
    }
    const [userUsedCount, userVoucher] = await Promise.all([
      promotionRepository.countAppliedVoucherUsageByCustomer(customerId, voucher.id),
      promotionRepository.findUserVoucher(customerId, voucher.id)
    ]);
    candidates.push({ voucher, promotion: voucher.promotion, userUsedCount, userVoucher });
  }

  const evalResult = evaluateCombinedVouchersForOrder({
    subtotal,
    shippingFee,
    serviceFee: 0,
    items: cart.items,
    shopId,
    candidates,
    customerOrderCount,
    now: new Date()
  });

  if (!evalResult.ok) {
    throw new AppError(evalResult.statusCode || 400, evalResult.errorCode, evalResult.message);
  }

  const metaMaps = await buildScopeMetadataMaps(candidates.map((c) => c.promotion));

  const formatApplied = (entry) => {
    if (!entry) return null;
    const matched = candidates.find((c) => c.voucher.id === entry.voucher.id);
    return {
      ...formatVoucherItem({
        promotion: entry.promotion,
        voucher: entry.voucher,
        userVoucher: matched?.userVoucher || null,
        metaMaps
      }),
      discountAmount: entry.discountAmount
    };
  };

  const platformVoucher = formatApplied(evalResult.platformVoucher);
  const storeVoucher = formatApplied(evalResult.storeVoucher);
  const vouchers = [platformVoucher, storeVoucher].filter(Boolean);

  return {
    voucher: vouchers[0] || null,
    platformVoucher,
    storeVoucher,
    vouchers,
    subtotal: evalResult.foodSubtotal,
    foodSubtotal: evalResult.foodSubtotal,
    shippingFee: evalResult.shippingFee,
    serviceFee: evalResult.serviceFee,
    platformDiscountAmount: evalResult.platformDiscountAmount,
    storeDiscountAmount: evalResult.storeDiscountAmount,
    totalDiscountAmount: evalResult.totalDiscountAmount,
    discountAmount: evalResult.totalDiscountAmount,
    storeNetRevenue: evalResult.storeNetRevenue,
    finalTotal: evalResult.finalTotal
  };
};

export const applyVoucherPreview = async (customerId, payload = {}) =>
  validateVouchersPreview(customerId, payload);

// ---------------------------------------------------------------------
// Tích hợp vào Transaction tạo & hủy đơn hàng
// ---------------------------------------------------------------------

export const validateAndPrepareVouchersForOrder = async (
  {
    customerId,
    voucherCode,
    platformVoucherCode,
    storeVoucherCode,
    voucherCodes,
    shopId,
    items,
    subtotal,
    shippingFee = 0,
    serviceFee = 0
  },
  tx
) => {
  const codes = collectRequestedVoucherCodes({
    voucherCode,
    platformVoucherCode,
    storeVoucherCode,
    voucherCodes
  });

  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  const safeShipping = Math.max(0, Math.round(Number(shippingFee) || 0));
  const safeService = Math.max(0, Math.round(Number(serviceFee) || 0));

  if (codes.length === 0) {
    return {
      appliedVouchers: [],
      platformVoucherPrep: null,
      storeVoucherPrep: null,
      platformDiscountAmount: 0,
      storeDiscountAmount: 0,
      totalDiscountAmount: 0,
      discountAmount: 0,
      foodSubtotal: safeSubtotal,
      shippingFee: safeShipping,
      serviceFee: safeService,
      storeNetRevenue: Math.max(0, safeSubtotal - safeService),
      finalTotal: safeSubtotal + safeShipping
    };
  }

  const customerOrderCount = await promotionRepository.countCustomerNonCancelledOrders(customerId, tx);
  const candidates = [];

  for (const code of codes) {
    const voucher = await promotionRepository.findVoucherByCode(code, tx);
    if (!voucher || !voucher.promotion) {
      throw new AppError(404, "VOUCHER_NOT_FOUND", `Mã giảm giá "${code}" không tồn tại`);
    }
    const userUsedCount = await promotionRepository.countAppliedVoucherUsageByCustomer(
      customerId,
      voucher.id,
      tx
    );
    candidates.push({ voucher, promotion: voucher.promotion, userUsedCount });
  }

  const evalResult = evaluateCombinedVouchersForOrder({
    subtotal: safeSubtotal,
    shippingFee: safeShipping,
    serviceFee: safeService,
    items,
    shopId,
    candidates,
    customerOrderCount,
    now: new Date()
  });

  if (!evalResult.ok) {
    throw new AppError(evalResult.statusCode || 400, evalResult.errorCode, evalResult.message);
  }

  return {
    appliedVouchers: evalResult.appliedVouchers,
    platformVoucherPrep: evalResult.platformVoucher,
    storeVoucherPrep: evalResult.storeVoucher,
    platformDiscountAmount: evalResult.platformDiscountAmount,
    storeDiscountAmount: evalResult.storeDiscountAmount,
    totalDiscountAmount: evalResult.totalDiscountAmount,
    discountAmount: evalResult.totalDiscountAmount,
    foodSubtotal: evalResult.foodSubtotal,
    shippingFee: evalResult.shippingFee,
    serviceFee: evalResult.serviceFee,
    storeNetRevenue: evalResult.storeNetRevenue,
    finalTotal: evalResult.finalTotal
  };
};

// Giữ tương thích ngược cho tests/promotion.test.js cũ
export const validateAndPrepareVoucherForOrder = async (params, tx) => {
  const prep = await validateAndPrepareVouchersForOrder(params, tx);
  const first = prep.appliedVouchers[0] || null;
  return {
    ...prep,
    voucher: first?.voucher || null,
    promotion: first?.promotion || null,
    discountAmount: prep.totalDiscountAmount
  };
};

const commitSingleVoucherUsage = async (
  { customerId, voucher, promotion, orderId, shopId, orderSubtotal, discountAmount },
  tx
) => {
  const vInc = await promotionRepository.incrementVoucherUsedCountIfAvailable(voucher, tx);
  if (vInc === 0) {
    throw new AppError(409, "VOUCHER_OUT_OF_STOCK", "Mã giảm giá vừa hết lượt sử dụng");
  }

  const pInc = await promotionRepository.incrementPromotionUsedCountIfAvailable(promotion, tx);
  if (pInc === 0) {
    throw new AppError(409, "VOUCHER_OUT_OF_STOCK", "Chương trình ưu đãi vừa hết lượt sử dụng");
  }

  await promotionRepository.updateUserVoucherStatus(
    customerId,
    voucher.id,
    { status: USER_VOUCHER_STATUS.USED, usedAt: new Date() },
    tx
  );

  const fundingSource = resolvePromotionFundingSource(promotion);
  const usage = await promotionRepository.createVoucherUsage(
    {
      customerId: Number(customerId),
      voucherId: voucher.id,
      orderId: Number(orderId),
      shopId: shopId ? Number(shopId) : promotion.shopId ?? null,
      fundingSource,
      voucherCode: voucher.code,
      promotionId: promotion.id,
      promotionName: promotion.name,
      discountType: promotion.discountMode,
      discountValue: Number(promotion.discountValue || 0),
      orderSubtotal: Number(orderSubtotal || 0),
      discountAmount: Number(discountAmount || 0),
      status: USAGE_STATUS.APPLIED
    },
    tx
  );

  // Chống race condition vượt giới hạn mỗi khách khi 2 request cùng gửi song song
  const perUserLimit =
    voucher.perUserLimit !== null && voucher.perUserLimit !== undefined
      ? Number(voucher.perUserLimit)
      : 1;
  const currentApplied = await promotionRepository.countAppliedVoucherUsageByCustomer(
    customerId,
    voucher.id,
    tx
  );
  if (currentApplied > perUserLimit) {
    throw new AppError(
      409,
      "VOUCHER_USER_LIMIT_REACHED",
      "Bạn đã sử dụng hết lượt áp dụng cho mã giảm giá này"
    );
  }

  return usage;
};

export const commitVouchersUsageForOrder = async (
  {
    customerId,
    orderId,
    shopId,
    foodSubtotal = 0,
    shippingFee = 0,
    serviceFee = 0,
    platformDiscountAmount = 0,
    storeDiscountAmount = 0,
    totalDiscountAmount = 0,
    totalAmount = 0,
    storeNetRevenue = 0,
    appliedVouchers = []
  },
  tx
) => {
  if (!orderId) return [];

  const usages = [];
  for (const item of appliedVouchers || []) {
    if (!item?.voucher || !item?.promotion) continue;
    const created = await commitSingleVoucherUsage(
      {
        customerId,
        voucher: item.voucher,
        promotion: item.promotion,
        orderId,
        shopId,
        orderSubtotal: foodSubtotal,
        discountAmount: item.discountAmount
      },
      tx
    );
    usages.push(created);
  }

  if (shopId && (usages.length > 0 || Number(totalDiscountAmount) > 0)) {
    await promotionRepository.createOrderCostAllocation(
      {
        orderId: Number(orderId),
        shopId: Number(shopId),
        foodSubtotal: Number(foodSubtotal || 0),
        storeDiscountAmount: Number(storeDiscountAmount || 0),
        platformDiscountAmount: Number(platformDiscountAmount || 0),
        totalDiscountAmount: Number(totalDiscountAmount || 0),
        shippingFee: Number(shippingFee || 0),
        serviceFee: Number(serviceFee || 0),
        customerPayableAmount: Number(totalAmount || 0),
        storeNetRevenue: Number(storeNetRevenue || 0),
        status: ALLOCATION_STATUS.ACTIVE
      },
      tx
    );
  }

  return usages;
};

// Giữ tương thích ngược cho tests/promotion.test.js cũ
export const commitVoucherUsageForOrder = async (
  { customerId, voucher, promotion, orderId, discountAmount, shopId = null, orderSubtotal = 0 },
  tx
) => {
  if (!voucher || !promotion || !orderId) return null;
  return commitSingleVoucherUsage(
    {
      customerId,
      voucher,
      promotion,
      orderId,
      shopId,
      orderSubtotal,
      discountAmount
    },
    tx
  );
};

export const releaseVouchersForOrder = async (orderId, tx) => {
  if (!tx?.voucherUsage || !orderId) return null;

  const usages = await promotionRepository.findVoucherUsagesByOrderId(orderId, tx);
  const applied = usages.filter((u) => u.status === USAGE_STATUS.APPLIED);
  if (applied.length === 0) return null;

  const releasedItems = [];
  for (const usage of applied) {
    const released = await promotionRepository.releaseVoucherUsage(usage.id, tx);
    if (released === 0) continue;

    await promotionRepository.decrementVoucherUsedCount(usage.voucherId, tx);
    const promoId = usage.promotionId || usage.voucher?.promotionId;
    if (promoId) {
      await promotionRepository.decrementPromotionUsedCount(promoId, tx);
    }

    await promotionRepository.updateUserVoucherStatus(
      usage.customerId,
      usage.voucherId,
      { status: USER_VOUCHER_STATUS.SAVED, usedAt: null },
      tx
    );

    releasedItems.push({
      released: true,
      voucherId: usage.voucherId,
      fundingSource: usage.fundingSource || resolvePromotionFundingSource(usage.voucher?.promotion),
      discountAmount: Number(usage.discountAmount || 0)
    });
  }

  await promotionRepository.reverseOrderCostAllocations(orderId, tx);

  if (releasedItems.length === 0) return null;
  return {
    released: true,
    count: releasedItems.length,
    voucherId: releasedItems[0].voucherId,
    discountAmount: releasedItems.reduce((s, x) => s + x.discountAmount, 0),
    items: releasedItems
  };
};

export const releaseVoucherForOrder = releaseVouchersForOrder;

export const getOrderVoucherDetails = async (orderId, db) => {
  try {
    const usages = await promotionRepository.findVoucherUsagesByOrderId(orderId, db);
    if (!usages || usages.length === 0) {
      return {
        platformVoucher: null,
        storeVoucher: null,
        vouchers: [],
        legacySummary: null
      };
    }

    const mapped = usages.map((u) => {
      const fundingSource =
        u.fundingSource || resolvePromotionFundingSource(u.voucher?.promotion);
      return {
        voucherId: u.voucherId,
        voucherCode: u.voucherCode || u.voucher?.code || null,
        promotionId: u.promotionId || u.voucher?.promotionId || null,
        promotionName: u.promotionName || u.voucher?.promotion?.name || null,
        discountType: u.discountType || u.voucher?.promotion?.discountMode || null,
        discountValue: u.discountValue !== null && u.discountValue !== undefined ? Number(u.discountValue) : null,
        fundingSource,
        sponsorLabel:
          fundingSource === FUNDING_SOURCES.STORE
            ? u.shop?.name
              ? `Cửa hàng ${u.shop.name} tài trợ`
              : "Cửa hàng tài trợ"
            : "Sàn FoodOrder VN tài trợ",
        shopId: u.shopId ?? u.voucher?.promotion?.shopId ?? null,
        discountAmount: Number(u.discountAmount || 0),
        status: u.status,
        usedAt: u.usedAt ? new Date(u.usedAt).toISOString() : null,
        releasedAt: u.releasedAt ? new Date(u.releasedAt).toISOString() : null
      };
    });

    const platformVoucher =
      mapped.find((v) => v.fundingSource === FUNDING_SOURCES.PLATFORM) || null;
    const storeVoucher =
      mapped.find((v) => v.fundingSource === FUNDING_SOURCES.STORE) || null;

    return {
      platformVoucher,
      storeVoucher,
      vouchers: mapped,
      legacySummary: mapped[0]
        ? {
            voucherCode: mapped[0].voucherCode,
            promotionName: mapped[0].promotionName,
            fundingSource: mapped[0].fundingSource,
            discountAmount: mapped.reduce((s, x) => s + Number(x.discountAmount || 0), 0),
            status: mapped[0].status
          }
        : null
    };
  } catch {
    return {
      platformVoucher: null,
      storeVoucher: null,
      vouchers: [],
      legacySummary: null
    };
  }
};

export const getOrderVoucherSummary = async (orderId, db) => {
  const details = await getOrderVoucherDetails(orderId, db);
  return details.legacySummary;
};

// ---------------------------------------------------------------------
// Helpers dùng chung cho Admin & Seller management + đối soát
// ---------------------------------------------------------------------

const parseStatsRange = (query = {}) => {
  const fromStr = query.startDate || query.from;
  const toStr = query.endDate || query.to;
  const from = fromStr ? new Date(`${fromStr}T00:00:00.000Z`) : undefined;
  const to = toStr ? new Date(new Date(`${toStr}T00:00:00.000Z`).getTime() + DAY_MS) : undefined;
  if (from && to && from >= to) {
    throw new AppError(400, "VALIDATION_ERROR", "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
  }
  return { from, to, groupBy: query.groupBy === "month" ? "month" : "day" };
};

const formatPeriodKey = (dateValue, groupBy = "day") => {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "—";
  const iso = d.toISOString();
  return groupBy === "month" ? iso.slice(0, 7) : iso.slice(0, 10);
};

const enrichPromotionsWithCosts = async (rows = [], { fundingSource, shopId } = {}) => {
  const metaMaps = await buildScopeMetadataMaps(rows);
  const usages = await promotionRepository.findVoucherUsagesByFilter({
    fundingSource,
    shopId
  });

  const costByPromoId = new Map();
  const appliedCountByPromoId = new Map();
  for (const u of usages || []) {
    if (u.status !== USAGE_STATUS.APPLIED) continue;
    const pId = u.promotionId || u.voucher?.promotionId;
    if (!pId) continue;
    costByPromoId.set(pId, (costByPromoId.get(pId) || 0) + Number(u.discountAmount || 0));
    appliedCountByPromoId.set(pId, (appliedCountByPromoId.get(pId) || 0) + 1);
  }

  const now = new Date();
  return rows.map((promo) => {
    const scopeInfo = formatPromotionSummaryFields(promo, metaMaps);
    const sponsoredCost = costByPromoId.get(promo.id) || 0;
    const lifecycleStatus = computePromotionLifecycleStatus(promo, now);
    return {
      id: promo.id,
      name: promo.name,
      description: promo.description || "",
      promotionType: promo.promotionType,
      discountMode: promo.discountMode,
      discountValue: Number(promo.discountValue),
      maxDiscount: toNumberOrNull(promo.maxDiscount),
      minOrderValue: Number(promo.minOrderValue || 0),
      startDate: promo.startDate?.toISOString() || null,
      endDate: promo.endDate?.toISOString() || null,
      usageLimit: promo.usageLimit,
      usedCount: Number(promo.usedCount || 0),
      appliedUsagesCount: appliedCountByPromoId.get(promo.id) || 0,
      sponsoredCost,
      status: promo.status,
      lifecycleStatus,
      shopId: promo.shopId ?? null,
      dishId: promo.dishId ?? null,
      shop: promo.shop || null,
      dish: promo.dish ? { ...promo.dish, price: Number(promo.dish.price) } : null,
      ...scopeInfo,
      terms: promo.terms || "",
      createdAt: promo.createdAt?.toISOString() || null,
      updatedAt: promo.updatedAt?.toISOString() || null,
      vouchers: (promo.vouchers || []).map((v) => ({
        id: v.id,
        code: v.code,
        usageLimit: v.usageLimit,
        usedCount: Number(v.usedCount || 0),
        perUserLimit: Number(v.perUserLimit || 1),
        status: v.status
      }))
    };
  });
};

const formatUsageHistoryRow = (u, { hidePlatformDetails = false } = {}) => {
  const ord = u.order;
  const foodSubtotal = Number(ord?.foodSubtotal || u.orderSubtotal || 0);
  const storeDiscount = Number(ord?.storeDiscountAmount || 0);
  const platformDiscount = hidePlatformDetails ? 0 : Number(ord?.platformDiscountAmount || 0);
  const storeNetRevenue = Number(
    ord?.storeNetRevenue ?? Math.max(0, foodSubtotal - storeDiscount - Number(ord?.serviceFee || 0))
  );
  return {
    id: u.id,
    orderId: u.orderId,
    voucherId: u.voucherId,
    voucherCode: u.voucherCode || u.voucher?.code || null,
    promotionId: u.promotionId || u.voucher?.promotionId || null,
    promotionName: u.promotionName || u.voucher?.promotion?.name || null,
    fundingSource: u.fundingSource || FUNDING_SOURCES.PLATFORM,
    discountAmount: Number(u.discountAmount || 0),
    status: u.status,
    usedAt: u.usedAt ? new Date(u.usedAt).toISOString() : null,
    releasedAt: u.releasedAt ? new Date(u.releasedAt).toISOString() : null,
    customer: u.customer ? { id: u.customer.id, fullName: u.customer.fullName } : null,
    shop: u.shop || ord?.shop || null,
    orderStatus: ord?.status || null,
    foodSubtotal,
    storeDiscountAmount: storeDiscount,
    ...(hidePlatformDetails ? {} : { platformDiscountAmount: platformDiscount }),
    storeNetRevenue,
    orderTotalAmount: Number(ord?.totalAmount || 0)
  };
};

// ---------------------------------------------------------------------
// Quản trị viên (ADMIN) – Quản lý Voucher Sàn & Đối soát chi phí sàn
// ---------------------------------------------------------------------

export const adminListPromotions = async (query = {}) => {
  await ensurePromotionTables();
  const fundingFilter =
    query.fundingSource && query.fundingSource !== "ALL"
      ? query.fundingSource
      : FUNDING_SOURCES.PLATFORM;

  const [rows, stats] = await Promise.all([
    promotionRepository.findAllPromotions({
      keyword: query.keyword,
      shopId: query.shopId,
      fundingSource: query.fundingSource === "ALL" ? undefined : fundingFilter,
      status: query.status
    }),
    promotionRepository.getUsageStatsSummary({
      fundingSource: query.fundingSource === "ALL" ? undefined : fundingFilter
    })
  ]);

  const items = await enrichPromotionsWithCosts(rows, {
    fundingSource: query.fundingSource === "ALL" ? undefined : fundingFilter
  });

  return { items, stats };
};

export const adminGetPromotionById = async (id) => getPromotionById(id);

export const adminGetStats = async (query = {}) => {
  await ensurePromotionTables();
  const { from, to, groupBy } = parseStatsRange(query);

  const [allPlatformPromos, usages] = await Promise.all([
    promotionRepository.findAllPromotions({ fundingSource: FUNDING_SOURCES.PLATFORM }),
    promotionRepository.findVoucherUsagesByFilter({
      fundingSource: FUNDING_SOURCES.PLATFORM,
      shopId: query.shopId,
      from,
      to
    })
  ]);

  const now = new Date();
  let activeCount = 0;
  let upcomingCount = 0;
  let expiredCount = 0;
  let draftCount = 0;
  let pausedCount = 0;

  for (const p of allPlatformPromos) {
    const lifecycle = computePromotionLifecycleStatus(p, now);
    if (lifecycle === PROMOTION_STATUS.ACTIVE) activeCount += 1;
    else if (lifecycle === PROMOTION_STATUS.SCHEDULED) upcomingCount += 1;
    else if (lifecycle === PROMOTION_STATUS.EXPIRED) expiredCount += 1;
    else if (lifecycle === PROMOTION_STATUS.DRAFT) draftCount += 1;
    else if (lifecycle === PROMOTION_STATUS.PAUSED) pausedCount += 1;
  }

  const applied = usages.filter((u) => u.status === USAGE_STATUS.APPLIED);
  const released = usages.filter((u) => u.status === USAGE_STATUS.RELEASED);
  const totalPlatformSubsidy = applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0);
  const releasedPlatformSubsidy = released.reduce((s, u) => s + Number(u.discountAmount || 0), 0);

  // Theo chương trình (snapshot từ lịch sử sử dụng)
  const byProgramMap = new Map();
  // Theo cửa hàng
  const byShopMap = new Map();
  // Theo thời gian
  const byTimeMap = new Map();

  for (const u of applied) {
    const promoId = u.promotionId || u.voucher?.promotionId || 0;
    const promoName = u.promotionName || u.voucher?.promotion?.name || "Chương trình sàn";
    const code = u.voucherCode || u.voucher?.code || "—";
    const disc = Number(u.discountAmount || 0);

    const pCur = byProgramMap.get(promoId) || {
      promotionId: promoId,
      voucherCode: code,
      promotionName: promoName,
      usageCount: 0,
      totalSubsidy: 0
    };
    pCur.usageCount += 1;
    pCur.totalSubsidy += disc;
    byProgramMap.set(promoId, pCur);

    const sId = u.shopId || u.order?.shopId || 0;
    const sName = u.shop?.name || u.order?.shop?.name || `Cửa hàng #${sId || "—"}`;
    const sCur = byShopMap.get(sId) || {
      shopId: sId,
      shopName: sName,
      usageCount: 0,
      totalSubsidy: 0
    };
    sCur.usageCount += 1;
    sCur.totalSubsidy += disc;
    byShopMap.set(sId, sCur);

    const period = formatPeriodKey(u.usedAt, groupBy);
    const tCur = byTimeMap.get(period) || {
      period,
      usageCount: 0,
      totalSubsidy: 0
    };
    tCur.usageCount += 1;
    tCur.totalSubsidy += disc;
    byTimeMap.set(period, tCur);
  }

  return {
    totalPromotions: allPlatformPromos.length,
    totalPlatformVouchers: allPlatformPromos.length,
    activePromotions: activeCount,
    activePlatformVouchers: activeCount,
    upcomingPlatformVouchers: upcomingCount,
    expiredPlatformVouchers: expiredCount,
    draftPlatformVouchers: draftCount,
    pausedPlatformVouchers: pausedCount,
    totalUsages: usages.length,
    appliedUsages: applied.length,
    releasedUsages: released.length,
    totalDiscountAmount: totalPlatformSubsidy,
    totalPlatformSubsidy,
    releasedPlatformSubsidy,
    byProgram: [...byProgramMap.values()].sort((a, b) => b.totalSubsidy - a.totalSubsidy),
    byShop: [...byShopMap.values()].sort((a, b) => b.totalSubsidy - a.totalSubsidy),
    byTime: [...byTimeMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
    orders: usages.slice(0, 50).map((u) => formatUsageHistoryRow(u, { hidePlatformDetails: false }))
  };
};

export const adminGetStatistics = adminGetStats;

export const adminGetPromotionUsages = async (id, query = {}) => {
  await ensurePromotionTables();
  const promo = await promotionRepository.findPromotionById(id);
  if (!promo) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  const [{ rows, total }, allRows] = await Promise.all([
    promotionRepository.findVoucherUsagesByFilter({
      promotionId: id,
      page,
      limit,
      paginate: true
    }),
    promotionRepository.findVoucherUsagesByFilter({ promotionId: id })
  ]);

  const applied = allRows.filter((u) => u.status === USAGE_STATUS.APPLIED);
  const released = allRows.filter((u) => u.status === USAGE_STATUS.RELEASED);

  return {
    promotion: {
      id: promo.id,
      name: promo.name,
      fundingSource: resolvePromotionFundingSource(promo)
    },
    summary: {
      totalUsages: allRows.length,
      appliedUsages: applied.length,
      releasedUsages: released.length,
      totalSponsoredCost: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0)
    },
    items: rows.map((u) => formatUsageHistoryRow(u, { hidePlatformDetails: false })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

const resolveAdminPlatformScopeData = async (payload, existing = null) => {
  const scope =
    payload.applicableScope ||
    (payload.shopId
      ? APPLICABLE_SCOPES.SELECTED_SHOPS
      : existing?.applicableScope || APPLICABLE_SCOPES.ALL_PLATFORM);

  if (![
    APPLICABLE_SCOPES.ALL_PLATFORM,
    APPLICABLE_SCOPES.SELECTED_SHOPS,
    APPLICABLE_SCOPES.SELECTED_CATEGORIES
  ].includes(scope)) {
    throw new AppError(
      400,
      "INVALID_PLATFORM_SCOPE",
      "Phạm vi voucher sàn chỉ gồm: Toàn sàn, Cửa hàng được chọn hoặc Danh mục món ăn"
    );
  }

  let shopIds = payload.applicableShopIds ?? (payload.shopId ? [Number(payload.shopId)] : undefined);
  let categoryIds = payload.applicableCategoryIds;

  if (scope === APPLICABLE_SCOPES.ALL_PLATFORM) {
    shopIds = [];
    categoryIds = [];
  } else if (scope === APPLICABLE_SCOPES.SELECTED_SHOPS) {
    const targetShopIds = shopIds ?? getEffectiveApplicableShopIds(existing);
    if (!targetShopIds || targetShopIds.length === 0) {
      throw new AppError(400, "VALIDATION_ERROR", "Vui lòng chọn ít nhất một cửa hàng áp dụng");
    }
    const foundShops = await promotionRepository.findShopsByIds(targetShopIds);
    if (foundShops.length !== targetShopIds.length) {
      throw new AppError(404, "SHOP_NOT_FOUND", "Có cửa hàng được chọn không tồn tại");
    }
    shopIds = targetShopIds;
    categoryIds = [];
  } else if (scope === APPLICABLE_SCOPES.SELECTED_CATEGORIES) {
    const targetCats = categoryIds ?? getEffectiveApplicableCategoryIds(existing);
    if (!targetCats || targetCats.length === 0) {
      throw new AppError(400, "VALIDATION_ERROR", "Vui lòng chọn ít nhất một danh mục món ăn");
    }
    const foundCats = await promotionRepository.findCategoriesByIds(targetCats);
    if (foundCats.length !== targetCats.length) {
      throw new AppError(404, "CATEGORY_NOT_FOUND", "Có danh mục món ăn được chọn không tồn tại");
    }
    categoryIds = targetCats;
    shopIds = [];
  }

  return {
    applicableScope: scope,
    applicableShopIds: serializeIdList(shopIds),
    applicableCategoryIds: serializeIdList(categoryIds),
    applicableDishIds: null,
    shopId: scope === APPLICABLE_SCOPES.SELECTED_SHOPS && shopIds?.length === 1 ? shopIds[0] : null
  };
};

export const adminCreatePromotion = async (payload, adminAccountId = null) => {
  await ensurePromotionTables();
  const existingCode = await promotionRepository.findVoucherByCode(payload.code);
  if (existingCode) {
    throw new AppError(409, "VOUCHER_CODE_EXISTS", `Mã voucher "${payload.code}" đã tồn tại`);
  }

  const scopeFields = await resolveAdminPlatformScopeData(payload);
  const {
    code,
    perUserLimit,
    fundingSource: _ignoredFunding,
    applicableShopIds: _s,
    applicableCategoryIds: _c,
    applicableDishIds: _d,
    ...promoFields
  } = payload;

  const created = await promotionRepository.createPromotion(
    {
      ...promoFields,
      promotionType: promoFields.promotionType || defaultPromotionTypeFromMode(promoFields.discountMode),
      ...scopeFields,
      fundingSource: FUNDING_SOURCES.PLATFORM,
      creatorRole: CREATOR_ROLES.ADMIN,
      createdBy: adminAccountId ? Number(adminAccountId) : null,
      usedCount: 0
    },
    {
      code,
      usageLimit: promoFields.usageLimit ?? null,
      usedCount: 0,
      perUserLimit: Number(perUserLimit || 1),
      status: promoFields.status || PROMOTION_STATUS.ACTIVE
    }
  );

  return getPromotionById(created.id);
};

export const adminUpdatePromotion = async (id, payload) => {
  await ensurePromotionTables();
  const existing = await promotionRepository.findPromotionById(id);
  if (!existing) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  if (resolvePromotionFundingSource(existing) !== FUNDING_SOURCES.PLATFORM) {
    throw new AppError(
      403,
      "FORBIDDEN_VOUCHER_ACCESS",
      "Admin chỉ chỉnh sửa cấu hình voucher sàn; voucher cửa hàng do Seller tự quản lý"
    );
  }

  const startDate = payload.startDate || existing.startDate;
  const endDate = payload.endDate || existing.endDate;
  if (new Date(endDate) <= new Date(startDate)) {
    throw new AppError(400, "VALIDATION_ERROR", "Ngày kết thúc phải sau ngày bắt đầu");
  }

  const shouldUpdateScope =
    payload.applicableScope !== undefined ||
    payload.applicableShopIds !== undefined ||
    payload.applicableCategoryIds !== undefined ||
    payload.shopId !== undefined;
  const scopeFields = shouldUpdateScope ? await resolveAdminPlatformScopeData(payload, existing) : {};

  const {
    perUserLimit,
    fundingSource: _ignoredFunding,
    applicableShopIds: _s,
    applicableCategoryIds: _c,
    applicableDishIds: _d,
    ...promoFields
  } = payload;

  const updated = await promotionRepository.updatePromotion(id, {
    ...promoFields,
    ...scopeFields,
    fundingSource: FUNDING_SOURCES.PLATFORM
  });

  const voucherPatch = {
    ...(payload.status ? { status: payload.status } : {}),
    ...(perUserLimit ? { perUserLimit: Number(perUserLimit) } : {}),
    ...(payload.usageLimit !== undefined ? { usageLimit: payload.usageLimit } : {})
  };
  if (Object.keys(voucherPatch).length > 0) {
    await promotionRepository.updateVouchersByPromotionId(id, voucherPatch);
  }

  return getPromotionById(updated.id);
};

export const adminUpdatePromotionStatus = async (id, status) => {
  await ensurePromotionTables();
  const existing = await promotionRepository.findPromotionById(id);
  if (!existing) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  if (resolvePromotionFundingSource(existing) !== FUNDING_SOURCES.PLATFORM) {
    throw new AppError(403, "FORBIDDEN_VOUCHER_ACCESS", "Không thể đổi trạng thái voucher cửa hàng tại đây");
  }
  await promotionRepository.updatePromotion(id, { status });
  await promotionRepository.updateVouchersByPromotionId(id, { status });
  return getPromotionById(id);
};

export const adminDeletePromotion = async (id) => {
  await ensurePromotionTables();
  const existing = await promotionRepository.findPromotionById(id);
  if (!existing) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  if (resolvePromotionFundingSource(existing) !== FUNDING_SOURCES.PLATFORM) {
    throw new AppError(403, "FORBIDDEN_VOUCHER_ACCESS", "Không được xóa voucher của cửa hàng");
  }

  const usages = await promotionRepository.countPromotionUsages(id);
  if (usages > 0) {
    const paused = await promotionRepository.updatePromotion(id, {
      status: PROMOTION_STATUS.PAUSED
    });
    await promotionRepository.updateVouchersByPromotionId(id, { status: PROMOTION_STATUS.PAUSED });
    return { action: "PAUSED", promotion: paused };
  }

  await promotionRepository.deletePromotion(id);
  return { action: "DELETED", id: Number(id) };
};

export const adminCreateVoucher = async (promotionId, payload) => {
  await ensurePromotionTables();
  const promo = await promotionRepository.findPromotionById(promotionId);
  if (!promo) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy chương trình khuyến mãi");
  }
  const existingCode = await promotionRepository.findVoucherByCode(payload.code);
  if (existingCode) {
    throw new AppError(409, "VOUCHER_CODE_EXISTS", `Mã voucher "${payload.code}" đã tồn tại`);
  }

  const created = await promotionRepository.createVoucherForPromotion(promotionId, {
    code: payload.code,
    usageLimit: payload.usageLimit ?? promo.usageLimit ?? null,
    perUserLimit: Number(payload.perUserLimit || 1),
    status: payload.status || PROMOTION_STATUS.ACTIVE
  });

  return formatVoucherItem({ promotion: created.promotion, voucher: created });
};

// ---------------------------------------------------------------------
// Người bán (SELLER) – Quản lý Voucher Cửa Hàng & Đối soát chi phí quán
// ---------------------------------------------------------------------

const assertSellerOwnsPromotion = async (sellerId, promotionId) => {
  const shop = await getSellerShop(sellerId);
  const existing = await promotionRepository.findPromotionById(promotionId);
  if (!existing) {
    throw new AppError(404, "PROMOTION_NOT_FOUND", "Không tìm thấy voucher cửa hàng");
  }
  const fundingSource = resolvePromotionFundingSource(existing);
  if (fundingSource !== FUNDING_SOURCES.STORE || Number(existing.shopId) !== Number(shop.id)) {
    throw new AppError(
      403,
      "FORBIDDEN_VOUCHER_ACCESS",
      "Bạn không có quyền truy cập hoặc chỉnh sửa voucher này"
    );
  }
  return { shop, existing };
};

const validateSellerPayloadSecurity = async (shop, payload, existing = null) => {
  if (payload.fundingSource === FUNDING_SOURCES.PLATFORM) {
    throw new AppError(
      403,
      "SELLER_CANNOT_CREATE_PLATFORM_VOUCHER",
      "Người bán không được phép tạo hoặc chỉnh sửa voucher sàn"
    );
  }
  if (
    payload.applicableScope &&
    [
      APPLICABLE_SCOPES.ALL_PLATFORM,
      APPLICABLE_SCOPES.SELECTED_SHOPS,
      APPLICABLE_SCOPES.SELECTED_CATEGORIES
    ].includes(payload.applicableScope)
  ) {
    throw new AppError(
      403,
      "SELLER_CANNOT_CREATE_PLATFORM_VOUCHER",
      "Người bán không được phép chọn phạm vi toàn sàn hoặc nhiều cửa hàng"
    );
  }
  if (payload.shopId !== undefined && payload.shopId !== null && Number(payload.shopId) !== Number(shop.id)) {
    throw new AppError(
      403,
      "FORBIDDEN_SHOP_ACCESS",
      "Bạn chỉ được tạo và quản lý voucher cho cửa hàng của chính mình"
    );
  }

  const scope =
    payload.applicableScope ||
    (payload.dishId || (payload.applicableDishIds && payload.applicableDishIds.length > 0)
      ? APPLICABLE_SCOPES.SELECTED_DISHES
      : existing?.applicableScope || APPLICABLE_SCOPES.SHOP_ALL);

  let dishIds =
    payload.applicableDishIds ??
    (payload.dishId ? [Number(payload.dishId)] : undefined);

  if (scope === APPLICABLE_SCOPES.SHOP_ALL) {
    dishIds = [];
  } else if (scope === APPLICABLE_SCOPES.SELECTED_DISHES) {
    const targetDishes = dishIds ?? getEffectiveApplicableDishIds(existing);
    if (!targetDishes || targetDishes.length === 0) {
      throw new AppError(400, "VALIDATION_ERROR", "Vui lòng chọn ít nhất một món ăn áp dụng");
    }
    const foundDishes = await promotionRepository.findDishesByIds(targetDishes);
    if (foundDishes.length !== targetDishes.length) {
      throw new AppError(404, "DISH_NOT_FOUND", "Có món ăn được chọn không tồn tại");
    }
    const foreignDish = foundDishes.find((d) => Number(d.shopId) !== Number(shop.id));
    if (foreignDish) {
      throw new AppError(
        403,
        "FORBIDDEN_DISH_ACCESS",
        "Bạn chỉ được chọn món ăn thuộc cửa hàng của mình"
      );
    }
    dishIds = targetDishes;
  }

  return {
    applicableScope: scope,
    applicableShopIds: null,
    applicableCategoryIds: null,
    applicableDishIds: serializeIdList(dishIds),
    dishId: scope === APPLICABLE_SCOPES.SELECTED_DISHES && dishIds?.length === 1 ? dishIds[0] : null
  };
};

export const sellerListPromotions = async (sellerId, query = {}) => {
  await ensurePromotionTables();
  const shop = await getSellerShop(sellerId);
  const [rows, stats] = await Promise.all([
    promotionRepository.findAllPromotions({
      keyword: query.keyword,
      shopId: shop.id,
      fundingSource: FUNDING_SOURCES.STORE,
      status: query.status
    }),
    promotionRepository.getUsageStatsSummary({
      fundingSource: FUNDING_SOURCES.STORE,
      shopId: shop.id
    })
  ]);

  const items = await enrichPromotionsWithCosts(rows, {
    fundingSource: FUNDING_SOURCES.STORE,
    shopId: shop.id
  });

  return { shop: { id: shop.id, name: shop.name }, items, stats };
};

export const sellerGetPromotionById = async (sellerId, id) => {
  await ensurePromotionTables();
  await assertSellerOwnsPromotion(sellerId, id);
  return getPromotionById(id);
};

export const sellerCreatePromotion = async (sellerId, sellerAccountId, payload) => {
  await ensurePromotionTables();
  const shop = await getSellerShop(sellerId);
  const scopeFields = await validateSellerPayloadSecurity(shop, payload);

  const existingCode = await promotionRepository.findVoucherByCode(payload.code);
  if (existingCode) {
    throw new AppError(409, "VOUCHER_CODE_EXISTS", `Mã voucher "${payload.code}" đã tồn tại`);
  }

  if (payload.discountMode === DISCOUNT_MODES.SHIPPING) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Voucher cửa hàng hỗ trợ giảm theo số tiền cố định hoặc phần trăm"
    );
  }

  const {
    code,
    perUserLimit,
    fundingSource: _ignoredFunding,
    applicableShopIds: _s,
    applicableCategoryIds: _c,
    applicableDishIds: _d,
    ...promoFields
  } = payload;

  const created = await promotionRepository.createPromotion(
    {
      ...promoFields,
      promotionType: promoFields.promotionType || defaultPromotionTypeFromMode(promoFields.discountMode),
      ...scopeFields,
      shopId: shop.id,
      fundingSource: FUNDING_SOURCES.STORE,
      creatorRole: CREATOR_ROLES.SELLER,
      createdBy: sellerAccountId ? Number(sellerAccountId) : null,
      usedCount: 0
    },
    {
      code,
      usageLimit: promoFields.usageLimit ?? null,
      usedCount: 0,
      perUserLimit: Number(perUserLimit || 1),
      status: promoFields.status || PROMOTION_STATUS.ACTIVE
    }
  );

  return getPromotionById(created.id);
};

export const sellerUpdatePromotion = async (sellerId, id, payload) => {
  await ensurePromotionTables();
  const { shop, existing } = await assertSellerOwnsPromotion(sellerId, id);
  const scopeFields = await validateSellerPayloadSecurity(shop, payload, existing);

  const startDate = payload.startDate || existing.startDate;
  const endDate = payload.endDate || existing.endDate;
  if (new Date(endDate) <= new Date(startDate)) {
    throw new AppError(400, "VALIDATION_ERROR", "Ngày kết thúc phải sau ngày bắt đầu");
  }

  const {
    perUserLimit,
    fundingSource: _ignoredFunding,
    applicableShopIds: _s,
    applicableCategoryIds: _c,
    applicableDishIds: _d,
    ...promoFields
  } = payload;

  const updated = await promotionRepository.updatePromotion(id, {
    ...promoFields,
    ...scopeFields,
    shopId: shop.id,
    fundingSource: FUNDING_SOURCES.STORE
  });

  const voucherPatch = {
    ...(payload.status ? { status: payload.status } : {}),
    ...(perUserLimit ? { perUserLimit: Number(perUserLimit) } : {}),
    ...(payload.usageLimit !== undefined ? { usageLimit: payload.usageLimit } : {})
  };
  if (Object.keys(voucherPatch).length > 0) {
    await promotionRepository.updateVouchersByPromotionId(id, voucherPatch);
  }

  return getPromotionById(updated.id);
};

export const sellerUpdatePromotionStatus = async (sellerId, id, status) => {
  await ensurePromotionTables();
  await assertSellerOwnsPromotion(sellerId, id);
  await promotionRepository.updatePromotion(id, { status });
  await promotionRepository.updateVouchersByPromotionId(id, { status });
  return getPromotionById(id);
};

export const sellerDeletePromotion = async (sellerId, id) => {
  await ensurePromotionTables();
  await assertSellerOwnsPromotion(sellerId, id);

  const usages = await promotionRepository.countPromotionUsages(id);
  if (usages > 0) {
    const paused = await promotionRepository.updatePromotion(id, {
      status: PROMOTION_STATUS.PAUSED
    });
    await promotionRepository.updateVouchersByPromotionId(id, { status: PROMOTION_STATUS.PAUSED });
    return { action: "PAUSED", promotion: paused };
  }

  await promotionRepository.deletePromotion(id);
  return { action: "DELETED", id: Number(id) };
};

export const sellerGetPromotionUsages = async (sellerId, id, query = {}) => {
  await ensurePromotionTables();
  const { shop, existing } = await assertSellerOwnsPromotion(sellerId, id);
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);

  const [{ rows, total }, allRows] = await Promise.all([
    promotionRepository.findVoucherUsagesByFilter({
      promotionId: id,
      fundingSource: FUNDING_SOURCES.STORE,
      shopId: shop.id,
      page,
      limit,
      paginate: true
    }),
    promotionRepository.findVoucherUsagesByFilter({
      promotionId: id,
      fundingSource: FUNDING_SOURCES.STORE,
      shopId: shop.id
    })
  ]);

  const applied = allRows.filter((u) => u.status === USAGE_STATUS.APPLIED);
  const released = allRows.filter((u) => u.status === USAGE_STATUS.RELEASED);

  return {
    promotion: {
      id: existing.id,
      name: existing.name,
      fundingSource: FUNDING_SOURCES.STORE
    },
    summary: {
      totalUsages: allRows.length,
      appliedUsages: applied.length,
      releasedUsages: released.length,
      totalStoreSponsoredCost: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0)
    },
    items: rows.map((u) => formatUsageHistoryRow(u, { hidePlatformDetails: true })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const sellerGetStatistics = async (sellerId, query = {}) => {
  await ensurePromotionTables();
  const shop = await getSellerShop(sellerId);
  const { from, to, groupBy } = parseStatsRange(query);

  // Chỉ lấy voucher STORE và lịch sử STORE thuộc chính shop.id của Seller
  const [storePromos, usages] = await Promise.all([
    promotionRepository.findAllPromotions({
      fundingSource: FUNDING_SOURCES.STORE,
      shopId: shop.id
    }),
    promotionRepository.findVoucherUsagesByFilter({
      fundingSource: FUNDING_SOURCES.STORE,
      shopId: shop.id,
      from,
      to
    })
  ]);

  const now = new Date();
  let activeCount = 0;
  let expiredCount = 0;
  let upcomingCount = 0;
  let pausedCount = 0;
  let draftCount = 0;

  for (const p of storePromos) {
    const lifecycle = computePromotionLifecycleStatus(p, now);
    if (lifecycle === PROMOTION_STATUS.ACTIVE) activeCount += 1;
    else if (lifecycle === PROMOTION_STATUS.EXPIRED) expiredCount += 1;
    else if (lifecycle === PROMOTION_STATUS.SCHEDULED) upcomingCount += 1;
    else if (lifecycle === PROMOTION_STATUS.PAUSED) pausedCount += 1;
    else if (lifecycle === PROMOTION_STATUS.DRAFT) draftCount += 1;
  }

  const applied = usages.filter((u) => u.status === USAGE_STATUS.APPLIED);
  const released = usages.filter((u) => u.status === USAGE_STATUS.RELEASED);
  const totalStoreSponsoredCost = applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0);

  const byVoucherMap = new Map();
  const byTimeMap = new Map();

  for (const u of applied) {
    const promoId = u.promotionId || u.voucher?.promotionId || 0;
    const code = u.voucherCode || u.voucher?.code || "—";
    const name = u.promotionName || u.voucher?.promotion?.name || "Voucher cửa hàng";
    const disc = Number(u.discountAmount || 0);

    const vCur = byVoucherMap.get(promoId) || {
      promotionId: promoId,
      voucherCode: code,
      promotionName: name,
      usageCount: 0,
      totalCost: 0
    };
    vCur.usageCount += 1;
    vCur.totalCost += disc;
    byVoucherMap.set(promoId, vCur);

    const period = formatPeriodKey(u.usedAt, groupBy);
    const tCur = byTimeMap.get(period) || {
      period,
      usageCount: 0,
      totalCost: 0
    };
    tCur.usageCount += 1;
    tCur.totalCost += disc;
    byTimeMap.set(period, tCur);
  }

  return {
    shop: { id: shop.id, name: shop.name },
    totalStoreVouchers: storePromos.length,
    activeStoreVouchers: activeCount,
    expiredStoreVouchers: expiredCount,
    upcomingStoreVouchers: upcomingCount,
    pausedStoreVouchers: pausedCount,
    draftStoreVouchers: draftCount,
    totalUsages: usages.length,
    appliedUsages: applied.length,
    releasedUsages: released.length,
    totalStoreSponsoredCost,
    byVoucher: [...byVoucherMap.values()].sort((a, b) => b.totalCost - a.totalCost),
    byTime: [...byTimeMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
    orders: usages.slice(0, 50).map((u) => formatUsageHistoryRow(u, { hidePlatformDetails: true }))
  };
};
