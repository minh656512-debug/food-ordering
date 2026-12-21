import prisma from '../../config/prisma.js';

export const findAll = async () => {
  return await prisma.dish.findMany({
    include: { category: true } 
  });
};

// Khách chỉ thấy món thuộc cửa hàng đang mở (OPEN) và chủ quán không bị khóa (ACTIVE).
export const buildPublicWhere = ({ keyword, categoryId, categoryIds, shopId, minPrice, maxPrice, status } = {}) => {
  let statusFilter = 'AVAILABLE';
  if (status === 'UNAVAILABLE') {
    statusFilter = 'UNAVAILABLE';
  } else if (status === 'ALL') {
    statusFilter = { in: ['AVAILABLE', 'UNAVAILABLE'] };
  }

  const priceFilter =
    minPrice !== undefined || maxPrice !== undefined
      ? {
          price: {
            ...(minPrice !== undefined && { gte: minPrice }),
            ...(maxPrice !== undefined && { lte: maxPrice })
          }
        }
      : {};

  const categoryFilter =
    Array.isArray(categoryIds) && categoryIds.length > 0
      ? { categoryId: { in: categoryIds } }
      : categoryId
        ? { categoryId }
        : {};

  return {
    status: statusFilter,
    shop: { status: 'OPEN', seller: { account: { status: 'ACTIVE' } } },
    ...categoryFilter,
    ...(shopId && { shopId }),
    ...(keyword && { name: { contains: keyword } }),
    ...priceFilter
  };
};

const resolveOrderBy = (sort = 'default') => {
  if (sort === 'price_asc') return [{ price: 'asc' }, { id: 'asc' }];
  if (sort === 'price_desc') return [{ price: 'desc' }, { id: 'asc' }];
  if (sort === 'newest') return [{ id: 'desc' }];
  return [{ id: 'asc' }];
};

const publicWhere = buildPublicWhere;

const publicInclude = {
  category: { select: { id: true, name: true, parentId: true } },
  shop: { select: { id: true, name: true, address: true, openingHours: true } }
};

export const searchPublic = async (filters, skip, take) => {
  const where = publicWhere(filters);
  const orderBy = resolveOrderBy(filters?.sort);
  const [rows, total] = await Promise.all([
    prisma.dish.findMany({ where, include: publicInclude, orderBy, skip, take }),
    prisma.dish.count({ where })
  ]);
  return { rows, total };
};

export const findPublicByIds = async (filters, ids = []) => {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const where = {
    ...publicWhere(filters),
    id: { in: ids.map(Number) }
  };
  return prisma.dish.findMany({ where, include: publicInclude });
};

const excludingWhere = (filters, excludeIds = []) => {
  const base = publicWhere(filters);
  if (!Array.isArray(excludeIds) || excludeIds.length === 0) return base;
  return {
    ...base,
    id: { notIn: excludeIds.map(Number) }
  };
};

export const countPublicExcludingIds = async (filters, excludeIds = []) => {
  return prisma.dish.count({ where: excludingWhere(filters, excludeIds) });
};

export const searchPublicExcludingIds = async (filters, excludeIds = [], skip = 0, take = 10) => {
  return prisma.dish.findMany({
    where: excludingWhere(filters, excludeIds),
    include: publicInclude,
    orderBy: resolveOrderBy(filters?.sort),
    skip,
    take
  });
};

// Chi tiết món: xem được cả món tạm hết (UNAVAILABLE) nếu cửa hàng đang mở và chủ quán hoạt động.
export const findPublicById = async (id) => {
  return await prisma.dish.findFirst({
    where: { id, shop: { status: 'OPEN', seller: { account: { status: 'ACTIVE' } } } },
    include: publicInclude
  });
};

export const create = async (data) => {
  // Yêu cầu data phải truyền lên đủ name, price, categoryId, shopId
  return await prisma.dish.create({ data });
};

export const update = async (id, data) => {
  return await prisma.dish.update({
    where: { id: Number(id) },
    data
  });
};

export const remove = async (id) => {
  return await prisma.dish.delete({
    where: { id: Number(id) }
  });
};

export const getDishById = async (id) => {
  return await prisma.dish.findUnique({
    where: { id: Number(id) }
  });
};

export const findByIdWithRelations = async (id) => {
  return await prisma.dish.findUnique({
    where: { id: Number(id) },
    include: publicInclude
  });
};

// Lấy toàn bộ món của một cửa hàng cho chủ quán (gồm cả AVAILABLE và UNAVAILABLE, kể cả khi quán đang CLOSED)
export const findByShopIdForSeller = async (shopId) => {
  return await prisma.dish.findMany({
    where: { shopId: Number(shopId) },
    include: publicInclude,
    orderBy: { id: 'desc' }
  });
};