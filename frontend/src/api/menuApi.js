import axiosClient, { USE_MOCK } from './axiosClient';
import { getMockAdminStore } from '../mocks/mockSessionStore';
import { mergeDishWithLocalImage, mergeShopWithMedia } from '../utils/shopMediaStorage';
import {
  getCurrentStoredCustomer,
  readLocalFavoriteIds,
  sortDishesWithFavorites,
} from './favoriteApi';

export const DISH_IMAGE_BY_ID = {
  1: '/database/anh/com-tam-suon.jpg',
  2: '/database/anh/com-tam-bi-cha.jpg',
  3: '/database/anh/com-ga-xoi-mo.jpg',
  4: '/database/anh/com-rang-dua-bo.jpg',
  5: '/database/anh/bun-cha.webp',
  6: '/database/anh/bun-bo-hue.png',
  7: '/database/anh/nuoc-chanh.webp',
  8: '/database/anh/tra-dao-cam-sa.webp',
  9: '/database/anh/che-khuc-bach.webp',
  10: '/database/anh/nem-ran.jpg',
  11: '/database/anh/pho-bo-tai.jpg',
  12: '/database/anh/pho-ga.webp',
  13: '/database/anh/mi-xao-hai-san.jpg',
  14: '/database/anh/tra-sua-tran-chau.jpg',
  15: '/database/anh/ca-phe-sua-da.webp',
  16: '/database/anh/sinh-to-bo.jpg',
  17: '/database/anh/banh-flan.webp',
  18: '/database/anh/khoai-tay-chien.jpg',
  19: '/database/anh/goi-cuon.jpg',
  20: '/database/anh/com-chien-duong-chau.jpg',
  21: '/database/anh/bun-rieu.jpg',
};

export const getDishImageFallback = (dishId, currentImage) =>
  currentImage || DISH_IMAGE_BY_ID[Number(dishId)] || null;

// ---- Dữ liệu giả: trả về cùng dạng với API thật của BE2 ({ items, pagination }) ----
const paginate = (rows, params = {}) => {
  const page = Number(params.page) || 1;
  const limit = Number(params.limit) || 10;
  return {
    items: rows.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / limit)) },
  };
};

const enrichDishItem = (d) => {
  if (!d) return d;
  const withImg = mergeDishWithLocalImage(d);
  return {
    ...withImg,
    shop: withImg.shop ? mergeShopWithMedia(withImg.shop) : null,
  };
};

const enrichDishResponse = (res) => {
  if (!res?.data) return res;
  if (Array.isArray(res.data)) {
    return { ...res, data: res.data.map(enrichDishItem) };
  }
  if (Array.isArray(res.data.items)) {
    return { ...res, data: { ...res.data, items: res.data.items.map(enrichDishItem) } };
  }
  return { ...res, data: enrichDishItem(res.data) };
};

const enrichShopResponse = (res) => {
  if (!res?.data) return res;
  if (Array.isArray(res.data)) {
    return { ...res, data: res.data.map(mergeShopWithMedia) };
  }
  if (Array.isArray(res.data.items)) {
    return { ...res, data: { ...res.data, items: res.data.items.map(mergeShopWithMedia) } };
  }
  return { ...res, data: mergeShopWithMedia(res.data) };
};

const openShops = () => getMockAdminStore().shops.filter((s) => s.status === 'OPEN');

const toMockDish = (d) => {
  const store = getMockAdminStore();
  const category = store.categories.find((c) => c.id === d.categoryId);
  const shop = store.shops.find((s) => s.id === d.shopId);
  return enrichDishItem({
    id: d.id,
    name: d.name,
    description: d.description,
    price: d.price,
    image: d.image || DISH_IMAGE_BY_ID[d.id] || null,
    status: d.status,
    category: category ? { id: category.id, name: category.name } : null,
    shop: shop
      ? mergeShopWithMedia({
          id: shop.id,
          name: shop.name,
          address: shop.address,
          openingHours: shop.openingHours,
          status: shop.status,
        })
      : null,
  });
};

let mockCartItems = [];

const buildMockCartResponse = () => {
  const totalAmount = mockCartItems.reduce(
    (sum, it) => sum + Number(it.dish?.price || 0) * (Number(it.quantity) || 1),
    0
  );
  return { items: mockCartItems, totalAmount, subtotal: totalAmount };
};

export const menuApi = {
  async getCategories() {
    if (USE_MOCK) return { success: true, data: getMockAdminStore().categories };
    return axiosClient.get('/categories');
  },
  async getDishes(params = {}) {
    if (USE_MOCK) {
      const store = getMockAdminStore();
      const ids = openShops().map((s) => s.id);
      const kw = (params.keyword || '').trim().toLowerCase();
      const rows = store.dishes
        .filter((d) => d.status === 'AVAILABLE' && ids.includes(d.shopId))
        .filter((d) => !params.categoryId || d.categoryId === Number(params.categoryId))
        .filter((d) => !params.shopId || d.shopId === Number(params.shopId))
        .filter((d) => !kw || d.name.toLowerCase().includes(kw))
        .map(toMockDish);
      const favIds = readLocalFavoriteIds(getCurrentStoredCustomer());
      return { success: true, data: paginate(sortDishesWithFavorites(rows, favIds), params) };
    }
    const res = await axiosClient.get('/dishes', { params });
    return enrichDishResponse(res);
  },
  async getDishById(id) {
    if (USE_MOCK) {
      const dish = getMockAdminStore().dishes.find((d) => d.id === Number(id));
      if (!dish) throw { errorCode: 'DISH_NOT_FOUND', message: 'Không tìm thấy món ăn' };
      return { success: true, data: toMockDish(dish) };
    }
    const res = await axiosClient.get(`/dishes/${id}`);
    return enrichDishResponse(res);
  },
  async getShops(params = {}) {
    if (USE_MOCK) {
      return { success: true, data: paginate(openShops().map(mergeShopWithMedia), params) };
    }
    const res = await axiosClient.get('/shops', { params });
    return enrichShopResponse(res);
  },
  async getShopById(id) {
    if (USE_MOCK) {
      const shop = openShops().find((s) => s.id === Number(id));
      if (!shop) throw { errorCode: 'SHOP_NOT_FOUND', message: 'Không tìm thấy cửa hàng' };
      return { success: true, data: mergeShopWithMedia(shop) };
    }
    const res = await axiosClient.get(`/shops/${id}`);
    return enrichShopResponse(res);
  },
  async getCart() {
    if (USE_MOCK) return { success: true, data: buildMockCartResponse() };
    return axiosClient.get('/carts');
  },
  async addToCart(payload) {
    if (USE_MOCK) {
      const store = getMockAdminStore();
      const dish = store.dishes.find((d) => d.id === Number(payload.dishId));
      if (!dish) throw { errorCode: 'DISH_NOT_FOUND', message: 'Không tìm thấy món ăn' };
      if (dish.status !== 'AVAILABLE') {
        throw { errorCode: 'DISH_OUT_OF_STOCK', message: 'Món ăn hiện đã tạm hết hàng' };
      }
      const shop = store.shops.find((s) => s.id === dish.shopId);
      if (shop && shop.status !== 'OPEN') {
        throw { errorCode: 'SHOP_CLOSED', message: 'Cửa hàng hiện đã đóng cửa, tạm ngừng nhận đơn' };
      }
      if (mockCartItems.length > 0 && mockCartItems[0].dish.shopId !== dish.shopId) {
        throw {
          errorCode: 'INVALID_SHOP',
          message: 'Không thể thêm món. Giỏ hàng chỉ được chứa các món từ cùng một cửa hàng.',
        };
      }
      const qty = Math.max(1, Number(payload.quantity) || 1);
      const existing = mockCartItems.find((it) => it.dishId === dish.id);
      if (existing) {
        existing.quantity += qty;
      } else {
        mockCartItems.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          dishId: dish.id,
          quantity: qty,
          dish: {
            ...dish,
            image: dish.image || DISH_IMAGE_BY_ID[dish.id] || null,
            shop: shop ? { id: shop.id, name: shop.name, status: shop.status } : null,
          },
        });
      }
      return { success: true, message: 'Đã thêm vào giỏ hàng', data: payload };
    }
    return axiosClient.post('/carts', payload);
  },
  async updateCartItem(itemId, quantity) {
    if (USE_MOCK) {
      const qty = Number(quantity);
      if (qty <= 0) {
        mockCartItems = mockCartItems.filter((it) => it.id !== Number(itemId));
      } else {
        mockCartItems = mockCartItems.map((it) =>
          it.id === Number(itemId) ? { ...it, quantity: qty } : it
        );
      }
      return { success: true, data: { id: itemId, quantity: qty } };
    }
    return axiosClient.patch(`/cart/items/${itemId}`, { quantity });
  },
  async removeFromCart(itemId) {
    if (USE_MOCK) {
      mockCartItems = mockCartItems.filter((it) => it.id !== Number(itemId));
      return { success: true };
    }
    return axiosClient.delete(`/cart/items/${itemId}`);
  },
  async clearCart() {
    if (USE_MOCK) {
      mockCartItems = [];
      return { success: true, message: 'Đã làm trống giỏ hàng' };
    }
    try {
      return await axiosClient.delete('/carts');
    } catch (err) {
      const isRouteMissing =
        err?.errorCode === 'NOT_FOUND' ||
        ((err?.response?.status === 404 || err?.status === 404) && !err?.errorCode);
      if (!isRouteMissing) throw err;

      const cartRes = await axiosClient.get('/carts');
      const items = cartRes?.data?.items || [];
      await Promise.all(items.map((it) => axiosClient.delete(`/cart/items/${it.id}`)));
      return { success: true, message: 'Đã làm trống giỏ hàng' };
    }
  },
  async createDish(shopId, payload) {
    if (USE_MOCK) return { success: true, data: payload };
    return axiosClient.post(`/shops/${shopId}/dishes`, payload);
  },
  async createReview(dishId, payload) {
    if (USE_MOCK) return { success: true, data: payload };
    return axiosClient.post(`/dishes/${dishId}/reviews`, payload);
  },
  async createCategory(payload) {
    if (USE_MOCK) return { success: true, data: { id: Date.now(), ...payload } };
    return axiosClient.post('/categories', { name: payload.name, description: payload.description || '' });
  },
  async updateCategory(id, payload) {
    if (USE_MOCK) return { success: true, data: { id, ...payload } };
    return axiosClient.put(`/categories/${id}`, { name: payload.name, description: payload.description || '' });
  },
  async deleteCategory(id) {
    if (USE_MOCK) return { success: true };
    return axiosClient.delete(`/categories/${id}`);
  },
};
