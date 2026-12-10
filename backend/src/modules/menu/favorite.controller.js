import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { getCurrentCustomerId } from "../../common/utils/currentUser.js";
import { parseId } from "./dish.schema.js";
import * as favoriteService from "./favorite.service.js";

export const getMyFavorites = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const data = await favoriteService.getCustomerFavorites(customerId);
  res.status(200).json(ok(data));
});

export const addFavorite = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const dishId = parseId(req.params.dishId, "Mã món ăn");
  const data = await favoriteService.addFavoriteDish(customerId, dishId);
  res.status(200).json(ok(data, "Đã thêm món ăn vào mục yêu thích"));
});

export const removeFavorite = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const dishId = parseId(req.params.dishId, "Mã món ăn");
  const data = await favoriteService.removeFavoriteDish(customerId, dishId);
  res.status(200).json(ok(data, "Đã bỏ món ăn khỏi mục yêu thích"));
});

export const toggleFavorite = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req);
  const dishId = parseId(req.params.dishId, "Mã món ăn");
  const data = await favoriteService.toggleFavoriteDish(customerId, dishId);
  const message = data.isFavorite
    ? "Đã thêm món ăn vào mục yêu thích"
    : "Đã bỏ món ăn khỏi mục yêu thích";
  res.status(200).json(ok(data, message));
});
