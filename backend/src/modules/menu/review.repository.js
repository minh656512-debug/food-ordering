import prisma from '../../config/prisma.js';

const dishReviewInclude = {
  customer: { select: { id: true, fullName: true } },
  dish: {
    select: {
      id: true,
      name: true,
      image: true,
      shopId: true,
      shop: { select: { id: true, name: true } }
    }
  },
  shop: { select: { id: true, name: true } },
  images: { orderBy: { id: 'asc' } },
  reply: {
    include: { seller: { select: { id: true, fullName: true } } }
  },
  _count: { select: { reports: true } }
};

const storeReviewInclude = {
  customer: { select: { id: true, fullName: true } },
  shop: { select: { id: true, name: true } },
  reply: {
    include: { seller: { select: { id: true, fullName: true } } }
  },
  _count: { select: { reports: true } }
};

export const findOrderForReview = (orderId, db = prisma) =>
  db.order.findUnique({
    where: { id: Number(orderId) },
    include: {
      shop: { select: { id: true, name: true, status: true } },
      items: {
        include: {
          dish: { select: { id: true, name: true, image: true, price: true } },
          review: { select: { id: true, status: true } }
        },
        orderBy: { id: 'asc' }
      },
      reviews: { select: { id: true, dishId: true, status: true } },
      storeReviews: { select: { id: true, shopId: true, status: true } }
    }
  });

export const findDishReviewByOrderAndDish = (orderId, dishId, db = prisma) =>
  db.review.findFirst({
    where: { orderId: Number(orderId), dishId: Number(dishId) }
  });

export const findDishReviewById = (id, db = prisma) =>
  db.review.findUnique({
    where: { id: Number(id) },
    include: dishReviewInclude
  });

export const createDishReview = async ({ customerId, orderId, orderItemId, dishId, shopId, rating, comment, quickTags, images = [] }) =>
  prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        customerId: Number(customerId),
        orderId: Number(orderId),
        orderItemId: orderItemId ? Number(orderItemId) : null,
        dishId: Number(dishId),
        shopId: Number(shopId),
        rating: Number(rating),
        comment: comment || null,
        quickTags: quickTags?.length ? JSON.stringify(quickTags) : null,
        status: 'VISIBLE',
        ...(images.length > 0 && {
          images: {
            create: images.map((url) => ({ imageUrl: url }))
          }
        })
      },
      include: dishReviewInclude
    });
    return created;
  });

export const updateDishReview = async (id, data) =>
  prisma.$transaction(async (tx) => {
    const updatePayload = {};
    if (data.rating !== undefined) updatePayload.rating = Number(data.rating);
    if (data.comment !== undefined) updatePayload.comment = data.comment;
    if (data.quickTags !== undefined) {
      updatePayload.quickTags = data.quickTags?.length ? JSON.stringify(data.quickTags) : null;
    }

    if (Array.isArray(data.images)) {
      await tx.reviewImage.deleteMany({ where: { reviewId: Number(id) } });
      if (data.images.length > 0) {
        await tx.reviewImage.createMany({
          data: data.images.map((url) => ({ reviewId: Number(id), imageUrl: url }))
        });
      }
    }

    return tx.review.update({
      where: { id: Number(id) },
      data: updatePayload,
      include: dishReviewInclude
    });
  });

export const softDeleteDishReview = (id, db = prisma) =>
  db.review.update({
    where: { id: Number(id) },
    data: { status: 'DELETED' },
    include: dishReviewInclude
  });

export const findPublicDishReviews = async (dishId, { rating, hasImage, sort = 'newest', page = 1, limit = 10 }) => {
  const where = {
    dishId: Number(dishId),
    status: 'VISIBLE',
    ...(rating && { rating: Number(rating) }),
    ...(hasImage === true && { images: { some: {} } }),
    ...(hasImage === false && { images: { none: {} } })
  };
  const orderBy =
    sort === 'highest'
      ? [{ rating: 'desc' }, { createdAt: 'desc' }]
      : sort === 'lowest'
        ? [{ rating: 'asc' }, { createdAt: 'desc' }]
        : [{ createdAt: 'desc' }, { id: 'desc' }];

  const [rows, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: dishReviewInclude,
      orderBy,
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.review.count({ where })
  ]);
  return { rows, total };
};

export const aggregateDishStats = async (dishId) => {
  const rows = await prisma.review.findMany({
    where: { dishId: Number(dishId), status: 'VISIBLE' },
    select: { rating: true }
  });
  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  rows.forEach((r) => {
    const star = Math.min(5, Math.max(1, Number(r.rating) || 0));
    dist[star] = (dist[star] || 0) + 1;
    sum += star;
  });
  const totalReviews = rows.length;
  return {
    averageRating: totalReviews > 0 ? Number((sum / totalReviews).toFixed(2)) : 0,
    totalReviews,
    distribution: dist
  };
};

// ---- Store Reviews ----

export const findStoreReviewByOrderAndShop = (orderId, shopId, db = prisma) =>
  db.storeReview.findFirst({
    where: { orderId: Number(orderId), shopId: Number(shopId) }
  });

export const findStoreReviewById = (id, db = prisma) =>
  db.storeReview.findUnique({
    where: { id: Number(id) },
    include: storeReviewInclude
  });

export const createStoreReview = (data, db = prisma) =>
  db.storeReview.create({
    data: {
      customerId: Number(data.customerId),
      orderId: Number(data.orderId),
      shopId: Number(data.shopId),
      foodQualityRating: data.foodQualityRating ?? null,
      serviceRating: data.serviceRating ?? null,
      preparationTimeRating: data.preparationTimeRating ?? null,
      packagingRating: data.packagingRating ?? null,
      descriptionAccuracyRating: data.descriptionAccuracyRating ?? null,
      overallRating: data.overallRating,
      comment: data.comment || null,
      status: 'VISIBLE'
    },
    include: storeReviewInclude
  });

export const updateStoreReview = (id, data, db = prisma) =>
  db.storeReview.update({
    where: { id: Number(id) },
    data,
    include: storeReviewInclude
  });

export const softDeleteStoreReview = (id, db = prisma) =>
  db.storeReview.update({
    where: { id: Number(id) },
    data: { status: 'DELETED' },
    include: storeReviewInclude
  });

export const findPublicStoreReviews = async (shopId, { page = 1, limit = 10 }) => {
  const where = { shopId: Number(shopId), status: 'VISIBLE' };
  const [storeRows, storeTotal, dishRows] = await Promise.all([
    prisma.storeReview.findMany({
      where,
      include: storeReviewInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.storeReview.count({ where }),
    prisma.review.findMany({
      where: { shopId: Number(shopId), status: 'VISIBLE' },
      include: dishReviewInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20
    })
  ]);
  return { storeRows, storeTotal, dishRows };
};

export const aggregateStoreStats = async (shopId) => {
  const [storeRows, dishRows] = await Promise.all([
    prisma.storeReview.findMany({
      where: { shopId: Number(shopId), status: 'VISIBLE' },
      select: {
        overallRating: true,
        foodQualityRating: true,
        serviceRating: true,
        preparationTimeRating: true,
        packagingRating: true,
        descriptionAccuracyRating: true
      }
    }),
    prisma.review.findMany({
      where: { shopId: Number(shopId), status: 'VISIBLE' },
      select: { rating: true }
    })
  ]);

  const avgField = (list, key) => {
    const vals = list.map((x) => x[key]).filter((v) => v !== null && v !== undefined).map(Number);
    if (vals.length === 0) return 0;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
  };

  const storeTotal = storeRows.length;
  const dishTotal = dishRows.length;
  const storeOverallSum = storeRows.reduce((s, r) => s + Number(r.overallRating), 0);
  const dishSum = dishRows.reduce((s, r) => s + Number(r.rating), 0);

  // Điểm trung bình ưu tiên tính từ đánh giá cửa hàng hợp lệ; nếu chưa có đánh giá cửa hàng thì phản ánh từ đánh giá món hợp lệ
  const averageRating =
    storeTotal > 0
      ? Number((storeOverallSum / storeTotal).toFixed(2))
      : dishTotal > 0
        ? Number((dishSum / dishTotal).toFixed(2))
        : 0;

  return {
    averageRating,
    totalReviews: storeTotal > 0 ? storeTotal : dishTotal,
    totalStoreReviews: storeTotal,
    totalDishReviews: dishTotal,
    foodQualityAvg: avgField(storeRows, 'foodQualityRating'),
    serviceAvg: avgField(storeRows, 'serviceRating'),
    preparationTimeAvg: avgField(storeRows, 'preparationTimeRating'),
    packagingAvg: avgField(storeRows, 'packagingRating'),
    descriptionAccuracyAvg: avgField(storeRows, 'descriptionAccuracyRating')
  };
};

// ---- Customer My Reviews ----

export const findCustomerReviews = async (customerId) => {
  const [dishReviews, storeReviews] = await Promise.all([
    prisma.review.findMany({
      where: { customerId: Number(customerId), status: { not: 'DELETED' } },
      include: dishReviewInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    }),
    prisma.storeReview.findMany({
      where: { customerId: Number(customerId), status: { not: 'DELETED' } },
      include: storeReviewInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    })
  ]);
  return { dishReviews, storeReviews };
};

// ---- Seller ----

export const findShopBySellerId = (sellerId, db = prisma) =>
  db.shop.findFirst({ where: { sellerId: Number(sellerId) }, orderBy: { id: 'desc' } });

export const findSellerReviews = async (shopId, { type = 'ALL', rating, keyword, from, to }) => {
  const dateRange =
    from || to
      ? {
          createdAt: {
            ...(from && { gte: from }),
            ...(to && { lt: to })
          }
        }
      : {};

  const dishWhere = {
    shopId: Number(shopId),
    status: { not: 'DELETED' },
    ...(rating && { rating: Number(rating) }),
    ...(keyword && { dish: { name: { contains: keyword } } }),
    ...dateRange
  };

  const storeWhere = {
    shopId: Number(shopId),
    status: { not: 'DELETED' },
    ...(rating && { overallRating: { gte: Number(rating) - 0.5, lte: Number(rating) + 0.5 } }),
    ...dateRange
  };

  const [dishRows, storeRows] = await Promise.all([
    type === 'STORE'
      ? []
      : prisma.review.findMany({
          where: dishWhere,
          include: dishReviewInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
        }),
    type === 'DISH' || keyword
      ? []
      : prisma.storeReview.findMany({
          where: storeWhere,
          include: storeReviewInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
        })
  ]);

  return { dishRows, storeRows };
};

export const findReplyByTarget = (targetType, reviewId, db = prisma) =>
  db.reviewReply.findFirst({
    where: targetType === 'STORE' ? { storeReviewId: Number(reviewId) } : { reviewId: Number(reviewId) }
  });

export const findReplyById = (replyId, db = prisma) =>
  db.reviewReply.findUnique({
    where: { id: Number(replyId) },
    include: { seller: { select: { id: true, fullName: true } } }
  });

export const createReply = (data, db = prisma) =>
  db.reviewReply.create({
    data,
    include: { seller: { select: { id: true, fullName: true } } }
  });

export const updateReply = (replyId, content, db = prisma) =>
  db.reviewReply.update({
    where: { id: Number(replyId) },
    data: { content },
    include: { seller: { select: { id: true, fullName: true } } }
  });

export const deleteReply = (replyId, db = prisma) =>
  db.reviewReply.delete({ where: { id: Number(replyId) } });

// ---- Reports & Admin Moderation ----

export const createReport = (data, db = prisma) =>
  db.reviewReport.create({
    data,
    include: {
      reporter: {
        select: {
          username: true,
          customer: { select: { fullName: true } },
          seller: { select: { fullName: true } }
        }
      },
      review: {
        include: {
          dish: { select: { name: true } },
          shop: { select: { name: true } },
          customer: { select: { fullName: true } }
        }
      },
      storeReview: {
        include: {
          shop: { select: { name: true } },
          customer: { select: { fullName: true } }
        }
      }
    }
  });

export const findReports = async ({ status, page = 1, limit = 15 }) => {
  const where = { ...(status && { status }) };
  const [rows, total] = await Promise.all([
    prisma.reviewReport.findMany({
      where,
      include: {
        reporter: {
          select: {
            username: true,
            customer: { select: { fullName: true } },
            seller: { select: { fullName: true } }
          }
        },
        review: {
          include: {
            dish: { select: { name: true } },
            shop: { select: { name: true } },
            customer: { select: { fullName: true } }
          }
        },
        storeReview: {
          include: {
            shop: { select: { name: true } },
            customer: { select: { fullName: true } }
          }
        }
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit
    }),
    prisma.reviewReport.count({ where })
  ]);
  return { rows, total };
};

export const findReportById = (reportId, db = prisma) =>
  db.reviewReport.findUnique({ where: { id: Number(reportId) } });

export const updateReportAndMaybeHide = async (reportId, { status, adminNote, handledById, hideReview, targetType, targetReviewId }) =>
  prisma.$transaction(async (tx) => {
    const updatedReport = await tx.reviewReport.update({
      where: { id: Number(reportId) },
      data: { status, adminNote: adminNote ?? null, handledById: Number(handledById) }
    });

    if (hideReview && targetReviewId) {
      const reason = adminNote || 'Ẩn đánh giá theo báo cáo vi phạm';
      if (targetType === 'STORE') {
        await tx.storeReview.update({
          where: { id: Number(targetReviewId) },
          data: { status: 'HIDDEN', hideReason: reason }
        });
        await tx.reviewModerationLog.create({
          data: {
            storeReviewId: Number(targetReviewId),
            adminId: Number(handledById),
            action: 'HIDE',
            reason
          }
        });
      } else {
        await tx.review.update({
          where: { id: Number(targetReviewId) },
          data: { status: 'HIDDEN', hideReason: reason }
        });
        await tx.reviewModerationLog.create({
          data: {
            reviewId: Number(targetReviewId),
            adminId: Number(handledById),
            action: 'HIDE',
            reason
          }
        });
      }
    }

    return updatedReport;
  });

export const moderateReviewWithLog = async ({ targetType, reviewId, adminId, action, reason }) =>
  prisma.$transaction(async (tx) => {
    const nextStatus = action === 'HIDE' ? 'HIDDEN' : 'VISIBLE';
    const nextReason = action === 'HIDE' ? reason : null;

    let updated;
    if (targetType === 'STORE') {
      updated = await tx.storeReview.update({
        where: { id: Number(reviewId) },
        data: { status: nextStatus, hideReason: nextReason },
        include: storeReviewInclude
      });
      await tx.reviewModerationLog.create({
        data: { storeReviewId: Number(reviewId), adminId: Number(adminId), action, reason }
      });
    } else {
      updated = await tx.review.update({
        where: { id: Number(reviewId) },
        data: { status: nextStatus, hideReason: nextReason },
        include: dishReviewInclude
      });
      await tx.reviewModerationLog.create({
        data: { reviewId: Number(reviewId), adminId: Number(adminId), action, reason }
      });
    }
    return updated;
  });

export const findModerationLogs = (targetType, reviewId) =>
  prisma.reviewModerationLog.findMany({
    where: targetType === 'STORE' ? { storeReviewId: Number(reviewId) } : { reviewId: Number(reviewId) },
    include: { admin: { select: { id: true, username: true } } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
  });

export const findAdminReviews = async ({ type = 'ALL', shopId, dishId, rating, status, reportedOnly, keyword, from, to }) => {
  const dateRange =
    from || to
      ? {
          createdAt: {
            ...(from && { gte: from }),
            ...(to && { lt: to })
          }
        }
      : {};

  const dishWhere = {
    ...(shopId && { shopId: Number(shopId) }),
    ...(dishId && { dishId: Number(dishId) }),
    ...(rating && { rating: Number(rating) }),
    ...(status ? { status } : { status: { not: 'DELETED' } }),
    ...(reportedOnly && { reports: { some: {} } }),
    ...(keyword && {
      OR: [
        { comment: { contains: keyword } },
        { dish: { name: { contains: keyword } } },
        { shop: { name: { contains: keyword } } },
        { customer: { fullName: { contains: keyword } } }
      ]
    }),
    ...dateRange
  };

  const storeWhere = {
    ...(shopId && { shopId: Number(shopId) }),
    ...(rating && { overallRating: { gte: Number(rating) - 0.5, lte: Number(rating) + 0.5 } }),
    ...(status ? { status } : { status: { not: 'DELETED' } }),
    ...(reportedOnly && { reports: { some: {} } }),
    ...(keyword && {
      OR: [
        { comment: { contains: keyword } },
        { shop: { name: { contains: keyword } } },
        { customer: { fullName: { contains: keyword } } }
      ]
    }),
    ...dateRange
  };

  const [dishRows, storeRows] = await Promise.all([
    type === 'STORE'
      ? []
      : prisma.review.findMany({
          where: dishWhere,
          include: dishReviewInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
        }),
    type === 'DISH' || dishId
      ? []
      : prisma.storeReview.findMany({
          where: storeWhere,
          include: storeReviewInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
        })
  ]);

  return { dishRows, storeRows };
};

export const findVisibleReviewsForAdminStats = async ({ from, to }) => {
  const dateRange =
    from || to
      ? {
          createdAt: {
            ...(from && { gte: from }),
            ...(to && { lt: to })
          }
        }
      : {};

  const [dishRows, pendingReportsCount] = await Promise.all([
    prisma.review.findMany({
      where: { status: 'VISIBLE', ...dateRange },
      select: { id: true, rating: true, createdAt: true }
    }),
    prisma.reviewReport.count({
      where: { status: 'PENDING' }
    })
  ]);

  return { dishRows, pendingReportsCount };
};
