import prisma from "../../config/prisma.js";

export const findPublicById = (id, db = prisma) =>
  db.shop.findFirst({
    where: {
      id: Number(id),
      status: { in: ["OPEN", "CLOSED"] },
    },
  });

export const findDishesByShopId = (
  shopId,
  { keyword, categoryId, inStockOnly } = {},
  db = prisma
) =>
  db.dish.findMany({
    where: {
      shopId: Number(shopId),
      ...(categoryId ? { categoryId: Number(categoryId) } : {}),
      ...(inStockOnly ? { status: "AVAILABLE" } : {}),
      ...(keyword ? { name: { contains: keyword } } : {}),
    },
    include: {
      category: { select: { id: true, name: true } },
      shop: {
        select: {
          id: true,
          name: true,
          address: true,
          openingHours: true,
          status: true,
        },
      },
    },
    orderBy: { id: "asc" },
  });

export const findDishSalesByShopId = (shopId, db = prisma) =>
  db.orderItem.groupBy({
    by: ["dishId"],
    where: {
      dish: { shopId: Number(shopId) },
      order: { status: { notIn: ["CANCELLED", "REJECTED"] } },
    },
    _sum: { quantity: true },
  });

export const findDishReviewStatsByShopId = (shopId, db = prisma) =>
  db.review.groupBy({
    by: ["dishId"],
    where: { dish: { shopId: Number(shopId) } },
    _avg: { rating: true },
    _count: { id: true },
  });

export const findCategoriesByShopId = (shopId, db = prisma) =>
  db.category.findMany({
    where: {
      dishes: { some: { shopId: Number(shopId) } },
    },
    include: {
      _count: {
        select: {
          dishes: { where: { shopId: Number(shopId) } },
        },
      },
    },
    orderBy: { id: "asc" },
  });

export const findReviewsByShopId = (shopId, db = prisma) =>
  db.review.findMany({
    where: { dish: { shopId: Number(shopId) } },
    include: {
      customer: { select: { id: true, fullName: true } },
      dish: { select: { id: true, name: true, image: true } },
    },
    orderBy: { createdAt: "desc" },
  });

export const findCompletedOrdersForReview = (shopId, customerId, db = prisma) =>
  db.order.findMany({
    where: {
      shopId: Number(shopId),
      customerId: Number(customerId),
      status: "COMPLETED",
    },
    include: {
      items: {
        include: {
          dish: { select: { id: true, name: true, image: true } },
        },
      },
      reviews: { select: { dishId: true } },
    },
    orderBy: { createdAt: "desc" },
  });

export const findOrderForReview = (orderId, customerId, shopId, db = prisma) =>
  db.order.findFirst({
    where: {
      id: Number(orderId),
      customerId: Number(customerId),
      shopId: Number(shopId),
      status: "COMPLETED",
    },
    include: {
      items: true,
      reviews: { select: { dishId: true } },
    },
  });

export const createReview = ({ customerId, dishId, orderId, rating, comment }, db = prisma) =>
  db.review.create({
    data: {
      customerId: Number(customerId),
      dishId: Number(dishId),
      orderId: Number(orderId),
      rating: Number(rating),
      comment: comment || null,
    },
    include: {
      customer: { select: { id: true, fullName: true } },
      dish: { select: { id: true, name: true, image: true } },
    },
  });

export const countFollowers = (shopId, db = prisma) =>
  db.shopFollow.count({ where: { shopId: Number(shopId) } });

export const findFollow = (customerId, shopId, db = prisma) =>
  db.shopFollow.findUnique({
    where: {
      customerId_shopId: {
        customerId: Number(customerId),
        shopId: Number(shopId),
      },
    },
  });

export const findFollowedShopIds = async (customerId, db = prisma) => {
  const rows = await db.shopFollow.findMany({
    where: { customerId: Number(customerId) },
    select: { shopId: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => Number(r.shopId));
};

export const findFollowedShops = (customerId, db = prisma) =>
  db.shopFollow.findMany({
    where: { customerId: Number(customerId) },
    include: {
      shop: {
        select: {
          id: true,
          name: true,
          address: true,
          phone: true,
          description: true,
          openingHours: true,
          avatar: true,
          coverImage: true,
          cuisineType: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

export const createFollow = (customerId, shopId, db = prisma) =>
  db.shopFollow.create({
    data: {
      customerId: Number(customerId),
      shopId: Number(shopId),
    },
  });

export const deleteFollow = (customerId, shopId, db = prisma) =>
  db.shopFollow.deleteMany({
    where: {
      customerId: Number(customerId),
      shopId: Number(shopId),
    },
  });
