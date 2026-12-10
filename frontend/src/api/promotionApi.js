import axiosClient, { USE_MOCK } from './axiosClient.js';
import { menuApi } from './menuApi.js';
import {
  createMockHttpError,
  getMockAdminStore,
  isNetworkFallbackError,
} from '../mocks/mockSessionStore.js';
import { matchesQuery } from '../utils/searchUtils.js';

const SELECTED_VOUCHER_KEY = 'foodorder_selected_voucher';
const SELECTED_VOUCHERS_KEY = 'foodorder_selected_vouchers';

export function setSelectedVouchers({ platformCode = '', storeCode = '' } = {}) {
  try {
    const cleanP = String(platformCode || '').trim().toUpperCase();
    const cleanS = String(storeCode || '').trim().toUpperCase();
    if (!cleanP && !cleanS) {
      sessionStorage.removeItem(SELECTED_VOUCHERS_KEY);
      sessionStorage.removeItem(SELECTED_VOUCHER_KEY);
      return;
    }
    sessionStorage.setItem(
      SELECTED_VOUCHERS_KEY,
      JSON.stringify({ platformCode: cleanP, storeCode: cleanS })
    );
    const first = cleanP || cleanS;
    if (first) sessionStorage.setItem(SELECTED_VOUCHER_KEY, first);
    else sessionStorage.removeItem(SELECTED_VOUCHER_KEY);
  } catch {
    // Bỏ qua lỗi sessionStorage
  }
}

export function getSelectedVouchers() {
  try {
    const raw = sessionStorage.getItem(SELECTED_VOUCHERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        platformCode: String(parsed?.platformCode || '').trim().toUpperCase(),
        storeCode: String(parsed?.storeCode || '').trim().toUpperCase(),
      };
    }
    const legacy = sessionStorage.getItem(SELECTED_VOUCHER_KEY) || '';
    return { platformCode: legacy.trim().toUpperCase(), storeCode: '' };
  } catch {
    return { platformCode: '', storeCode: '' };
  }
}

export function clearSelectedVouchers() {
  setSelectedVouchers({ platformCode: '', storeCode: '' });
}

export function setSelectedVoucherCode(code, fundingSource = null) {
  try {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) {
      clearSelectedVouchers();
      return;
    }
    const current = getSelectedVouchers();
    if (fundingSource === 'STORE') {
      setSelectedVouchers({ platformCode: current.platformCode, storeCode: clean });
    } else if (fundingSource === 'PLATFORM') {
      setSelectedVouchers({ platformCode: clean, storeCode: current.storeCode });
    } else {
      sessionStorage.setItem(SELECTED_VOUCHER_KEY, clean);
      setSelectedVouchers({ platformCode: clean, storeCode: current.storeCode });
    }
  } catch {
    // Bỏ qua lỗi sessionStorage
  }
}

export function getSelectedVoucherCode() {
  try {
    const dual = getSelectedVouchers();
    return dual.platformCode || dual.storeCode || sessionStorage.getItem(SELECTED_VOUCHER_KEY) || '';
  } catch {
    return '';
  }
}

export function clearSelectedVoucherCode() {
  clearSelectedVouchers();
}

const isRouteUnavailableError = (err) => {
  if (!err) return false;
  if (err.errorCode === 'NOT_FOUND') return true;
  const status = err.response?.status ?? err.status;
  return status === 404 && !err.errorCode;
};

async function withPromoFallback(realFn, mockFn) {
  if (USE_MOCK) return { ...(await mockFn()), fromMock: true };
  try {
    return await realFn();
  } catch (err) {
    if (!isNetworkFallbackError(err) && !isRouteUnavailableError(err)) throw err;
    return { ...(await mockFn()), fromMock: true };
  }
}

const daysFromNowIso = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const createInitialMockPromotions = () => [
  {
    id: 1,
    name: 'Siêu hội giảm đến 50% mọi đơn ngon',
    description: 'Giảm 50% (tối đa 40.000đ) cho mọi đơn hàng từ 60.000đ trên toàn FoodOrder VN.',
    promotionType: 'PERCENTAGE',
    discountMode: 'PERCENT',
    discountValue: 50,
    maxDiscount: 40000,
    minOrderValue: 60000,
    startDate: daysFromNowIso(-7),
    endDate: daysFromNowIso(30),
    usageLimit: 500,
    usedCount: 18,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Áp dụng cho tất cả nhà hàng đang mở cửa. Mỗi tài khoản tối đa 2 lượt.',
    vouchers: [{ id: 1, code: 'FOOD50', usageLimit: 500, usedCount: 18, perUserLimit: 2, status: 'ACTIVE' }],
  },
  {
    id: 10,
    name: 'Ưu đãi sàn FoodOrder VN - Giảm 50.000đ',
    description: 'Giảm trực tiếp 50.000đ cho đơn từ 200.000đ toàn sàn. Toàn bộ chi phí do sàn FoodOrder VN tài trợ.',
    promotionType: 'FIXED_AMOUNT',
    discountMode: 'FIXED',
    discountValue: 50000,
    maxDiscount: 50000,
    minOrderValue: 200000,
    startDate: daysFromNowIso(-1),
    endDate: daysFromNowIso(90),
    usageLimit: 1000,
    usedCount: 0,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Áp dụng toàn sàn FoodOrder VN cho đơn từ 200.000đ. Kết hợp được với 1 voucher cửa hàng.',
    vouchers: [{ id: 10, code: 'FOODORDER50', usageLimit: 1000, usedCount: 0, perUserLimit: 3, status: 'ACTIVE' }],
  },
  {
    id: 2,
    name: 'Giảm ngay 25.000đ đơn từ 90.000đ',
    description: 'Ưu đãi trừ tiền trực tiếp cho bữa trưa & tối tiết kiệm.',
    promotionType: 'FIXED_AMOUNT',
    discountMode: 'FIXED',
    discountValue: 25000,
    maxDiscount: 25000,
    minOrderValue: 90000,
    startDate: daysFromNowIso(-5),
    endDate: daysFromNowIso(20),
    usageLimit: 300,
    usedCount: 12,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Áp dụng thanh toán COD và chuyển khoản VietQR SePay.',
    vouchers: [{ id: 2, code: 'GIAM25K', usageLimit: 300, usedCount: 12, perUserLimit: 2, status: 'ACTIVE' }],
  },
  {
    id: 3,
    name: 'Miễn phí giao hàng toàn thành phố',
    description: 'Hỗ trợ 20.000đ chi phí vận chuyển cho đơn từ 50.000đ.',
    promotionType: 'FREE_SHIPPING',
    discountMode: 'SHIPPING',
    discountValue: 20000,
    maxDiscount: 20000,
    minOrderValue: 50000,
    startDate: daysFromNowIso(-3),
    endDate: daysFromNowIso(15),
    usageLimit: 1000,
    usedCount: 44,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Tối đa 3 lượt mỗi khách trong thời gian diễn ra chương trình.',
    vouchers: [{ id: 3, code: 'FREESHIP20', usageLimit: 1000, usedCount: 44, perUserLimit: 3, status: 'ACTIVE' }],
  },
  {
    id: 4,
    name: 'Chào bạn mới - Giảm 40.000đ đơn đầu tiên',
    description: 'Ưu đãi đặc biệt dành cho khách hàng lần đầu đặt món tại FoodOrder VN.',
    promotionType: 'NEW_USER',
    discountMode: 'FIXED',
    discountValue: 40000,
    maxDiscount: 40000,
    minOrderValue: 80000,
    startDate: daysFromNowIso(-10),
    endDate: daysFromNowIso(45),
    usageLimit: 400,
    usedCount: 25,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Chỉ áp dụng cho tài khoản khách hàng chưa có đơn hàng hợp lệ trước đó.',
    vouchers: [{ id: 4, code: 'NEWUSER40', usageLimit: 400, usedCount: 25, perUserLimit: 1, status: 'ACTIVE' }],
  },
  {
    id: 5,
    name: 'Ưu đãi Cơm Tấm Cô Ba - Giảm 20%',
    description: 'Giảm 20% tối đa 30.000đ khi đặt món tại Cơm Tấm Cô Ba.',
    promotionType: 'PERCENTAGE',
    discountMode: 'PERCENT',
    discountValue: 20,
    maxDiscount: 30000,
    minOrderValue: 100000,
    startDate: daysFromNowIso(-2),
    endDate: daysFromNowIso(14),
    usageLimit: 200,
    usedCount: 9,
    status: 'ACTIVE',
    fundingSource: 'STORE',
    creatorRole: 'SELLER',
    applicableScope: 'SHOP_ALL',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: 1,
    dishId: null,
    terms: 'Chỉ áp dụng tại nhà hàng Cơm Tấm Cô Ba. Do cửa hàng tài trợ.',
    vouchers: [{ id: 5, code: 'COMTAM20', usageLimit: 200, usedCount: 9, perUserLimit: 3, status: 'ACTIVE' }],
  },
  {
    id: 6,
    name: 'Combo Phở & Trà Sữa - Giảm 35.000đ',
    description: 'Giảm 35.000đ cho đơn combo từ 120.000đ tại Phở Gia Truyền & Trà Sữa.',
    promotionType: 'COMBO_DISCOUNT',
    discountMode: 'FIXED',
    discountValue: 35000,
    maxDiscount: 35000,
    minOrderValue: 120000,
    startDate: daysFromNowIso(-1),
    endDate: daysFromNowIso(2),
    usageLimit: 150,
    usedCount: 16,
    status: 'ACTIVE',
    fundingSource: 'STORE',
    creatorRole: 'SELLER',
    applicableScope: 'SHOP_ALL',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: 2,
    dishId: null,
    terms: 'Áp dụng tại Phở Gia Truyền & Trà Sữa. Sắp kết thúc!',
    vouchers: [{ id: 6, code: 'COMBOPHO35', usageLimit: 150, usedCount: 16, perUserLimit: 2, status: 'ACTIVE' }],
  },
  {
    id: 7,
    name: 'Thưởng thức Cơm tấm sườn nướng giảm 15.000đ',
    description: 'Ưu đãi riêng cho món Cơm tấm sườn nướng tại Cơm Tấm Cô Ba.',
    promotionType: 'DISH_DISCOUNT',
    discountMode: 'FIXED',
    discountValue: 15000,
    maxDiscount: 15000,
    minOrderValue: 45000,
    startDate: daysFromNowIso(-1),
    endDate: daysFromNowIso(3),
    usageLimit: 100,
    usedCount: 11,
    status: 'ACTIVE',
    fundingSource: 'STORE',
    creatorRole: 'SELLER',
    applicableScope: 'SELECTED_DISHES',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [1],
    shopId: 1,
    dishId: 1,
    terms: 'Giỏ hàng cần có món Cơm tấm sườn nướng và đạt tối thiểu 45.000đ.',
    vouchers: [{ id: 7, code: 'SUONNUONG15', usageLimit: 100, usedCount: 11, perUserLimit: 2, status: 'ACTIVE' }],
  },
  {
    id: 8,
    name: 'Ưu đãi cuối tuần đã kết thúc',
    description: 'Chương trình đã hết hạn sử dụng.',
    promotionType: 'FIXED_AMOUNT',
    discountMode: 'FIXED',
    discountValue: 50000,
    maxDiscount: 50000,
    minOrderValue: 50000,
    startDate: daysFromNowIso(-20),
    endDate: daysFromNowIso(-1),
    usageLimit: 100,
    usedCount: 100,
    status: 'EXPIRED',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Chương trình đã kết thúc.',
    vouchers: [{ id: 8, code: 'EXPIRED50', usageLimit: 100, usedCount: 100, perUserLimit: 1, status: 'ACTIVE' }],
  },
  {
    id: 9,
    name: 'Flash Sale đã hết lượt',
    description: 'Mã ưu đãi đã sử dụng hết số lượt quy định.',
    promotionType: 'FIXED_AMOUNT',
    discountMode: 'FIXED',
    discountValue: 30000,
    maxDiscount: 30000,
    minOrderValue: 50000,
    startDate: daysFromNowIso(-2),
    endDate: daysFromNowIso(5),
    usageLimit: 10,
    usedCount: 10,
    status: 'ACTIVE',
    fundingSource: 'PLATFORM',
    creatorRole: 'ADMIN',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    applicableDishIds: [],
    shopId: null,
    dishId: null,
    terms: 'Giới hạn 10 lượt toàn sàn.',
    vouchers: [{ id: 9, code: 'HETLUOT10', usageLimit: 10, usedCount: 10, perUserLimit: 1, status: 'ACTIVE' }],
  },
];

let promoMockState = null;

export function getMockPromotionStore() {
  if (!promoMockState) {
    promoMockState = {
      promotions: createInitialMockPromotions(),
      userVouchers: [
        {
          id: 1,
          customerId: 1,
          voucherId: 2,
          savedAt: daysFromNowIso(-2),
          usedAt: null,
          status: 'SAVED',
        },
        {
          id: 2,
          customerId: 1,
          voucherId: 8,
          savedAt: daysFromNowIso(-15),
          usedAt: null,
          status: 'SAVED',
        },
        {
          id: 3,
          customerId: 1,
          voucherId: 5,
          savedAt: daysFromNowIso(-1),
          usedAt: null,
          status: 'SAVED',
        },
      ],
      usages: [],
    };
  }
  return promoMockState;
}

export function resetMockPromotionStore() {
  promoMockState = null;
  return getMockPromotionStore();
}

const resolveMockCustomerId = () => {
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user || user.role !== 'CUSTOMER') return null;
    const s = getMockAdminStore();
    const cust = s.customers.find((c) => c.accountId === user.accountId);
    return cust?.id ?? 1;
  } catch {
    return null;
  }
};

const resolveMockSellerContext = () => {
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    const s = getMockAdminStore();
    const seller =
      s.sellers.find((se) => se.accountId === user?.accountId) ||
      s.sellers[0];
    const shop = s.shops.find((sh) => sh.sellerId === seller?.id) || s.shops[0];
    return { user, seller, shop };
  } catch {
    const s = getMockAdminStore();
    return { user: null, seller: s.sellers[0], shop: s.shops[0] };
  }
};

const enrichMockShop = (shopId) => {
  if (!shopId) return null;
  const s = getMockAdminStore().shops.find((x) => Number(x.id) === Number(shopId));
  return s ? { id: s.id, name: s.name, address: s.address, openingHours: s.openingHours, status: s.status } : null;
};

const enrichMockDish = (dishId) => {
  if (!dishId) return null;
  const d = getMockAdminStore().dishes.find((x) => Number(x.id) === Number(dishId));
  return d ? { id: d.id, name: d.name, price: Number(d.price), image: d.image || null, shopId: d.shopId, categoryId: d.categoryId } : null;
};

const resolveMockFundingSource = (promo) =>
  promo?.fundingSource || (promo?.shopId != null ? 'STORE' : 'PLATFORM');

const resolveMockLifecycleStatus = (promo, now = new Date()) => {
  const raw = promo?.status || 'ACTIVE';
  if (raw === 'DRAFT') return 'DRAFT';
  if (raw === 'PAUSED') return 'PAUSED';
  if (raw === 'EXPIRED' || (promo?.endDate && now > new Date(promo.endDate))) return 'EXPIRED';
  if (raw === 'SCHEDULED' || (promo?.startDate && now < new Date(promo.startDate))) return 'SCHEDULED';
  return 'ACTIVE';
};

const computeMockStatus = (promo, voucher, userVoucher, now = new Date()) => {
  if (userVoucher?.status === 'USED') return 'USED';
  const lifecycle = resolveMockLifecycleStatus(promo, now);
  if (lifecycle === 'EXPIRED') return 'EXPIRED';
  if (lifecycle === 'DRAFT' || lifecycle === 'PAUSED') return 'INACTIVE';
  if (voucher.status !== 'ACTIVE' && voucher.status !== 'SCHEDULED') return 'INACTIVE';
  if (
    (voucher.usageLimit != null && voucher.usedCount >= voucher.usageLimit) ||
    (promo.usageLimit != null && promo.usedCount >= promo.usageLimit)
  ) {
    return 'OUT_OF_STOCK';
  }
  if (lifecycle === 'SCHEDULED') return 'NOT_STARTED';
  if (userVoucher?.status === 'SAVED') return 'SAVED';
  return 'AVAILABLE';
};

const formatMockVoucherDto = (promo, voucher, userVoucher = null) => {
  const effectiveStatus = computeMockStatus(promo, voucher, userVoucher);
  const usageLimit = voucher.usageLimit ?? promo.usageLimit ?? null;
  const usedCount = Number(voucher.usedCount ?? promo.usedCount ?? 0);
  const fundingSource = resolveMockFundingSource(promo);
  const shop = enrichMockShop(promo.shopId);
  const applicableShopIds = promo.applicableShopIds || (promo.shopId && fundingSource === 'PLATFORM' ? [promo.shopId] : []);
  const applicableCategoryIds = promo.applicableCategoryIds || [];
  const applicableDishIds = promo.applicableDishIds || (promo.dishId ? [promo.dishId] : []);
  const s = getMockAdminStore();

  return {
    id: voucher.id,
    code: voucher.code,
    promotionId: promo.id,
    name: promo.name,
    description: promo.description || '',
    promotionType: promo.promotionType,
    discountMode: promo.discountMode,
    discountValue: Number(promo.discountValue),
    maxDiscount: promo.maxDiscount != null ? Number(promo.maxDiscount) : null,
    minOrderValue: Number(promo.minOrderValue || 0),
    startDate: promo.startDate,
    endDate: promo.endDate,
    usageLimit,
    usedCount,
    remainingUses: usageLimit != null ? Math.max(0, usageLimit - usedCount) : null,
    perUserLimit: Number(voucher.perUserLimit || 1),
    terms: promo.terms || '',
    shopId: promo.shopId ?? null,
    dishId: promo.dishId ?? null,
    shop,
    dish: enrichMockDish(promo.dishId),
    fundingSource,
    fundingLabel: fundingSource === 'STORE' ? 'Voucher cửa hàng' : 'Voucher sàn',
    sponsorLabel:
      fundingSource === 'STORE'
        ? shop?.name
          ? `Cửa hàng ${shop.name} tài trợ`
          : 'Cửa hàng tài trợ'
        : 'Sàn FoodOrder VN tài trợ',
    creatorRole: promo.creatorRole || (fundingSource === 'STORE' ? 'SELLER' : 'ADMIN'),
    applicableScope:
      promo.applicableScope ||
      (fundingSource === 'STORE'
        ? applicableDishIds.length > 0
          ? 'SELECTED_DISHES'
          : 'SHOP_ALL'
        : 'ALL_PLATFORM'),
    applicableShopIds,
    applicableCategoryIds,
    applicableDishIds,
    applicableShops: applicableShopIds.map(enrichMockShop).filter(Boolean),
    applicableCategories: applicableCategoryIds
      .map((cid) => s.categories.find((c) => Number(c.id) === Number(cid)))
      .filter(Boolean),
    applicableDishes: applicableDishIds.map(enrichMockDish).filter(Boolean),
    bannerImage: promo.bannerImage || null,
    isSaved: Boolean(userVoucher && userVoucher.status === 'SAVED'),
    userVoucherId: userVoucher?.id ?? null,
    userVoucherStatus: userVoucher?.status ?? null,
    savedAt: userVoucher?.savedAt || null,
    usedAt: userVoucher?.usedAt || null,
    effectiveStatus,
  };
};

const matchesCategory = (item, category) => {
  if (!category || category === 'ALL') return true;
  if (category === 'PLATFORM') return item.fundingSource === 'PLATFORM';
  if (category === 'STORE') return item.fundingSource === 'STORE';
  if (category === 'VOUCHER') {
    return ['PERCENTAGE', 'FIXED_AMOUNT', 'NEW_USER'].includes(item.promotionType);
  }
  if (category === 'FREE_SHIPPING') return item.promotionType === 'FREE_SHIPPING';
  if (category === 'COMBO') return item.promotionType === 'COMBO_DISCOUNT';
  if (category === 'DISH') {
    return (
      item.promotionType === 'DISH_DISCOUNT' ||
      item.dishId !== null ||
      (item.applicableDishIds || []).length > 0
    );
  }
  if (category === 'RESTAURANT') return item.fundingSource === 'STORE' || item.shopId !== null;
  if (category === 'SAVED') return item.isSaved;
  return item.promotionType === category;
};

const evaluateSingleMockVoucher = ({
  code,
  subtotal,
  shippingFee = 0,
  items = [],
  shopId,
  customerId,
  maxAllowedDiscount = null,
}) => {
  const pStore = getMockPromotionStore();
  const cleanCode = String(code || '').trim().toUpperCase();
  let matchedPromo = null;
  let matchedVoucher = null;

  for (const promo of pStore.promotions) {
    const v = (promo.vouchers || []).find((x) => x.code.toUpperCase() === cleanCode);
    if (v) {
      matchedPromo = promo;
      matchedVoucher = v;
      break;
    }
  }

  if (!matchedPromo || !matchedVoucher) {
    throw createMockHttpError(404, 'Mã giảm giá không tồn tại', 'VOUCHER_NOT_FOUND');
  }

  const now = new Date();
  if (matchedPromo.status === 'EXPIRED' || (matchedPromo.endDate && now > new Date(matchedPromo.endDate))) {
    throw createMockHttpError(409, 'Mã giảm giá đã hết hạn sử dụng', 'VOUCHER_EXPIRED');
  }
  if (matchedPromo.status === 'DRAFT' || matchedPromo.status === 'PAUSED' || matchedVoucher.status === 'PAUSED') {
    throw createMockHttpError(409, 'Mã giảm giá hiện đang tạm ngừng áp dụng', 'VOUCHER_INACTIVE');
  }
  if (matchedPromo.status === 'SCHEDULED' || (matchedPromo.startDate && now < new Date(matchedPromo.startDate))) {
    throw createMockHttpError(409, 'Chương trình ưu đãi này chưa đến thời gian bắt đầu', 'VOUCHER_NOT_STARTED');
  }
  if (matchedPromo.status !== 'ACTIVE' || matchedVoucher.status !== 'ACTIVE') {
    throw createMockHttpError(409, 'Mã giảm giá hiện đang tạm ngừng áp dụng', 'VOUCHER_INACTIVE');
  }
  if (
    (matchedVoucher.usageLimit != null && matchedVoucher.usedCount >= matchedVoucher.usageLimit) ||
    (matchedPromo.usageLimit != null && matchedPromo.usedCount >= matchedPromo.usageLimit)
  ) {
    throw createMockHttpError(409, 'Mã giảm giá đã hết lượt sử dụng', 'VOUCHER_OUT_OF_STOCK');
  }

  const appliedCount = pStore.usages.filter(
    (u) => u.customerId === Number(customerId) && u.voucherId === matchedVoucher.id && u.status === 'APPLIED'
  ).length;
  if (appliedCount >= Number(matchedVoucher.perUserLimit || 1)) {
    throw createMockHttpError(409, 'Bạn đã sử dụng hết lượt áp dụng cho mã giảm giá này', 'VOUCHER_USER_LIMIT_REACHED');
  }

  if (matchedPromo.promotionType === 'NEW_USER') {
    const orderCount = getMockAdminStore().orders.filter(
      (o) => o.customerId === Number(customerId) && o.status !== 'CANCELLED' && o.status !== 'REJECTED'
    ).length;
    if (orderCount > 0) {
      throw createMockHttpError(403, 'Mã ưu đãi này chỉ dành cho đơn hàng đầu tiên của khách hàng mới', 'VOUCHER_NEW_USER_ONLY');
    }
  }

  const fundingSource = resolveMockFundingSource(matchedPromo);
  const scope = matchedPromo.applicableScope || (fundingSource === 'STORE' ? 'SHOP_ALL' : 'ALL_PLATFORM');

  if (fundingSource === 'STORE') {
    if (!shopId || Number(shopId) !== Number(matchedPromo.shopId)) {
      throw createMockHttpError(409, 'Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định', 'VOUCHER_WRONG_SHOP');
    }
    const dishIds = matchedPromo.applicableDishIds?.length
      ? matchedPromo.applicableDishIds
      : matchedPromo.dishId
        ? [matchedPromo.dishId]
        : [];
    if (dishIds.length > 0) {
      const hasDish = (items || []).some((it) =>
        dishIds.includes(Number(it.dishId ?? it.dish?.id ?? it.id))
      );
      if (!hasDish) {
        throw createMockHttpError(409, 'Giỏ hàng chưa có món ăn thuộc chương trình ưu đãi này', 'VOUCHER_MISSING_DISH');
      }
    }
  } else {
    if (scope === 'SELECTED_SHOPS') {
      const allowedShops = matchedPromo.applicableShopIds?.length
        ? matchedPromo.applicableShopIds
        : matchedPromo.shopId
          ? [matchedPromo.shopId]
          : [];
      if (allowedShops.length > 0 && !allowedShops.includes(Number(shopId))) {
        throw createMockHttpError(409, 'Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định', 'VOUCHER_WRONG_SHOP');
      }
    } else if (scope === 'SELECTED_CATEGORIES' && matchedPromo.applicableCategoryIds?.length) {
      const hasCat = (items || []).some((it) =>
        matchedPromo.applicableCategoryIds.includes(Number(it.categoryId ?? it.dish?.categoryId ?? 0))
      );
      if (!hasCat) {
        throw createMockHttpError(409, 'Giỏ hàng chưa có món thuộc danh mục áp dụng của voucher sàn', 'VOUCHER_WRONG_CATEGORY');
      }
    } else if (matchedPromo.shopId != null && Number(shopId) !== Number(matchedPromo.shopId)) {
      throw createMockHttpError(409, 'Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định', 'VOUCHER_WRONG_SHOP');
    }
  }

  const safeSub = Math.max(0, Math.round(Number(subtotal) || 0));
  const safeShip = Math.max(0, Math.round(Number(shippingFee) || 0));
  const minOrder = Number(matchedPromo.minOrderValue || 0);
  if (safeSub < minOrder) {
    throw createMockHttpError(
      400,
      `Đơn hàng tối thiểu ${minOrder.toLocaleString('vi-VN')}đ để áp dụng mã này`,
      'VOUCHER_MIN_ORDER_NOT_MET'
    );
  }

  const val = Number(matchedPromo.discountValue || 0);
  const maxD = matchedPromo.maxDiscount != null ? Number(matchedPromo.maxDiscount) : null;
  let discountAmount = 0;
  if (matchedPromo.discountMode === 'PERCENT') {
    discountAmount = Math.floor((safeSub * val) / 100);
    if (maxD != null && maxD > 0) discountAmount = Math.min(discountAmount, maxD);
    discountAmount = Math.min(discountAmount, safeSub);
  } else if (matchedPromo.discountMode === 'SHIPPING') {
    const base = safeShip > 0 ? safeShip : safeSub;
    discountAmount = Math.min(val, base);
    if (maxD != null && maxD > 0) discountAmount = Math.min(discountAmount, maxD);
  } else {
    discountAmount = Math.min(val, safeSub);
    if (maxD != null && maxD > 0) discountAmount = Math.min(discountAmount, maxD);
  }

  if (maxAllowedDiscount != null) {
    discountAmount = Math.min(discountAmount, Math.max(0, Math.round(Number(maxAllowedDiscount))));
  }

  const userVoucher = pStore.userVouchers.find(
    (uv) => uv.customerId === Number(customerId) && uv.voucherId === matchedVoucher.id
  );

  return {
    promo: matchedPromo,
    voucherRecord: matchedVoucher,
    fundingSource,
    voucher: {
      ...formatMockVoucherDto(matchedPromo, matchedVoucher, userVoucher),
      discountAmount: Math.max(0, Math.round(discountAmount)),
    },
    subtotal: safeSub,
    shippingFee: safeShip,
    discountAmount: Math.max(0, Math.round(discountAmount)),
  };
};

const evaluateMockCombinedVouchers = ({ codes = [], subtotal, shippingFee = 0, items = [], shopId, customerId }) => {
  const cleanCodes = [...new Set(codes.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean))];
  if (cleanCodes.length === 0) {
    throw createMockHttpError(400, 'Vui lòng nhập mã giảm giá', 'VOUCHER_CODE_REQUIRED');
  }

  const preChecks = cleanCodes.map((c) =>
    evaluateSingleMockVoucher({ code: c, subtotal, shippingFee, items, shopId, customerId })
  );

  let platformRes = null;
  let storeRes = null;

  for (const res of preChecks) {
    if (res.fundingSource === 'PLATFORM') {
      if (platformRes) {
        throw createMockHttpError(409, 'Mỗi đơn hàng chỉ được áp dụng tối đa 1 voucher sàn', 'VOUCHER_DUPLICATE_FUNDING_SOURCE');
      }
      platformRes = res;
    } else {
      if (storeRes) {
        throw createMockHttpError(409, 'Mỗi đơn hàng chỉ được áp dụng tối đa 1 voucher cửa hàng', 'VOUCHER_DUPLICATE_FUNDING_SOURCE');
      }
      storeRes = res;
    }
  }

  const storeDiscountAmount = storeRes ? storeRes.discountAmount : 0;
  let platformDiscountAmount = 0;
  if (platformRes) {
    const isShipping = platformRes.promo.discountMode === 'SHIPPING';
    const cap = isShipping
      ? shippingFee > 0
        ? shippingFee
        : Math.max(0, subtotal - storeDiscountAmount)
      : Math.max(0, subtotal - storeDiscountAmount);
    platformRes = evaluateSingleMockVoucher({
      code: platformRes.voucher.code,
      subtotal,
      shippingFee,
      items,
      shopId,
      customerId,
      maxAllowedDiscount: cap,
    });
    platformDiscountAmount = platformRes.discountAmount;
  }

  const totalDiscountAmount = platformDiscountAmount + storeDiscountAmount;
  const finalTotal = Math.max(0, subtotal + shippingFee - totalDiscountAmount);
  const storeNetRevenue = Math.max(0, subtotal - storeDiscountAmount);
  const vouchers = [platformRes?.voucher, storeRes?.voucher].filter(Boolean);

  return {
    platformRes,
    storeRes,
    voucher: vouchers[0] || null,
    platformVoucher: platformRes?.voucher || null,
    storeVoucher: storeRes?.voucher || null,
    vouchers,
    subtotal,
    foodSubtotal: subtotal,
    shippingFee,
    serviceFee: 0,
    platformDiscountAmount,
    storeDiscountAmount,
    totalDiscountAmount,
    discountAmount: totalDiscountAmount,
    storeNetRevenue,
    finalTotal,
  };
};

export function consumeMockVouchersForOrder({
  code,
  platformVoucherCode,
  storeVoucherCode,
  voucherCodes,
  subtotal,
  shippingFee = 0,
  items,
  shopId,
  orderId,
}) {
  const customerId = resolveMockCustomerId() || 1;
  const pStore = getMockPromotionStore();
  const codes = [code, platformVoucherCode, storeVoucherCode, ...(voucherCodes || [])].filter(Boolean);
  const combined = evaluateMockCombinedVouchers({
    codes,
    subtotal,
    shippingFee,
    items,
    shopId,
    customerId,
  });

  const entries = [combined.platformRes, combined.storeRes].filter(Boolean);
  for (const entry of entries) {
    entry.voucherRecord.usedCount += 1;
    entry.promo.usedCount += 1;

    const uv = pStore.userVouchers.find(
      (x) => x.customerId === Number(customerId) && x.voucherId === entry.voucherRecord.id
    );
    if (uv) {
      uv.status = 'USED';
      uv.usedAt = new Date().toISOString();
    }

    pStore.usages.push({
      id: pStore.usages.length + 1,
      customerId: Number(customerId),
      voucherId: entry.voucherRecord.id,
      promotionId: entry.promo.id,
      promotionName: entry.promo.name,
      voucherCode: entry.voucherRecord.code,
      fundingSource: entry.fundingSource,
      shopId: Number(shopId),
      orderId: Number(orderId),
      orderSubtotal: Number(subtotal),
      discountAmount: entry.discountAmount,
      status: 'APPLIED',
      usedAt: new Date().toISOString(),
      releasedAt: null,
    });
  }

  return combined;
}

export function consumeMockVoucherForOrder(params) {
  return consumeMockVouchersForOrder(params);
}

export function releaseMockVoucherForOrder(orderId) {
  const pStore = getMockPromotionStore();
  const usages = pStore.usages.filter((u) => u.orderId === Number(orderId) && u.status === 'APPLIED');
  if (usages.length === 0) return null;

  for (const usage of usages) {
    usage.status = 'RELEASED';
    usage.releasedAt = new Date().toISOString();

    for (const promo of pStore.promotions) {
      const v = (promo.vouchers || []).find((x) => x.id === usage.voucherId);
      if (v) {
        v.usedCount = Math.max(0, Number(v.usedCount) - 1);
        promo.usedCount = Math.max(0, Number(promo.usedCount) - 1);
        break;
      }
    }

    const uv = pStore.userVouchers.find(
      (x) => x.customerId === usage.customerId && x.voucherId === usage.voucherId
    );
    if (uv) {
      uv.status = 'SAVED';
      uv.usedAt = null;
    }
  }

  return usages[0];
}

const buildMockPromoEnrichedList = (promos, fundingFilter = null, keyword = '') => {
  const pStore = getMockPromotionStore();
  return promos
    .filter((p) => {
      if (fundingFilter && fundingFilter !== 'ALL' && resolveMockFundingSource(p) !== fundingFilter) {
        return false;
      }
      if (!keyword?.trim()) return true;
      return (
        matchesQuery(p.name, keyword) ||
        matchesQuery(p.description, keyword) ||
        (p.vouchers || []).some((v) => matchesQuery(v.code, keyword))
      );
    })
    .map((p) => {
      const vIds = new Set((p.vouchers || []).map((v) => v.id));
      const sponsoredCost = pStore.usages
        .filter((u) => u.status === 'APPLIED' && (u.promotionId === p.id || vIds.has(u.voucherId)))
        .reduce((s, u) => s + Number(u.discountAmount || 0), 0);
      const fundingSource = resolveMockFundingSource(p);
      return {
        ...p,
        fundingSource,
        fundingLabel: fundingSource === 'STORE' ? 'Voucher cửa hàng' : 'Voucher sàn',
        sponsorLabel:
          fundingSource === 'STORE'
            ? `${enrichMockShop(p.shopId)?.name || 'Cửa hàng'} tài trợ`
            : 'Sàn FoodOrder VN tài trợ',
        lifecycleStatus: resolveMockLifecycleStatus(p),
        sponsoredCost,
        shop: enrichMockShop(p.shopId),
        dish: enrichMockDish(p.dishId),
      };
    });
};

export const promotionApi = {
  getPromotions(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/promotions', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const customerId = resolveMockCustomerId();
        const now = new Date();
        const flat = [];

        pStore.promotions.forEach((promo) => {
          const fundingSource = resolveMockFundingSource(promo);
          if (params.fundingSource && params.fundingSource !== 'ALL' && fundingSource !== params.fundingSource) {
            return;
          }
          if (params.shopId) {
            const targetShop = Number(params.shopId);
            if (fundingSource === 'STORE' && Number(promo.shopId) !== targetShop) return;
            if (
              fundingSource === 'PLATFORM' &&
              promo.applicableScope === 'SELECTED_SHOPS' &&
              !(promo.applicableShopIds || []).includes(targetShop)
            ) {
              return;
            }
          }
          (promo.vouchers || []).forEach((v) => {
            const uv = customerId
              ? pStore.userVouchers.find((u) => u.customerId === customerId && u.voucherId === v.id)
              : null;
            const dto = formatMockVoucherDto(promo, v, uv);
            if (dto.effectiveStatus !== 'EXPIRED' && dto.effectiveStatus !== 'INACTIVE') {
              flat.push(dto);
            }
          });
        });

        const filtered = flat.filter((item) => {
          if (!matchesCategory(item, params.category)) return false;
          if (params.keyword?.trim()) {
            return (
              matchesQuery(item.name, params.keyword) ||
              matchesQuery(item.code, params.keyword) ||
              matchesQuery(item.description, params.keyword)
            );
          }
          return true;
        });

        const seenShop = new Set();
        const restaurantPromotions = [];
        flat.forEach((it) => {
          if (it.fundingSource === 'STORE' && it.shop && it.shop.status === 'OPEN' && !seenShop.has(it.shop.id)) {
            seenShop.add(it.shop.id);
            restaurantPromotions.push(it);
          }
        });

        const expiringSoon = [...flat]
          .filter((v) => v.endDate && new Date(v.endDate) > now && v.effectiveStatus !== 'OUT_OF_STOCK')
          .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
          .slice(0, 6);

        return {
          success: true,
          data: {
            items: filtered,
            platformVouchers: filtered.filter((x) => x.fundingSource === 'PLATFORM'),
            storeVouchers: filtered.filter((x) => x.fundingSource === 'STORE'),
            expiringSoon,
            restaurantPromotions,
            totalActive: flat.length,
          },
        };
      }
    );
  },

  getAvailablePromotions(params = {}) {
    return this.getPromotions(params);
  },

  getVouchers(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/vouchers', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const customerId = resolveMockCustomerId();
        const items = [];
        pStore.promotions.forEach((promo) => {
          (promo.vouchers || []).forEach((v) => {
            const uv = customerId
              ? pStore.userVouchers.find((u) => u.customerId === customerId && u.voucherId === v.id)
              : null;
            const dto = formatMockVoucherDto(promo, v, uv);
            if (dto.effectiveStatus !== 'EXPIRED' && dto.effectiveStatus !== 'INACTIVE') {
              items.push(dto);
            }
          });
        });
        return { success: true, data: items };
      }
    );
  },

  saveVoucher(voucherId) {
    return withPromoFallback(
      () => axiosClient.post(`/vouchers/${voucherId}/save`),
      () => {
        const customerId = resolveMockCustomerId();
        if (!customerId) {
          throw createMockHttpError(401, 'Vui lòng đăng nhập để lưu voucher', 'UNAUTHORIZED');
        }
        const pStore = getMockPromotionStore();
        let foundPromo = null;
        let foundVoucher = null;
        for (const p of pStore.promotions) {
          const v = (p.vouchers || []).find((x) => Number(x.id) === Number(voucherId));
          if (v) {
            foundPromo = p;
            foundVoucher = v;
            break;
          }
        }
        if (!foundPromo || !foundVoucher) {
          throw createMockHttpError(404, 'Không tìm thấy voucher', 'VOUCHER_NOT_FOUND');
        }
        const exists = pStore.userVouchers.find(
          (u) => u.customerId === customerId && u.voucherId === foundVoucher.id
        );
        if (exists) {
          throw createMockHttpError(409, 'Bạn đã lưu voucher này rồi', 'VOUCHER_ALREADY_SAVED');
        }
        const status = computeMockStatus(foundPromo, foundVoucher, null);
        if (status === 'EXPIRED') {
          throw createMockHttpError(409, 'Voucher đã hết hạn sử dụng', 'VOUCHER_EXPIRED');
        }
        if (status === 'OUT_OF_STOCK') {
          throw createMockHttpError(409, 'Voucher đã hết lượt sử dụng', 'VOUCHER_OUT_OF_STOCK');
        }
        const created = {
          id: pStore.userVouchers.reduce((m, u) => Math.max(m, u.id), 0) + 1,
          customerId,
          voucherId: foundVoucher.id,
          savedAt: new Date().toISOString(),
          usedAt: null,
          status: 'SAVED',
        };
        pStore.userVouchers.unshift(created);
        return {
          success: true,
          message: 'Đã lưu voucher vào tài khoản của bạn',
          data: formatMockVoucherDto(foundPromo, foundVoucher, created),
        };
      }
    );
  },

  getMyVouchers(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/users/me/vouchers', { params }),
      () => {
        const customerId = resolveMockCustomerId();
        if (!customerId) {
          throw createMockHttpError(401, 'Bạn chưa đăng nhập', 'UNAUTHORIZED');
        }
        const pStore = getMockPromotionStore();
        const items = pStore.userVouchers
          .filter((uv) => uv.customerId === customerId)
          .map((uv) => {
            for (const p of pStore.promotions) {
              const v = (p.vouchers || []).find((x) => x.id === uv.voucherId);
              if (v) return formatMockVoucherDto(p, v, uv);
            }
            return null;
          })
          .filter(Boolean);

        const tab = String(params.status || 'ALL').toUpperCase();
        let filtered = items;
        if (tab === 'UNUSED' || tab === 'SAVED') {
          filtered = items.filter(
            (x) => x.userVoucherStatus === 'SAVED' && x.effectiveStatus !== 'EXPIRED' && x.effectiveStatus !== 'USED'
          );
        } else if (tab === 'USED') {
          filtered = items.filter((x) => x.effectiveStatus === 'USED');
        } else if (tab === 'EXPIRED') {
          filtered = items.filter((x) => x.effectiveStatus === 'EXPIRED');
        }
        return { success: true, data: filtered };
      }
    );
  },

  deleteMyVoucher(id) {
    return withPromoFallback(
      () => axiosClient.delete(`/users/me/vouchers/${id}`),
      () => {
        const customerId = resolveMockCustomerId();
        const pStore = getMockPromotionStore();
        const idx = pStore.userVouchers.findIndex(
          (uv) => uv.customerId === customerId && (uv.id === Number(id) || uv.voucherId === Number(id))
        );
        if (idx === -1) {
          throw createMockHttpError(404, 'Không tìm thấy voucher đã lưu', 'USER_VOUCHER_NOT_FOUND');
        }
        if (pStore.userVouchers[idx].status === 'USED') {
          throw createMockHttpError(409, 'Không thể xóa voucher đã sử dụng', 'VOUCHER_ALREADY_USED');
        }
        const [removed] = pStore.userVouchers.splice(idx, 1);
        return { success: true, message: 'Đã gỡ voucher khỏi danh sách đã lưu', data: { deletedId: removed.id } };
      }
    );
  },

  validateVouchers(payload = {}) {
    return withPromoFallback(
      () => axiosClient.post('/promotions/validate', payload),
      async () => {
        const customerId = resolveMockCustomerId();
        if (!customerId) {
          throw createMockHttpError(401, 'Vui lòng đăng nhập để kiểm tra mã', 'UNAUTHORIZED');
        }
        const cartRes = await menuApi.getCart();
        const items = cartRes?.data?.items || [];
        if (items.length === 0) {
          throw createMockHttpError(400, 'Giỏ hàng đang trống', 'CART_EMPTY');
        }
        const subtotal = items.reduce(
          (sum, it) => sum + Number(it.dish?.price || it.price || 0) * Number(it.quantity || 1),
          0
        );
        const shopId = items[0]?.dish?.shopId || items[0]?.dish?.shop?.id || null;
        const codes = [
          payload.code,
          payload.voucherCode,
          payload.platformVoucherCode,
          payload.storeVoucherCode,
          ...(payload.voucherCodes || []),
        ].filter(Boolean);
        const evalRes = evaluateMockCombinedVouchers({
          codes,
          subtotal,
          shippingFee: Number(payload.shippingFee || 0),
          items,
          shopId,
          customerId,
        });
        return {
          success: true,
          message: 'Áp dụng mã giảm giá thành công',
          data: {
            voucher: evalRes.voucher,
            platformVoucher: evalRes.platformVoucher,
            storeVoucher: evalRes.storeVoucher,
            vouchers: evalRes.vouchers,
            subtotal: evalRes.subtotal,
            foodSubtotal: evalRes.foodSubtotal,
            shippingFee: evalRes.shippingFee,
            platformDiscountAmount: evalRes.platformDiscountAmount,
            storeDiscountAmount: evalRes.storeDiscountAmount,
            totalDiscountAmount: evalRes.totalDiscountAmount,
            discountAmount: evalRes.discountAmount,
            storeNetRevenue: evalRes.storeNetRevenue,
            finalTotal: evalRes.finalTotal,
          },
        };
      }
    );
  },

  applyVouchers(payload = {}) {
    return withPromoFallback(
      () => axiosClient.post('/promotions/apply', payload),
      async () => (await this.validateVouchers(payload))
    );
  },

  applyVoucher(payload = {}) {
    return this.applyVouchers(payload);
  },

  // ---- Admin (Platform Vouchers) ----
  adminGetPromotions(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/admin/promotions', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const fundingFilter = params.fundingSource === 'ALL' ? null : params.fundingSource || 'PLATFORM';
        const items = buildMockPromoEnrichedList(pStore.promotions, fundingFilter, params.keyword);
        const applied = pStore.usages.filter(
          (u) => u.status === 'APPLIED' && (!fundingFilter || u.fundingSource === fundingFilter)
        );
        const stats = {
          totalUsages: applied.length + pStore.usages.filter((u) => u.status === 'RELEASED').length,
          appliedUsages: applied.length,
          releasedUsages: pStore.usages.filter((u) => u.status === 'RELEASED').length,
          totalDiscountAmount: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0),
        };
        return { success: true, data: { items, stats } };
      }
    );
  },

  adminGetStatistics(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/admin/promotions/statistics', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const now = new Date();
        const platformPromos = pStore.promotions.filter((p) => resolveMockFundingSource(p) === 'PLATFORM');
        const usages = pStore.usages.filter((u) => u.fundingSource === 'PLATFORM');
        const applied = usages.filter((u) => u.status === 'APPLIED');
        const totalSubsidy = applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0);

        const byProgramMap = new Map();
        const byShopMap = new Map();
        const byTimeMap = new Map();
        for (const u of applied) {
          const pCur = byProgramMap.get(u.promotionId) || {
            promotionId: u.promotionId,
            voucherCode: u.voucherCode,
            promotionName: u.promotionName,
            usageCount: 0,
            totalSubsidy: 0,
          };
          pCur.usageCount += 1;
          pCur.totalSubsidy += Number(u.discountAmount || 0);
          byProgramMap.set(u.promotionId, pCur);

          const shop = enrichMockShop(u.shopId);
          const sCur = byShopMap.get(u.shopId) || {
            shopId: u.shopId,
            shopName: shop?.name || `Cửa hàng #${u.shopId}`,
            usageCount: 0,
            totalSubsidy: 0,
          };
          sCur.usageCount += 1;
          sCur.totalSubsidy += Number(u.discountAmount || 0);
          byShopMap.set(u.shopId, sCur);

          const period = String(u.usedAt || '').slice(0, params.groupBy === 'month' ? 7 : 10);
          const tCur = byTimeMap.get(period) || { period, usageCount: 0, totalSubsidy: 0 };
          tCur.usageCount += 1;
          tCur.totalSubsidy += Number(u.discountAmount || 0);
          byTimeMap.set(period, tCur);
        }

        const adminStore = getMockAdminStore();
        const orders = usages.map((u) => {
          const ord = adminStore.orders.find((o) => o.id === u.orderId);
          return {
            id: u.id,
            orderId: u.orderId,
            voucherCode: u.voucherCode,
            promotionName: u.promotionName,
            discountAmount: u.discountAmount,
            status: u.status,
            usedAt: u.usedAt,
            shop: enrichMockShop(u.shopId),
            foodSubtotal: ord?.subtotal ?? u.orderSubtotal ?? 0,
            platformDiscountAmount: ord?.platformDiscountAmount ?? u.discountAmount,
            storeDiscountAmount: ord?.storeDiscountAmount ?? 0,
            storeNetRevenue: ord?.storeNetRevenue ?? 0,
            orderTotalAmount: ord?.totalAmount ?? 0,
          };
        });

        return {
          success: true,
          data: {
            totalPromotions: platformPromos.length,
            totalPlatformVouchers: platformPromos.length,
            activePromotions: platformPromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'ACTIVE').length,
            activePlatformVouchers: platformPromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'ACTIVE').length,
            upcomingPlatformVouchers: platformPromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'SCHEDULED').length,
            expiredPlatformVouchers: platformPromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'EXPIRED').length,
            totalUsages: usages.length,
            appliedUsages: applied.length,
            releasedUsages: usages.filter((u) => u.status === 'RELEASED').length,
            totalDiscountAmount: totalSubsidy,
            totalPlatformSubsidy: totalSubsidy,
            releasedPlatformSubsidy: usages
              .filter((u) => u.status === 'RELEASED')
              .reduce((s, u) => s + Number(u.discountAmount || 0), 0),
            byProgram: [...byProgramMap.values()],
            byShop: [...byShopMap.values()],
            byTime: [...byTimeMap.values()],
            orders,
          },
        };
      }
    );
  },

  adminGetStats(params = {}) {
    return this.adminGetStatistics(params);
  },

  adminGetPromotionById(id) {
    return withPromoFallback(
      () => axiosClient.get(`/admin/promotions/${id}`),
      () => {
        const promo = getMockPromotionStore().promotions.find((p) => p.id === Number(id));
        if (!promo) throw createMockHttpError(404, 'Không tìm thấy chương trình khuyến mãi', 'PROMOTION_NOT_FOUND');
        return { success: true, data: buildMockPromoEnrichedList([promo], null)[0] };
      }
    );
  },

  adminGetPromotionUsages(id, params = {}) {
    return withPromoFallback(
      () => axiosClient.get(`/admin/promotions/${id}/usages`, { params }),
      () => {
        const pStore = getMockPromotionStore();
        const promo = pStore.promotions.find((p) => p.id === Number(id));
        if (!promo) throw createMockHttpError(404, 'Không tìm thấy chương trình khuyến mãi', 'PROMOTION_NOT_FOUND');
        const vIds = new Set((promo.vouchers || []).map((v) => v.id));
        const usages = pStore.usages.filter((u) => u.promotionId === promo.id || vIds.has(u.voucherId));
        const applied = usages.filter((u) => u.status === 'APPLIED');
        return {
          success: true,
          data: {
            promotion: { id: promo.id, name: promo.name, fundingSource: resolveMockFundingSource(promo) },
            summary: {
              totalUsages: usages.length,
              appliedUsages: applied.length,
              releasedUsages: usages.filter((u) => u.status === 'RELEASED').length,
              totalSponsoredCost: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0),
            },
            items: usages,
            pagination: { page: 1, limit: 20, total: usages.length, totalPages: 1 },
          },
        };
      }
    );
  },

  adminCreatePromotion(payload) {
    return withPromoFallback(
      () => axiosClient.post('/admin/promotions', payload),
      () => {
        const pStore = getMockPromotionStore();
        const cleanCode = String(payload.code || '').trim().toUpperCase();
        const dup = pStore.promotions.some((p) =>
          (p.vouchers || []).some((v) => v.code.toUpperCase() === cleanCode)
        );
        if (dup) {
          throw createMockHttpError(409, `Mã voucher "${cleanCode}" đã tồn tại`, 'VOUCHER_CODE_EXISTS');
        }
        const nextPromoId = pStore.promotions.reduce((m, p) => Math.max(m, p.id), 0) + 1;
        const maxVoucherId = pStore.promotions
          .flatMap((p) => p.vouchers || [])
          .reduce((m, v) => Math.max(m, v.id), 0);

        const created = {
          id: nextPromoId,
          name: payload.name.trim(),
          description: payload.description?.trim() || '',
          promotionType: payload.promotionType || 'FIXED_AMOUNT',
          discountMode: payload.discountMode,
          discountValue: Number(payload.discountValue),
          maxDiscount: payload.maxDiscount != null && payload.maxDiscount !== '' ? Number(payload.maxDiscount) : null,
          minOrderValue: Number(payload.minOrderValue || 0),
          startDate: new Date(payload.startDate).toISOString(),
          endDate: new Date(payload.endDate).toISOString(),
          usageLimit: payload.usageLimit ? Number(payload.usageLimit) : null,
          usedCount: 0,
          status: payload.status || 'ACTIVE',
          fundingSource: 'PLATFORM',
          creatorRole: 'ADMIN',
          applicableScope: payload.applicableScope || (payload.shopId ? 'SELECTED_SHOPS' : 'ALL_PLATFORM'),
          applicableShopIds: payload.applicableShopIds || (payload.shopId ? [Number(payload.shopId)] : []),
          applicableCategoryIds: payload.applicableCategoryIds || [],
          applicableDishIds: [],
          bannerImage: payload.bannerImage || null,
          shopId: payload.shopId ? Number(payload.shopId) : null,
          dishId: null,
          terms: payload.terms?.trim() || '',
          vouchers: [
            {
              id: maxVoucherId + 1,
              code: cleanCode,
              usageLimit: payload.usageLimit ? Number(payload.usageLimit) : null,
              usedCount: 0,
              perUserLimit: Number(payload.perUserLimit || 1),
              status: payload.status || 'ACTIVE',
            },
          ],
        };
        pStore.promotions.unshift(created);
        return {
          success: true,
          message: 'Tạo voucher sàn thành công',
          data: buildMockPromoEnrichedList([created], null)[0],
        };
      }
    );
  },

  adminUpdatePromotion(id, payload) {
    return withPromoFallback(
      () => axiosClient.put(`/admin/promotions/${id}`, payload),
      () => {
        const pStore = getMockPromotionStore();
        const promo = pStore.promotions.find((p) => p.id === Number(id));
        if (!promo) {
          throw createMockHttpError(404, 'Không tìm thấy chương trình khuyến mãi', 'PROMOTION_NOT_FOUND');
        }
        Object.assign(promo, {
          name: payload.name ?? promo.name,
          description: payload.description ?? promo.description,
          promotionType: payload.promotionType ?? promo.promotionType,
          discountMode: payload.discountMode ?? promo.discountMode,
          discountValue: payload.discountValue != null ? Number(payload.discountValue) : promo.discountValue,
          maxDiscount:
            payload.maxDiscount !== undefined
              ? payload.maxDiscount === null || payload.maxDiscount === ''
                ? null
                : Number(payload.maxDiscount)
              : promo.maxDiscount,
          minOrderValue: payload.minOrderValue != null ? Number(payload.minOrderValue) : promo.minOrderValue,
          startDate: payload.startDate ? new Date(payload.startDate).toISOString() : promo.startDate,
          endDate: payload.endDate ? new Date(payload.endDate).toISOString() : promo.endDate,
          usageLimit:
            payload.usageLimit !== undefined
              ? payload.usageLimit
                ? Number(payload.usageLimit)
                : null
              : promo.usageLimit,
          status: payload.status ?? promo.status,
          applicableScope: payload.applicableScope ?? promo.applicableScope,
          applicableShopIds: payload.applicableShopIds ?? promo.applicableShopIds,
          applicableCategoryIds: payload.applicableCategoryIds ?? promo.applicableCategoryIds,
          bannerImage: payload.bannerImage ?? promo.bannerImage,
          terms: payload.terms ?? promo.terms,
        });
        if (payload.status && promo.vouchers) {
          promo.vouchers.forEach((v) => {
            v.status = payload.status;
          });
        }
        return {
          success: true,
          message: 'Cập nhật voucher sàn thành công',
          data: buildMockPromoEnrichedList([promo], null)[0],
        };
      }
    );
  },

  adminUpdatePromotionStatus(id, status) {
    return withPromoFallback(
      () => axiosClient.patch(`/admin/promotions/${id}/status`, { status }),
      () => this.adminUpdatePromotion(id, { status })
    );
  },

  adminDeletePromotion(id) {
    return withPromoFallback(
      () => axiosClient.delete(`/admin/promotions/${id}`),
      () => {
        const pStore = getMockPromotionStore();
        const idx = pStore.promotions.findIndex((p) => p.id === Number(id));
        if (idx === -1) {
          throw createMockHttpError(404, 'Không tìm thấy chương trình khuyến mãi', 'PROMOTION_NOT_FOUND');
        }
        const promo = pStore.promotions[idx];
        const vIds = new Set((promo.vouchers || []).map((v) => v.id));
        const hasUsage = pStore.usages.some((u) => vIds.has(u.voucherId));
        if (hasUsage) {
          promo.status = 'PAUSED';
          return {
            success: true,
            message: 'Chương trình đã phát sinh lượt dùng nên được chuyển sang tạm ngừng',
            data: { action: 'PAUSED', promotion: promo },
          };
        }
        pStore.promotions.splice(idx, 1);
        return { success: true, message: 'Đã xóa chương trình khuyến mãi', data: { action: 'DELETED', id } };
      }
    );
  },

  // ---- Seller (Store Vouchers) ----
  sellerGetPromotions(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/seller/promotions', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const { shop } = resolveMockSellerContext();
        const shopId = shop?.id || 1;
        const shopPromos = pStore.promotions.filter(
          (p) => resolveMockFundingSource(p) === 'STORE' && Number(p.shopId) === Number(shopId)
        );
        const items = buildMockPromoEnrichedList(shopPromos, 'STORE', params.keyword);
        const usages = pStore.usages.filter(
          (u) => u.fundingSource === 'STORE' && Number(u.shopId) === Number(shopId)
        );
        const applied = usages.filter((u) => u.status === 'APPLIED');
        return {
          success: true,
          data: {
            shop: shop ? { id: shop.id, name: shop.name } : null,
            items,
            stats: {
              totalUsages: usages.length,
              appliedUsages: applied.length,
              releasedUsages: usages.filter((u) => u.status === 'RELEASED').length,
              totalDiscountAmount: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0),
            },
          },
        };
      }
    );
  },

  sellerGetStatistics(params = {}) {
    return withPromoFallback(
      () => axiosClient.get('/seller/promotions/statistics', { params }),
      () => {
        const pStore = getMockPromotionStore();
        const { shop } = resolveMockSellerContext();
        const shopId = shop?.id || 1;
        const now = new Date();
        const storePromos = pStore.promotions.filter(
          (p) => resolveMockFundingSource(p) === 'STORE' && Number(p.shopId) === Number(shopId)
        );
        const usages = pStore.usages.filter(
          (u) => u.fundingSource === 'STORE' && Number(u.shopId) === Number(shopId)
        );
        const applied = usages.filter((u) => u.status === 'APPLIED');
        const totalCost = applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0);

        const byVoucherMap = new Map();
        const byTimeMap = new Map();
        for (const u of applied) {
          const vCur = byVoucherMap.get(u.promotionId) || {
            promotionId: u.promotionId,
            voucherCode: u.voucherCode,
            promotionName: u.promotionName,
            usageCount: 0,
            totalCost: 0,
          };
          vCur.usageCount += 1;
          vCur.totalCost += Number(u.discountAmount || 0);
          byVoucherMap.set(u.promotionId, vCur);

          const period = String(u.usedAt || '').slice(0, params.groupBy === 'month' ? 7 : 10);
          const tCur = byTimeMap.get(period) || { period, usageCount: 0, totalCost: 0 };
          tCur.usageCount += 1;
          tCur.totalCost += Number(u.discountAmount || 0);
          byTimeMap.set(period, tCur);
        }

        const adminStore = getMockAdminStore();
        const orders = usages.map((u) => {
          const ord = adminStore.orders.find((o) => o.id === u.orderId);
          return {
            id: u.id,
            orderId: u.orderId,
            voucherCode: u.voucherCode,
            promotionName: u.promotionName,
            discountAmount: u.discountAmount,
            status: u.status,
            usedAt: u.usedAt,
            foodSubtotal: ord?.subtotal ?? u.orderSubtotal ?? 0,
            storeDiscountAmount: ord?.storeDiscountAmount ?? u.discountAmount,
            storeNetRevenue: ord?.storeNetRevenue ?? 0,
            orderTotalAmount: ord?.totalAmount ?? 0,
          };
        });

        return {
          success: true,
          data: {
            shop: shop ? { id: shop.id, name: shop.name } : null,
            totalStoreVouchers: storePromos.length,
            activeStoreVouchers: storePromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'ACTIVE').length,
            expiredStoreVouchers: storePromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'EXPIRED').length,
            upcomingStoreVouchers: storePromos.filter((p) => resolveMockLifecycleStatus(p, now) === 'SCHEDULED').length,
            totalUsages: usages.length,
            appliedUsages: applied.length,
            releasedUsages: usages.filter((u) => u.status === 'RELEASED').length,
            totalStoreSponsoredCost: totalCost,
            byVoucher: [...byVoucherMap.values()],
            byTime: [...byTimeMap.values()],
            orders,
          },
        };
      }
    );
  },

  sellerGetPromotionById(id) {
    return withPromoFallback(
      () => axiosClient.get(`/seller/promotions/${id}`),
      () => {
        const { shop } = resolveMockSellerContext();
        const promo = getMockPromotionStore().promotions.find((p) => p.id === Number(id));
        if (!promo) throw createMockHttpError(404, 'Không tìm thấy voucher cửa hàng', 'PROMOTION_NOT_FOUND');
        if (resolveMockFundingSource(promo) !== 'STORE' || Number(promo.shopId) !== Number(shop?.id)) {
          throw createMockHttpError(403, 'Bạn không có quyền truy cập voucher này', 'FORBIDDEN_VOUCHER_ACCESS');
        }
        return { success: true, data: buildMockPromoEnrichedList([promo], 'STORE')[0] };
      }
    );
  },

  sellerGetPromotionUsages(id, params = {}) {
    return withPromoFallback(
      () => axiosClient.get(`/seller/promotions/${id}/usages`, { params }),
      () => {
        const pStore = getMockPromotionStore();
        const { shop } = resolveMockSellerContext();
        const promo = pStore.promotions.find((p) => p.id === Number(id));
        if (!promo) throw createMockHttpError(404, 'Không tìm thấy voucher cửa hàng', 'PROMOTION_NOT_FOUND');
        if (resolveMockFundingSource(promo) !== 'STORE' || Number(promo.shopId) !== Number(shop?.id)) {
          throw createMockHttpError(403, 'Bạn không có quyền truy cập voucher này', 'FORBIDDEN_VOUCHER_ACCESS');
        }
        const vIds = new Set((promo.vouchers || []).map((v) => v.id));
        const usages = pStore.usages.filter((u) => u.promotionId === promo.id || vIds.has(u.voucherId));
        const applied = usages.filter((u) => u.status === 'APPLIED');
        return {
          success: true,
          data: {
            promotion: { id: promo.id, name: promo.name, fundingSource: 'STORE' },
            summary: {
              totalUsages: usages.length,
              appliedUsages: applied.length,
              releasedUsages: usages.filter((u) => u.status === 'RELEASED').length,
              totalStoreSponsoredCost: applied.reduce((s, u) => s + Number(u.discountAmount || 0), 0),
            },
            items: usages,
            pagination: { page: 1, limit: 20, total: usages.length, totalPages: 1 },
          },
        };
      }
    );
  },

  sellerCreatePromotion(payload) {
    return withPromoFallback(
      () => axiosClient.post('/seller/promotions', payload),
      () => {
        const { shop } = resolveMockSellerContext();
        const shopId = shop?.id || 1;
        if (
          payload.fundingSource === 'PLATFORM' ||
          ['ALL_PLATFORM', 'SELECTED_SHOPS', 'SELECTED_CATEGORIES'].includes(payload.applicableScope)
        ) {
          throw createMockHttpError(403, 'Người bán không được phép tạo voucher sàn', 'SELLER_CANNOT_CREATE_PLATFORM_VOUCHER');
        }
        if (payload.shopId && Number(payload.shopId) !== Number(shopId)) {
          throw createMockHttpError(403, 'Bạn chỉ được tạo voucher cho cửa hàng của mình', 'FORBIDDEN_SHOP_ACCESS');
        }

        const pStore = getMockPromotionStore();
        const cleanCode = String(payload.code || '').trim().toUpperCase();
        const dup = pStore.promotions.some((p) =>
          (p.vouchers || []).some((v) => v.code.toUpperCase() === cleanCode)
        );
        if (dup) {
          throw createMockHttpError(409, `Mã voucher "${cleanCode}" đã tồn tại`, 'VOUCHER_CODE_EXISTS');
        }

        const nextPromoId = pStore.promotions.reduce((m, p) => Math.max(m, p.id), 0) + 1;
        const maxVoucherId = pStore.promotions
          .flatMap((p) => p.vouchers || [])
          .reduce((m, v) => Math.max(m, v.id), 0);

        const dishIds = payload.applicableDishIds || (payload.dishId ? [Number(payload.dishId)] : []);
        const scope = payload.applicableScope || (dishIds.length > 0 ? 'SELECTED_DISHES' : 'SHOP_ALL');

        const created = {
          id: nextPromoId,
          name: payload.name.trim(),
          description: payload.description?.trim() || '',
          promotionType: payload.promotionType || (payload.discountMode === 'PERCENT' ? 'PERCENTAGE' : 'FIXED_AMOUNT'),
          discountMode: payload.discountMode,
          discountValue: Number(payload.discountValue),
          maxDiscount: payload.maxDiscount != null && payload.maxDiscount !== '' ? Number(payload.maxDiscount) : null,
          minOrderValue: Number(payload.minOrderValue || 0),
          startDate: new Date(payload.startDate).toISOString(),
          endDate: new Date(payload.endDate).toISOString(),
          usageLimit: payload.usageLimit ? Number(payload.usageLimit) : null,
          usedCount: 0,
          status: payload.status || 'ACTIVE',
          fundingSource: 'STORE',
          creatorRole: 'SELLER',
          applicableScope: scope,
          applicableShopIds: [],
          applicableCategoryIds: [],
          applicableDishIds: scope === 'SELECTED_DISHES' ? dishIds : [],
          shopId,
          dishId: scope === 'SELECTED_DISHES' && dishIds.length === 1 ? dishIds[0] : null,
          terms: payload.terms?.trim() || '',
          vouchers: [
            {
              id: maxVoucherId + 1,
              code: cleanCode,
              usageLimit: payload.usageLimit ? Number(payload.usageLimit) : null,
              usedCount: 0,
              perUserLimit: Number(payload.perUserLimit || 1),
              status: payload.status || 'ACTIVE',
            },
          ],
        };
        pStore.promotions.unshift(created);
        return {
          success: true,
          message: 'Tạo voucher cửa hàng thành công',
          data: buildMockPromoEnrichedList([created], 'STORE')[0],
        };
      }
    );
  },

  sellerUpdatePromotion(id, payload) {
    return withPromoFallback(
      () => axiosClient.put(`/seller/promotions/${id}`, payload),
      () => {
        const { shop } = resolveMockSellerContext();
        const pStore = getMockPromotionStore();
        const promo = pStore.promotions.find((p) => p.id === Number(id));
        if (!promo) {
          throw createMockHttpError(404, 'Không tìm thấy voucher cửa hàng', 'PROMOTION_NOT_FOUND');
        }
        if (resolveMockFundingSource(promo) !== 'STORE' || Number(promo.shopId) !== Number(shop?.id)) {
          throw createMockHttpError(403, 'Bạn không có quyền chỉnh sửa voucher này', 'FORBIDDEN_VOUCHER_ACCESS');
        }
        Object.assign(promo, {
          name: payload.name ?? promo.name,
          description: payload.description ?? promo.description,
          discountMode: payload.discountMode ?? promo.discountMode,
          discountValue: payload.discountValue != null ? Number(payload.discountValue) : promo.discountValue,
          maxDiscount:
            payload.maxDiscount !== undefined
              ? payload.maxDiscount === null || payload.maxDiscount === ''
                ? null
                : Number(payload.maxDiscount)
              : promo.maxDiscount,
          minOrderValue: payload.minOrderValue != null ? Number(payload.minOrderValue) : promo.minOrderValue,
          startDate: payload.startDate ? new Date(payload.startDate).toISOString() : promo.startDate,
          endDate: payload.endDate ? new Date(payload.endDate).toISOString() : promo.endDate,
          usageLimit:
            payload.usageLimit !== undefined
              ? payload.usageLimit
                ? Number(payload.usageLimit)
                : null
              : promo.usageLimit,
          status: payload.status ?? promo.status,
          applicableScope: payload.applicableScope ?? promo.applicableScope,
          applicableDishIds: payload.applicableDishIds ?? promo.applicableDishIds,
          terms: payload.terms ?? promo.terms,
        });
        if (payload.status && promo.vouchers) {
          promo.vouchers.forEach((v) => {
            v.status = payload.status;
          });
        }
        return {
          success: true,
          message: 'Cập nhật voucher cửa hàng thành công',
          data: buildMockPromoEnrichedList([promo], 'STORE')[0],
        };
      }
    );
  },

  sellerUpdatePromotionStatus(id, status) {
    return withPromoFallback(
      () => axiosClient.patch(`/seller/promotions/${id}/status`, { status }),
      () => this.sellerUpdatePromotion(id, { status })
    );
  },

  sellerDeletePromotion(id) {
    return withPromoFallback(
      () => axiosClient.delete(`/seller/promotions/${id}`),
      () => {
        const { shop } = resolveMockSellerContext();
        const pStore = getMockPromotionStore();
        const idx = pStore.promotions.findIndex((p) => p.id === Number(id));
        if (idx === -1) {
          throw createMockHttpError(404, 'Không tìm thấy voucher cửa hàng', 'PROMOTION_NOT_FOUND');
        }
        const promo = pStore.promotions[idx];
        if (resolveMockFundingSource(promo) !== 'STORE' || Number(promo.shopId) !== Number(shop?.id)) {
          throw createMockHttpError(403, 'Bạn không có quyền xóa voucher này', 'FORBIDDEN_VOUCHER_ACCESS');
        }
        const vIds = new Set((promo.vouchers || []).map((v) => v.id));
        const hasUsage = pStore.usages.some((u) => vIds.has(u.voucherId));
        if (hasUsage) {
          promo.status = 'PAUSED';
          return {
            success: true,
            message: 'Voucher đã có lượt sử dụng nên được chuyển sang tạm ngừng',
            data: { action: 'PAUSED', promotion: promo },
          };
        }
        pStore.promotions.splice(idx, 1);
        return { success: true, message: 'Đã xóa voucher cửa hàng', data: { action: 'DELETED', id } };
      }
    );
  },
};
