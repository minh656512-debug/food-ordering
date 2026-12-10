import AppError from "../../common/utils/AppError.js";
import * as dishMapper from "./dish.mapper.js";
import * as dishRepository from "./dish.repository.js";
import { ensureFavoriteDishTable } from "./favorite.bootstrap.js";
import * as favoriteRepository from "./favorite.repository.js";

/**
 * Sắp xếp danh sách món ăn sao cho các món đã được khách hàng thả tim
 * luôn nằm ở đầu danh sách (món mới thả tim nhất đứng đầu tiên),
 * các món còn lại giữ nguyên thứ tự tương đối ban đầu.
 */
export const sortDishesByFavoriteOrder = (dishes = [], favoriteDishIds = []) => {
  if (!Array.isArray(dishes) || dishes.length === 0) return [];
  if (!Array.isArray(favoriteDishIds) || favoriteDishIds.length === 0) {
    return [...dishes];
  }

  const rankMap = new Map();
  favoriteDishIds.forEach((rawId, idx) => {
    const id = Number(rawId);
    if (Number.isInteger(id) && id > 0 && !rankMap.has(id)) {
      rankMap.set(id, idx);
    }
  });

  if (rankMap.size === 0) return [...dishes];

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

export const getCustomerFavoriteEntries = async (customerId) => {
  if (!customerId) return [];
  await ensureFavoriteDishTable();
  return favoriteRepository.findEntriesByCustomerId(customerId);
};

export const getCustomerFavorites = async (customerId) => {
  await ensureFavoriteDishTable();
  const rows = await favoriteRepository.findDetailedByCustomerId(customerId);

  const visibleRows = rows.filter(
    (row) => row.dish && (!row.dish.shop || row.dish.shop.status === "OPEN")
  );

  const items = visibleRows.map((row) => {
    const favoritedAt = row.createdAt ? new Date(row.createdAt).toISOString() : null;
    return {
      dishId: row.dishId,
      favoritedAt,
      dish: dishMapper.toDishResponse(row.dish, { isFavorite: true, favoritedAt }),
    };
  });

  return {
    dishIds: visibleRows.map((row) => row.dishId),
    items,
  };
};

export const addFavoriteDish = async (customerId, dishId) => {
  const safeDishId = Number(dishId);
  await ensureFavoriteDishTable();

  const dish = await dishRepository.getDishById(safeDishId);
  if (!dish) {
    throw new AppError(404, "DISH_NOT_FOUND", "Không tìm thấy món ăn");
  }

  const row = await favoriteRepository.upsertFavorite(customerId, safeDishId);
  const entries = await favoriteRepository.findEntriesByCustomerId(customerId);

  return {
    dishId: safeDishId,
    isFavorite: true,
    favoritedAt: row?.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    dishIds: entries.map((e) => e.dishId),
  };
};

export const removeFavoriteDish = async (customerId, dishId) => {
  const safeDishId = Number(dishId);
  await ensureFavoriteDishTable();

  await favoriteRepository.removeFavorite(customerId, safeDishId);
  const entries = await favoriteRepository.findEntriesByCustomerId(customerId);

  return {
    dishId: safeDishId,
    isFavorite: false,
    favoritedAt: null,
    dishIds: entries.map((e) => e.dishId),
  };
};

export const toggleFavoriteDish = async (customerId, dishId) => {
  const safeDishId = Number(dishId);
  await ensureFavoriteDishTable();

  const existing = await favoriteRepository.findOne(customerId, safeDishId);
  if (existing) {
    return removeFavoriteDish(customerId, safeDishId);
  }
  return addFavoriteDish(customerId, safeDishId);
};
