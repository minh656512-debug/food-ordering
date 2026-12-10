import { ok } from "../../common/utils/apiResponse.js";
import asyncHandler from "../../common/utils/asyncHandler.js";
import { getCurrentCustomerId, tryGetCustomerId } from "../../common/utils/currentUser.js";
import { parseId } from "./dish.schema.js";
import * as restaurantService from "./restaurant.service.js";

export const getById = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const data = await restaurantService.getRestaurantDetail(id);
  res.status(200).json(ok(data));
});

export const getDishes = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const customerId = await tryGetCustomerId(req);
  const data = await restaurantService.getRestaurantDishes(id, req.query, customerId);
  res.status(200).json(ok(data));
});

export const getCategories = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const data = await restaurantService.getRestaurantCategories(id);
  res.status(200).json(ok(data));
});

export const getPopularDishes = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const customerId = await tryGetCustomerId(req);
  const data = await restaurantService.getRestaurantPopularDishes(id, req.query.limit, customerId);
  res.status(200).json(ok(data));
});

export const getReviews = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const customerId = await tryGetCustomerId(req);
  const data = await restaurantService.getRestaurantReviews(id, customerId);
  res.status(200).json(ok(data));
});

export const createReview = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id, "Mã nhà hàng");
  const customerId = await getCurrentCustomerId(req);
  const data = await restaurantService.createRestaurantReview(id, customerId, req.body);
  res.status(201).json(ok(data, "Cảm ơn bạn đã gửi đánh giá"));
});
