import AppError from '../../common/utils/AppError.js';
import * as categoryRepository from './category.repository.js';

const DEFAULT_CATEGORY_ICONS = {
  1: 'utensils',
  2: 'soup',
  3: 'coffee',
  4: 'cookie',
  5: 'cake'
};

const VALID_CATEGORY_STATUS = new Set(['VISIBLE', 'HIDDEN']);

const toCategoryDto = (raw) => ({
  id: Number(raw.id),
  name: raw.name,
  description: raw.description ?? null,
  icon: raw.icon || DEFAULT_CATEGORY_ICONS[Number(raw.id)] || 'utensils',
  status: raw.status || 'VISIBLE',
  parentId: raw.parentId !== undefined && raw.parentId !== null ? Number(raw.parentId) : null,
  dishCount: Number(raw._count?.dishes ?? raw.dishCount ?? 0)
});

const sanitizeCategoryPayload = (data = {}, { partial = false } = {}) => {
  const payload = {};

  if (!partial || data.name !== undefined) {
    const cleanName = String(data.name ?? '').trim();
    if (!cleanName) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Tên danh mục không được để trống');
    }
    if (cleanName.length > 100) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Tên danh mục tối đa 100 ký tự');
    }
    payload.name = cleanName;
  }

  if (data.description !== undefined) {
    const cleanDesc = data.description === null ? '' : String(data.description).trim();
    if (cleanDesc.length > 255) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Mô tả danh mục tối đa 255 ký tự');
    }
    payload.description = cleanDesc || null;
  }

  if (data.icon !== undefined) {
    const cleanIcon = String(data.icon ?? '').trim();
    payload.icon = cleanIcon ? cleanIcon.slice(0, 50) : 'utensils';
  }

  if (data.status !== undefined) {
    const upper = String(data.status ?? '').trim().toUpperCase();
    if (!VALID_CATEGORY_STATUS.has(upper)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Trạng thái danh mục chỉ nhận VISIBLE hoặc HIDDEN');
    }
    payload.status = upper;
  }

  if (data.parentId !== undefined) {
    if (data.parentId === null || data.parentId === '') {
      payload.parentId = null;
    } else {
      const parentId = Number(data.parentId);
      if (!Number.isInteger(parentId) || parentId < 1) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Mã danh mục cha không hợp lệ');
      }
      payload.parentId = parentId;
    }
  }

  return payload;
};

export const buildCategoryTree = (flatCategories = []) => {
  const list = Array.isArray(flatCategories) ? flatCategories : [];
  const byId = new Map();
  for (const raw of list) {
    const id = Number(raw.id);
    if (!Number.isFinite(id)) continue;
    byId.set(id, {
      ...toCategoryDto(raw),
      level: 1,
      children: []
    });
  }

  const roots = [];
  for (const node of byId.values()) {
    if (node.parentId && node.parentId !== node.id && byId.has(node.parentId)) {
      byId.get(node.parentId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  const assignLevels = (nodes, level = 1, visited = new Set()) => {
    nodes.sort((a, b) => a.id - b.id);
    for (const node of nodes) {
      if (visited.has(node.id)) continue;
      visited.add(node.id);
      node.level = level;
      if (node.children.length > 0) {
        assignLevels(node.children, level + 1, visited);
      }
    }
  };

  assignLevels(roots, 1);
  return roots;
};

export const collectDescendantIds = (flatCategories = [], selectedIds = []) => {
  const list = Array.isArray(flatCategories) ? flatCategories : [];
  const childrenMap = new Map();
  for (const item of list) {
    const id = Number(item.id);
    const parentId = item.parentId !== undefined && item.parentId !== null ? Number(item.parentId) : null;
    if (parentId !== null) {
      if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
      childrenMap.get(parentId).push(id);
    }
  }

  const result = new Set();
  const queue = (Array.isArray(selectedIds) ? selectedIds : [selectedIds])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  while (queue.length > 0) {
    const current = queue.shift();
    if (result.has(current)) continue;
    result.add(current);
    const kids = childrenMap.get(current) || [];
    for (const kid of kids) {
      if (!result.has(kid)) queue.push(kid);
    }
  }

  return Array.from(result);
};

export const getAllCategories = async ({ flat = false, includeHidden = false } = {}) => {
  const rows = await categoryRepository.findAll({ includeHidden });
  if (flat) return rows.map(toCategoryDto);
  return buildCategoryTree(rows);
};

export const expandCategoryIds = async (selectedIds = []) => {
  const normalized = (Array.isArray(selectedIds) ? selectedIds : [selectedIds])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  if (normalized.length === 0) return [];
  const rows = await categoryRepository.findAll({ includeHidden: true });
  const expanded = collectDescendantIds(rows, normalized);
  return expanded.length > 0 ? expanded : normalized;
};

export const createCategory = async (data) => {
  const payload = sanitizeCategoryPayload(data, { partial: false });
  const created = await categoryRepository.create(payload);
  return toCategoryDto(created);
};

export const updateCategory = async (id, data) => {
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Mã danh mục không hợp lệ');
  }
  const payload = sanitizeCategoryPayload(data, { partial: true });
  if (payload.parentId === catId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Danh mục không thể tự làm danh mục cha');
  }
  const updated = await categoryRepository.update(catId, payload);
  return toCategoryDto(updated);
};

export const deleteCategory = async (id) => {
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Mã danh mục không hợp lệ');
  }
  if (typeof categoryRepository.countDishes === 'function') {
    const usedCount = await categoryRepository.countDishes(catId);
    if (usedCount > 0) {
      throw new AppError(409, 'CATEGORY_IN_USE', 'Không thể xóa danh mục đang có món ăn');
    }
  }
  if (typeof categoryRepository.countChildren === 'function') {
    const childCount = await categoryRepository.countChildren(catId);
    if (childCount > 0) {
      throw new AppError(409, 'CATEGORY_IN_USE', 'Không thể xóa danh mục đang có danh mục con');
    }
  }
  try {
    return await categoryRepository.remove(catId);
  } catch (err) {
    if (err?.code === 'P2003') {
      throw new AppError(409, 'CATEGORY_IN_USE', 'Không thể xóa danh mục đang có món ăn');
    }
    throw err;
  }
};
