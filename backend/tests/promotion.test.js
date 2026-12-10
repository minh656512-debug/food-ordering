import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";

let db;
const resetDb = () => {
  const now = Date.now();
  const days = (n) => new Date(now + n * 24 * 60 * 60 * 1000);

  db = {
    nextId: { userVoucher: 1, usage: 1, order: 50 },
    promotions: [
      {
        id: 1,
        name: "Giảm 50% tối đa 40k",
        description: "Áp dụng toàn sàn",
        promotionType: "PERCENTAGE",
        discountMode: "PERCENT",
        discountValue: 50,
        maxDiscount: 40000,
        minOrderValue: 60000,
        startDate: days(-5),
        endDate: days(10),
        usageLimit: 100,
        usedCount: 0,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        terms: "Toàn sàn",
        createdAt: days(-5)
      },
      {
        id: 2,
        name: "Hết hạn",
        promotionType: "FIXED_AMOUNT",
        discountMode: "FIXED",
        discountValue: 20000,
        maxDiscount: 20000,
        minOrderValue: 50000,
        startDate: days(-10),
        endDate: days(-1),
        usageLimit: 50,
        usedCount: 5,
        status: "EXPIRED",
        shopId: null,
        dishId: null,
        createdAt: days(-10)
      },
      {
        id: 3,
        name: "Hết lượt",
        promotionType: "FIXED_AMOUNT",
        discountMode: "FIXED",
        discountValue: 30000,
        maxDiscount: 30000,
        minOrderValue: 50000,
        startDate: days(-2),
        endDate: days(5),
        usageLimit: 1,
        usedCount: 1,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        createdAt: days(-2)
      },
      {
        id: 4,
        name: "Riêng Shop 2",
        promotionType: "FIXED_AMOUNT",
        discountMode: "FIXED",
        discountValue: 25000,
        maxDiscount: 25000,
        minOrderValue: 50000,
        startDate: days(-2),
        endDate: days(5),
        usageLimit: 50,
        usedCount: 0,
        status: "ACTIVE",
        shopId: 2,
        dishId: null,
        createdAt: days(-2)
      },
      {
        id: 5,
        name: "Chào bạn mới",
        promotionType: "NEW_USER",
        discountMode: "FIXED",
        discountValue: 40000,
        maxDiscount: 40000,
        minOrderValue: 50000,
        startDate: days(-2),
        endDate: days(5),
        usageLimit: 50,
        usedCount: 0,
        status: "ACTIVE",
        shopId: null,
        dishId: null,
        createdAt: days(-2)
      },
      {
        id: 6,
        name: "Riêng món 99",
        promotionType: "DISH_DISCOUNT",
        discountMode: "FIXED",
        discountValue: 15000,
        maxDiscount: 15000,
        minOrderValue: 40000,
        startDate: days(-2),
        endDate: days(5),
        usageLimit: 50,
        usedCount: 0,
        status: "ACTIVE",
        shopId: null,
        dishId: 99,
        createdAt: days(-2)
      }
    ],
    vouchers: [
      { id: 1, promotionId: 1, code: "FOOD50", usageLimit: 100, usedCount: 0, perUserLimit: 2, status: "ACTIVE" },
      { id: 2, promotionId: 2, code: "EXP20", usageLimit: 50, usedCount: 5, perUserLimit: 1, status: "ACTIVE" },
      { id: 3, promotionId: 3, code: "OUT1", usageLimit: 1, usedCount: 1, perUserLimit: 1, status: "ACTIVE" },
      { id: 4, promotionId: 4, code: "SHOP2ONLY", usageLimit: 50, usedCount: 0, perUserLimit: 1, status: "ACTIVE" },
      { id: 5, promotionId: 5, code: "NEW40", usageLimit: 50, usedCount: 0, perUserLimit: 1, status: "ACTIVE" },
      { id: 6, promotionId: 6, code: "DISH99", usageLimit: 50, usedCount: 0, perUserLimit: 1, status: "ACTIVE" }
    ],
    userVouchers: [],
    usages: [],
    customerOrderCounts: { 1: 0, 2: 3 },
    carts: {
      1: {
        id: 1,
        customerId: 1,
        items: [
          { id: 1, dishId: 10, quantity: 2, dish: { id: 10, name: "Cơm sườn", price: 75000, shopId: 1, shop: { id: 1, name: "Quán 1" } } }
        ]
      }
    }
  };
};
resetDb();

const withPromo = (v) =>
  v ? { ...v, promotion: db.promotions.find((p) => p.id === v.promotionId) } : null;

const fakePrisma = {
  $executeRawUnsafe: async () => {},
  promotion: {
    count: async () => db.promotions.length,
    findMany: async () =>
      db.promotions.map((p) => ({
        ...p,
        shop: null,
        dish: null,
        vouchers: db.vouchers.filter((v) => v.promotionId === p.id)
      })),
    findUnique: async ({ where }) => {
      const p = db.promotions.find((x) => x.id === where.id);
      return p
        ? { ...p, shop: null, dish: null, vouchers: db.vouchers.filter((v) => v.promotionId === p.id) }
        : null;
    },
    update: async ({ where, data }) => {
      const p = db.promotions.find((x) => x.id === where.id);
      if (data.usedCount?.increment) p.usedCount += data.usedCount.increment;
      else Object.assign(p, data);
      return p;
    },
    updateMany: async ({ where, data }) => {
      const p = db.promotions.find((x) => x.id === where.id);
      if (!p) return { count: 0 };
      if (where.usedCount?.lt !== undefined && !(p.usedCount < where.usedCount.lt)) return { count: 0 };
      if (where.usedCount?.gt !== undefined && !(p.usedCount > where.usedCount.gt)) return { count: 0 };
      if (data.usedCount?.increment) p.usedCount += data.usedCount.increment;
      if (data.usedCount?.decrement) p.usedCount -= data.usedCount.decrement;
      return { count: 1 };
    }
  },
  voucher: {
    findUnique: async ({ where }) => {
      const v = where.id
        ? db.vouchers.find((x) => x.id === where.id)
        : db.vouchers.find((x) => x.code === where.code);
      return withPromo(v);
    },
    update: async ({ where, data }) => {
      const v = db.vouchers.find((x) => x.id === where.id);
      if (data.usedCount?.increment) v.usedCount += data.usedCount.increment;
      else Object.assign(v, data);
      return v;
    },
    updateMany: async ({ where, data }) => {
      const targets = db.vouchers.filter((v) => {
        if (where.id && v.id !== where.id) return false;
        if (where.promotionId && v.promotionId !== where.promotionId) return false;
        if (where.usedCount?.lt !== undefined && !(v.usedCount < where.usedCount.lt)) return false;
        if (where.usedCount?.gt !== undefined && !(v.usedCount > where.usedCount.gt)) return false;
        return true;
      });
      targets.forEach((v) => {
        if (data.usedCount?.increment) v.usedCount += data.usedCount.increment;
        else if (data.usedCount?.decrement) v.usedCount -= data.usedCount.decrement;
        else Object.assign(v, data);
      });
      return { count: targets.length };
    }
  },
  userVoucher: {
    findMany: async ({ where }) =>
      db.userVouchers
        .filter((uv) => uv.customerId === where.customerId)
        .map((uv) => ({ ...uv, voucher: withPromo(db.vouchers.find((v) => v.id === uv.voucherId)) })),
    findUnique: async ({ where }) => {
      if (where.customerId_voucherId) {
        return (
          db.userVouchers.find(
            (uv) =>
              uv.customerId === where.customerId_voucherId.customerId &&
              uv.voucherId === where.customerId_voucherId.voucherId
          ) ?? null
        );
      }
      return db.userVouchers.find((uv) => uv.id === where.id) ?? null;
    },
    create: async ({ data }) => {
      const created = { id: db.nextId.userVoucher++, savedAt: new Date(), usedAt: null, ...data };
      db.userVouchers.push(created);
      return { ...created, voucher: withPromo(db.vouchers.find((v) => v.id === created.voucherId)) };
    },
    updateMany: async ({ where, data }) => {
      const rows = db.userVouchers.filter(
        (uv) => uv.customerId === where.customerId && uv.voucherId === where.voucherId
      );
      rows.forEach((uv) => Object.assign(uv, data));
      return { count: rows.length };
    },
    delete: async ({ where }) => {
      db.userVouchers = db.userVouchers.filter((uv) => uv.id !== where.id);
    }
  },
  voucherUsage: {
    count: async ({ where }) =>
      db.usages.filter(
        (u) =>
          (!where?.customerId || u.customerId === where.customerId) &&
          (!where?.voucherId || u.voucherId === where.voucherId) &&
          (!where?.status || u.status === where.status)
      ).length,
    create: async ({ data }) => {
      const created = { id: db.nextId.usage++, usedAt: new Date(), releasedAt: null, ...data };
      db.usages.push(created);
      return created;
    },
    findUnique: async ({ where }) => {
      const u = db.usages.find((x) => x.orderId === where.orderId);
      return u ? { ...u, voucher: withPromo(db.vouchers.find((v) => v.id === u.voucherId)) } : null;
    },
    updateMany: async ({ where, data }) => {
      const rows = db.usages.filter((u) => u.id === where.id && u.status === where.status);
      rows.forEach((u) => Object.assign(u, data));
      return { count: rows.length };
    },
    aggregate: async () => ({ _sum: { discountAmount: 0 } })
  },
  order: {
    count: async ({ where }) => db.customerOrderCounts[where.customerId] || 0
  },
  cart: {
    findUnique: async ({ where }) => db.carts[where.customerId] || null
  }
};

mock.module("../src/config/prisma.js", { defaultExport: fakePrisma });

const { evaluateVoucherEligibility } = await import("../src/modules/promotion/promotion.rules.js");
const promotionService = await import("../src/modules/promotion/promotion.service.js");

beforeEach(resetDb);

test("lưu voucher thành công và chặn lưu trùng (409 VOUCHER_ALREADY_SAVED)", async () => {
  const saved = await promotionService.saveVoucher(1, 1);
  assert.equal(saved.code, "FOOD50");
  assert.equal(saved.isSaved, true);

  await assert.rejects(
    promotionService.saveVoucher(1, 1),
    (err) => err.status === 409 && err.errorCode === "VOUCHER_ALREADY_SAVED"
  );
});

test("kiểm tra mã giảm giá: không tồn tại, hết hạn, chưa đủ tối thiểu, hết lượt, sai nhà hàng, sai món, khách cũ", async () => {
  // Mã không tồn tại
  await assert.rejects(
    promotionService.applyVoucherPreview(1, { code: "NOPE999" }),
    (err) => err.status === 404 && err.errorCode === "VOUCHER_NOT_FOUND"
  );

  // Hết hạn
  await assert.rejects(
    promotionService.applyVoucherPreview(1, { code: "EXP20" }),
    (err) => err.errorCode === "VOUCHER_EXPIRED"
  );

  // Hết lượt
  await assert.rejects(
    promotionService.applyVoucherPreview(1, { code: "OUT1" }),
    (err) => err.errorCode === "VOUCHER_OUT_OF_STOCK"
  );

  // Sai nhà hàng (cart shopId = 1, voucher shopId = 2)
  await assert.rejects(
    promotionService.applyVoucherPreview(1, { code: "SHOP2ONLY" }),
    (err) => err.errorCode === "VOUCHER_WRONG_SHOP"
  );

  // Thiếu món ăn chỉ định (dishId = 99)
  await assert.rejects(
    promotionService.applyVoucherPreview(1, { code: "DISH99" }),
    (err) => err.errorCode === "VOUCHER_MISSING_DISH"
  );

  // Khách hàng đã có đơn không được dùng NEW_USER
  db.carts[2] = db.carts[1];
  await assert.rejects(
    promotionService.applyVoucherPreview(2, { code: "NEW40" }),
    (err) => err.errorCode === "VOUCHER_NEW_USER_ONLY"
  );

  // Khách mới chưa đủ đơn tối thiểu
  const lowRes = evaluateVoucherEligibility({
    promotion: db.promotions[0],
    voucher: db.vouchers[0],
    subtotal: 30000,
    shopId: 1
  });
  assert.equal(lowRes.ok, false);
  assert.equal(lowRes.errorCode, "VOUCHER_MIN_ORDER_NOT_MET");
});

test("áp dụng voucher phần trăm cắt trần maxDiscount và tính tổng tiền chính xác tại backend", async () => {
  // Cart customer 1: 2 x 75.000 = 150.000đ. FOOD50: 50% (75.000) cắt trần còn 40.000đ -> 110.000đ
  const res = await promotionService.applyVoucherPreview(1, { code: "FOOD50" });
  assert.equal(res.subtotal, 150000);
  assert.equal(res.discountAmount, 40000);
  assert.equal(res.finalTotal, 110000);
});

test("đặt đơn tiêu thụ lượt voucher và hủy đơn hoàn lại lượt sử dụng + khôi phục ví voucher", async () => {
  await promotionService.saveVoucher(1, 1);
  const prep = await promotionService.validateAndPrepareVoucherForOrder(
    {
      customerId: 1,
      voucherCode: "FOOD50",
      shopId: 1,
      items: db.carts[1].items,
      subtotal: 150000
    },
    fakePrisma
  );
  assert.equal(prep.discountAmount, 40000);

  await promotionService.commitVoucherUsageForOrder(
    {
      customerId: 1,
      voucher: prep.voucher,
      promotion: prep.promotion,
      orderId: 501,
      discountAmount: prep.discountAmount
    },
    fakePrisma
  );

  assert.equal(db.vouchers[0].usedCount, 1);
  assert.equal(db.promotions[0].usedCount, 1);
  assert.equal(db.userVouchers[0].status, "USED");
  assert.equal(db.usages[0].status, "APPLIED");

  // Hủy đơn -> hoàn lượt
  const released = await promotionService.releaseVoucherForOrder(501, fakePrisma);
  assert.equal(released.released, true);
  assert.equal(db.vouchers[0].usedCount, 0);
  assert.equal(db.promotions[0].usedCount, 0);
  assert.equal(db.userVouchers[0].status, "SAVED");
  assert.equal(db.usages[0].status, "RELEASED");
});
