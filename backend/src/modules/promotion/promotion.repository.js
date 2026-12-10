import prisma from "../../config/prisma.js";

const promotionInclude = {
  shop: {
    select: {
      id: true,
      name: true,
      address: true,
      openingHours: true,
      status: true
    }
  },
  dish: {
    select: {
      id: true,
      name: true,
      price: true,
      image: true,
      shopId: true,
      categoryId: true
    }
  },
  vouchers: {
    orderBy: { id: "asc" }
  }
};

export const findAllPromotions = ({ keyword, shopId, fundingSource, status } = {}, db = prisma) =>
  db.promotion.findMany({
    where: {
      ...(shopId ? { shopId: Number(shopId) } : {}),
      ...(fundingSource && fundingSource !== "ALL" ? { fundingSource } : {}),
      ...(status && status !== "ALL" ? { status } : {}),
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { description: { contains: keyword } },
              { vouchers: { some: { code: { contains: keyword } } } }
            ]
          }
        : {})
    },
    include: promotionInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }]
  });

export const findPromotionById = (id, db = prisma) =>
  db.promotion.findUnique({
    where: { id: Number(id) },
    include: promotionInclude
  });

export const createPromotion = (promoData, voucherData, db = prisma) =>
  db.promotion.create({
    data: {
      ...promoData,
      vouchers: { create: voucherData }
    },
    include: promotionInclude
  });

export const updatePromotion = (id, data, db = prisma) =>
  db.promotion.update({
    where: { id: Number(id) },
    data,
    include: promotionInclude
  });

export const updateVouchersByPromotionId = (promotionId, data, db = prisma) =>
  db.voucher.updateMany({
    where: { promotionId: Number(promotionId) },
    data
  });

export const deletePromotion = (id, db = prisma) =>
  db.promotion.delete({
    where: { id: Number(id) }
  });

export const createVoucherForPromotion = (promotionId, data, db = prisma) =>
  db.voucher.create({
    data: {
      promotionId: Number(promotionId),
      ...data
    },
    include: {
      promotion: {
        include: {
          shop: promotionInclude.shop,
          dish: promotionInclude.dish
        }
      }
    }
  });

export const findVoucherById = (id, db = prisma) =>
  db.voucher.findUnique({
    where: { id: Number(id) },
    include: {
      promotion: {
        include: {
          shop: promotionInclude.shop,
          dish: promotionInclude.dish
        }
      }
    }
  });

export const findVoucherByCode = (code, db = prisma) =>
  db.voucher.findUnique({
    where: { code: String(code || "").trim().toUpperCase() },
    include: {
      promotion: {
        include: {
          shop: promotionInclude.shop,
          dish: promotionInclude.dish
        }
      }
    }
  });

export const listVouchers = ({ keyword, shopId, fundingSource } = {}, db = prisma) =>
  db.voucher.findMany({
    where: {
      ...(keyword ? { code: { contains: keyword } } : {}),
      ...(shopId || (fundingSource && fundingSource !== "ALL")
        ? {
            promotion: {
              ...(shopId ? { shopId: Number(shopId) } : {}),
              ...(fundingSource && fundingSource !== "ALL" ? { fundingSource } : {})
            }
          }
        : {})
    },
    include: {
      promotion: {
        include: {
          shop: promotionInclude.shop,
          dish: promotionInclude.dish
        }
      }
    },
    orderBy: { id: "asc" }
  });

export const findUserVouchersByCustomer = (customerId, db = prisma) =>
  db.userVoucher.findMany({
    where: { customerId: Number(customerId) },
    include: {
      voucher: {
        include: {
          promotion: {
            include: {
              shop: promotionInclude.shop,
              dish: promotionInclude.dish
            }
          }
        }
      }
    },
    orderBy: [{ savedAt: "desc" }, { id: "desc" }]
  });

export const findUserVoucher = (customerId, voucherId, db = prisma) =>
  db.userVoucher.findUnique({
    where: {
      customerId_voucherId: {
        customerId: Number(customerId),
        voucherId: Number(voucherId)
      }
    }
  });

export const findUserVoucherById = (id, db = prisma) =>
  db.userVoucher.findUnique({
    where: { id: Number(id) }
  });

export const createUserVoucher = (customerId, voucherId, db = prisma) =>
  db.userVoucher.create({
    data: {
      customerId: Number(customerId),
      voucherId: Number(voucherId),
      status: "SAVED"
    },
    include: {
      voucher: {
        include: {
          promotion: {
            include: {
              shop: promotionInclude.shop,
              dish: promotionInclude.dish
            }
          }
        }
      }
    }
  });

export const updateUserVoucherStatus = (customerId, voucherId, data, db = prisma) =>
  db.userVoucher.updateMany({
    where: {
      customerId: Number(customerId),
      voucherId: Number(voucherId)
    },
    data
  });

export const deleteUserVoucher = (id, db = prisma) =>
  db.userVoucher.delete({
    where: { id: Number(id) }
  });

export const countAppliedVoucherUsageByCustomer = (customerId, voucherId, db = prisma) =>
  db.voucherUsage.count({
    where: {
      customerId: Number(customerId),
      voucherId: Number(voucherId),
      status: "APPLIED"
    }
  });

export const countCustomerNonCancelledOrders = (customerId, db = prisma) =>
  db.order.count({
    where: {
      customerId: Number(customerId),
      status: { notIn: ["CANCELLED", "REJECTED"] }
    }
  });

export const findCustomerCart = (customerId, db = prisma) =>
  db.cart.findUnique({
    where: { customerId: Number(customerId) },
    include: {
      items: {
        include: {
          dish: {
            include: {
              shop: { select: { id: true, name: true, status: true } },
              category: { select: { id: true, name: true } }
            }
          }
        }
      }
    }
  });

export const findShopsByIds = (ids = [], db = prisma) => {
  if (!ids.length || typeof db?.shop?.findMany !== "function") return Promise.resolve([]);
  return db.shop.findMany({
    where: { id: { in: ids.map(Number) } },
    select: { id: true, name: true, status: true }
  });
};

export const findCategoriesByIds = (ids = [], db = prisma) => {
  if (!ids.length || typeof db?.category?.findMany !== "function") return Promise.resolve([]);
  return db.category.findMany({
    where: { id: { in: ids.map(Number) } },
    select: { id: true, name: true }
  });
};

export const findDishesByIds = (ids = [], db = prisma) => {
  if (!ids.length || typeof db?.dish?.findMany !== "function") return Promise.resolve([]);
  return db.dish.findMany({
    where: { id: { in: ids.map(Number) } },
    select: { id: true, name: true, price: true, shopId: true, categoryId: true, status: true }
  });
};

export const incrementVoucherUsedCountIfAvailable = async (voucher, db = prisma) => {
  if (voucher.usageLimit !== null && voucher.usageLimit !== undefined) {
    const res = await db.voucher.updateMany({
      where: {
        id: voucher.id,
        usedCount: { lt: Number(voucher.usageLimit) }
      },
      data: { usedCount: { increment: 1 } }
    });
    return res.count;
  }
  await db.voucher.update({
    where: { id: voucher.id },
    data: { usedCount: { increment: 1 } }
  });
  return 1;
};

export const incrementPromotionUsedCountIfAvailable = async (promotion, db = prisma) => {
  if (promotion.usageLimit !== null && promotion.usageLimit !== undefined) {
    const res = await db.promotion.updateMany({
      where: {
        id: promotion.id,
        usedCount: { lt: Number(promotion.usageLimit) }
      },
      data: { usedCount: { increment: 1 } }
    });
    return res.count;
  }
  await db.promotion.update({
    where: { id: promotion.id },
    data: { usedCount: { increment: 1 } }
  });
  return 1;
};

export const createVoucherUsage = (data, db = prisma) =>
  db.voucherUsage.create({ data });

export const findVoucherUsagesByOrderId = async (orderId, db = prisma) => {
  if (!db?.voucherUsage) return [];
  if (typeof db.voucherUsage.findMany === "function") {
    return db.voucherUsage.findMany({
      where: { orderId: Number(orderId) },
      include: {
        shop: { select: { id: true, name: true } },
        voucher: {
          include: {
            promotion: {
              select: {
                id: true,
                name: true,
                promotionType: true,
                discountMode: true,
                fundingSource: true,
                shopId: true
              }
            }
          }
        }
      },
      orderBy: { id: "asc" }
    });
  }
  if (typeof db.voucherUsage.findUnique === "function") {
    const single = await db.voucherUsage.findUnique({
      where: { orderId: Number(orderId) },
      include: {
        voucher: {
          include: {
            promotion: {
              select: {
                id: true,
                name: true,
                promotionType: true,
                discountMode: true,
                fundingSource: true,
                shopId: true
              }
            }
          }
        }
      }
    });
    return single ? [single] : [];
  }
  return [];
};

export const findVoucherUsageByOrderId = async (orderId, db = prisma) => {
  const list = await findVoucherUsagesByOrderId(orderId, db);
  return list[0] || null;
};

export const releaseVoucherUsage = async (usageId, db = prisma) => {
  const res = await db.voucherUsage.updateMany({
    where: { id: usageId, status: "APPLIED" },
    data: { status: "RELEASED", releasedAt: new Date() }
  });
  return res?.count ?? 0;
};

export const decrementVoucherUsedCount = (voucherId, db = prisma) =>
  db.voucher.updateMany({
    where: { id: voucherId, usedCount: { gt: 0 } },
    data: { usedCount: { decrement: 1 } }
  });

export const decrementPromotionUsedCount = (promotionId, db = prisma) =>
  db.promotion.updateMany({
    where: { id: promotionId, usedCount: { gt: 0 } },
    data: { usedCount: { decrement: 1 } }
  });

export const createOrderCostAllocation = async (data, db = prisma) => {
  if (!db?.orderCostAllocation || typeof db.orderCostAllocation.create !== "function") {
    return null;
  }
  return db.orderCostAllocation.create({ data });
};

export const reverseOrderCostAllocations = async (orderId, db = prisma) => {
  if (!db?.orderCostAllocation || typeof db.orderCostAllocation.updateMany !== "function") {
    return { count: 0 };
  }
  return db.orderCostAllocation.updateMany({
    where: { orderId: Number(orderId), status: "ACTIVE" },
    data: { status: "REVERSED" }
  });
};

export const findVoucherUsagesByFilter = async (
  { fundingSource, shopId, promotionId, status, from, to, page = 1, limit = 50, paginate = false } = {},
  db = prisma
) => {
  if (!db?.voucherUsage || typeof db.voucherUsage.findMany !== "function") {
    return paginate ? { rows: [], total: 0 } : [];
  }

  const where = {
    ...(fundingSource ? { fundingSource } : {}),
    ...(shopId ? { shopId: Number(shopId) } : {}),
    ...(status ? { status } : {}),
    ...(promotionId
      ? {
          OR: [{ promotionId: Number(promotionId) }, { voucher: { promotionId: Number(promotionId) } }]
        }
      : {}),
    ...(from || to
      ? {
          usedAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lt: to } : {})
          }
        }
      : {})
  };

  const include = {
    customer: { select: { id: true, fullName: true } },
    shop: { select: { id: true, name: true } },
    order: {
      select: {
        id: true,
        status: true,
        foodSubtotal: true,
        shippingFee: true,
        platformDiscountAmount: true,
        storeDiscountAmount: true,
        totalDiscountAmount: true,
        serviceFee: true,
        storeNetRevenue: true,
        totalAmount: true,
        createdAt: true,
        shopId: true,
        shop: { select: { id: true, name: true } }
      }
    },
    voucher: {
      select: {
        id: true,
        code: true,
        promotionId: true,
        promotion: {
          select: {
            id: true,
            name: true,
            discountMode: true,
            discountValue: true,
            fundingSource: true
          }
        }
      }
    }
  };

  if (paginate) {
    const [rows, total] = await Promise.all([
      db.voucherUsage.findMany({
        where,
        include,
        orderBy: [{ usedAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit
      }),
      typeof db.voucherUsage.count === "function" ? db.voucherUsage.count({ where }) : Promise.resolve(0)
    ]);
    return { rows, total };
  }

  return db.voucherUsage.findMany({
    where,
    include,
    orderBy: [{ usedAt: "desc" }, { id: "desc" }]
  });
};

export const getUsageStatsSummary = async ({ fundingSource, shopId } = {}, db = prisma) => {
  const baseWhere = {
    ...(fundingSource ? { fundingSource } : {}),
    ...(shopId ? { shopId: Number(shopId) } : {})
  };

  const [totalUsages, appliedUsages, releasedUsages, totalDiscountAgg] = await Promise.all([
    db.voucherUsage.count({ where: baseWhere }),
    db.voucherUsage.count({ where: { ...baseWhere, status: "APPLIED" } }),
    db.voucherUsage.count({ where: { ...baseWhere, status: "RELEASED" } }),
    db.voucherUsage.aggregate({
      where: { ...baseWhere, status: "APPLIED" },
      _sum: { discountAmount: true }
    })
  ]);
  return {
    totalUsages,
    appliedUsages,
    releasedUsages,
    totalDiscountAmount: Number(totalDiscountAgg._sum?.discountAmount || 0)
  };
};

export const countPromotionUsages = (promotionId, db = prisma) =>
  db.voucherUsage.count({
    where: {
      OR: [{ promotionId: Number(promotionId) }, { voucher: { promotionId: Number(promotionId) } }]
    }
  });
