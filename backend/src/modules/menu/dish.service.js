import * as dishRepository from './dish.repository.js';
import AppError from '../../common/utils/AppError.js';
import * as dishMapper from './dish.mapper.js';
import * as favoriteService from './favorite.service.js';
import * as categoryService from './category.service.js';
import * as sellerRepository from '../account/seller.repository.js';
import * as shopRepository from '../account/shop.repository.js';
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

// ---------------------------------------------------------------------
// Quản lý thực đơn dành cho người bán (lấy đủ AVAILABLE + UNAVAILABLE, kiểm tra quyền sở hữu)
// ---------------------------------------------------------------------
const VALID_DISH_STATUS = new Set(['AVAILABLE', 'UNAVAILABLE']);

const findSellerShopOrFail = async (accountId, { requireApproved = false } = {}) => {
  const seller = await sellerRepository.findByAccountId(accountId);
  if (!seller) {
    throw new AppError(404, 'SELLER_NOT_FOUND', 'Không tìm thấy hồ sơ người bán');
  }
  const shop = await shopRepository.findLatestBySellerId(seller.id);
  if (!shop) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Bạn chưa đăng ký cửa hàng');
  }
  if (requireApproved && shop.status !== 'OPEN' && shop.status !== 'CLOSED') {
    throw new AppError(403, 'SHOP_NOT_APPROVED', 'Cửa hàng của bạn chưa được duyệt');
  }
  return shop;
};

const sanitizeDishPayload = (data = {}, { partial = false } = {}) => {
  const payload = {};

  if (!partial || data.name !== undefined) {
    const cleanName = String(data.name ?? '').trim();
    if (!cleanName) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Tên món ăn không được để trống');
    }
    if (cleanName.length > 255) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Tên món ăn tối đa 255 ký tự');
    }
    payload.name = cleanName;
  }

  if (data.description !== undefined) {
    payload.description = data.description === null ? null : String(data.description).trim() || null;
  }

  if (!partial || data.price !== undefined) {
    const priceNum = Number(data.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Giá món ăn phải lớn hơn 0');
    }
    payload.price = Math.round(priceNum);
  }

  if (!partial || data.categoryId !== undefined) {
    const catId = Number(data.categoryId);
    if (!Number.isInteger(catId) || catId < 1) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Danh mục món ăn không hợp lệ');
    }
    payload.categoryId = catId;
  }

  if (data.status !== undefined) {
    const upper = String(data.status ?? '').trim().toUpperCase();
    if (!VALID_DISH_STATUS.has(upper)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Trạng thái món ăn chỉ nhận AVAILABLE hoặc UNAVAILABLE');
    }
    payload.status = upper;
  } else if (!partial) {
    payload.status = 'AVAILABLE';
  }

  if (data.image !== undefined) {
    const cleanImg = data.image === null ? '' : String(data.image).trim();
    if (cleanImg.length > 500) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Đường dẫn ảnh món ăn tối đa 500 ký tự');
    }
    payload.image = cleanImg || null;
  }

  return payload;
};

export const getSellerDishes = async (accountId) => {
  const shop = await findSellerShopOrFail(accountId);
  const rows = await dishRepository.findByShopIdForSeller(shop.id);
  return rows.map((d) => dishMapper.toDishResponse(d));
};

export const createSellerDish = async (accountId, data = {}) => {
  const shop = await findSellerShopOrFail(accountId, { requireApproved: true });
  const payload = sanitizeDishPayload(data, { partial: false });
  const created = await dishRepository.create({
    ...payload,
    shopId: shop.id
  });
  const full =
    typeof dishRepository.findByIdWithRelations === 'function'
      ? await dishRepository.findByIdWithRelations(created.id)
      : created;
  return dishMapper.toDishResponse(full || created);
};

export const updateSellerDish = async (accountId, dishId, data = {}) => {
  const safeId = Number(dishId);
  if (!Number.isInteger(safeId) || safeId < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Mã món ăn không hợp lệ');
  }
  const shop = await findSellerShopOrFail(accountId, { requireApproved: true });
  const existing = await dishRepository.getDishById(safeId);
  if (!existing) {
    throw new AppError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn');
  }
  if (Number(existing.shopId) !== Number(shop.id)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được chỉnh sửa món ăn của cửa hàng mình');
  }
  const payload = sanitizeDishPayload(data, { partial: true });
  const updated = await dishRepository.update(safeId, payload);
  const full =
    typeof dishRepository.findByIdWithRelations === 'function'
      ? await dishRepository.findByIdWithRelations(updated.id)
      : updated;
  return dishMapper.toDishResponse(full || updated);
};

export const deleteSellerDish = async (accountId, dishId) => {
  const safeId = Number(dishId);
  if (!Number.isInteger(safeId) || safeId < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Mã món ăn không hợp lệ');
  }
  const shop = await findSellerShopOrFail(accountId, { requireApproved: true });
  const existing = await dishRepository.getDishById(safeId);
  if (!existing) {
    throw new AppError(404, 'DISH_NOT_FOUND', 'Không tìm thấy món ăn');
  }
  if (Number(existing.shopId) !== Number(shop.id)) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn chỉ được xóa món ăn của cửa hàng mình');
  }
  try {
    return await dishRepository.remove(safeId);
  } catch (err) {
    if (err?.code === 'P2003') {
      throw new AppError(
        409,
        'DISH_IN_USE',
        'Món đã nằm trong đơn hàng trước đó. Hãy chuyển sang "Hết món" thay vì xóa.'
      );
    }
    throw err;
  }
};