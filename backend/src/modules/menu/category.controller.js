import * as categoryService from './category.service.js';
import { ROLES } from '../../common/constants/roles.js';
import { ok } from '../../common/utils/apiResponse.js';
import asyncHandler from '../../common/utils/asyncHandler.js';
import { verifyToken } from '../../common/utils/jwt.js';

const canIncludeHiddenCategories = (req) => {
  const header = String(req.headers.authorization || '');
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return false;
  try {
    const payload = verifyToken(token.trim());
    return payload?.role === ROLES.ADMIN || payload?.role === ROLES.SELLER;
  } catch {
    return false;
  }
};

export const getAll = asyncHandler(async (req, res) => {
  const flat = req.query.flat === 'true' || req.query.flat === '1';
  const wantsHidden = req.query.includeHidden === 'true' || req.query.includeHidden === '1';
  const includeHidden = wantsHidden && canIncludeHiddenCategories(req);
  const categories = await categoryService.getAllCategories({ flat, includeHidden });
  res.status(200).json(ok(categories));
});

export const create = asyncHandler(async (req, res) => {
  const newCategory = await categoryService.createCategory(req.body);
  res.status(201).json(ok(newCategory, "Tạo danh mục thành công"));
});

export const update = asyncHandler(async (req, res) => {
  const updatedCategory = await categoryService.updateCategory(req.params.id, req.body);
  res.status(200).json(ok(updatedCategory, "Cập nhật thành công"));
});

export const remove = asyncHandler(async (req, res) => {
  await categoryService.deleteCategory(req.params.id);
  res.status(200).json(ok(null, "Xóa danh mục thành công"));
});
