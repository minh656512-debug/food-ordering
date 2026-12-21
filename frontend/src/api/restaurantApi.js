import axiosClient, { USE_MOCK } from './axiosClient';
import { DISH_IMAGE_BY_ID, getDishImageFallback } from './menuApi';
import { getMockAdminStore, isNetworkFallbackError, createMockHttpError } from '../mocks/mockSessionStore';
import { matchesQuery } from '../utils/searchUtils';
import { mergeDishWithLocalImage, mergeShopWithMedia } from '../utils/shopMediaStorage';
import {
  getCurrentStoredCustomer,
  readLocalFavoriteIds,
  sortDishesWithFavorites,
} from './favoriteApi';

const SEEDED_REVIEWS = [
  { id: 1, rating: 5, comment: 'Sườn nướng thơm, cơm dẻo, giao đúng giờ.', createdAt: '2026-10-20T13:10:00+07:00', customerId: 1, dishId: 1, orderId: 1 },
  { id: 2, rating: 4, comment: 'Nước chanh vừa miệng, hơi nhiều đá.', createdAt: '2026-10-20T13:12:00+07:00', customerId: 1, dishId: 7, orderId: 1 },
  { id: 3, rating: 5, comment: 'Nước phở đậm vị, bò mềm.', createdAt: '2026-10-21T20:15:00+07:00', customerId: 2, dishId: 11, orderId: 2 },
  { id: 4, rating: 4, comment: 'Trân châu dai ngon, trà hơi ngọt.', createdAt: '2026-10-21T20:17:00+07:00', customerId: 2, dishId: 14, orderId: 2 },
];

const mockReviews = [...SEEDED_REVIEWS];

const getCurrentMockCustomer = () => {
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user || user.role !== 'CUSTOMER') return null;
    const store = getMockAdminStore();
    return store.customers.find((c) => c.accountId === user.accountId) || null;
  } catch {
    return null;
  }
};

const getMockShopOrThrow = (id) => {
  const store = getMockAdminStore();
  const shop = store.shops.find(
    (s) => s.id === Number(id) && (s.status === 'OPEN' || s.status === 'CLOSED')
  );
  if (!shop) {
    throw createMockHttpError(404, 'Không tìm thấy nhà hàng', 'SHOP_NOT_FOUND');
  }
  return { store, shop };
};

const getMockShopDishesEnriched = (store, shop, params = {}) => {
  const shopDishes = store.dishes.filter((d) => d.shopId === shop.id);
  const soldMap = new Map();
  store.orders
    .filter((o) => o.shopId === shop.id && o.status !== 'CANCELLED' && o.status !== 'REJECTED')
    .forEach((o) => {
      (o.items || []).forEach((it) => {
        soldMap.set(it.dishId, (soldMap.get(it.dishId) || 0) + (Number(it.quantity) || 1));
      });
    });

  const sortedBySales = [...shopDishes]
    .filter((d) => (soldMap.get(d.id) || 0) > 0)
    .sort((a, b) => (soldMap.get(b.id) || 0) - (soldMap.get(a.id) || 0));
  const popularSource =
    sortedBySales.length > 0
      ? sortedBySales.slice(0, 3)
      : shopDishes.filter((d) => d.status === 'AVAILABLE').slice(0, 3);
  const popularIds = new Set(popularSource.map((d) => d.id));
  const newIds = new Set([...shopDishes].sort((a, b) => b.id - a.id).slice(0, 2).map((d) => d.id));

  let rows = shopDishes
    .filter((d) => !params.categoryId || d.categoryId === Number(params.categoryId))
    .filter((d) => !params.inStockOnly || d.status === 'AVAILABLE')
    .filter((d) => !params.keyword || matchesQuery(d.name, params.keyword))
    .map((d) => {
      const cat = store.categories.find((c) => c.id === d.categoryId);
      const dishReviews = mockReviews.filter((r) => r.dishId === d.id);
      const ratingAvg =
        dishReviews.length > 0
          ? Number((dishReviews.reduce((s, r) => s + r.rating, 0) / dishReviews.length).toFixed(1))
          : null;
      return {
        id: d.id,
        name: d.name,
        description: d.description,
        price: Number(d.price),
        image: d.image || DISH_IMAGE_BY_ID[d.id] || null,
        status: d.status,
        categoryId: d.categoryId,
        shopId: d.shopId,
        category: cat ? { id: cat.id, name: cat.name } : null,
        shop: {
          id: shop.id,
          name: shop.name,
          address: shop.address,
          openingHours: shop.openingHours,
          status: shop.status,
        },
        soldCount: soldMap.get(d.id) || 0,
        ratingAvg,
        reviewCount: dishReviews.length,
        isPopular: popularIds.has(d.id),
        isNew: newIds.has(d.id),
      };
    });

  if (params.popularOnly) {
    rows = rows.filter((d) => d.isPopular);
  }

  const sort = params.sort || 'popular';
  if (sort === 'price_asc') rows.sort((a, b) => a.price - b.price || a.id - b.id);
  else if (sort === 'price_desc') rows.sort((a, b) => b.price - a.price || a.id - b.id);
  else if (sort === 'newest') rows.sort((a, b) => b.id - a.id);
  else rows.sort((a, b) => b.soldCount - a.soldCount || a.id - b.id);

  return rows;
};

const summarizeMockReviews = (reviews) => {
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  reviews.forEach((r) => {
    const score = Number(r.rating) || 0;
    if (score >= 1 && score <= 5) {
      distribution[score] += 1;
      sum += score;
    }
  });
  return {
    averageRating: reviews.length ? Number((sum / reviews.length).toFixed(1)) : 0,
    totalReviews: reviews.length,
    distribution,
  };
};

const isRouteUnavailableError = (err) => {
  if (!err) return false;
  if (err.errorCode === 'NOT_FOUND') return true;
  const status = err.response?.status ?? err.status;
  return status === 404 && !err.errorCode;
};

const inFlightLegacyDishes = new Map();

const normalizeLegacyDish = (d, shopIdFallback, popularIds, newIds) => ({
  id: d.id,
  name: d.name,
  description: d.description || '',
  price: Number(d.price || 0),
  image: d.image || null,
  status: d.status || 'AVAILABLE',
  categoryId: d.categoryId ?? d.category?.id ?? null,
  shopId: d.shopId ?? d.shop?.id ?? shopIdFallback,
  category: d.category ? { id: d.category.id, name: d.category.name } : null,
  shop: d.shop
    ? {
        id: d.shop.id,
        name: d.shop.name,
        address: d.shop.address,
        openingHours: d.shop.openingHours,
        status: d.shop.status || 'OPEN',
      }
    : null,
  soldCount: Number(d.soldCount || 0),
  ratingAvg: d.ratingAvg ?? null,
  reviewCount: Number(d.reviewCount || 0),
  isPopular: popularIds ? popularIds.has(d.id) : false,
  isNew: newIds ? newIds.has(d.id) : false,
});

const fetchLegacyShopDishesRaw = (shopId) => {
  const numId = Number(shopId);
  const key = String(numId);
  if (inFlightLegacyDishes.has(key)) {
    return inFlightLegacyDishes.get(key);
  }

  const promise = (async () => {
    const firstRes = await axiosClient.get('/dishes', {
      params: { shopId: numId, page: 1, limit: 50 },
    });
    const rawData = firstRes?.data;
    let items = Array.isArray(rawData) ? [...rawData] : [...(rawData?.items || [])];

    const totalPages = Number(rawData?.pagination?.totalPages || 1);
    if (totalPages > 1) {
      const maxPage = Math.min(totalPages, 5);
      const extraPromises = [];
      for (let p = 2; p <= maxPage; p += 1) {
        extraPromises.push(
          axiosClient
            .get('/dishes', { params: { shopId: numId, page: p, limit: 50 } })
            .catch(() => null)
        );
      }
      const extraResults = await Promise.all(extraPromises);
      extraResults.forEach((extra) => {
        const extraData = extra?.data;
        const extraItems = Array.isArray(extraData) ? extraData : extraData?.items || [];
        items = items.concat(extraItems);
      });
    }

    const dedupMap = new Map();
    items.forEach((d) => {
      if (d && d.id != null) dedupMap.set(d.id, d);
    });
    const uniqueDishes = Array.from(dedupMap.values());

    const popularIds = new Set(
      uniqueDishes
        .filter((d) => !d.status || d.status === 'AVAILABLE')
        .slice(0, 3)
        .map((d) => d.id)
    );
    const newIds = new Set(
      [...uniqueDishes]
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, 2)
        .map((d) => d.id)
    );

    return uniqueDishes.map((d) => normalizeLegacyDish(d, numId, popularIds, newIds));
  })().finally(() => {
    inFlightLegacyDishes.delete(key);
  });

  inFlightLegacyDishes.set(key, promise);
  return promise;
};

const fetchLegacyShopById = async (id) => {
  const numId = Number(id);
  const fetchShopRecord = async () => {
    try {
      const res = await axiosClient.get(`/shops/${numId}`);
      const shopData = res?.data;
      if (!shopData) {
        throw createMockHttpError(404, 'Không tìm thấy nhà hàng', 'SHOP_NOT_FOUND');
      }
      return shopData;
    } catch (err) {
      if (!isRouteUnavailableError(err)) throw err;
      const listRes = await axiosClient.get('/shops', { params: { page: 1, limit: 50 } });
      const rawList = listRes?.data;
      const rows = Array.isArray(rawList) ? rawList : rawList?.items || [];
      const matched = rows.find((s) => Number(s.id) === numId);
      if (!matched) {
        throw createMockHttpError(404, 'Không tìm thấy nhà hàng', 'SHOP_NOT_FOUND');
      }
      return matched;
    }
  };

  const [shop, dishes] = await Promise.all([
    fetchShopRecord(),
    fetchLegacyShopDishesRaw(numId).catch(() => []),
  ]);

  const firstImg =
    dishes.map((d) => getDishImageFallback(d.id, d.image)).find(Boolean) || null;
  const availableDishes = dishes.filter((d) => !d.status || d.status === 'AVAILABLE').length;

  return {
    success: true,
    data: {
      id: shop.id,
      name: shop.name,
      address: shop.address,
      phone: shop.phone || null,
      description: shop.description || '',
      openingHours: shop.openingHours || null,
      status: shop.status || 'OPEN',
      coverImage: shop.coverImage || firstImg,
      logoImage: shop.logoImage || firstImg,
      prepTime: shop.prepTime || '15 - 25 phút',
      deliveryFee: Number(shop.deliveryFee || 0),
      averageRating: Number(shop.averageRating || 0),
      reviewCount: Number(shop.reviewCount || 0),
      ratingDistribution: shop.ratingDistribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      totalDishes: dishes.length,
      availableDishes,
    },
  };
};

async function withRestaurantFallback(primaryFn, legacyFn, mockFn) {
  if (USE_MOCK) return mockFn();
  try {
    return await primaryFn();
  } catch (err) {
    if (isRouteUnavailableError(err) && legacyFn) {
      try {
        return await legacyFn();
      } catch (legacyErr) {
        if (isNetworkFallbackError(legacyErr)) {
          return mockFn();
        }
        throw legacyErr;
      }
    }
    if (!isNetworkFallbackError(err)) throw err;
    return mockFn();
  }
}

export const restaurantApi = {
  async getRestaurantById(id) {
    const res = await withRestaurantFallback(
      () => axiosClient.get(`/restaurants/${id}`),
      () => fetchLegacyShopById(id),
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        const shopDishes = store.dishes.filter((d) => d.shopId === shop.id);
        const dishIds = new Set(shopDishes.map((d) => d.id));
        const reviews = mockReviews.filter((r) => dishIds.has(r.dishId));
        const summary = summarizeMockReviews(reviews);
        const firstImg =
          shopDishes.map((d) => d.image || DISH_IMAGE_BY_ID[d.id]).find(Boolean) || null;
        return {
          success: true,
          data: {
            id: shop.id,
            name: shop.name,
            address: shop.address,
            phone: shop.phone,
            description: shop.description,
            openingHours: shop.openingHours,
            status: shop.status,
            coverImage: firstImg,
            logoImage: firstImg,
            prepTime: '15 - 25 phút',
            deliveryFee: 0,
            averageRating: summary.averageRating,
            reviewCount: summary.totalReviews,
            ratingDistribution: summary.distribution,
            totalDishes: shopDishes.length,
            availableDishes: shopDishes.filter((d) => d.status === 'AVAILABLE').length,
          },
        };
      }
    );
    return USE_MOCK && res?.data ? { ...res, data: mergeShopWithMedia(res.data) } : res;
  },

  async getFollowedRestaurants() {
    if (USE_MOCK) {
      try {
        const raw = JSON.parse(localStorage.getItem('foodorder_followed_restaurants') || '[]');
        const shopIds = Array.isArray(raw) ? raw.map(Number).filter(Boolean) : [];
        return { success: true, data: { shopIds, items: [] } };
      } catch {
        return { success: true, data: { shopIds: [], items: [] } };
      }
    }
    return axiosClient.get('/restaurants/followed');
  },

  async toggleFollowRestaurant(shopId) {
    const numId = Number(shopId);
    if (USE_MOCK) {
      let list = [];
      try {
        const raw = JSON.parse(localStorage.getItem('foodorder_followed_restaurants') || '[]');
        list = Array.isArray(raw) ? raw.map(Number).filter(Boolean) : [];
      } catch {
        list = [];
      }
      const isFollowed = !list.includes(numId);
      const next = isFollowed ? [...list, numId] : list.filter((x) => x !== numId);
      try {
        localStorage.setItem('foodorder_followed_restaurants', JSON.stringify(next));
      } catch {}
      return { success: true, data: { shopId: numId, isFollowed, shopIds: next } };
    }
    return axiosClient.post(`/restaurants/${numId}/follow/toggle`);
  },

  async getRestaurantDishes(id, params = {}) {
    const res = await withRestaurantFallback(
      () => axiosClient.get(`/restaurants/${id}/dishes`, { params }),
      async () => {
        let rows = [...(await fetchLegacyShopDishesRaw(id))];
        if (params.categoryId) {
          rows = rows.filter(
            (d) => Number(d.categoryId || d.category?.id) === Number(params.categoryId)
          );
        }
        if (params.inStockOnly) {
          rows = rows.filter((d) => d.status === 'AVAILABLE');
        }
        if (params.keyword) {
          rows = rows.filter((d) => matchesQuery(d.name, params.keyword));
        }
        if (params.popularOnly) {
          rows = rows.filter((d) => d.isPopular);
        }

        const sort = params.sort || 'popular';
        if (sort === 'price_asc') rows.sort((a, b) => a.price - b.price || a.id - b.id);
        else if (sort === 'price_desc') rows.sort((a, b) => b.price - a.price || a.id - b.id);
        else if (sort === 'newest') rows.sort((a, b) => b.id - a.id);
        else rows.sort((a, b) => b.soldCount - a.soldCount || a.id - b.id);

        return { success: true, data: rows };
      },
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        return { success: true, data: getMockShopDishesEnriched(store, shop, params) };
      }
    );
    if (!Array.isArray(res?.data)) return res;
    const favIds = readLocalFavoriteIds(getCurrentStoredCustomer());
    const list = USE_MOCK ? res.data.map(mergeDishWithLocalImage) : res.data;
    return {
      ...res,
      data: sortDishesWithFavorites(list, favIds),
    };
  },

  getRestaurantCategories(id) {
    return withRestaurantFallback(
      () => axiosClient.get(`/restaurants/${id}/categories`),
      async () => {
        const dishes = await fetchLegacyShopDishesRaw(id);
        const catMap = new Map();
        dishes.forEach((d) => {
          const catId = d.category?.id ?? d.categoryId;
          const catName = d.category?.name;
          if (!catId || !catName) return;
          const prev = catMap.get(catId) || {
            id: catId,
            name: catName,
            description: null,
            dishCount: 0,
          };
          prev.dishCount += 1;
          catMap.set(catId, prev);
        });
        const cats = Array.from(catMap.values()).sort((a, b) => Number(a.id) - Number(b.id));
        return { success: true, data: cats };
      },
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        const shopDishes = store.dishes.filter((d) => d.shopId === shop.id);
        const cats = store.categories
          .map((c) => ({
            id: c.id,
            name: c.name,
            description: c.description || null,
            dishCount: shopDishes.filter((d) => d.categoryId === c.id).length,
          }))
          .filter((c) => c.dishCount > 0);
        return { success: true, data: cats };
      }
    );
  },

  async getRestaurantPopularDishes(id, params = {}) {
    const res = await withRestaurantFallback(
      () => axiosClient.get(`/restaurants/${id}/popular-dishes`, { params }),
      async () => {
        const limit = Number(params.limit) || 6;
        const dishes = await fetchLegacyShopDishesRaw(id);
        const available = dishes.filter((d) => d.status === 'AVAILABLE');
        const favIds = readLocalFavoriteIds(getCurrentStoredCustomer());
        return { success: true, data: sortDishesWithFavorites(available, favIds).slice(0, limit) };
      },
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        const limit = Number(params.limit) || 6;
        const rows = getMockShopDishesEnriched(store, shop, { inStockOnly: true, sort: 'popular' });
        const favIds = readLocalFavoriteIds(getCurrentStoredCustomer());
        return { success: true, data: sortDishesWithFavorites(rows, favIds).slice(0, limit) };
      }
    );
    if (!Array.isArray(res?.data)) return res;
    const favIds = readLocalFavoriteIds(getCurrentStoredCustomer());
    const list = USE_MOCK ? res.data.map(mergeDishWithLocalImage) : res.data;
    return {
      ...res,
      data: sortDishesWithFavorites(list, favIds),
    };
  },

  getRestaurantReviews(id) {
    return withRestaurantFallback(
      () => axiosClient.get(`/restaurants/${id}/reviews`),
      async () => {
        const dishes = await fetchLegacyShopDishesRaw(id).catch(() => []);
        if (dishes.length === 0) {
          return {
            success: true,
            data: {
              summary: summarizeMockReviews([]),
              items: [],
              eligibility: { canReview: false, eligibleItems: [] },
            },
          };
        }

        const settled = await Promise.allSettled(
          dishes.slice(0, 25).map((dish) =>
            axiosClient.get(`/reviews/dish/${dish.id}`).then((res) => ({
              dish,
              rows: Array.isArray(res?.data) ? res.data : res?.data?.items || [],
            }))
          )
        );

        const seenIds = new Set();
        const items = [];
        settled.forEach((result) => {
          if (result.status !== 'fulfilled') return;
          const { dish, rows } = result.value;
          rows.forEach((r) => {
            if (r?.id != null && seenIds.has(r.id)) return;
            if (r?.id != null) seenIds.add(r.id);
            items.push({
              id: r.id,
              rating: Number(r.rating || 5),
              comment: r.comment || '',
              createdAt: r.createdAt || null,
              orderId: r.orderId || null,
              customer: r.customer
                ? { id: r.customer.id, fullName: r.customer.fullName || 'Khách hàng' }
                : { id: 0, fullName: 'Khách hàng' },
              dish: { id: dish.id, name: dish.name, image: dish.image || null },
            });
          });
        });

        items.sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime() ||
            Number(b.id || 0) - Number(a.id || 0)
        );

        return {
          success: true,
          data: {
            summary: summarizeMockReviews(items),
            items,
            eligibility: { canReview: false, eligibleItems: [] },
          },
        };
      },
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        const shopDishes = store.dishes.filter((d) => d.shopId === shop.id);
        const dishIds = new Set(shopDishes.map((d) => d.id));
        const reviews = mockReviews
          .filter((r) => dishIds.has(r.dishId))
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .map((r) => {
            const cust = store.customers.find((c) => c.id === r.customerId);
            const dish = shopDishes.find((d) => d.id === r.dishId);
            return {
              id: r.id,
              rating: r.rating,
              comment: r.comment,
              createdAt: r.createdAt,
              orderId: r.orderId,
              customer: cust ? { id: cust.id, fullName: cust.fullName } : { id: 0, fullName: 'Khách hàng' },
              dish: dish ? { id: dish.id, name: dish.name, image: DISH_IMAGE_BY_ID[dish.id] || null } : null,
            };
          });

        const customer = getCurrentMockCustomer();
        const eligibleItems = [];
        if (customer) {
          store.orders
            .filter((o) => o.shopId === shop.id && o.customerId === customer.id && o.status === 'COMPLETED')
            .forEach((o) => {
              (o.items || []).forEach((it) => {
                const reviewed = mockReviews.some(
                  (rv) => rv.orderId === o.id && rv.dishId === it.dishId
                );
                if (!reviewed) {
                  const dish = shopDishes.find((d) => d.id === it.dishId);
                  eligibleItems.push({
                    orderId: o.id,
                    orderCreatedAt: o.createdAt,
                    dishId: it.dishId,
                    dishName: dish?.name || `Món #${it.dishId}`,
                    dishImage: DISH_IMAGE_BY_ID[it.dishId] || null,
                  });
                }
              });
            });
        }

        return {
          success: true,
          data: {
            summary: summarizeMockReviews(reviews),
            items: reviews,
            eligibility: {
              canReview: eligibleItems.length > 0,
              eligibleItems,
            },
          },
        };
      }
    );
  },

  createRestaurantReview(id, payload) {
    return withRestaurantFallback(
      () => axiosClient.post(`/restaurants/${id}/reviews`, payload),
      () => {
        throw createMockHttpError(
          501,
          'Tính năng gửi đánh giá trực tiếp cần khởi động lại máy chủ backend phiên bản mới.',
          'FEATURE_REQUIRES_RESTART'
        );
      },
      () => {
        const { store, shop } = getMockShopOrThrow(id);
        const customer = getCurrentMockCustomer();
        if (!customer) {
          throw createMockHttpError(403, 'Chỉ khách hàng đã mua hàng mới có thể đánh giá', 'REVIEW_NOT_ELIGIBLE');
        }
        const order = store.orders.find(
          (o) =>
            o.id === Number(payload.orderId) &&
            o.customerId === customer.id &&
            o.shopId === shop.id &&
            o.status === 'COMPLETED'
        );
        if (!order) {
          throw createMockHttpError(403, 'Chỉ khách hàng đã hoàn thành đơn hàng mới có thể đánh giá', 'REVIEW_NOT_ELIGIBLE');
        }
        const dishId = Number(payload.dishId);
        const duplicate = mockReviews.some((r) => r.orderId === order.id && r.dishId === dishId);
        if (duplicate) {
          throw createMockHttpError(409, 'Bạn đã đánh giá món này trong đơn hàng này rồi', 'REVIEW_ALREADY_EXISTS');
        }
        const dish = store.dishes.find((d) => d.id === dishId);
        const created = {
          id: mockReviews.reduce((m, r) => Math.max(m, r.id), 0) + 1,
          rating: Number(payload.rating),
          comment: (payload.comment || '').trim(),
          createdAt: new Date().toISOString(),
          customerId: customer.id,
          dishId,
          orderId: order.id,
        };
        mockReviews.unshift(created);
        return {
          success: true,
          message: 'Cảm ơn bạn đã gửi đánh giá',
          data: {
            ...created,
            customer: { id: customer.id, fullName: customer.fullName },
            dish: dish ? { id: dish.id, name: dish.name, image: DISH_IMAGE_BY_ID[dish.id] || null } : null,
          },
        };
      }
    );
  },
};
