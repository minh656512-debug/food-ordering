import * as cartRepository from './cart.repository.js';
import * as dishRepository from './dish.repository.js';
import * as shopRepository from '../account/shop.repository.js';
import AppError from '../../common/utils/AppError.js';

export const getUserCart = async (customerId) => {
  if (!customerId) throw new AppError(400, 'USER_NOT_FOUND', 'Không tìm thấy ID người dùng');
  return await cartRepository.getCartByUserId(customerId);
};

export const addItemToCart = async (customerId, dishId, quantity = 1) => {
  if (!customerId) throw new AppError(400, 'USER_NOT_FOUND', 'Không tìm thấy ID người dùng');

  const qty = Number(quantity ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    throw new AppError(400, 'INVALID_QUANTITY', 'Số lượng món phải từ 1 đến 99');
  }

  const newDish = await dishRepository.getDishById(dishId);
  if (!newDish) {
    throw new AppError(404, 'DISH_NOT_FOUND', 'Không tìm thấy thông tin món ăn');
  }

  if (newDish.status && newDish.status !== 'AVAILABLE') {
    throw new AppError(409, 'DISH_OUT_OF_STOCK', 'Món ăn hiện đã tạm hết hàng');
  }

  const shop = await shopRepository.findById(newDish.shopId);
  if (shop && shop.status !== 'OPEN') {
    throw new AppError(409, 'SHOP_CLOSED', 'Cửa hàng hiện đã đóng cửa, tạm ngừng nhận đơn');
  }

  const newDishShopId = newDish.shopId;
  let cart = await cartRepository.getCartByUserId(customerId);

  if (!cart) {
    cart = await cartRepository.createCart(customerId);
  } else if (cart.items && cart.items.length > 0) {
    const existingShopId = cart.items[0].dish?.shopId;
    if (existingShopId && existingShopId !== newDishShopId) {
      throw new AppError(
        409,
        'INVALID_SHOP',
        'Không thể thêm món. Giỏ hàng chỉ được chứa các món từ cùng một cửa hàng.'
      );
    }
  }

  return await cartRepository.addCartItem({
    cartId: cart.id,
    dishId: Number(dishId),
    quantity: qty,
  });
};

export const updateItemQuantity = async (itemId, quantity) => {
  const qty = Number(quantity);
  if (!Number.isInteger(qty)) {
    throw new AppError(400, 'INVALID_QUANTITY', 'Số lượng không hợp lệ');
  }
  if (qty <= 0) {
    return await cartRepository.removeCartItem(itemId);
  }
  return await cartRepository.updateCartItemQuantity(itemId, qty);
};

export const removeItem = async (itemId) => {
  return await cartRepository.removeCartItem(itemId);
};

export const clearUserCart = async (customerId) => {
  if (!customerId) throw new AppError(400, 'USER_NOT_FOUND', 'Không tìm thấy ID người dùng');
  const cart = await cartRepository.getCartByUserId(customerId);
  if (!cart) return;
  await cartRepository.clearCartItems(cart.id);
};
