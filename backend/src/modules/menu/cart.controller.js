import * as cartService from './cart.service.js';
import { ok } from '../../common/utils/apiResponse.js';
import asyncHandler from '../../common/utils/asyncHandler.js';
// Nhúng hàm tiện ích mà BE1 đã làm sẵn
import { getCurrentCustomerId } from '../../common/utils/currentUser.js'; 

export const getCart = asyncHandler(async (req, res) => {
  // Dùng hàm chuẩn của nhóm để lấy ID Khách hàng, không lấy ID Tài khoản
  const customerId = await getCurrentCustomerId(req); 
  const cartItems = await cartService.getUserCart(customerId);
  res.status(200).json(ok(cartItems));
});

export const addToCart = asyncHandler(async (req, res) => {
  const customerId = await getCurrentCustomerId(req); 
  const { dishId, quantity } = req.body;
  
  const newItem = await cartService.addItemToCart(customerId, dishId, quantity);
  res.status(201).json(ok(newItem, "Đã thêm vào giỏ hàng"));
});

export const updateItem = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const itemId = req.params.id;
    const { quantity } = req.body;
    const updated = await cartService.updateItemQuantity(itemId, quantity, customerId);
    res.status(200).json(ok(updated, "Cập nhật số lượng thành công"));
});

export const removeItem = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    const itemId = req.params.id;
    await cartService.removeItem(itemId, customerId);
    res.status(200).json(ok(null, "Xóa món ăn khỏi giỏ thành công"));
});

export const clearCart = asyncHandler(async (req, res) => {
    const customerId = await getCurrentCustomerId(req);
    await cartService.clearUserCart(customerId);
    res.status(200).json(ok(null, "Đã làm trống giỏ hàng"));
});