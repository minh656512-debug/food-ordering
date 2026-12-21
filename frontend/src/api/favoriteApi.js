import axiosClient, { USE_MOCK } from './axiosClient';
import { getMockAdminStore, isNetworkFallbackError } from '../mocks/mockSessionStore';
import { ROLES } from '../utils/constants';
import { mergeDishWithLocalImage, mergeShopWithMedia } from '../utils/shopMediaStorage';

const FAV_KEY_PREFIX = 'foodorder_fav_dishes_u_';

const isRouteUnavailableError = (err) => {
  if (!err) return false;
  if (err.errorCode === 'NOT_FOUND') return true;
  const status = err.response?.status ?? err.status;
  return status === 404 && !err.errorCode;
};

export const getCurrentStoredCustomer = () => {
  try {
    const token = localStorage.getItem('accessToken');
    const rawUser = localStorage.getItem('currentUser');
    if (!token || !rawUser) return null;
    const user = JSON.parse(rawUser);
    return user && user.role === ROLES.CUSTOMER ? user : null;
  } catch {
    return null;
  }
};

export const getCustomerScopeKey = (user) => {
  if (!user || user.role !== ROLES.CUSTOMER) return null;
  const identity = user.accountId ?? user.id ?? user.username;
  if (identity === undefined || identity === null || identity === '') return null;
  return `${FAV_KEY_PREFIX}${String(identity)}`;
};

export const normalizeDishIds = (ids) => {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    const id = Number(raw);
    if (Number.isInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
};

export const readLocalFavoriteIds = (user) => {
  const key = getCustomerScopeKey(user);
  if (!key) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return normalizeDishIds(parsed);
  } catch {
    return [];
  }
};

export const writeLocalFavoriteIds = (user, dishIds) => {
  const key = getCustomerScopeKey(user);
  if (!key) return [];
  const normalized = normalizeDishIds(dishIds);
  try {
    localStorage.setItem(key, JSON.stringify(normalized));
  } catch {
    // Bỏ qua lỗi bộ nhớ / chế độ ẩn danh
  }
  return normalized;
};

/**
 * Sắp xếp danh sách món ăn sao cho các món đã thả tim nhảy lên đầu danh sách
 * theo thứ tự mới thả tim nhất đứng trước; các món còn lại giữ nguyên thứ tự gốc.
 */
export const sortDishesWithFavorites = (dishes = [], favoriteDishIds = []) => {
  if (!Array.isArray(dishes) || dishes.length === 0) return [];
  const normalizedFavIds = normalizeDishIds(favoriteDishIds);
  if (normalizedFavIds.length === 0) return [...dishes];

  const rankMap = new Map(normalizedFavIds.map((id, idx) => [id, idx]));
  const favorites = [];
  const others = [];

  for (const dish of dishes) {
    const id = Number(dish?.id ?? dish?.MaMonAn);
    if (rankMap.has(id)) {
      favorites.push(dish);
    } else {
      others.push(dish);
    }
  }

  favorites.sort((a, b) => {
    const idA = Number(a?.id ?? a?.MaMonAn);
    const idB = Number(b?.id ?? b?.MaMonAn);
    return (rankMap.get(idA) ?? 0) - (rankMap.get(idB) ?? 0);
  });

  return [...favorites, ...others];
};

const buildMockFavoriteItems = (dishIds) => {
  const store = getMockAdminStore();
  const openShopMap = new Map(
    store.shops.filter((s) => s.status === 'OPEN').map((s) => [s.id, mergeShopWithMedia(s)])
  );
  const categoryMap = new Map(store.categories.map((c) => [c.id, c]));
  const dishMap = new Map(store.dishes.map((d) => [d.id, d]));

  const items = [];
  for (const dishId of dishIds) {
    const raw = dishMap.get(dishId);
    if (!raw || raw.status !== 'AVAILABLE') continue;
    const shop = openShopMap.get(raw.shopId);
    if (!shop) continue;
    const category = categoryMap.get(raw.categoryId);
    const dish = mergeDishWithLocalImage({
      ...raw,
      price: Number(raw.price),
      category: category ? { id: category.id, name: category.name } : null,
      shop: {
        id: shop.id,
        name: shop.name,
        address: shop.address,
        openingHours: shop.openingHours,
      },
      isFavorite: true,
    });
    items.push({ dishId, favoritedAt: null, dish });
  }
  return items;
};

export const favoriteApi = {
  async getMyFavorites(user = getCurrentStoredCustomer()) {
    if (!user || user.role !== ROLES.CUSTOMER) {
      return { success: true, data: { dishIds: [], items: [] } };
    }

    if (USE_MOCK) {
      const dishIds = readLocalFavoriteIds(user);
      return {
        success: true,
        data: {
          dishIds,
          items: buildMockFavoriteItems(dishIds),
        },
      };
    }

    try {
      const res = await axiosClient.get('/favorites/dishes');
      const rawItems = Array.isArray(res?.data?.items) ? res.data.items : [];
      const dishIds = normalizeDishIds(
        res?.data?.dishIds ?? rawItems.map((it) => it.dishId ?? it.dish?.id)
      );
      writeLocalFavoriteIds(user, dishIds);
      const items = rawItems.map((it) => ({
        ...it,
        dish: it.dish
          ? USE_MOCK
            ? mergeDishWithLocalImage({
                ...it.dish,
                shop: it.dish.shop ? mergeShopWithMedia(it.dish.shop) : null,
              })
            : it.dish
          : null,
      }));
      return {
        ...res,
        data: { dishIds, items },
      };
    } catch (err) {
      if (!isNetworkFallbackError(err) && !isRouteUnavailableError(err)) throw err;
      const dishIds = readLocalFavoriteIds(user);
      return {
        success: true,
        data: {
          dishIds,
          items: buildMockFavoriteItems(dishIds),
        },
      };
    }
  },

  async toggleFavorite(dishId, user = getCurrentStoredCustomer(), optimisticIds = null) {
    const safeDishId = Number(dishId);
    if (!user || user.role !== ROLES.CUSTOMER) {
      return { success: false, data: { dishId: safeDishId, isFavorite: false, dishIds: [] } };
    }

    const computeLocalNext = () => {
      if (Array.isArray(optimisticIds)) {
        return writeLocalFavoriteIds(user, optimisticIds);
      }
      const current = readLocalFavoriteIds(user);
      const exists = current.includes(safeDishId);
      const next = exists
        ? current.filter((id) => id !== safeDishId)
        : [safeDishId, ...current];
      return writeLocalFavoriteIds(user, next);
    };

    if (USE_MOCK) {
      const nextIds = computeLocalNext();
      return {
        success: true,
        data: {
          dishId: safeDishId,
          isFavorite: nextIds.includes(safeDishId),
          dishIds: nextIds,
        },
      };
    }

    try {
      const res = await axiosClient.post(`/favorites/dishes/${safeDishId}/toggle`);
      const serverIds = normalizeDishIds(res?.data?.dishIds);
      if (Array.isArray(res?.data?.dishIds)) {
        writeLocalFavoriteIds(user, serverIds);
      }
      return {
        ...res,
        data: {
          ...res?.data,
          dishId: safeDishId,
          dishIds: Array.isArray(res?.data?.dishIds) ? serverIds : computeLocalNext(),
        },
      };
    } catch (err) {
      if (!isNetworkFallbackError(err) && !isRouteUnavailableError(err)) throw err;
      const nextIds = computeLocalNext();
      return {
        success: true,
        data: {
          dishId: safeDishId,
          isFavorite: nextIds.includes(safeDishId),
          dishIds: nextIds,
        },
      };
    }
  },
};
