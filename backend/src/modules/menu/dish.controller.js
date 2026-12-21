import * as dishService from './dish.service.js';
import { ok } from '../../common/utils/apiResponse.js';
import { parseId } from './dish.schema.js';
import asyncHandler from '../../common/utils/asyncHandler.js';
import { tryGetCustomerId } from '../../common/utils/currentUser.js';

export const getAll = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const result = await dishService.searchDishes(req.query, customerId);
  res.status(200).json(ok(result));
});

export const getById = asyncHandler(async (req, res) => {
  const customerId = await tryGetCustomerId(req);
  const dish = await dishService.getDishDetail(parseId(req.params.id, 'Mã món ăn'), customerId);
  res.status(200).json(ok(dish));
});

export const getSellerDishes = asyncHandler(async (req, res) => {
  const dishes = await dishService.getSellerDishes(req.user.accountId);
  res.status(200).json(ok(dishes));
});

export const create = asyncHandler(async (req, res) => {
  const newDish = await dishService.createSellerDish(req.user.accountId, req.body);
  res.status(201).json(ok(newDish, "Thêm món ăn thành công"));
});

export const update = asyncHandler(async (req, res) => {
  const updatedDish = await dishService.updateSellerDish(
    req.user.accountId,
    req.params.id,
    req.body
  );
  res.status(200).json(ok(updatedDish, "Cập nhật món ăn thành công"));
});

export const remove = asyncHandler(async (req, res) => {
  await dishService.deleteSellerDish(req.user.accountId, req.params.id);
  res.status(200).json(ok(null, "Xóa món ăn thành công"));
});