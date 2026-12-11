import * as dishRepository from './dish.repository.js';
import AppError from '../../common/utils/AppError.js';
import * as dishMapper from './dish.mapper.js';
import * as favoriteService from './favorite.service.js';
import * as categoryService from './category.service.js';
import { toPage } from '../order/order.mapper.js';

export const searchDishes = async (
  { keyword, categoryId, categoryIds, shopId, storeId, minPrice, maxPrice, status, sort = 'default', page = 1, limit = 10 } = {},
  customerId = null
) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Number(limit) || 10);
  const skip = (safePage - 1) * safeLimit;
  const effectiveShopId = shopId ?? storeId;

  const rawCategoryIds = Array.from(
    new Set(
      [
        ...(Array.isArray(categoryIds) ? categoryIds : []),
        ...(categoryId !== undefined && categoryId !== null ? [categoryId] : [])
      ]
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );

  const expandedCategoryIds =
    rawCategoryIds.length > 0 ? await categoryService.expandCategoryIds(rawCategoryIds) : undefined;

  const filters = {
    keyword,
    categoryId: rawCategoryIds.length === 1 && (!expandedCategoryIds || expandedCategoryIds.length <= 1) ? rawCategoryIds[0] : undefined,
    categoryIds: expandedCategoryIds && expandedCategoryIds.length > 0 ? expandedCategoryIds : undefined,
    shopId: effectiveShopId,
    minPrice,
    maxPrice,
    status: status || 'AVAILABLE',
    sort
  };

  if (!customerId) {
    const { rows, total } = await dishRepository.searchPublic(filters, skip, safeLimit);
    return toPage(rows, total, safePage, safeLimit, dishMapper.toDishResponse);
  }

  const favoriteEntries = await favoriteService.getCustomerFavoriteEntries(customerId);
  if (favoriteEntries.length === 0) {
    const { rows, total } = await dishRepository.searchPublic(filters, skip, safeLimit);
    return toPage(rows, total, safePage, safeLimit, dishMapper.toDishResponse);
  }

  const favIds = favoriteEntries.map((e) => Number(e.dishId));
  const favAtMap = new Map(
    favoriteEntries.map((e) => [
      Number(e.dishId),
      e.createdAt ? new Date(e.createdAt).toISOString() : null
    ])
  );

  const [favRowsRaw, nonFavTotal] = await Promise.all([
    dishRepository.findPublicByIds(filters, favIds),
    dishRepository.countPublicExcludingIds(filters, favIds)
  ]);

  const favRowsSorted = favoriteService.sortDishesByFavoriteOrder(favRowsRaw, favIds);
  const favCount = favRowsSorted.length;
  const total = favCount + nonFavTotal;

  const favSlice = favRowsSorted.slice(skip, skip + safeLimit);
  const remaining = safeLimit - favSlice.length;
  const nonFavSkip = Math.max(0, skip - favCount);
  const nonFavSlice =
    remaining > 0
      ? await dishRepository.searchPublicExcludingIds(filters, favIds, nonFavSkip, remaining)
      : [];

  const rows = [...favSlice, ...nonFavSlice];
  return toPage(rows, total, safePage, safeLimit, (d) =>
    dishMapper.toDishResponse(d, {
      isFavorite: favAtMap.has(Number(d.id)),
      favoritedAt: favAtMap.get(Number(d.id)) ?? null
    })
  );
};

export const getDishDetail = async (id, customerId = null) => {
  const dish = await dishRepository.findPublicById(id);
  if (!dish) throw new AppError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn');

  if (!customerId) {
    return dishMapper.toDishResponse(dish);
  }

  const favoriteEntries = await favoriteService.getCustomerFavoriteEntries(customerId);
  const match = favoriteEntries.find((e) => Number(e.dishId) === Number(dish.id));
  return dishMapper.toDishResponse(dish, {
    isFavorite: Boolean(match),
    favoritedAt: match?.createdAt ? new Date(match.createdAt).toISOString() : null
  });
};

export const getAllDishes = async () => {
  return await dishRepository.findAll();
};

export const getDishById = async (id) => {
  return await dishRepository.getDishById(id);
};

export const createDish = async (data) => {
  return await dishRepository.create(data);
};

export const updateDish = async (id, data) => {
  return await dishRepository.update(id, data);
};

export const deleteDish = async (id) => {
  return await dishRepository.remove(id);
};