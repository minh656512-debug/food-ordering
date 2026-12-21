import prisma from '../../config/prisma.js';

const normalizeCart = (cart) => {
  if (!cart) return cart;
  return {
    ...cart,
    subtotal: Number(cart.subtotal ?? 0),
    items: (cart.items || []).map((item) => ({
      ...item,
      dish: item.dish
        ? {
            ...item.dish,
            price: Number(item.dish.price ?? 0),
          }
        : item.dish,
    })),
  };
};

export const recalculateCartSubtotal = async (cartId, db = prisma) => {
  const safeCartId = Number(cartId);
  const items = await db.cartItem.findMany({
    where: { cartId: safeCartId },
    include: { dish: { select: { price: true } } },
  });
  const subtotal = items.reduce(
    (sum, it) => sum + Number(it.dish?.price ?? 0) * Number(it.quantity ?? 0),
    0
  );
  await db.cart.update({
    where: { id: safeCartId },
    data: { subtotal },
  });
  return subtotal;
};

export const getCartByUserId = async (customerId) => {
  const cart = await prisma.cart.findFirst({
    where: { customerId: Number(customerId) },
    include: {
      items: {
        include: {
          dish: {
            include: {
              shop: {
                select: {
                  id: true,
                  name: true,
                  status: true,
                },
              },
            },
          },
        },
        orderBy: { id: 'asc' },
      },
    },
  });
  return normalizeCart(cart);
};

export const findCartItemById = async (itemId) => {
  return await prisma.cartItem.findUnique({
    where: { id: Number(itemId) },
    include: {
      cart: { select: { id: true, customerId: true } },
    },
  });
};

export const createCart = async (customerId) => {
  return await prisma.cart.create({
    data: { customerId: Number(customerId) },
  });
};

export const addCartItem = async (data) => {
  const cartId = Number(data.cartId);
  const item = await prisma.cartItem.upsert({
    where: {
      cartId_dishId: {
        cartId,
        dishId: Number(data.dishId),
      },
    },
    update: {
      quantity: { increment: Number(data.quantity) || 1 },
    },
    create: {
      cartId,
      dishId: Number(data.dishId),
      quantity: Number(data.quantity) || 1,
    },
  });
  await recalculateCartSubtotal(cartId);
  return item;
};

export const updateCartItemQuantity = async (itemId, quantity) => {
  const updated = await prisma.cartItem.update({
    where: { id: Number(itemId) },
    data: { quantity: Number(quantity) },
  });
  if (updated?.cartId) {
    await recalculateCartSubtotal(updated.cartId);
  }
  return updated;
};

export const removeCartItem = async (itemId) => {
  const deleted = await prisma.cartItem.delete({
    where: { id: Number(itemId) },
  });
  if (deleted?.cartId) {
    await recalculateCartSubtotal(deleted.cartId);
  }
  return deleted;
};

export const clearCartItems = async (cartId) => {
  await prisma.$transaction([
    prisma.cartItem.deleteMany({
      where: { cartId: Number(cartId) },
    }),
    prisma.cart.update({
      where: { id: Number(cartId) },
      data: { subtotal: 0 },
    }),
  ]);
};
