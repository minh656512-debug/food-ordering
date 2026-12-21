import axios from 'axios';
import axiosClient, { USE_MOCK } from './axiosClient.js';
import { resolveApiBaseUrl } from '../utils/apiUrl.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';
import { buildMockOrder, normalizeOrder } from './orderApi.js';
import { getMockRefundsForOrder } from './refundApi.js';

import {
  DISH_IMAGES_KEY,
  readStorageMap,
  writeStorageMap,
  saveShopMedia,
  mergeShopWithMedia,
  mergeDishWithLocalImage,
  notifyShopUpdated,
} from '../utils/shopMediaStorage.js';

const HIDDEN_DISHES_KEY = 'foodorder_hidden_dishes';
const readMap = readStorageMap;
const writeMap = writeStorageMap;
const normalizePhone = (phone) => String(phone || '').replace(/[\s.-]/g, '').trim();

const readCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem('currentUser') || 'null');
  } catch {
    return null;
  }
};

function getCurrentSellerContext() {
  const s = getMockAdminStore();
  const user = readCurrentUser();

  if (!user) {
    const seller = s.sellers[0];
    const shop = s.shops.find((sh) => sh.sellerId === seller.id) || s.shops[0];
    return { user: null, seller, shop };
  }

  let acc =
    s.accounts.find((a) => a.id === user.accountId) ||
    s.accounts.find((a) => a.username === user.username);

  let seller = acc ? s.sellers.find((se) => se.accountId === acc.id) : null;
  if (!seller && user.role === 'SELLER') {
    // Tài khoản seller mới đăng ký chưa có trong seed
    const nextAccId = acc?.id || user.accountId || s.accounts.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    if (!acc) {
      acc = {
        id: nextAccId,
        username: user.username,
        role: 'SELLER',
        status: 'PENDING_APPROVAL',
        createdAt: new Date().toISOString(),
      };
      s.accounts.push(acc);
    }
    seller = {
      id: s.sellers.reduce((m, se) => Math.max(m, se.id), 0) + 1,
      fullName: user.fullName || user.username,
      email: `${user.username}@foodorder.vn`,
      phone: '0909000000',
      accountId: acc.id,
    };
    s.sellers.push(seller);
  }

  if (!seller) seller = s.sellers[0];
  const sellerShops = s.shops.filter((sh) => sh.sellerId === seller.id);
  const shop = sellerShops.length > 0 ? sellerShops[sellerShops.length - 1] : null;
  return { user, seller, shop };
}

const mergeShopMedia = (shop) => mergeShopWithMedia(shop);

const mergeDish = (dish, categories = []) => {
  const withImg = mergeDishWithLocalImage(dish);
  const catId = withImg.categoryId ?? withImg.category?.id ?? withImg.DANH_MUCMaDanhMuc;
  const cat = withImg.category || categories.find((c) => c.id === catId) || null;
  return {
    ...withImg,
    categoryId: catId,
    category: cat ? { id: cat.id, name: cat.name } : null,
  };
};

async function withFallback(real, mock) {
  if (USE_MOCK) return { ...mock(), fromMock: true };
  try {
    return await real();
  } catch (err) {
    if (!isNetworkFallbackError(err)) throw err;
    return { ...mock(), fromMock: true };
  }
}

const localIsoDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const resolveRevenueDateRange = (preset = '7days', customRange = {}) => {
  const now = new Date();
  const today = localIsoDate(now);
  if (preset === 'custom') {
    const start = customRange?.startDate || customRange?.from || today;
    const end = customRange?.endDate || customRange?.to || today;
    return start <= end ? { from: start, to: end } : { from: end, to: start };
  }
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: localIsoDate(start), to: today };
  }
  // Mặc định 7 ngày qua
  const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  return { from: localIsoDate(weekAgo), to: today };
};

const parseFilenameFromDisposition = (disposition, fallback) => {
  if (!disposition) return fallback;
  const utfMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].replace(/["']/g, '').trim());
    } catch {
      return utfMatch[1].replace(/["']/g, '').trim();
    }
  }
  const simpleMatch = disposition.match(/filename="?([^";]+)"?/i);
  return simpleMatch?.[1]?.trim() || fallback;
};

const parseBlobErrorPayload = async (error) => {
  const data = error?.response?.data;
  if (!data) return null;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      const text = await data.text();
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  if (typeof data === 'object') return data;
  return null;
};

export const sellerApi = {
  // -------------------------------------------------------------------------
  // Thông tin & Đăng ký cửa hàng (Use Case 13 & 14)
  // -------------------------------------------------------------------------
  async getMyShop() {
    return withFallback(
      async () => {
        try {
          const res = await axiosClient.get('/seller/shop');
          return { success: true, data: mergeShopMedia(res?.data) };
        } catch (err) {
          if (err?.errorCode === 'SHOP_NOT_FOUND') {
            return { success: true, data: null };
          }
          throw err;
        }
      },
      () => {
        const { shop } = getCurrentSellerContext();
        return { success: true, data: mergeShopMedia(shop) };
      }
    );
  },

  async updateMyShop({ name, address, phone, description, openingHours, avatar, cover }) {
    const cleanPhone = normalizePhone(phone);
    return withFallback(
      async () => {
        const res = await axiosClient.put('/seller/shop', {
          name: name.trim(),
          address: address.trim(),
          phone: cleanPhone,
          description: description?.trim() || '',
          openingHours: openingHours?.trim() || '',
        });
        const shop = res?.data;
        let mediaOk = true;
        if (shop?.id) {
          const saved = saveShopMedia(shop.id, {
            ...(avatar !== undefined ? { avatar } : {}),
            ...(cover !== undefined ? { cover } : {}),
          });
          mediaOk = saved.ok;

          const mockStore = getMockAdminStore();
          const mockTarget = mockStore.shops.find((sh) => Number(sh.id) === Number(shop.id));
          if (mockTarget) {
            Object.assign(mockTarget, {
              name: shop.name,
              address: shop.address,
              phone: shop.phone,
              description: shop.description,
              openingHours: shop.openingHours,
              status: shop.status,
            });
          }
        }
        const merged = mergeShopMedia(shop);
        notifyShopUpdated(merged);
        return {
          success: true,
          message: res?.message || 'Cập nhật thông tin cửa hàng thành công',
          data: merged,
          ...(mediaOk
            ? {}
            : {
                mediaWarning:
                  'Đã lưu thông tin văn bản, nhưng bộ nhớ trình duyệt đầy nên chưa lưu được ảnh cửa hàng.',
              }),
        };
      },
      () => {
        const { shop } = getCurrentSellerContext();
        if (!shop) throw createMockHttpError(404, 'Bạn chưa đăng ký cửa hàng', 'SHOP_NOT_FOUND');
        if (shop.status === 'PENDING_APPROVAL' || shop.status === 'REJECTED') {
          throw createMockHttpError(403, 'Cửa hàng chưa được Admin phê duyệt nên chưa thể chỉnh sửa', 'SHOP_NOT_APPROVED');
        }
        shop.name = name.trim();
        shop.address = address.trim();
        shop.phone = cleanPhone;
        shop.description = description?.trim() || '';
        shop.openingHours = openingHours?.trim() || '';
        const saved = saveShopMedia(shop.id, {
          ...(avatar !== undefined ? { avatar } : {}),
          ...(cover !== undefined ? { cover } : {}),
        });
        const merged = mergeShopMedia(shop);
        notifyShopUpdated(merged);
        return {
          success: true,
          message: 'Cập nhật thông tin cửa hàng thành công',
          data: merged,
          ...(saved.ok
            ? {}
            : {
                mediaWarning:
                  'Đã lưu thông tin văn bản, nhưng ảnh vượt giới hạn bộ nhớ trình duyệt nên chưa lưu được.',
              }),
        };
      }
    );
  },

  async changeMyShopStatus(status) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch('/seller/shop/status', { status });
        const shop = res?.data;
        if (shop?.id) {
          const mockTarget = getMockAdminStore().shops.find((sh) => Number(sh.id) === Number(shop.id));
          if (mockTarget) mockTarget.status = shop.status;
        }
        const merged = mergeShopMedia(shop);
        notifyShopUpdated(merged);
        return { success: true, message: res?.message, data: merged };
      },
      () => {
        const { shop } = getCurrentSellerContext();
        if (!shop) throw createMockHttpError(404, 'Bạn chưa đăng ký cửa hàng', 'SHOP_NOT_FOUND');
        if (shop.status === 'PENDING_APPROVAL' || shop.status === 'REJECTED') {
          throw createMockHttpError(403, 'Cửa hàng chưa được duyệt', 'SHOP_NOT_APPROVED');
        }
        shop.status = status;
        const merged = mergeShopMedia(shop);
        notifyShopUpdated(merged);
        return {
          success: true,
          message: status === 'OPEN' ? 'Cửa hàng đã mở cửa đón khách' : 'Cửa hàng đã chuyển sang tạm nghỉ',
          data: merged,
        };
      }
    );
  },

  async registerShop({ name, address, phone, cuisineType, description, openingHours, licenseImage }) {
    const cleanPhone = normalizePhone(phone);
    const cleanDesc = [cuisineType ? `Loại hình: ${cuisineType}.` : '', description?.trim() || '']
      .filter(Boolean)
      .join(' ');

    return withFallback(
      async () => {
        const res = await axiosClient.post('/shops', {
          name: name.trim(),
          address: address.trim(),
          phone: cleanPhone,
          description: cleanDesc,
          openingHours: openingHours?.trim() || '07:00 - 21:00',
        });
        const created = res?.data;
        if (created?.id) {
          saveShopMedia(created.id, {
            cuisineType: cuisineType || '',
            licenseImage: licenseImage || '',
          });
        }
        const merged = mergeShopMedia(created);
        notifyShopUpdated(merged);
        return { success: true, message: res?.message, data: merged };
      },
      () => {
        const s = getMockAdminStore();
        const ctx = getCurrentSellerContext();
        let targetSeller = ctx.seller;
        const existingShop = ctx.shop;

        // Nếu tài khoản hiện tại đang có quán OPEN (ví dụ thử gửi đăng ký quán mới từ màn demo),
        // tạo hồ sơ người bán phụ để đồng bộ thẳng sang danh sách Chờ duyệt của Admin mà không làm mất quán đang mở.
        if (existingShop && existingShop.status !== 'REJECTED') {
          const nextAccId = s.accounts.reduce((m, a) => Math.max(m, a.id), 0) + 1;
          const nextSellerId = s.sellers.reduce((m, se) => Math.max(m, se.id), 0) + 1;
          const baseUser = ctx.user?.username || 'seller';
          s.accounts.push({
            id: nextAccId,
            username: `${baseUser}_moi_${nextSellerId}`,
            role: 'SELLER',
            status: 'PENDING_APPROVAL',
            createdAt: new Date().toISOString(),
          });
          targetSeller = {
            id: nextSellerId,
            fullName: ctx.user?.fullName || ctx.seller?.fullName || 'Chủ quán mới',
            email: ctx.seller?.email || `${baseUser}${nextSellerId}@foodorder.vn`,
            phone: cleanPhone,
            accountId: nextAccId,
          };
          s.sellers.push(targetSeller);
        }

        if (existingShop && existingShop.status === 'REJECTED') {
          existingShop.name = name.trim();
          existingShop.address = address.trim();
          existingShop.phone = cleanPhone;
          existingShop.description = cleanDesc;
          existingShop.openingHours = openingHours?.trim() || '07:00 - 21:00';
          existingShop.status = 'PENDING_APPROVAL';
          existingShop.rejectReason = null;
          existingShop.createdAt = new Date().toISOString();

          saveShopMedia(existingShop.id, {
            cuisineType: cuisineType || '',
            licenseImage: licenseImage || '',
          });
          return {
            success: true,
            message: 'Đã gửi lại yêu cầu đăng ký cửa hàng, vui lòng chờ Admin duyệt',
            data: mergeShopMedia(existingShop),
          };
        }

        const nextShopId = s.shops.reduce((m, sh) => Math.max(m, sh.id), 0) + 1;
        const createdShop = {
          id: nextShopId,
          name: name.trim(),
          address: address.trim(),
          phone: cleanPhone,
          description: cleanDesc,
          openingHours: openingHours?.trim() || '07:00 - 21:00',
          status: 'PENDING_APPROVAL',
          rejectReason: null,
          createdAt: new Date().toISOString(),
          sellerId: targetSeller.id,
        };
        s.shops.push(createdShop);
        saveShopMedia(nextShopId, {
          cuisineType: cuisineType || '',
          licenseImage: licenseImage || '',
        });
        return {
          success: true,
          message: 'Đã gửi yêu cầu đăng ký mở quán, hồ sơ đã đồng bộ sang Admin duyệt',
          data: mergeShopMedia(createdShop),
        };
      }
    );
  },

  // -------------------------------------------------------------------------
  // Thực đơn của quán (Use Case 15)
  // -------------------------------------------------------------------------
  async getMyMenu() {
    return withFallback(
      async () => {
        const [shopRes, catRes] = await Promise.all([
          axiosClient.get('/seller/shop').catch(() => null),
          axiosClient.get('/categories'),
        ]);
        const shop = shopRes?.data || null;
        const categories = Array.isArray(catRes?.data) ? catRes.data : catRes?.data?.items || [];

        const dishRes = shop?.id
          ? await axiosClient.get('/dishes', { params: { shopId: shop.id, page: 1, limit: 50 } })
          : { data: { items: [] } };
        const publicDishes = Array.isArray(dishRes?.data) ? dishRes.data : dishRes?.data?.items || [];

        // Ghép thêm món tạm hết (UNAVAILABLE) đã lưu riêng vì GET /dishes công khai ẩn món hết hàng
        const hiddenMap = readMap(HIDDEN_DISHES_KEY);
        const shopHidden = Object.values(hiddenMap).filter((d) => !shop?.id || d.shopId === shop.id);
        const byId = new Map(publicDishes.map((d) => [d.id, d]));
        shopHidden.forEach((d) => {
          if (!byId.has(d.id)) byId.set(d.id, d);
        });

        return {
          success: true,
          data: {
            shop: mergeShopMedia(shop),
            categories,
            dishes: [...byId.values()].map((d) => mergeDish(d, categories)),
          },
        };
      },
      () => {
        const s = getMockAdminStore();
        const { shop } = getCurrentSellerContext();
        const shopId = shop?.id || 1;
        const dishes = s.dishes
          .filter((d) => d.shopId === shopId)
          .map((d) => mergeDish(d, s.categories));
        return {
          success: true,
          data: {
            shop: mergeShopMedia(shop),
            categories: s.categories,
            dishes,
          },
        };
      }
    );
  },

  async createDish({ name, description, price, categoryId, shopId, image, status = 'AVAILABLE' }) {
    const cleanImage = image && image.length <= 450 && !image.startsWith('data:') ? image : null;
    return withFallback(
      async () => {
        const res = await axiosClient.post('/dishes', {
          name: name.trim(),
          description: description?.trim() || '',
          price: Number(price),
          categoryId: Number(categoryId),
          shopId: Number(shopId),
          status,
          image: cleanImage,
        });
        const created = res?.data;
        if (created?.id && image) {
          const imgs = readMap(DISH_IMAGES_KEY);
          imgs[created.id] = image;
          writeMap(DISH_IMAGES_KEY, imgs);
        }
        if (created?.id && status === 'UNAVAILABLE') {
          const hidden = readMap(HIDDEN_DISHES_KEY);
          hidden[created.id] = created;
          writeMap(HIDDEN_DISHES_KEY, hidden);
        }
        notifyShopUpdated({ id: Number(shopId) });
        return { success: true, message: 'Đã thêm món mới', data: mergeDish(created) };
      },
      () => {
        const s = getMockAdminStore();
        const { shop } = getCurrentSellerContext();
        const targetShopId = Number(shopId) || shop?.id || 1;
        const nextId = s.dishes.reduce((m, d) => Math.max(m, d.id), 0) + 1;
        const dish = {
          id: nextId,
          name: name.trim(),
          description: description?.trim() || '',
          price: Number(price),
          categoryId: Number(categoryId),
          shopId: targetShopId,
          status,
          image: cleanImage || '',
        };
        s.dishes.unshift(dish);
        if (image) {
          const imgs = readMap(DISH_IMAGES_KEY);
          imgs[nextId] = image;
          writeMap(DISH_IMAGES_KEY, imgs);
        }
        notifyShopUpdated({ id: targetShopId });
        return { success: true, message: 'Đã thêm món mới', data: mergeDish(dish, s.categories) };
      }
    );
  },

  async updateDish(dishId, { name, description, price, categoryId, image, status }) {
    const cleanImage = image && image.length <= 450 && !image.startsWith('data:') ? image : undefined;
    return withFallback(
      async () => {
        const body = {
          ...(name !== undefined && { name: name.trim() }),
          ...(description !== undefined && { description: description.trim() }),
          ...(price !== undefined && { price: Number(price) }),
          ...(categoryId !== undefined && { categoryId: Number(categoryId) }),
          ...(status !== undefined && { status }),
          ...(cleanImage !== undefined && { image: cleanImage }),
        };
        const res = await axiosClient.put(`/dishes/${dishId}`, body);
        const updated = res?.data || { id: dishId, ...body };
        if (image !== undefined) {
          const imgs = readMap(DISH_IMAGES_KEY);
          if (image) imgs[dishId] = image;
          else delete imgs[dishId];
          writeMap(DISH_IMAGES_KEY, imgs);
        }
        const hidden = readMap(HIDDEN_DISHES_KEY);
        if (status === 'UNAVAILABLE') hidden[dishId] = updated;
        else if (status === 'AVAILABLE') delete hidden[dishId];
        writeMap(HIDDEN_DISHES_KEY, hidden);
        notifyShopUpdated({ id: updated?.shopId ?? updated?.shop?.id ?? null });
        return { success: true, message: 'Đã cập nhật món ăn', data: mergeDish(updated) };
      },
      () => {
        const s = getMockAdminStore();
        const dish = s.dishes.find((d) => d.id === Number(dishId));
        if (!dish) throw createMockHttpError(404, 'Không tìm thấy món ăn', 'DISH_NOT_FOUND');
        if (name !== undefined) dish.name = name.trim();
        if (description !== undefined) dish.description = description.trim();
        if (price !== undefined) dish.price = Number(price);
        if (categoryId !== undefined) dish.categoryId = Number(categoryId);
        if (status !== undefined) dish.status = status;
        if (image !== undefined) {
          dish.image = cleanImage || '';
          const imgs = readMap(DISH_IMAGES_KEY);
          if (image) imgs[dish.id] = image;
          else delete imgs[dish.id];
          writeMap(DISH_IMAGES_KEY, imgs);
        }
        notifyShopUpdated({ id: dish.shopId });
        return { success: true, message: 'Đã cập nhật món ăn', data: mergeDish(dish, s.categories) };
      }
    );
  },

  async deleteDish(dishId) {
    return withFallback(
      async () => {
        try {
          const res = await axiosClient.delete(`/dishes/${dishId}`);
          const imgs = readMap(DISH_IMAGES_KEY);
          delete imgs[dishId];
          writeMap(DISH_IMAGES_KEY, imgs);
          const hidden = readMap(HIDDEN_DISHES_KEY);
          delete hidden[dishId];
          writeMap(HIDDEN_DISHES_KEY, hidden);
          notifyShopUpdated(null);
          return res;
        } catch (err) {
          if (!isNetworkFallbackError(err)) {
            if (/foreign key|constraint/i.test(err?.message || '')) {
              throw createMockHttpError(409, 'Món đã nằm trong đơn hàng trước đó. Hãy tắt sang "Hết món" thay vì xóa.', 'DISH_IN_USE');
            }
          }
          throw err;
        }
      },
      () => {
        const s = getMockAdminStore();
        const idx = s.dishes.findIndex((d) => d.id === Number(dishId));
        if (idx === -1) throw createMockHttpError(404, 'Không tìm thấy món ăn', 'DISH_NOT_FOUND');
        const usedInOrder = s.orders.some((o) => o.items.some((it) => it.dishId === Number(dishId)));
        if (usedInOrder) {
          throw createMockHttpError(
            409,
            'Món đã phát sinh trong lịch sử đơn hàng. Hãy chuyển công tắc sang "Hết món" thay vì xóa.',
            'DISH_IN_USE'
          );
        }
        const removed = s.dishes[idx];
        s.dishes.splice(idx, 1);
        notifyShopUpdated({ id: removed.shopId });
        return { success: true, message: 'Đã xóa món ăn' };
      }
    );
  },

  // -------------------------------------------------------------------------
  // Lịch sử đơn hàng của quán (Use Case 17)
  // -------------------------------------------------------------------------
  async getOrderHistory({ status, from, to } = {}) {
    return withFallback(
      async () => {
        const res = await axiosClient.get('/seller/orders/history', {
          params: {
            page: 1,
            limit: 50,
            ...(status ? { status } : {}),
            ...(from ? { from } : {}),
            ...(to ? { to } : {}),
          },
        });
        const items = (res?.data?.items || []).map(normalizeOrder);
        return { success: true, data: { items } };
      },
      () => {
        const s = getMockAdminStore();
        const { shop } = getCurrentSellerContext();
        const shopId = shop?.id || 1;
        const finished = ['COMPLETED', 'CANCELLED', 'REJECTED'];

        let rows = s.orders
          .filter((o) => o.shopId === shopId && finished.includes(o.status))
          .filter((o) => (status ? o.status === status : true))
          .filter((o) => {
            if (!from && !to) return true;
            const dStr = localIsoDate(new Date(o.createdAt));
            if (from && dStr < from) return false;
            if (to && dStr > to) return false;
            return true;
          })
          .map(buildMockOrder);

        rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return { success: true, data: { items: rows } };
      }
    );
  },

  // -------------------------------------------------------------------------
  // Thống kê doanh thu cửa hàng (Use Case 19)
  // -------------------------------------------------------------------------
  async getShopRevenue(preset = '7days', customRange = {}) {
    const { from, to } = resolveRevenueDateRange(preset, customRange);

    return withFallback(
      async () => {
        const shopRes = await axiosClient.get('/seller/shop');
        const shop = shopRes?.data;
        if (!shop?.id) throw createMockHttpError(404, 'Chưa có cửa hàng', 'SHOP_NOT_FOUND');

        const revRes = await axiosClient.get(`/shops/${shop.id}/statistics/revenue`, {
          params: { groupBy: 'day', from, to },
        });
        const raw = revRes?.data || {};

        let cancelledCount = raw.summary?.cancelledOrders;
        let cancelRate = raw.summary?.cancelRate;

        // Fallback tương thích nếu backend cũ chưa trả cancelledOrders/cancelRate trực tiếp
        if (cancelledCount === undefined || cancelRate === undefined) {
          const [histRes, activeRes] = await Promise.all([
            axiosClient.get('/seller/orders/history', { params: { page: 1, limit: 50, from, to } }).catch(() => null),
            axiosClient.get('/seller/orders', { params: { page: 1, limit: 50 } }).catch(() => null),
          ]);
          const histItems = histRes?.data?.items || [];
          const activeItems = (activeRes?.data?.items || []).filter((o) => {
            const dStr = localIsoDate(new Date(o.createdAt));
            return dStr >= from && dStr <= to;
          });
          const allIds = new Map();
          [...histItems, ...activeItems].forEach((o) => allIds.set(o.id, o));
          const allPeriodOrders = [...allIds.values()];
          cancelledCount = allPeriodOrders.filter(
            (o) => o.status === 'CANCELLED' || o.status === 'REJECTED'
          ).length;
          cancelRate =
            allPeriodOrders.length > 0
              ? Number(((cancelledCount / allPeriodOrders.length) * 100).toFixed(1))
              : 0;
        }

        return {
          success: true,
          data: {
            shopName: raw.shopName || shop.name,
            range: raw.range || { from, to },
            summary: {
              totalRevenue: raw.summary?.totalRevenue || 0,
              grossFoodRevenue: raw.summary?.grossFoodRevenue,
              storeDiscountCost: raw.summary?.storeDiscountCost,
              commissionableRevenue: raw.summary?.commissionableRevenue,
              platformCommission: raw.summary?.platformCommission,
              refundedAmount: raw.summary?.refundedAmount ?? 0,
              storeRefundedAmount: raw.summary?.storeRefundedAmount ?? 0,
              commissionAdjusted: raw.summary?.commissionAdjusted ?? 0,
              refundCount: raw.summary?.refundCount ?? 0,
              commissionRate: raw.summary?.commissionRate ?? 3,
              totalOrders: raw.summary?.totalOrders || 0,
              averageOrderValue: raw.summary?.averageOrderValue || 0,
              totalAllOrders: raw.summary?.totalAllOrders,
              cancelledOrders: cancelledCount || 0,
              cancelRate: Number(cancelRate || 0),
            },
            series: raw.series || [],
            topDishes: raw.topDishes || [],
          },
        };
      },
      () => {
        const s = getMockAdminStore();
        const { shop } = getCurrentSellerContext();
        const shopId = shop?.id || 1;

        const periodOrders = s.orders.filter((o) => {
          if (o.shopId !== shopId) return false;
          const dStr = localIsoDate(new Date(o.createdAt));
          return dStr >= from && dStr <= to;
        });

        const getConfirmedRefunds = (order) =>
          getMockRefundsForOrder(order.id).filter((r) => r.status === 'REFUNDED');

        const completedPaid = periodOrders.filter((o) => {
          if (o.status !== 'COMPLETED') return false;
          const p = s.payments.find((pay) => pay.orderId === o.id);
          return p?.status === 'PAID' && !s.localApprovedRefunds[o.id];
        });

        const cancelledCount = periodOrders.filter(
          (o) => o.status === 'CANCELLED' || o.status === 'REJECTED'
        ).length;
        const evalOrderFinancials = (o) => {
          const confirmed = getConfirmedRefunds(o);
          const refundedFood = confirmed.reduce(
            (sum, r) => sum + Number(r.refundFoodAmount ?? r.approvedAmount ?? r.amount ?? 0),
            0
          );
          const refundedCommBase = confirmed.reduce(
            (sum, r) =>
              sum +
              Number(
                r.commissionableRefundBase ?? r.refundFoodAmount ?? r.approvedAmount ?? r.amount ?? 0
              ),
            0
          );

          const itemsSum = (o.items || []).reduce(
            (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
            0
          );
          const shippingFee = Math.max(0, Number(o.shippingFee || 0));
          const rawFoodSubtotal =
            Number(o.foodSubtotal || 0) > 0
              ? Number(o.foodSubtotal)
              : itemsSum > 0
                ? itemsSum
                : Math.max(
                    0,
                    Number(o.totalAmount || 0) + Number(o.platformDiscountAmount || 0) - shippingFee
                  );
          const foodSubtotal = Math.max(0, rawFoodSubtotal - refundedFood);
          const platformDiscount = Math.max(0, Number(o.platformDiscountAmount || 0));
          const storeDiscount =
            o.storeDiscountAmount !== undefined && o.storeDiscountAmount !== null
              ? Math.max(0, Number(o.storeDiscountAmount))
              : itemsSum > 0
                ? Math.max(0, itemsSum + shippingFee - Number(o.totalAmount || 0) - platformDiscount)
                : 0;
          const rawCommissionable = Math.max(0, rawFoodSubtotal - storeDiscount);
          const commissionable = Math.max(0, rawCommissionable - refundedCommBase);
          const rate = o.commissionRate !== undefined && o.commissionRate !== null ? Number(o.commissionRate) : 3;
          const platformCommission = Math.round((commissionable * rate) / 100);
          const storeNet = Math.max(0, commissionable - platformCommission);
          return { foodSubtotal, storeDiscount, commissionable, platformCommission, storeNet };
        };

        const allConfirmedRefundsInPeriod = periodOrders.flatMap(getConfirmedRefunds);
        const legacyRefundedOrders = periodOrders.filter((o) => {
          const p = s.payments.find((pay) => pay.orderId === o.id);
          return (p?.status === 'REFUNDED' || s.localApprovedRefunds[o.id]) && getConfirmedRefunds(o).length === 0;
        });
        const refundedAmount =
          allConfirmedRefundsInPeriod.reduce(
            (sum, r) => sum + Number(r.approvedAmount ?? r.amount ?? 0),
            0
          ) +
          legacyRefundedOrders.reduce((sum, o) => {
            const p = s.payments.find((pay) => pay.orderId === o.id);
            const r = s.refunds.find((x) => x.paymentId === p?.id);
            return sum + Number(s.localApprovedRefunds[o.id]?.amount ?? r?.amount ?? o.totalAmount ?? 0);
          }, 0);
        const storeRefundedAmount = allConfirmedRefundsInPeriod.reduce(
          (sum, r) => sum + Number(r.storeRefundAmount ?? 0),
          0
        );
        const commissionAdjusted = allConfirmedRefundsInPeriod.reduce(
          (sum, r) => sum + Number(r.commissionAdjustment ?? 0),
          0
        );
        const refundCount = allConfirmedRefundsInPeriod.length + legacyRefundedOrders.length;

        const financials = completedPaid.map((o) => ({ order: o, ...evalOrderFinancials(o) }));
        const grossFoodRevenue = financials.reduce((sum, f) => sum + f.foodSubtotal, 0);
        const storeDiscountCost = financials.reduce((sum, f) => sum + f.storeDiscount, 0);
        const commissionableRevenue = financials.reduce((sum, f) => sum + f.commissionable, 0);
        const platformCommission = financials.reduce((sum, f) => sum + f.platformCommission, 0);
        const totalRevenue = financials.reduce((sum, f) => sum + f.storeNet, 0);
        const totalOrders = completedPaid.length;
        const averageOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
        const cancelRate =
          periodOrders.length > 0 ? Number(((cancelledCount / periodOrders.length) * 100).toFixed(1)) : 0;

        const dayMap = new Map();
        financials.forEach(({ order: o, storeNet }) => {
          const day = localIsoDate(new Date(o.createdAt));
          const cur = dayMap.get(day) || { period: day, revenue: 0, orders: 0 };
          cur.revenue += storeNet;
          cur.orders += 1;
          dayMap.set(day, cur);
        });
        const series = [...dayMap.values()].sort((a, b) => a.period.localeCompare(b.period));

        const dishStats = new Map();
        completedPaid.forEach((o) => {
          o.items.forEach((it) => {
            const dish = s.dishes.find((d) => d.id === it.dishId);
            const cur = dishStats.get(it.dishId) || {
              dishId: it.dishId,
              name: dish?.name || `Món #${it.dishId}`,
              quantity: 0,
              revenue: 0,
            };
            cur.quantity += Number(it.quantity || 0);
            cur.revenue += Number(it.price || 0) * Number(it.quantity || 0);
            dishStats.set(it.dishId, cur);
          });
          getConfirmedRefunds(o).forEach((rf) => {
            (rf.refundItems || []).forEach((it) => {
              const entry = dishStats.get(Number(it.dishId));
              if (!entry) return;
              const qty = Math.max(0, Number(it.quantity || 0));
              const amt =
                Number(it.amount || 0) > 0
                  ? Number(it.amount)
                  : Number(it.unitPrice || 0) * qty;
              entry.quantity = Math.max(0, entry.quantity - qty);
              entry.revenue = Math.max(0, entry.revenue - amt);
            });
          });
        });

        const topDishes = [...dishStats.values()]
          .filter((d) => d.quantity > 0 || d.revenue > 0)
          .map((d) => ({
            ...d,
            averagePrice: d.quantity > 0 ? Math.round(d.revenue / d.quantity) : 0,
          }))
          .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
          .slice(0, 5);

        return {
          success: true,
          data: {
            shopName: shop?.name || 'Cửa hàng của bạn',
            range: { from, to },
            summary: {
              totalRevenue,
              grossFoodRevenue,
              storeDiscountCost,
              commissionableRevenue,
              platformCommission,
              refundedAmount,
              storeRefundedAmount,
              commissionAdjusted,
              refundCount,
              commissionRate: 3,
              totalOrders,
              averageOrderValue,
              cancelledOrders: cancelledCount,
              cancelRate,
            },
            series,
            topDishes,
          },
        };
      }
    );
  },

  async exportShopRevenueExcel({ startDate, endDate, preset } = {}) {
    const baseURL = axiosClient.defaults.baseURL || resolveApiBaseUrl();
    let token = null;
    try {
      token = localStorage.getItem('accessToken');
    } catch {
      token = null;
    }

    try {
      const response = await axios.get(`${baseURL}/seller/revenue/export`, {
        params: {
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          ...(preset ? { preset } : {}),
        },
        responseType: 'blob',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const disposition =
        response?.headers?.['content-disposition'] ||
        response?.headers?.['Content-Disposition'];
      const fallbackDate = endDate || startDate || localIsoDate(new Date());
      const fileName = parseFilenameFromDisposition(
        disposition,
        `ThongKeDoanhThu_${fallbackDate}.xlsx`
      );

      return { blob: response.data, fileName };
    } catch (error) {
      if (error?.response?.status === 401) {
        try {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('currentUser');
        } catch {}
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }

      const payload = await parseBlobErrorPayload(error);
      if (payload) {
        throw createMockHttpError(
          error.response?.status || 400,
          payload.message || 'Không thể xuất báo cáo Excel.',
          payload.errorCode || 'EXPORT_ERROR'
        );
      }

      if (!error?.response) {
        throw createMockHttpError(
          503,
          'Không thể kết nối máy chủ để xuất báo cáo Excel. Vui lòng kiểm tra backend và thử lại.',
          'BACKEND_UNREACHABLE'
        );
      }

      throw error;
    }
  },
};
