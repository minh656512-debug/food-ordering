import AppError from "../../common/utils/AppError.js";
import * as favoriteService from "./favorite.service.js";
import * as restaurantRepository from "./restaurant.repository.js";

const DEFAULT_PREP_TIME = "15 - 25 phút";

const assertPublicRestaurant = async (id) => {
  const shop = await restaurantRepository.findPublicById(id);
  if (!shop) {
    throw new AppError(404, "SHOP_NOT_FOUND", "Không tìm thấy nhà hàng");
  }
  return shop;
};

const summarizeReviews = (reviews = []) => {
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of reviews) {
    const score = Number(r.rating) || 0;
    if (score >= 1 && score <= 5) {
      distribution[score] += 1;
      sum += score;
    }
  }
  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0 ? Number((sum / totalReviews).toFixed(1)) : 0;
  return { averageRating, totalReviews, distribution };
};

const toReviewDto = (r) => ({
  id: r.id,
  rating: Number(r.rating),
  comment: r.comment || "",
  createdAt: r.createdAt,
  orderId: r.orderId,
  customer: r.customer ? { id: r.customer.id, fullName: r.customer.fullName } : null,
  dish: r.dish ? { id: r.dish.id, name: r.dish.name, image: r.dish.image } : null,
});

const toEnrichedDish = (dish, soldMap, reviewStatMap, popularIds, newIds, favoriteAtMap = null) => {
  const stat = reviewStatMap.get(dish.id);
  const dishId = Number(dish.id);
  return {
    id: dish.id,
    name: dish.name,
    description: dish.description,
    price: Number(dish.price),
    image: dish.image,
    status: dish.status,
    categoryId: dish.categoryId ?? dish.category?.id ?? null,
    shopId: dish.shopId ?? dish.shop?.id ?? null,
    category: dish.category ? { id: dish.category.id, name: dish.category.name } : null,
    shop: dish.shop
      ? {
          id: dish.shop.id,
          name: dish.shop.name,
          address: dish.shop.address,
          openingHours: dish.shop.openingHours,
          status: dish.shop.status,
        }
      : null,
    soldCount: soldMap.get(dish.id) || 0,
    ratingAvg: stat?.avg ? Number(Number(stat.avg).toFixed(1)) : null,
    reviewCount: stat?.count || 0,
    isPopular: popularIds.has(dish.id),
    isNew: newIds.has(dish.id),
    isFavorite: Boolean(favoriteAtMap?.has(dishId)),
    favoritedAt: favoriteAtMap?.get(dishId) ?? null,
  };
};

const buildDishRankSets = (dishes = [], soldMap = new Map()) => {
  const withSales = dishes
    .filter((d) => (soldMap.get(d.id) || 0) > 0)
    .sort((a, b) => (soldMap.get(b.id) || 0) - (soldMap.get(a.id) || 0) || a.id - b.id);

  const popularSource =
    withSales.length > 0
      ? withSales.slice(0, 3)
      : dishes.filter((d) => d.status === "AVAILABLE").slice(0, 3);
  const popularIds = new Set(popularSource.map((d) => d.id));

  const newestSource = [...dishes].sort((a, b) => b.id - a.id).slice(0, 2);
  const newIds = new Set(newestSource.map((d) => d.id));

  return { popularIds, newIds };
};

export const getRestaurantDetail = async (id, customerId = null) => {
  const shop = await assertPublicRestaurant(id);
  const [dishes, reviews, followerCount, followRow] = await Promise.all([
    restaurantRepository.findDishesByShopId(shop.id),
    restaurantRepository.findReviewsByShopId(shop.id),
    typeof restaurantRepository.countFollowers === "function"
      ? restaurantRepository.countFollowers(shop.id)
      : Promise.resolve(0),
    customerId && typeof restaurantRepository.findFollow === "function"
      ? restaurantRepository.findFollow(customerId, shop.id)
      : Promise.resolve(null),
  ]);

  const { averageRating, totalReviews, distribution } = summarizeReviews(reviews);
  const firstWithImage = dishes.find((d) => d.image && String(d.image).trim().length > 0);
  const availableDishes = dishes.filter((d) => d.status === "AVAILABLE").length;

  return {
    id: shop.id,
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    description: shop.description,
    openingHours: shop.openingHours,
    cuisineType: shop.cuisineType || null,
    status: shop.status,
    avatar: shop.avatar || null,
    cover: shop.coverImage || null,
    coverImage: shop.coverImage || firstWithImage?.image || null,
    logoImage: shop.avatar || firstWithImage?.image || null,
    prepTime: DEFAULT_PREP_TIME,
    deliveryFee: 0,
    averageRating,
    reviewCount: totalReviews,
    ratingDistribution: distribution,
    totalDishes: dishes.length,
    availableDishes,
    followerCount: Number(followerCount || 0),
    isFollowed: Boolean(followRow),
  };
};

export const getFollowedRestaurants = async (customerId) => {
  if (!customerId) {
    throw new AppError(401, "UNAUTHORIZED", "Vui lòng đăng nhập");
  }
  const rows = await restaurantRepository.findFollowedShops(customerId);
  return rows.map((row) => ({
    shopId: Number(row.shopId),
    followedAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
    shop: row.shop
      ? {
          id: row.shop.id,
          name: row.shop.name,
          address: row.shop.address,
          phone: row.shop.phone,
          description: row.shop.description,
          openingHours: row.shop.openingHours,
          avatar: row.shop.avatar ?? null,
          cover: row.shop.coverImage ?? null,
          coverImage: row.shop.coverImage ?? null,
          logoImage: row.shop.avatar ?? null,
          cuisineType: row.shop.cuisineType ?? null,
          status: row.shop.status,
        }
      : null,
  }));
};

export const toggleFollowRestaurant = async (id, customerId) => {
  if (!customerId) {
    throw new AppError(401, "UNAUTHORIZED", "Vui lòng đăng nhập để theo dõi nhà hàng");
  }
  const shop = await assertPublicRestaurant(id);
  const existing = await restaurantRepository.findFollow(customerId, shop.id);
  let isFollowed;
  if (existing) {
    await restaurantRepository.deleteFollow(customerId, shop.id);
    isFollowed = false;
  } else {
    await restaurantRepository.createFollow(customerId, shop.id);
    isFollowed = true;
  }
  const followerCount =
    typeof restaurantRepository.countFollowers === "function"
      ? await restaurantRepository.countFollowers(shop.id)
      : 0;
  return {
    shopId: shop.id,
    isFollowed,
    followerCount: Number(followerCount || 0),
  };
};

export const getRestaurantDishes = async (id, query = {}, customerId = null) => {
  const shop = await assertPublicRestaurant(id);
  const keyword = query.keyword ? String(query.keyword).trim() : undefined;
  const categoryId = query.categoryId ? Number(query.categoryId) : undefined;
  const inStockOnly =
    query.inStockOnly === true || query.inStockOnly === "true" || query.inStockOnly === "1";
  const popularOnly =
    query.popularOnly === true || query.popularOnly === "true" || query.popularOnly === "1";
  const sort = query.sort || "popular";

  const [allShopDishes, filteredDishes, salesRows, reviewStats, favoriteEntries] = await Promise.all([
    restaurantRepository.findDishesByShopId(shop.id),
    restaurantRepository.findDishesByShopId(shop.id, { keyword, categoryId, inStockOnly }),
    restaurantRepository.findDishSalesByShopId(shop.id),
    restaurantRepository.findDishReviewStatsByShopId(shop.id),
    customerId ? favoriteService.getCustomerFavoriteEntries(customerId) : Promise.resolve([]),
  ]);

  const soldMap = new Map(
    (salesRows || []).map((row) => [row.dishId, Number(row._sum?.quantity || 0)])
  );
  const reviewStatMap = new Map(
    (reviewStats || []).map((row) => [
      row.dishId,
      { avg: row._avg?.rating ?? null, count: Number(row._count?.id || 0) },
    ])
  );

  const favoriteDishIds = (favoriteEntries || []).map((e) => Number(e.dishId));
  const favoriteAtMap = new Map(
    (favoriteEntries || []).map((e) => [
      Number(e.dishId),
      e.createdAt ? new Date(e.createdAt).toISOString() : null,
    ])
  );

  const { popularIds, newIds } = buildDishRankSets(allShopDishes, soldMap);
  let items = filteredDishes.map((d) =>
    toEnrichedDish(d, soldMap, reviewStatMap, popularIds, newIds, favoriteAtMap)
  );

  if (popularOnly) {
    items = items.filter((d) => d.isPopular);
  }

  if (sort === "price_asc") {
    items.sort((a, b) => a.price - b.price || a.id - b.id);
  } else if (sort === "price_desc") {
    items.sort((a, b) => b.price - a.price || a.id - b.id);
  } else if (sort === "newest") {
    items.sort((a, b) => b.id - a.id);
  } else {
    items.sort((a, b) => b.soldCount - a.soldCount || (b.ratingAvg || 0) - (a.ratingAvg || 0) || a.id - b.id);
  }

  if (favoriteDishIds.length > 0) {
    items = favoriteService.sortDishesByFavoriteOrder(items, favoriteDishIds);
  }

  return items;
};

export const getRestaurantPopularDishes = async (id, limit = 6, customerId = null) => {
  const safeLimit = Math.max(1, Math.min(24, Number(limit) || 6));
  const items = await getRestaurantDishes(id, { inStockOnly: true, sort: "popular" }, customerId);
  return items.slice(0, safeLimit);
};

export const getRestaurantCategories = async (id) => {
  const shop = await assertPublicRestaurant(id);
  const categories = await restaurantRepository.findCategoriesByShopId(shop.id);
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description || null,
    dishCount: Number(c._count?.dishes ?? 0),
  }));
};

export const getRestaurantReviews = async (id, customerId = null) => {
  const shop = await assertPublicRestaurant(id);
  const reviews = await restaurantRepository.findReviewsByShopId(shop.id);
  const summary = summarizeReviews(reviews);

  let eligibility = { canReview: false, eligibleItems: [] };
  if (customerId) {
    const completedOrders = await restaurantRepository.findCompletedOrdersForReview(shop.id, customerId);
    const eligibleItems = [];
    for (const ord of completedOrders) {
      const reviewedDishIds = new Set((ord.reviews || []).map((rv) => rv.dishId));
      for (const item of ord.items || []) {
        if (!reviewedDishIds.has(item.dishId)) {
          eligibleItems.push({
            orderId: ord.id,
            orderCreatedAt: ord.createdAt,
            dishId: item.dishId,
            dishName: item.dish?.name || `Món #${item.dishId}`,
            dishImage: item.dish?.image || null,
          });
        }
      }
    }
    eligibility = {
      canReview: eligibleItems.length > 0,
      eligibleItems,
    };
  }

  return {
    summary,
    items: reviews.map(toReviewDto),
    eligibility,
  };
};

export const createRestaurantReview = async (id, customerId, payload = {}) => {
  const shop = await assertPublicRestaurant(id);
  const orderId = Number(payload.orderId);
  const dishId = Number(payload.dishId);
  const rating = Number(payload.rating);
  const comment = payload.comment ? String(payload.comment).trim() : "";

  if (!Number.isInteger(orderId) || orderId < 1) {
    throw new AppError(400, "VALIDATION_ERROR", "Mã đơn hàng không hợp lệ");
  }
  if (!Number.isInteger(dishId) || dishId < 1) {
    throw new AppError(400, "VALIDATION_ERROR", "Mã món ăn không hợp lệ");
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, "VALIDATION_ERROR", "Số sao đánh giá phải từ 1 đến 5");
  }
  if (comment.length > 1000) {
    throw new AppError(400, "VALIDATION_ERROR", "Bình luận tối đa 1000 ký tự");
  }

  const order = await restaurantRepository.findOrderForReview(orderId, customerId, shop.id);
  if (!order) {
    throw new AppError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "Chỉ khách hàng đã hoàn thành đơn hàng tại nhà hàng này mới có thể đánh giá"
    );
  }

  const hasDish = (order.items || []).some((it) => it.dishId === dishId);
  if (!hasDish) {
    throw new AppError(403, "REVIEW_NOT_ELIGIBLE", "Món ăn này không nằm trong đơn hàng đã chọn");
  }

  const alreadyReviewed = (order.reviews || []).some((rv) => rv.dishId === dishId);
  if (alreadyReviewed) {
    throw new AppError(409, "REVIEW_ALREADY_EXISTS", "Bạn đã đánh giá món này trong đơn hàng này rồi");
  }

  const created = await restaurantRepository.createReview({
    customerId,
    dishId,
    orderId,
    rating,
    comment,
  });
  return toReviewDto(created);
};
