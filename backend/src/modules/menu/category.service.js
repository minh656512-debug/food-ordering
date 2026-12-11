import * as categoryRepository from './category.repository.js';

export const buildCategoryTree = (flatCategories = []) => {
  const list = Array.isArray(flatCategories) ? flatCategories : [];
  const byId = new Map();
  for (const raw of list) {
    const id = Number(raw.id);
    if (!Number.isFinite(id)) continue;
    byId.set(id, {
      id,
      name: raw.name,
      description: raw.description ?? null,
      parentId: raw.parentId !== undefined && raw.parentId !== null ? Number(raw.parentId) : null,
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

export const getAllCategories = async ({ flat = false } = {}) => {
  const rows = await categoryRepository.findAll();
  if (flat) return rows;
  return buildCategoryTree(rows);
};

export const expandCategoryIds = async (selectedIds = []) => {
  const normalized = (Array.isArray(selectedIds) ? selectedIds : [selectedIds])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  if (normalized.length === 0) return [];
  const rows = await categoryRepository.findAll();
  const expanded = collectDescendantIds(rows, normalized);
  return expanded.length > 0 ? expanded : normalized;
};

export const createCategory = async (data) => {
  return await categoryRepository.create(data);
};

export const updateCategory = async (id, data) => {
  return await categoryRepository.update(id, data);
};

export const deleteCategory = async (id) => {
  return await categoryRepository.remove(id);
};
