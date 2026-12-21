import prisma from '../../config/prisma.js';

export const findAll = async ({ includeHidden = false } = {}) => {
  return await prisma.category.findMany({
    where: includeHidden ? {} : { status: { not: 'HIDDEN' } },
    include: {
      _count: { select: { dishes: true } }
    },
    orderBy: { id: 'asc' }
  });
};

export const countDishes = async (id) => {
  return await prisma.dish.count({
    where: { categoryId: Number(id) }
  });
};

export const countChildren = async (id) => {
  return await prisma.category.count({
    where: { parentId: Number(id) }
  });
};

export const create = async (data) => {
  return await prisma.category.create({
    data,
    include: {
      _count: { select: { dishes: true } }
    }
  });
};

export const update = async (id, data) => {
  return await prisma.category.update({
    where: { id: Number(id) },
    data,
    include: {
      _count: { select: { dishes: true } }
    }
  });
};

export const remove = async (id) => {
  return await prisma.category.delete({
    where: { id: Number(id) }
  });
};
