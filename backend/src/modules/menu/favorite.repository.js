import prisma from "../../config/prisma.js";

export const findEntriesByCustomerId = (customerId, db = prisma) =>
  db.favoriteDish.findMany({
    where: { customerId: Number(customerId) },
    select: { dishId: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

export const findDetailedByCustomerId = (customerId, db = prisma) =>
  db.favoriteDish.findMany({
    where: { customerId: Number(customerId) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      dish: {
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
      },
    },
  });

export const findOne = (customerId, dishId, db = prisma) =>
  db.favoriteDish.findUnique({
    where: {
      customerId_dishId: {
        customerId: Number(customerId),
        dishId: Number(dishId),
      },
    },
  });

export const upsertFavorite = (customerId, dishId, db = prisma) => {
  const now = new Date();
  return db.favoriteDish.upsert({
    where: {
      customerId_dishId: {
        customerId: Number(customerId),
        dishId: Number(dishId),
      },
    },
    create: {
      customerId: Number(customerId),
      dishId: Number(dishId),
      createdAt: now,
    },
    update: {
      createdAt: now,
    },
  });
};

export const removeFavorite = (customerId, dishId, db = prisma) =>
  db.favoriteDish.deleteMany({
    where: {
      customerId: Number(customerId),
      dishId: Number(dishId),
    },
  });
