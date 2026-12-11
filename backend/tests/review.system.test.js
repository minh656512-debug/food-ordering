import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET ??= "test";

let dbState;

const resetDbState = () => {
  dbState = {
    nextIds: { review: 100, image: 100, storeReview: 100, reply: 100, report: 100, log: 100 },
    customers: new Map([
      [10, { id: 10, fullName: "Nguyễn Văn An" }],
      [20, { id: 20, fullName: "Trần Thị Bình" }]
    ]),
    shops: new Map([
      [1, { id: 1, name: "Cơm Tấm Cô Ba", sellerId: 101, status: "OPEN" }],
      [2, { id: 2, name: "Bún Bò Huế Xưa", sellerId: 202, status: "OPEN" }]
    ]),
    dishes: new Map([
      [1, { id: 1, name: "Cơm tấm sườn nướng", image: "/anh/suon.jpg", price: "45000", shopId: 1 }],
      [2, { id: 2, name: "Trà đá", image: "/anh/tra.jpg", price: "5000", shopId: 1 }],
      [3, { id: 3, name: "Bún bò đặc biệt", image: "/anh/bun.jpg", price: "55000", shopId: 2 }]
    ]),
    sellers: new Map([
      [101, { id: 101, fullName: "Phạm Quốc Hùng" }],
      [202, { id: 202, fullName: "Lê Thị Mai" }]
    ]),
    admins: new Map([[1, { id: 1, username: "admin" }]]),
    orders: [
      {
        id: 1,
        customerId: 10,
        shopId: 1,
        status: "COMPLETED",
        items: [
          { id: 11, orderId: 1, dishId: 1, quantity: 2, price: "45000" },
          { id: 12, orderId: 1, dishId: 2, quantity: 1, price: "5000" }
        ]
      },
      {
        id: 2,
        customerId: 10,
        shopId: 1,
        status: "PREPARING",
        items: [{ id: 21, orderId: 2, dishId: 1, quantity: 1, price: "45000" }]
      },
      {
        id: 3,
        customerId: 20,
        shopId: 1,
        status: "COMPLETED",
        items: [{ id: 31, orderId: 3, dishId: 1, quantity: 1, price: "45000" }]
      },
      {
        id: 4,
        customerId: 10,
        shopId: 2,
        status: "COMPLETED",
        items: [{ id: 41, orderId: 4, dishId: 3, quantity: 1, price: "55000" }]
      }
    ],
    reviews: [],
    reviewImages: [],
    storeReviews: [],
    reviewReplies: [],
    reviewReports: [],
    moderationLogs: []
  };
};

const hydrateDishReview = (r) => {
  const dish = dbState.dishes.get(r.dishId) || null;
  const shop = dbState.shops.get(r.shopId) || null;
  const customer = dbState.customers.get(r.customerId) || null;
  const images = dbState.reviewImages.filter((im) => im.reviewId === r.id);
  const rawReply = dbState.reviewReplies.find((rp) => rp.reviewId === r.id) || null;
  const reply = rawReply
    ? { ...rawReply, seller: dbState.sellers.get(rawReply.sellerId) || null }
    : null;
  const reportCount = dbState.reviewReports.filter((rp) => rp.reviewId === r.id).length;

  return {
    ...r,
    customer,
    shop,
    dish: dish ? { ...dish, shop } : null,
    images,
    reply,
    _count: { reports: reportCount }
  };
};

const hydrateStoreReview = (sr) => {
  const shop = dbState.shops.get(sr.shopId) || null;
  const customer = dbState.customers.get(sr.customerId) || null;
  const rawReply = dbState.reviewReplies.find((rp) => rp.storeReviewId === sr.id) || null;
  const reply = rawReply
    ? { ...rawReply, seller: dbState.sellers.get(rawReply.sellerId) || null }
    : null;
  const reportCount = dbState.reviewReports.filter((rp) => rp.storeReviewId === sr.id).length;

  return {
    ...sr,
    customer,
    shop,
    reply,
    _count: { reports: reportCount }
  };
};

const matchesDishWhere = (r, where = {}) => {
  if (where.dishId !== undefined && r.dishId !== Number(where.dishId)) return false;
  if (where.shopId !== undefined && r.shopId !== Number(where.shopId)) return false;
  if (where.customerId !== undefined && r.customerId !== Number(where.customerId)) return false;
  if (where.rating !== undefined && r.rating !== Number(where.rating)) return false;
  if (where.status !== undefined) {
    if (typeof where.status === "string" && r.status !== where.status) return false;
    if (typeof where.status === "object" && where.status.not && r.status === where.status.not) return false;
  }
  if (where.images?.some) {
    const imgs = dbState.reviewImages.filter((i) => i.reviewId === r.id);
    if (imgs.length === 0) return false;
  }
  if (where.images?.none) {
    const imgs = dbState.reviewImages.filter((i) => i.reviewId === r.id);
    if (imgs.length > 0) return false;
  }
  if (where.reports?.some) {
    const reps = dbState.reviewReports.filter((rp) => rp.reviewId === r.id);
    if (reps.length === 0) return false;
  }
  return true;
};

const matchesStoreWhere = (sr, where = {}) => {
  if (where.shopId !== undefined && sr.shopId !== Number(where.shopId)) return false;
  if (where.customerId !== undefined && sr.customerId !== Number(where.customerId)) return false;
  if (where.status !== undefined) {
    if (typeof where.status === "string" && sr.status !== where.status) return false;
    if (typeof where.status === "object" && where.status.not && sr.status === where.status.not) return false;
  }
  if (where.reports?.some) {
    const reps = dbState.reviewReports.filter((rp) => rp.storeReviewId === sr.id);
    if (reps.length === 0) return false;
  }
  return true;
};

resetDbState();

const prismaStub = {
  $transaction: async (fn) => fn(prismaStub),
  order: {
    findUnique: async ({ where }) => {
      const ord = dbState.orders.find((o) => o.id === Number(where.id));
      if (!ord) return null;
      return {
        ...ord,
        shop: dbState.shops.get(ord.shopId),
        items: ord.items.map((it) => ({
          ...it,
          dish: dbState.dishes.get(it.dishId),
          review: dbState.reviews.find((r) => r.orderItemId === it.id) || null
        })),
        reviews: dbState.reviews.filter((r) => r.orderId === ord.id),
        storeReviews: dbState.storeReviews.filter((sr) => sr.orderId === ord.id)
      };
    }
  },
  shop: {
    findFirst: async ({ where }) => {
      for (const s of dbState.shops.values()) {
        if (s.sellerId === Number(where.sellerId)) return s;
      }
      return null;
    }
  },
  review: {
    findFirst: async ({ where }) => {
      const found = dbState.reviews.find(
        (r) =>
          (where.orderId === undefined || r.orderId === Number(where.orderId)) &&
          (where.dishId === undefined || r.dishId === Number(where.dishId))
      );
      return found ? hydrateDishReview(found) : null;
    },
    findUnique: async ({ where }) => {
      const found = dbState.reviews.find((r) => r.id === Number(where.id));
      return found ? hydrateDishReview(found) : null;
    },
    findMany: async ({ where = {}, orderBy, skip = 0, take } = {}) => {
      let list = dbState.reviews.filter((r) => matchesDishWhere(r, where)).map(hydrateDishReview);
      const firstOrder = Array.isArray(orderBy) ? orderBy[0] : orderBy;
      if (firstOrder?.rating === "desc") list.sort((a, b) => b.rating - a.rating);
      else if (firstOrder?.rating === "asc") list.sort((a, b) => a.rating - b.rating);
      else list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
      if (take !== undefined) list = list.slice(skip, skip + take);
      return list;
    },
    count: async ({ where = {} } = {}) => dbState.reviews.filter((r) => matchesDishWhere(r, where)).length,
    create: async ({ data }) => {
      const id = ++dbState.nextIds.review;
      const now = new Date();
      const row = {
        id,
        customerId: data.customerId,
        orderId: data.orderId,
        orderItemId: data.orderItemId ?? null,
        dishId: data.dishId,
        shopId: data.shopId,
        rating: data.rating,
        comment: data.comment ?? null,
        quickTags: data.quickTags ?? null,
        status: data.status || "VISIBLE",
        hideReason: null,
        createdAt: now,
        updatedAt: now
      };
      dbState.reviews.push(row);
      if (data.images?.create) {
        data.images.create.forEach((im) => {
          dbState.reviewImages.push({
            id: ++dbState.nextIds.image,
            reviewId: id,
            imageUrl: im.imageUrl,
            createdAt: now
          });
        });
      }
      return hydrateDishReview(row);
    },
    update: async ({ where, data }) => {
      const idx = dbState.reviews.findIndex((r) => r.id === Number(where.id));
      if (idx === -1) return null;
      dbState.reviews[idx] = { ...dbState.reviews[idx], ...data, updatedAt: new Date() };
      return hydrateDishReview(dbState.reviews[idx]);
    }
  },
  reviewImage: {
    deleteMany: async ({ where }) => {
      dbState.reviewImages = dbState.reviewImages.filter((im) => im.reviewId !== Number(where.reviewId));
    },
    createMany: async ({ data }) => {
      data.forEach((im) => {
        dbState.reviewImages.push({
          id: ++dbState.nextIds.image,
          reviewId: im.reviewId,
          imageUrl: im.imageUrl,
          createdAt: new Date()
        });
      });
    }
  },
  storeReview: {
    findFirst: async ({ where }) => {
      const found = dbState.storeReviews.find(
        (sr) => sr.orderId === Number(where.orderId) && sr.shopId === Number(where.shopId)
      );
      return found ? hydrateStoreReview(found) : null;
    },
    findUnique: async ({ where }) => {
      const found = dbState.storeReviews.find((sr) => sr.id === Number(where.id));
      return found ? hydrateStoreReview(found) : null;
    },
    findMany: async ({ where = {}, skip = 0, take } = {}) => {
      let list = dbState.storeReviews.filter((sr) => matchesStoreWhere(sr, where)).map(hydrateStoreReview);
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
      if (take !== undefined) list = list.slice(skip, skip + take);
      return list;
    },
    count: async ({ where = {} } = {}) => dbState.storeReviews.filter((sr) => matchesStoreWhere(sr, where)).length,
    create: async ({ data }) => {
      const row = {
        id: ++dbState.nextIds.storeReview,
        ...data,
        hideReason: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      dbState.storeReviews.push(row);
      return hydrateStoreReview(row);
    },
    update: async ({ where, data }) => {
      const idx = dbState.storeReviews.findIndex((sr) => sr.id === Number(where.id));
      if (idx === -1) return null;
      dbState.storeReviews[idx] = { ...dbState.storeReviews[idx], ...data, updatedAt: new Date() };
      return hydrateStoreReview(dbState.storeReviews[idx]);
    }
  },
  reviewReply: {
    findFirst: async ({ where }) =>
      dbState.reviewReplies.find(
        (rp) =>
          (where.reviewId !== undefined && rp.reviewId === Number(where.reviewId)) ||
          (where.storeReviewId !== undefined && rp.storeReviewId === Number(where.storeReviewId))
      ) || null,
    findUnique: async ({ where }) =>
      dbState.reviewReplies.find((rp) => rp.id === Number(where.id)) || null,
    create: async ({ data }) => {
      const row = {
        id: ++dbState.nextIds.reply,
        ...data,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      dbState.reviewReplies.push(row);
      return { ...row, seller: dbState.sellers.get(row.sellerId) || null };
    },
    update: async ({ where, data }) => {
      const idx = dbState.reviewReplies.findIndex((rp) => rp.id === Number(where.id));
      dbState.reviewReplies[idx] = { ...dbState.reviewReplies[idx], ...data, updatedAt: new Date() };
      const row = dbState.reviewReplies[idx];
      return { ...row, seller: dbState.sellers.get(row.sellerId) || null };
    },
    delete: async ({ where }) => {
      dbState.reviewReplies = dbState.reviewReplies.filter((rp) => rp.id !== Number(where.id));
    }
  },
  reviewReport: {
    findUnique: async ({ where }) => dbState.reviewReports.find((rp) => rp.id === Number(where.id)) || null,
    findMany: async ({ where = {} } = {}) =>
      dbState.reviewReports
        .filter((rp) => (where.status ? rp.status === where.status : true))
        .map((rp) => ({
          ...rp,
          reporter: { id: rp.reporterId, username: rp.reporterRole.toLowerCase(), role: rp.reporterRole },
          review: rp.reviewId ? hydrateDishReview(dbState.reviews.find((r) => r.id === rp.reviewId)) : null,
          storeReview: rp.storeReviewId
            ? hydrateStoreReview(dbState.storeReviews.find((sr) => sr.id === rp.storeReviewId))
            : null
        })),
    count: async ({ where = {} } = {}) =>
      dbState.reviewReports.filter((rp) => (where.status ? rp.status === where.status : true)).length,
    create: async ({ data }) => {
      const row = {
        id: ++dbState.nextIds.report,
        ...data,
        adminNote: null,
        handledById: null,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      dbState.reviewReports.push(row);
      return {
        ...row,
        reporter: { id: row.reporterId, username: row.reporterRole.toLowerCase(), role: row.reporterRole },
        review: row.reviewId ? hydrateDishReview(dbState.reviews.find((r) => r.id === row.reviewId)) : null,
        storeReview: row.storeReviewId
          ? hydrateStoreReview(dbState.storeReviews.find((sr) => sr.id === row.storeReviewId))
          : null
      };
    },
    update: async ({ where, data }) => {
      const idx = dbState.reviewReports.findIndex((rp) => rp.id === Number(where.id));
      dbState.reviewReports[idx] = { ...dbState.reviewReports[idx], ...data, updatedAt: new Date() };
      return dbState.reviewReports[idx];
    }
  },
  reviewModerationLog: {
    create: async ({ data }) => {
      const row = { id: ++dbState.nextIds.log, ...data, createdAt: new Date() };
      dbState.moderationLogs.push(row);
      return row;
    },
    findMany: async ({ where }) =>
      dbState.moderationLogs
        .filter((l) =>
          where.storeReviewId ? l.storeReviewId === Number(where.storeReviewId) : l.reviewId === Number(where.reviewId)
        )
        .map((l) => ({ ...l, admin: dbState.admins.get(l.adminId) || { id: l.adminId, username: "admin" } }))
  }
};

mock.module("../src/config/prisma.js", { defaultExport: prismaStub });

const reviewService = await import("../src/modules/menu/review.service.js");

test("1 & 5: Customer reviews completed order with images, tags, and store criteria", async () => {
  resetDbState();
  const statusBefore = await reviewService.getOrderReviewStatus(10, 1);
  assert.equal(statusBefore.canReview, true);
  assert.equal(statusBefore.isFullyReviewed, false);

  const dishRev = await reviewService.createDishReview(10, {
    orderId: 1,
    dishId: 1,
    rating: 5,
    comment: "Sườn nướng thơm, đóng gói sạch sẽ",
    quickTags: ["Ngon", "Đóng gói tốt"],
    images: ["/uploads/reviews/rev-1.jpg", "/uploads/reviews/rev-2.jpg"]
  });

  assert.equal(dishRev.rating, 5);
  assert.equal(dishRev.images.length, 2);
  assert.deepEqual(dishRev.quickTags, ["Ngon", "Đóng gói tốt"]);

  const storeRev = await reviewService.createStoreReview(10, {
    orderId: 1,
    shopId: 1,
    foodQualityRating: 5,
    serviceRating: 4,
    preparationTimeRating: 5,
    packagingRating: 5,
    descriptionAccuracyRating: 5,
    comment: "Quán giao nhanh"
  });
  assert.equal(storeRev.overallRating, 4.8);

  const withImgList = await reviewService.getReviewsByDish(1, { hasImage: "true" });
  assert.equal(withImgList.items.length, 1);
  assert.equal(withImgList.summary.averageRating, 5);
});

test("2, 3, 4: Blocks incomplete order, other customer order, and duplicate reviews", async () => {
  resetDbState();

  await assert.rejects(
    () =>
      reviewService.createDishReview(10, {
        orderId: 2, // PREPARING
        dishId: 1,
        rating: 5
      }),
    (err) => err.status === 409 && err.errorCode === "ORDER_NOT_COMPLETED"
  );

  await assert.rejects(
    () =>
      reviewService.createDishReview(10, {
        orderId: 3, // belongs to customer 20
        dishId: 1,
        rating: 4
      }),
    (err) => err.status === 404 && err.errorCode === "ORDER_NOT_FOUND"
  );

  await reviewService.createDishReview(10, { orderId: 1, dishId: 1, rating: 5 });
  await assert.rejects(
    () => reviewService.createDishReview(10, { orderId: 1, dishId: 1, rating: 3 }),
    (err) => err.status === 409 && err.errorCode === "REVIEW_ALREADY_EXISTS"
  );

  await reviewService.createStoreReview(10, { orderId: 1, shopId: 1, foodQualityRating: 5 });
  await assert.rejects(
    () => reviewService.createStoreReview(10, { orderId: 1, shopId: 1, foodQualityRating: 4 }),
    (err) => err.status === 409 && err.errorCode === "STORE_REVIEW_ALREADY_EXISTS"
  );
});

test("6, 7 & 8: Customer edits within 7 days, fails after 7 days, and soft-delete updates average", async () => {
  resetDbState();
  const rev1 = await reviewService.createDishReview(10, { orderId: 1, dishId: 1, rating: 5, comment: "Ban đầu" });
  const rev2 = await reviewService.createDishReview(20, { orderId: 3, dishId: 1, rating: 3, comment: "Khá ổn" });

  let dishData = await reviewService.getReviewsByDish(1);
  assert.equal(dishData.summary.averageRating, 4);
  assert.equal(dishData.summary.totalReviews, 2);

  // Edit within 7 days -> change rev2 from 3 to 5 -> avg becomes 5
  const updated = await reviewService.updateDishReview(20, rev2.id, { rating: 5, comment: "Cập nhật sau khi ăn thêm" });
  assert.equal(updated.rating, 5);
  assert.equal(updated.comment, "Cập nhật sau khi ăn thêm");

  dishData = await reviewService.getReviewsByDish(1);
  assert.equal(dishData.summary.averageRating, 5);

  // Expire rev1 (> 7 days)
  const rawRev1 = dbState.reviews.find((r) => r.id === rev1.id);
  rawRev1.createdAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);

  await assert.rejects(
    () => reviewService.updateDishReview(10, rev1.id, { rating: 1 }),
    (err) => err.status === 409 && err.errorCode === "REVIEW_EDIT_EXPIRED"
  );

  // Delete rev1 -> avg stays computed from remaining visible reviews (only rev2: 5)
  await reviewService.deleteDishReview(10, rev1.id);
  dishData = await reviewService.getReviewsByDish(1);
  assert.equal(dishData.summary.totalReviews, 1);
  assert.equal(dishData.summary.averageRating, 5);
});

test("9 & 10: Seller replies to own shop review, blocks cross-shop reply, and reports do not auto-hide", async () => {
  resetDbState();
  const revShop1 = await reviewService.createDishReview(10, { orderId: 1, dishId: 1, rating: 4, comment: "Ngon" });
  const revShop2 = await reviewService.createDishReview(10, { orderId: 4, dishId: 3, rating: 2, comment: "Mặn" });

  // Seller 101 owns shop 1 -> OK
  const reply = await reviewService.replyToReview(101, revShop1.id, {
    targetType: "DISH",
    content: "Cảm ơn bạn đã ủng hộ Cơm Tấm Cô Ba!"
  });
  assert.equal(reply.content, "Cảm ơn bạn đã ủng hộ Cơm Tấm Cô Ba!");

  const editedReply = await reviewService.updateSellerReply(101, reply.id, "Cảm ơn quý khách nhiều!");
  assert.equal(editedReply.content, "Cảm ơn quý khách nhiều!");

  // Seller 101 tries to reply to shop 2's review -> 403
  await assert.rejects(
    () => reviewService.replyToReview(101, revShop2.id, { targetType: "DISH", content: "Xin lỗi" }),
    (err) => err.status === 403 && err.errorCode === "FORBIDDEN"
  );

  // Report review -> creates PENDING report, review remains VISIBLE
  const report = await reviewService.reportReview(
    { accountId: 101, role: "SELLER" },
    { targetType: "DISH", reviewId: revShop1.id, reason: "SPAM", description: "Nghi spam" }
  );
  assert.equal(report.status, "PENDING");
  const publicAfterReport = await reviewService.getReviewsByDish(1);
  assert.equal(publicAfterReport.items.length, 1);

  await reviewService.deleteSellerReply(101, reply.id);
  const myRevs = await reviewService.getMyReviews(10);
  assert.equal(myRevs.dishReviews.find((r) => r.id === revShop1.id).reply, null);
});

test("11, 12 & 13: Admin hides/restores review, records moderation log, and excludes hidden reviews from averages & stats", async () => {
  resetDbState();
  const r1 = await reviewService.createDishReview(10, { orderId: 1, dishId: 1, rating: 5, comment: "Rất ngon" });
  const r2 = await reviewService.createDishReview(20, { orderId: 3, dishId: 1, rating: 1, comment: "Spam quảng cáo" });

  let statsBefore = await reviewService.getAdminStatistics({});
  assert.equal(statsBefore.totalReviews, 2);
  assert.equal(statsBefore.averageRating, 3);
  assert.equal(statsBefore.distribution[5], 1);
  assert.equal(statsBefore.distribution[1], 1);

  // Hide r2
  const hidden = await reviewService.moderateReview(1, r2.id, {
    targetType: "DISH",
    action: "HIDE",
    reason: "Nội dung spam quảng cáo"
  });
  assert.equal(hidden.status, "HIDDEN");
  assert.equal(hidden.hideReason, "Nội dung spam quảng cáo");

  // Public average & admin stats must exclude hidden review r2
  const publicDish = await reviewService.getReviewsByDish(1);
  assert.equal(publicDish.summary.totalReviews, 1);
  assert.equal(publicDish.summary.averageRating, 5);

  const statsAfterHide = await reviewService.getAdminStatistics({});
  assert.equal(statsAfterHide.totalReviews, 1);
  assert.equal(statsAfterHide.averageRating, 5);
  assert.equal(statsAfterHide.rating1Count, 0);

  // Restore r2
  const restored = await reviewService.moderateReview(1, r2.id, {
    targetType: "DISH",
    action: "RESTORE",
    reason: "Đã xác minh lại"
  });
  assert.equal(restored.status, "VISIBLE");

  const logs = await reviewService.getModerationLogs("DISH", r2.id);
  assert.equal(logs.length, 2);
  assert.equal(logs[0].action, "HIDE");
  assert.equal(logs[1].action, "RESTORE");

  const statsAfterRestore = await reviewService.getAdminStatistics({});
  assert.equal(statsAfterRestore.totalReviews, 2);
  assert.equal(statsAfterRestore.averageRating, 3);
});
