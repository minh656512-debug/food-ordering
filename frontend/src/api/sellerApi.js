import axiosClient, { USE_MOCK } from './axiosClient.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';
import { buildMockOrder, normalizeOrder } from './orderApi.js';

const SHOP_MEDIA_KEY = 'foodorder_shop_media';
const DISH_IMAGES_KEY = 'foodorder_dish_images';
const HIDDEN_DISHES_KEY = 'foodorder_hidden_dishes';

const readMap = (key) => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeMap = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Bỏ qua lỗi bộ nhớ / chế độ ẩn danh
  }
};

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

const mergeShopMedia = (shop) => {
  if (!shop) return null;
  const media = readMap(SHOP_MEDIA_KEY)[shop.id] || {};
  return {
    ...shop,
    avatar: media.avatar || shop.avatar || '',
    cover: media.cover || shop.cover || '',
    cuisineType: media.cuisineType || shop.cuisineType || '',
    licenseImage: media.licenseImage || shop.licenseImage || '',
  };
};

const mergeDish = (dish, categories = []) => {
  const imgMap = readMap(DISH_IMAGES_KEY);
  const catId = dish.categoryId ?? dish.category?.id ?? dish.DANH_MUCMaDanhMuc;
  const cat = dish.category || categories.find((c) => c.id === catId) || null;
  return {
    ...dish,
    categoryId: catId,
    category: cat ? { id: cat.id, name: cat.name } : null,
    image: imgMap[dish.id] || dish.image || '',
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

const resolveDatePreset = (preset) => {
  const now = new Date();
  const today = localIsoDate(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: localIsoDate(start), to: today };
  }
  // Mặc định 7 ngày qua
  const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  return { from: localIsoDate(weekAgo), to: today };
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
    return withFallback(
      async () => {
        const res = await axiosClient.put('/seller/shop', {
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          description: description?.trim() || '',
          openingHours: openingHours?.trim() || '',
        });
        const shop = res?.data;
        if (shop?.id) {
          const media = readMap(SHOP_MEDIA_KEY);
          media[shop.id] = { ...(media[shop.id] || {}), ...(avatar !== undefined ? { avatar } : {}), ...(cover !== undefined ? { cover } : {}) };
          writeMap(SHOP_MEDIA_KEY, media);
        }
        return { success: true, message: res?.message || 'Cập nhật thông tin cửa hàng thành công', data: mergeShopMedia(shop) };
      },
      () => {
        const { shop } = getCurrentSellerContext();
        if (!shop) throw createMockHttpError(404, 'Bạn chưa đăng ký cửa hàng', 'SHOP_NOT_FOUND');
        if (shop.status === 'PENDING_APPROVAL' || shop.status === 'REJECTED') {
          throw createMockHttpError(403, 'Cửa hàng chưa được Admin phê duyệt nên chưa thể chỉnh sửa', 'SHOP_NOT_APPROVED');
        }
        shop.name = name.trim();
        shop.address = address.trim();
        shop.phone = phone.trim();
        shop.description = description?.trim() || '';
        shop.openingHours = openingHours?.trim() || '';
        const media = readMap(SHOP_MEDIA_KEY);
        media[shop.id] = { ...(media[shop.id] || {}), ...(avatar !== undefined ? { avatar } : {}), ...(cover !== undefined ? { cover } : {}) };
        writeMap(SHOP_MEDIA_KEY, media);
        return { success: true, message: 'Cập nhật thông tin cửa hàng thành công', data: mergeShopMedia(shop) };
      }
    );
  },

  async changeMyShopStatus(status) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch('/seller/shop/status', { status });
        return { success: true, message: res?.message, data: mergeShopMedia(res?.data) };
      },
      () => {
        const { shop } = getCurrentSellerContext();
        if (!shop) throw createMockHttpError(404, 'Bạn chưa đăng ký cửa hàng', 'SHOP_NOT_FOUND');
        if (shop.status === 'PENDING_APPROVAL' || shop.status === 'REJECTED') {
          throw createMockHttpError(403, 'Cửa hàng chưa được duyệt', 'SHOP_NOT_APPROVED');
        }
        shop.status = status;
        return {
          success: true,
          message: status === 'OPEN' ? 'Cửa hàng đã mở cửa đón khách' : 'Cửa hàng đã chuyển sang tạm nghỉ',
          data: mergeShopMedia(shop),
        };
      }
    );
  },

  async registerShop({ name, address, phone, cuisineType, description, openingHours, licenseImage }) {
    const cleanDesc = [cuisineType ? `Loại hình: ${cuisineType}.` : '', description?.trim() || '']
      .filter(Boolean)
      .join(' ');

    return withFallback(
      async () => {
        const res = await axiosClient.post('/shops', {
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          description: cleanDesc,
          openingHours: openingHours?.trim() || '07:00 - 21:00',
        });
        const created = res?.data;
        if (created?.id) {
          const media = readMap(SHOP_MEDIA_KEY);
          media[created.id] = { ...(media[created.id] || {}), cuisineType: cuisineType || '', licenseImage: licenseImage || '' };
          writeMap(SHOP_MEDIA_KEY, media);
        }
        return { success: true, message: res?.message, data: mergeShopMedia(created) };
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
            phone: phone.trim(),
            accountId: nextAccId,
          };
          s.sellers.push(targetSeller);
        }

        if (existingShop && existingShop.status === 'REJECTED') {
          existingShop.name = name.trim();
          existingShop.address = address.trim();
          existingShop.phone = phone.trim();
          existingShop.description = cleanDesc;
          existingShop.openingHours = openingHours?.trim() || '07:00 - 21:00';
          existingShop.status = 'PENDING_APPROVAL';
          existingShop.rejectReason = null;
          existingShop.createdAt = new Date().toISOString();

          const media = readMap(SHOP_MEDIA_KEY);
          media[existingShop.id] = { ...(media[existingShop.id] || {}), cuisineType: cuisineType || '', licenseImage: licenseImage || '' };
          writeMap(SHOP_MEDIA_KEY, media);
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
          phone: phone.trim(),
          description: cleanDesc,
          openingHours: openingHours?.trim() || '07:00 - 21:00',
          status: 'PENDING_APPROVAL',
          rejectReason: null,
          createdAt: new Date().toISOString(),
          sellerId: targetSeller.id,
        };
        s.shops.push(createdShop);
        const media = readMap(SHOP_MEDIA_KEY);
        media[nextShopId] = { cuisineType: cuisineType || '', licenseImage: licenseImage || '' };
        writeMap(SHOP_MEDIA_KEY, media);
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
        s.dishes.splice(idx, 1);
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
  async getShopRevenue(preset = '7days') {
    const { from, to } = resolveDatePreset(preset);

    return withFallback(
      async () => {
        const shopRes = await axiosClient.get('/seller/shop');
        const shop = shopRes?.data;
        if (!shop?.id) throw createMockHttpError(404, 'Chưa có cửa hàng', 'SHOP_NOT_FOUND');

        const [revRes, histRes, activeRes] = await Promise.all([
          axiosClient.get(`/shops/${shop.id}/statistics/revenue`, {
            params: { groupBy: 'day', from, to },
          }),
          axiosClient.get('/seller/orders/history', { params: { page: 1, limit: 50, from, to } }).catch(() => null),
          axiosClient.get('/seller/orders', { params: { page: 1, limit: 50 } }).catch(() => null),
        ]);

        const raw = revRes?.data || {};
        const histItems = histRes?.data?.items || [];
        const activeItems = (activeRes?.data?.items || []).filter((o) => {
          const dStr = localIsoDate(new Date(o.createdAt));
          return dStr >= from && dStr <= to;
        });

        const allIds = new Map();
        [...histItems, ...activeItems].forEach((o) => allIds.set(o.id, o));
        const allPeriodOrders = [...allIds.values()];
        const cancelledCount = allPeriodOrders.filter((o) => o.status === 'CANCELLED' || o.status === 'REJECTED').length;
        const cancelRate = allPeriodOrders.length > 0 ? (cancelledCount / allPeriodOrders.length) * 100 : 0;

        return {
          success: true,
          data: {
            shopName: shop.name,
            range: { from, to },
            summary: {
              totalRevenue: raw.summary?.totalRevenue || 0,
              totalOrders: raw.summary?.totalOrders || 0,
              averageOrderValue: raw.summary?.averageOrderValue || 0,
              cancelledOrders: cancelledCount,
              cancelRate: Number(cancelRate.toFixed(1)),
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

        const completedPaid = periodOrders.filter((o) => {
          if (o.status !== 'COMPLETED') return false;
          const p = s.payments.find((pay) => pay.orderId === o.id);
          return p?.status === 'PAID' && !s.localApprovedRefunds[o.id];
        });

        const cancelledCount = periodOrders.filter(
          (o) => o.status === 'CANCELLED' || o.status === 'REJECTED'
        ).length;
        const totalRevenue = completedPaid.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
        const totalOrders = completedPaid.length;
        const averageOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
        const cancelRate =
          periodOrders.length > 0 ? Number(((cancelledCount / periodOrders.length) * 100).toFixed(1)) : 0;

        const dayMap = new Map();
        completedPaid.forEach((o) => {
          const day = localIsoDate(new Date(o.createdAt));
          const cur = dayMap.get(day) || { period: day, revenue: 0, orders: 0 };
          cur.revenue += Number(o.totalAmount || 0);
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
        });

        const topDishes = [...dishStats.values()]
          .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
          .slice(0, 6);

        return {
          success: true,
          data: {
            shopName: shop?.name || 'Cửa hàng của bạn',
            range: { from, to },
            summary: {
              totalRevenue,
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
};
