import prisma from '../../config/prisma.js';

export const getCartByUserId = async (customerId) => {
  return await prisma.cart.findFirst({
    where: { customerId: Number(customerId) },
    include: {
      items: {
        include: { dish: true }
      }
    }
  });
};

// BỔ SUNG: Hàm tạo giỏ hàng mới cho người dùng
export const createCart = async (customerId) => {
  return await prisma.cart.create({
    data: { customerId: Number(customerId) }
  });
};

export const addCartItem = async (data) => {
  return await prisma.cartItem.upsert({
    where: {
      cartId_dishId: {
        cartId: Number(data.cartId),
        dishId: Number(data.dishId)
      }
    },
    update: {
      quantity: { increment: Number(data.quantity) || 1 }
    },
    create: {
      cartId: Number(data.cartId),
      dishId: Number(data.dishId),
      quantity: Number(data.quantity) || 1
    }
  });
};

export const updateCartItemQuantity = async (itemId, quantity) => {
  return await prisma.cartItem.update({
    where: { id: Number(itemId) },
    data: { quantity: Number(quantity) }
  });
};

export const removeCartItem = async (itemId) => {
  return await prisma.cartItem.delete({
    where: { id: Number(itemId) }
  });
};