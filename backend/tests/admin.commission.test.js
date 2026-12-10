import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-admin-commission-secret";

const ADMIN_ACCOUNT_ID = 1;
const SELLER_ACCOUNT_ID = 2;
const CUSTOMER_ACCOUNT_ID = 4;

let mockAccounts = [];
let mockShops = [];
let mockOrders = [];

const resetData = () => {
    mockAccounts = [
        { id: ADMIN_ACCOUNT_ID, role: "ADMIN", status: "ACTIVE", createdAt: new Date("2026-10-01T00:00:00Z") },
        { id: SELLER_ACCOUNT_ID, role: "SELLER", status: "ACTIVE", createdAt: new Date("2026-10-02T00:00:00Z") },
        { id: CUSTOMER_ACCOUNT_ID, role: "CUSTOMER", status: "ACTIVE", createdAt: new Date("2026-10-03T00:00:00Z") }
    ];

    mockShops = [
        {
            id: 1,
            name: "Cơm Tấm Cô Ba",
            status: "OPEN",
            seller: { fullName: "Phạm Quốc Hùng", account: { status: "ACTIVE" } }
        },
        {
            id: 2,
            name: "Phở Bò Hà Nội",
            status: "OPEN",
            seller: { fullName: "Đỗ Thị Lan", account: { status: "ACTIVE" } }
        }
    ];

    mockOrders = [];
};
resetData();

const inRange = (dt, from, to) => {
    const t = new Date(dt).getTime();
    if (from && t < from.getTime()) return false;
    if (to && t >= to.getTime()) return false;
    return true;
};

const isCompletedPaidNonRefunded = (o) =>
    o.status === "COMPLETED" &&
    o.payments.some((p) => p.status === "PAID") &&
    !o.payments.some((p) => p.status === "REFUNDED" || Boolean(p.refund));

mock.module("@prisma/client", {
    namedExports: {
        PrismaClient: class {
            account = {
                findUnique: async ({ where }) =>
                    mockAccounts.find((a) => a.id === where?.id) || {
                        id: where?.id || 1,
                        role: "CUSTOMER",
                        status: "ACTIVE"
                    },
                groupBy: async ({ by, where }) => {
                    const scoped = where?.createdAt
                        ? mockAccounts.filter((a) => inRange(a.createdAt, where.createdAt.gte, where.createdAt.lt))
                        : mockAccounts;
                    const map = new Map();
                    for (const a of scoped) {
                        const key = by.map((k) => a[k]).join("|");
                        const cur = map.get(key) || { ...Object.fromEntries(by.map((k) => [k, a[k]])), _count: { _all: 0 } };
                        cur._count._all += 1;
                        map.set(key, cur);
                    }
                    return [...map.values()];
                }
            };
            shop = {
                groupBy: async () => [{ status: "OPEN", _count: { _all: mockShops.length } }],
                count: async () => 0,
                findMany: async () => mockShops
            };
            order = {
                groupBy: async ({ where }) => {
                    const scoped = where?.createdAt
                        ? mockOrders.filter((o) => inRange(o.createdAt, where.createdAt.gte, where.createdAt.lt))
                        : mockOrders;
                    const map = new Map();
                    for (const o of scoped) {
                        const cur = map.get(o.status) || { status: o.status, _count: { _all: 0 } };
                        cur._count._all += 1;
                        map.set(o.status, cur);
                    }
                    return [...map.values()];
                },
                findMany: async ({ where = {}, skip = 0, take } = {}) => {
                    const filtered = mockOrders
                        .filter((o) => {
                            if (where.status && o.status !== where.status) return false;
                            if (where.shopId && o.shopId !== where.shopId) return false;
                            if (where.id && o.id !== where.id) return false;
                            if (where.createdAt && !inRange(o.createdAt, where.createdAt.gte, where.createdAt.lt)) return false;
                            return true;
                        })
                        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
                    return typeof take === "number" ? filtered.slice(skip, skip + take) : filtered;
                },
                count: async ({ where = {} } = {}) =>
                    mockOrders.filter((o) => {
                        if (where.status && o.status !== where.status) return false;
                        if (where.shopId && o.shopId !== where.shopId) return false;
                        if (where.createdAt && !inRange(o.createdAt, where.createdAt.gte, where.createdAt.lt)) return false;
                        return true;
                    }).length
            };
            payment = {
                findMany: async ({ where = {}, skip = 0, take } = {}) => {
                    const list = mockOrders.flatMap((o) => o.payments.map((p) => ({ ...p, orderId: o.id, order: o })));
                    const filtered = list.filter((p) =>
                        where.order?.createdAt ? inRange(p.order.createdAt, where.order.createdAt.gte, where.order.createdAt.lt) : true
                    );
                    return typeof take === "number" ? filtered.slice(skip, skip + take) : filtered;
                },
                count: async ({ where = {} } = {}) =>
                    mockOrders
                        .flatMap((o) => o.payments.map((p) => ({ ...p, order: o })))
                        .filter((p) =>
                            where.order?.createdAt ? inRange(p.order.createdAt, where.order.createdAt.gte, where.order.createdAt.lt) : true
                        ).length
            };
            $queryRawUnsafe = async (sql, ...params) => {
                if (sql.includes("COLUMN_NAME = 'TyLeHoaHong'")) {
                    return [{ COLUMN_NAME: "TyLeHoaHong" }];
                }
                if (sql.includes("AS netRevenue") && sql.includes("AS completedPaidOrders")) {
                    const from = params[7];
                    const to = params[8];
                    const scoped = mockOrders.filter((o) => inRange(o.createdAt, from, to));
                    const completedPaid = scoped.filter(isCompletedPaidNonRefunded);
                    return [
                        {
                            netRevenue: completedPaid.reduce((s, o) => s + Number(o.totalAmount || 0), 0),
                            completedPaidOrders: BigInt(completedPaid.length),
                            paidRevenue: completedPaid.reduce((s, o) => s + Number(o.totalAmount || 0), 0)
                        }
                    ];
                }
                if (sql.includes("AS totalRefunded") && sql.includes("FROM HOAN_TIEN")) {
                    const [from, to] = params;
                    const refunds = mockOrders
                        .filter((o) => inRange(o.createdAt, from, to))
                        .flatMap((o) => o.payments.map((p) => p.refund).filter(Boolean));
                    return [
                        {
                            totalRefunded: refunds.reduce((s, r) => s + Number(r.amount || 0), 0),
                            refundCount: BigInt(refunds.length)
                        }
                    ];
                }
                if (sql.includes("AS completedOrders") && sql.includes("AS cancelledOrders") && sql.includes("AS netRevenue")) {
                    return [];
                }
                if (sql.includes("AS revenue") && sql.includes("AS orders") && sql.includes("GROUP BY period")) {
                    return [];
                }
                if (sql.includes("AS revenue") && sql.includes("AS orders")) {
                    return [{ revenue: 0, orders: BigInt(0) }];
                }
                return [];
            };
            $executeRawUnsafe = async () => 1;
            $connect = async () => {};
        }
    }
});

const { default: app } = await import("../src/app.js");
const { signToken } = await import("../src/common/utils/jwt.js");
const { aggregateCommissionAnalytics } = await import("../src/modules/order/statistic.commission.js");

let server;
let baseV1;

before(async () => {
    server = app.listen(0);
    baseV1 = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => server.close());
beforeEach(() => resetData());

const token = (accountId, role) => signToken({ accountId, role });
const makeOrder = ({
    id,
    shopId = 1,
    createdAt = "2026-12-05T10:00:00.000Z",
    status = "COMPLETED",
    foodSubtotal = 200000,
    storeDiscountAmount = 0,
    platformDiscountAmount = 0,
    shippingFee = 0,
    commissionRate = 3,
    payments = [{ id: id * 10, method: "SEPAY", status: "PAID", amount: 200000, refund: null }]
}) => ({
    id,
    shopId,
    customerId: CUSTOMER_ACCOUNT_ID,
    status,
    createdAt: new Date(createdAt),
    foodSubtotal,
    storeDiscountAmount,
    platformDiscountAmount,
    totalDiscountAmount: storeDiscountAmount + platformDiscountAmount,
    shippingFee,
    serviceFee: 0,
    commissionRate,
    totalAmount: Math.max(0, foodSubtotal + shippingFee - storeDiscountAmount - platformDiscountAmount),
    receiverName: "Khách Test",
    customer: { id: CUSTOMER_ACCOUNT_ID, fullName: "Khách Test" },
    shop: mockShops.find((s) => s.id === shopId) || mockShops[0],
    items: [{ quantity: 1, price: foodSubtotal }],
    payments
});

test("RBAC: Chỉ Admin truy cập được các API thống kê hoa hồng 3%", async () => {
    const unauth = await fetch(`${baseV1}/admin/statistics/commission`);
    assert.equal(unauth.status, 401);

    for (const [accId, role] of [
        [SELLER_ACCOUNT_ID, "SELLER"],
        [CUSTOMER_ACCOUNT_ID, "CUSTOMER"]
    ]) {
        for (const path of [
            "/admin/statistics/commission",
            "/admin/statistics/commission/stores",
            "/admin/statistics/commission/orders"
        ]) {
            const res = await fetch(`${baseV1}${path}`, {
                headers: { Authorization: `Bearer ${token(accId, role)}` }
            });
            assert.equal(res.status, 403);
        }
    }
});

test("Case 1-11: Tính hoa hồng 3% chuẩn xác trên tất cả trạng thái, voucher sàn/quán, phí ship và chống trùng đơn", async () => {
    const headers = { Authorization: `Bearer ${token(ADMIN_ACCOUNT_ID, "ADMIN")}` };

    mockOrders = [
        // Case 1: 200.000đ hợp lệ -> hoa hồng 6.000đ, quán 194.000đ (Shop 1)
        makeOrder({ id: 101, shopId: 1, foodSubtotal: 200000 }),
        // Case 2: 500.000đ hợp lệ -> hoa hồng 15.000đ, quán 485.000đ (Shop 2)
        makeOrder({
            id: 102,
            shopId: 2,
            foodSubtotal: 500000,
            payments: [{ id: 1020, method: "VNPAY", status: "PAID", amount: 500000, refund: null }]
        }),
        // Case 3: Đơn bị hủy -> 0đ
        makeOrder({
            id: 103,
            shopId: 1,
            status: "CANCELLED",
            foodSubtotal: 300000,
            payments: [{ id: 1030, method: "COD", status: "UNPAID", amount: 300000, refund: null }]
        }),
        // Case 4: Giao dịch thất bại -> 0đ
        makeOrder({
            id: 104,
            shopId: 1,
            status: "PENDING",
            foodSubtotal: 150000,
            payments: [{ id: 1040, method: "MOMO", status: "FAILED", amount: 150000, refund: null }]
        }),
        // Case 5: Đơn chưa thanh toán -> 0đ
        makeOrder({
            id: 105,
            shopId: 2,
            status: "COMPLETED",
            foodSubtotal: 180000,
            payments: [{ id: 1050, method: "COD", status: "UNPAID", amount: 180000, refund: null }]
        }),
        // Case 6: Đơn hoàn tiền -> 0đ hoa hồng, ghi nhận hoàn tiền 250.000đ
        makeOrder({
            id: 106,
            shopId: 2,
            status: "REJECTED",
            foodSubtotal: 250000,
            payments: [
                {
                    id: 1060,
                    method: "VNPAY",
                    status: "REFUNDED",
                    amount: 250000,
                    refund: { id: 1, amount: 250000, refundedAt: new Date("2026-12-06T12:00:00Z") }
                }
            ]
        }),
        // Case 8: Voucher cửa hàng (200k món - 20k quán -> 180k tính hoa hồng -> 5.400đ)
        makeOrder({
            id: 107,
            shopId: 1,
            foodSubtotal: 200000,
            storeDiscountAmount: 20000,
            payments: [{ id: 1070, method: "COD", status: "PAID", amount: 180000, refund: null }]
        }),
        // Case 9: Voucher sàn (200k món - 30k sàn -> 200k tính hoa hồng -> 6.000đ)
        makeOrder({
            id: 108,
            shopId: 1,
            foodSubtotal: 200000,
            platformDiscountAmount: 30000,
            payments: [{ id: 1080, method: "SEPAY", status: "PAID", amount: 170000, refund: null }]
        }),
        // Case 10: Phí giao hàng (200k món + 25k ship -> không tính ship -> 6.000đ)
        makeOrder({
            id: 109,
            shopId: 1,
            foodSubtotal: 200000,
            shippingFee: 25000,
            payments: [{ id: 1090, method: "COD", status: "PAID", amount: 225000, refund: null }]
        }),
        // Case 11: Đơn có 2 giao dịch (1 FAILED + 1 PAID) chỉ tính 1 lần (200k -> 6.000đ)
        makeOrder({
            id: 110,
            shopId: 2,
            foodSubtotal: 200000,
            payments: [
                { id: 1102, method: "VNPAY", status: "PAID", amount: 200000, refund: null },
                { id: 1101, method: "MOMO", status: "FAILED", amount: 200000, refund: null }
            ]
        })
    ];

    // Kiểm tra chống trùng khi danh sách có phần tử lặp ID
    const dedupCheck = aggregateCommissionAnalytics([...mockOrders, mockOrders[0]], { shops: mockShops });
    assert.equal(dedupCheck.overview.eligibleOrders, 6);

    const commRes = await fetch(
        `${baseV1}/admin/statistics/commission?startDate=2026-12-01&endDate=2026-12-10&groupBy=day`,
        { headers }
    );
    assert.equal(commRes.status, 200);
    const comm = (await commRes.json()).data;

    // 6 đơn hợp lệ:
    // Shop 1: #101 (200k -> 6k), #107 (180k -> 5.4k), #108 (200k -> 6k), #109 (200k -> 6k)
    // Shop 2: #102 (500k -> 15k), #110 (200k -> 6k)
    // Tổng giá trị món hợp lệ = 200 + 500 + 200 + 200 + 200 + 200 = 1.500.000đ
    // Tổng doanh thu tính hoa hồng = 1.500.000 - 20.000 = 1.480.000đ
    // Tổng hoa hồng 3% = 6000 + 15000 + 5400 + 6000 + 6000 + 6000 = 44.400đ
    // Cửa hàng được hưởng = 1.480.000 - 44.400 = 1.435.600đ
    assert.equal(comm.overview.eligibleOrders, 6);
    assert.equal(comm.overview.totalFoodRevenue, 1500000);
    assert.equal(comm.overview.commissionableRevenue, 1480000);
    assert.equal(comm.overview.platformCommission, 44400);
    assert.equal(comm.overview.storeNetEarnings, 1435600);
    assert.equal(comm.overview.totalRefunded, 250000);
    assert.equal(comm.overview.commissionRate, 3);

    // Case 7: Phân bổ theo từng cửa hàng
    const storesRes = await fetch(
        `${baseV1}/admin/statistics/commission/stores?startDate=2026-12-01&endDate=2026-12-10&sort=commission_desc`,
        { headers }
    );
    assert.equal(storesRes.status, 200);
    const storesData = (await storesRes.json()).data;
    assert.equal(storesData.items.length, 2);

    const shop1 = storesData.items.find((s) => s.shopId === 1);
    const shop2 = storesData.items.find((s) => s.shopId === 2);
    assert.equal(shop1.eligibleOrders, 4);
    assert.equal(shop1.commissionableRevenue, 780000);
    assert.equal(shop1.platformCommission, 23400);
    assert.equal(shop1.storeNetEarnings, 756600);

    assert.equal(shop2.eligibleOrders, 2);
    assert.equal(shop2.commissionableRevenue, 700000);
    assert.equal(shop2.platformCommission, 21000);
    assert.equal(shop2.storeNetEarnings, 679000);
    assert.equal(shop2.totalRefunded, 250000);

    // Lọc chi tiết đơn theo shopId & kiểm tra từng dòng #107, #108, #109
    const ordRes = await fetch(
        `${baseV1}/admin/statistics/commission/orders?startDate=2026-12-01&endDate=2026-12-10&shopId=1`,
        { headers }
    );
    assert.equal(ordRes.status, 200);
    const ordItems = (await ordRes.json()).data.items;
    const o107 = ordItems.find((x) => x.id === 107);
    const o108 = ordItems.find((x) => x.id === 108);
    const o109 = ordItems.find((x) => x.id === 109);
    assert.equal(o107.commissionableRevenue, 180000);
    assert.equal(o107.platformCommission, 5400);
    assert.equal(o108.platformDiscountAmount, 30000);
    assert.equal(o108.platformCommission, 6000);
    assert.equal(o109.shippingFee, 25000);
    assert.equal(o109.platformCommission, 6000);
});

test("Case 12 & 13: Bảo toàn tỷ lệ lịch sử, lọc khoảng thời gian & xuất Excel khớp 100% UI", async () => {
    const headers = { Authorization: `Bearer ${token(ADMIN_ACCOUNT_ID, "ADMIN")}` };

    mockOrders = [
        // Kỳ tháng 11 (đơn lịch sử với TyLeHoaHong = 5% phải giữ nguyên 5%)
        makeOrder({
            id: 201,
            shopId: 1,
            createdAt: "2026-11-20T10:00:00.000Z",
            foodSubtotal: 100000,
            commissionRate: 5,
            payments: [{ id: 2010, method: "SEPAY", status: "PAID", amount: 100000, refund: null }]
        }),
        // Kỳ tháng 12 với ví dụ chuẩn trong yêu cầu (465.000đ -> hoa hồng 13.950đ)
        makeOrder({
            id: 202,
            shopId: 2,
            createdAt: "2026-12-05T10:00:00.000Z",
            foodSubtotal: 465000,
            commissionRate: 3,
            payments: [{ id: 2020, method: "VNPAY", status: "PAID", amount: 465000, refund: null }]
        })
    ];

    // Lọc tháng 11: đơn cũ giữ tỷ lệ lịch sử 5% -> 5.000đ
    const novRes = await fetch(
        `${baseV1}/admin/statistics/commission?startDate=2026-11-01&endDate=2026-11-30&groupBy=month`,
        { headers }
    );
    const novData = (await novRes.json()).data;
    assert.equal(novData.overview.platformCommission, 5000);
    assert.equal(novData.overview.storeNetEarnings, 95000);

    // Lọc tháng 12: 465.000đ -> hoa hồng 13.950đ, cửa hàng 451.050đ
    const [decRes, expRes] = await Promise.all([
        fetch(`${baseV1}/admin/statistics?startDate=2026-12-01&endDate=2026-12-10&preset=custom`, { headers }),
        fetch(`${baseV1}/admin/statistics/export?startDate=2026-12-01&endDate=2026-12-10&preset=custom`, { headers })
    ]);
    assert.equal(decRes.status, 200);
    assert.equal(expRes.status, 200);

    const uiStats = (await decRes.json()).data;
    assert.equal(uiStats.commission.totalFoodRevenue, 465000);
    assert.equal(uiStats.commission.platformCommission, 13950);
    assert.equal(uiStats.commission.storeNetEarnings, 451050);

    const buf = Buffer.from(await expRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const s1 = wb.getWorksheet("Tổng quan doanh thu");
    assert.equal(s1.getCell("B7").value, 465000);
    assert.equal(s1.getCell("B8").value, 13950);
    assert.equal(s1.getCell("B9").value, 451050);

    const s2 = wb.getWorksheet("Hoa hồng theo cửa hàng");
    const s2Total = s2.getRow(s2.rowCount);
    assert.equal(s2Total.getCell(6).value, 13950);
    assert.equal(s2Total.getCell(7).value, 451050);

    const s3 = wb.getWorksheet("Chi tiết đơn hàng");
    assert.equal(s3.getRow(s3.rowCount).getCell(8).value, 13950);

    const s4 = wb.getWorksheet("Thống kê theo ngày");
    assert.equal(s4.getRow(s4.rowCount).getCell(4).value, 13950);
});
