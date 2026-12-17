import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-admin-stat-secret";

const ADMIN_ACCOUNT_ID = 1;
const SELLER_ACCOUNT_ID = 2;
const CUSTOMER_ACCOUNT_ID = 4;

let mockAccounts = [];
let mockShops = [];
let mockOrders = [];

const seedData = () => {
    mockAccounts = [
        { id: 1, role: "ADMIN", status: "ACTIVE", createdAt: new Date("2026-11-01T00:00:00.000Z") },
        { id: 2, role: "SELLER", status: "ACTIVE", createdAt: new Date("2026-11-15T00:00:00.000Z") },
        { id: 3, role: "SELLER", status: "LOCKED", createdAt: new Date("2026-12-05T00:00:00.000Z") },
        { id: 4, role: "CUSTOMER", status: "ACTIVE", createdAt: new Date("2026-11-28T00:00:00.000Z") },
        { id: 5, role: "CUSTOMER", status: "ACTIVE", createdAt: new Date("2026-12-06T00:00:00.000Z") },
        { id: 6, role: "CUSTOMER", status: "LOCKED", createdAt: new Date("2026-12-07T00:00:00.000Z") }
    ];

    mockShops = [
        { id: 1, name: "Cơm Tấm Cô Ba", sellerName: "Nguyễn Thị Ba", accountStatus: "ACTIVE", status: "OPEN", createdAt: new Date("2026-11-15T00:00:00.000Z"), avgRating: 4.8, reviewCount: 15 },
        { id: 2, name: "Phở Gia Truyền", sellerName: "Trần Văn Nam", accountStatus: "ACTIVE", status: "OPEN", createdAt: new Date("2026-12-05T00:00:00.000Z"), avgRating: 4.9, reviewCount: 8 },
        { id: 3, name: "Quán Chờ Duyệt", sellerName: "Lê Minh", accountStatus: "LOCKED", status: "PENDING_APPROVAL", createdAt: new Date("2026-12-08T00:00:00.000Z"), avgRating: 0, reviewCount: 0 }
    ];

    mockOrders = [
        // Kỳ trước (2026-11-26 .. 2026-12-02)
        {
            id: 1,
            shopId: 1,
            customerId: 4,
            status: "COMPLETED",
            createdAt: new Date("2026-11-29T10:00:00.000Z"),
            totalAmount: 100000,
            receiverName: "Lê Minh Châu",
            customer: { id: 4, fullName: "Lê Minh Châu" },
            shop: { id: 1, name: "Cơm Tấm Cô Ba" },
            items: [{ quantity: 2, price: 50000 }],
            payments: [{ id: 11, transactionId: "TX01", method: "COD", status: "PAID", amount: 100000, paidAt: new Date("2026-11-29T11:00:00.000Z"), refund: null }]
        },
        // Kỳ hiện tại (2026-12-03 .. 2026-12-09)
        {
            id: 2,
            shopId: 1,
            customerId: 4,
            status: "COMPLETED",
            createdAt: new Date("2026-12-05T10:00:00.000Z"),
            totalAmount: 135000,
            receiverName: "Lê Minh Châu",
            customer: { id: 4, fullName: "Lê Minh Châu" },
            shop: { id: 1, name: "Cơm Tấm Cô Ba" },
            items: [{ quantity: 3, price: 50000 }],
            payments: [{ id: 12, transactionId: "TX02", method: "SEPAY", status: "PAID", amount: 135000, paidAt: new Date("2026-12-05T10:05:00.000Z"), refund: null }]
        },
        {
            id: 3,
            shopId: 2,
            customerId: 5,
            status: "COMPLETED",
            createdAt: new Date("2026-12-06T12:00:00.000Z"),
            totalAmount: 90000,
            receiverName: "Phạm Anh Tuấn",
            customer: { id: 5, fullName: "Phạm Anh Tuấn" },
            shop: { id: 2, name: "Phở Gia Truyền" },
            items: [{ quantity: 2, price: 45000 }],
            payments: [{ id: 13, transactionId: "TX03", method: "COD", status: "PAID", amount: 90000, paidAt: new Date("2026-12-06T12:40:00.000Z"), refund: null }]
        },
        {
            id: 4,
            shopId: 2,
            customerId: 5,
            status: "CANCELLED",
            createdAt: new Date("2026-12-07T09:00:00.000Z"),
            totalAmount: 60000,
            receiverName: "Phạm Anh Tuấn",
            customer: { id: 5, fullName: "Phạm Anh Tuấn" },
            shop: { id: 2, name: "Phở Gia Truyền" },
            items: [{ quantity: 1, price: 60000 }],
            payments: [{ id: 14, transactionId: "TX04", method: "VNPAY", status: "REFUNDED", amount: 60000, paidAt: new Date("2026-12-07T09:02:00.000Z"), refund: { id: 1, amount: 60000, refundedAt: new Date("2026-12-07T09:30:00.000Z") } }]
        },
        {
            id: 5,
            shopId: 1,
            customerId: 4,
            status: "REJECTED",
            createdAt: new Date("2026-12-08T14:00:00.000Z"),
            totalAmount: 45000,
            receiverName: "Lê Minh Châu",
            customer: { id: 4, fullName: "Lê Minh Châu" },
            shop: { id: 1, name: "Cơm Tấm Cô Ba" },
            items: [{ quantity: 1, price: 45000 }],
            payments: [{ id: 15, transactionId: "TX05", method: "MOMO", status: "FAILED", amount: 45000, paidAt: null, refund: null }]
        },
        {
            id: 6,
            shopId: 2,
            customerId: 5,
            status: "PREPARING",
            createdAt: new Date("2026-12-09T08:00:00.000Z"),
            totalAmount: 55000,
            receiverName: "Phạm Anh Tuấn",
            customer: { id: 5, fullName: "Phạm Anh Tuấn" },
            shop: { id: 2, name: "Phở Gia Truyền" },
            items: [{ quantity: 1, price: 55000 }],
            payments: [{ id: 16, transactionId: "TX06", method: "COD", status: "UNPAID", amount: 55000, paidAt: null, refund: null }]
        }
    ];
};

const inRange = (dt, from, to) => {
    const t = dt.getTime();
    if (from && t < from.getTime()) return false;
    if (to && t >= to.getTime()) return false;
    return true;
};

const isCompletedPaid = (o) =>
    o.status === "COMPLETED" && o.payments.some((p) => p.status === "PAID");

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
            seller = { findUnique: async () => ({ id: 2 }) };
            customer = { findUnique: async () => ({ id: 4 }) };
            shop = {
                groupBy: async ({ where }) => {
                    const scoped = where?.createdAt
                        ? mockShops.filter((s) => inRange(s.createdAt, where.createdAt.gte, where.createdAt.lt))
                        : mockShops;
                    const map = new Map();
                    for (const s of scoped) {
                        const cur = map.get(s.status) || { status: s.status, _count: { _all: 0 } };
                        cur._count._all += 1;
                        map.set(s.status, cur);
                    }
                    return [...map.values()];
                },
                count: async () => mockShops.filter((s) => s.accountStatus === "LOCKED").length,
                findMany: async () =>
                    mockShops.map((s) => ({
                        ...s,
                        seller: { fullName: s.sellerName, account: { status: s.accountStatus } }
                    }))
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
                        .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
                    return typeof take === "number" ? filtered.slice(skip, skip + take) : filtered;
                },
                count: async ({ where = {} } = {}) =>
                    mockOrders.filter((o) => {
                        if (where.status && o.status !== where.status) return false;
                        if (where.createdAt && !inRange(o.createdAt, where.createdAt.gte, where.createdAt.lt)) return false;
                        return true;
                    }).length
            };
            payment = {
                findMany: async ({ where = {}, skip = 0, take } = {}) => {
                    const all = mockOrders.flatMap((o) =>
                        o.payments.map((p) => ({ ...p, orderId: o.id, order: o }))
                    );
                    const filtered = all
                        .filter((p) => {
                            if (where.status && p.status !== where.status) return false;
                            if (where.method && p.method !== where.method) return false;
                            if (where.order?.createdAt && !inRange(p.order.createdAt, where.order.createdAt.gte, where.order.createdAt.lt)) return false;
                            return true;
                        })
                        .sort((a, b) => b.id - a.id);
                    return typeof take === "number" ? filtered.slice(skip, skip + take) : filtered;
                },
                count: async ({ where = {} } = {}) =>
                    mockOrders
                        .flatMap((o) => o.payments.map((p) => ({ ...p, order: o })))
                        .filter((p) => {
                            if (where.status && p.status !== where.status) return false;
                            if (where.method && p.method !== where.method) return false;
                            if (where.order?.createdAt && !inRange(p.order.createdAt, where.order.createdAt.gte, where.order.createdAt.lt)) return false;
                            return true;
                        }).length
            };
            $queryRawUnsafe = async (sql, ...params) => {
                if (sql.includes("AS netRevenue") && sql.includes("AS completedPaidOrders")) {
                    const from = params[7];
                    const to = params[8];
                    const scoped = mockOrders.filter((o) => inRange(o.createdAt, from, to));
                    const completedPaid = scoped.filter(isCompletedPaid);
                    const paidValid = scoped.filter(
                        (o) => !["CANCELLED", "REJECTED"].includes(o.status) && o.payments.some((p) => p.status === "PAID")
                    );
                    return [
                        {
                            netRevenue: completedPaid.reduce((s, o) => s + o.totalAmount, 0),
                            completedPaidOrders: BigInt(completedPaid.length),
                            paidRevenue: paidValid.reduce((s, o) => s + o.totalAmount, 0)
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
                            totalRefunded: refunds.reduce((s, r) => s + r.amount, 0),
                            refundCount: BigInt(refunds.length)
                        }
                    ];
                }

                if (sql.includes("AS completedOrders") && sql.includes("AS cancelledOrders") && sql.includes("AS netRevenue")) {
                    const from = params[5];
                    const to = params[6];
                    const scoped = mockOrders.filter((o) => inRange(o.createdAt, from, to));
                    const map = new Map();
                    for (const o of scoped) {
                        const period = o.createdAt.toISOString().slice(0, 10);
                        const cur = map.get(period) || { period, totalOrders: 0, completedOrders: 0, cancelledOrders: 0, netRevenue: 0 };
                        cur.totalOrders += 1;
                        if (o.status === "COMPLETED") cur.completedOrders += 1;
                        if (["CANCELLED", "REJECTED"].includes(o.status)) cur.cancelledOrders += 1;
                        if (isCompletedPaid(o)) cur.netRevenue += o.totalAmount;
                        map.set(period, cur);
                    }
                    return [...map.values()].sort((a, b) => a.period.localeCompare(b.period));
                }

                if (sql.includes("AS refundedAmount") && sql.includes("FROM HOAN_TIEN")) {
                    const [from, to] = params;
                    const map = new Map();
                    for (const o of mockOrders.filter((x) => inRange(x.createdAt, from, to))) {
                        const period = o.createdAt.toISOString().slice(0, 10);
                        const sumRef = o.payments.reduce((s, p) => s + (p.refund?.amount || 0), 0);
                        if (sumRef > 0) map.set(period, (map.get(period) || 0) + sumRef);
                    }
                    return [...map.entries()].map(([period, refundedAmount]) => ({ period, refundedAmount }));
                }

                if (sql.includes("AS period, COALESCE(SUM(o.TongTien)")) {
                    const from = params[2];
                    const to = params[3];
                    const scoped = mockOrders.filter((o) => inRange(o.createdAt, from, to) && isCompletedPaid(o));
                    const map = new Map();
                    for (const o of scoped) {
                        const period = o.createdAt.toISOString().slice(0, 10);
                        const cur = map.get(period) || { period, revenue: 0, orders: 0 };
                        cur.revenue += o.totalAmount;
                        cur.orders += 1;
                        map.set(period, cur);
                    }
                    return [...map.values()].sort((a, b) => a.period.localeCompare(b.period));
                }

                if (sql.includes("AS revenue, COUNT(*) AS orders FROM DON_HANG") && !sql.includes("GROUP BY")) {
                    const scoped = mockOrders.filter(isCompletedPaid);
                    return [{ revenue: scoped.reduce((s, o) => s + o.totalAmount, 0), orders: BigInt(scoped.length) }];
                }

                if (sql.includes("AS totalCount") && sql.includes("GROUP BY t.TrangThai")) {
                    const [from, to] = params;
                    const map = new Map();
                    for (const o of mockOrders.filter((x) => inRange(x.createdAt, from, to))) {
                        for (const p of o.payments) {
                            const cur = map.get(p.status) || { status: p.status, totalCount: 0, totalAmount: 0 };
                            cur.totalCount += 1;
                            cur.totalAmount += p.amount;
                            map.set(p.status, cur);
                        }
                    }
                    return [...map.values()];
                }

                if (sql.includes("AS paidAmount") && sql.includes("GROUP BY t.PhuongThuc")) {
                    const from = params[2];
                    const to = params[3];
                    const map = new Map();
                    for (const o of mockOrders.filter((x) => inRange(x.createdAt, from, to))) {
                        for (const p of o.payments) {
                            const cur = map.get(p.method) || { method: p.method, totalCount: 0, totalAmount: 0, paidAmount: 0, paidCount: 0 };
                            cur.totalCount += 1;
                            cur.totalAmount += p.amount;
                            if (p.status === "PAID") {
                                cur.paidCount += 1;
                                cur.paidAmount += p.amount;
                            }
                            map.set(p.method, cur);
                        }
                    }
                    return [...map.values()];
                }

                if (sql.includes("AS sellerName")) {
                    const from = params[3];
                    const to = params[4];
                    const likeParam = params.length > 5 ? String(params[5]).replace(/%/g, "").toLowerCase() : "";
                    return mockShops
                        .filter((s) => !likeParam || s.name.toLowerCase().includes(likeParam) || s.sellerName.toLowerCase().includes(likeParam))
                        .map((s) => {
                            const ord = mockOrders.filter((o) => o.shopId === s.id && inRange(o.createdAt, from, to));
                            const comp = ord.filter((o) => o.status === "COMPLETED");
                            const rev = ord.filter(isCompletedPaid).reduce((sum, o) => sum + o.totalAmount, 0);
                            return {
                                shopId: s.id,
                                name: s.name,
                                status: s.status,
                                accountStatus: s.accountStatus,
                                sellerName: s.sellerName,
                                totalOrders: BigInt(ord.length),
                                completedOrders: BigInt(comp.length),
                                revenue: rev,
                                averageRating: s.avgRating,
                                reviewCount: BigInt(s.reviewCount)
                            };
                        })
                        .sort((a, b) => b.revenue - a.revenue || Number(b.completedOrders) - Number(a.completedOrders));
                }

                return [];
            };
            $connect = async () => {};
        }
    }
});

const { default: app } = await import("../src/app.js");
const { signToken } = await import("../src/common/utils/jwt.js");

let server;
let baseV1;
let baseApi;

before(async () => {
    server = app.listen(0);
    const port = server.address().port;
    baseV1 = `http://127.0.0.1:${port}/api/v1`;
    baseApi = `http://127.0.0.1:${port}/api`;
});

after(() => server.close());
beforeEach(() => seedData());

const makeToken = (role, accountId) => signToken({ accountId, role });

test("Phân quyền & Validate: chặn Seller/Customer (403) và validate khoảng ngày (400)", async () => {
    const unauth = await fetch(`${baseApi}/admin/statistics/export`);
    assert.equal(unauth.status, 401);

    for (const [role, id] of [
        ["SELLER", SELLER_ACCOUNT_ID],
        ["CUSTOMER", CUSTOMER_ACCOUNT_ID]
    ]) {
        const resStats = await fetch(`${baseV1}/admin/statistics`, {
            headers: { Authorization: `Bearer ${makeToken(role, id)}` }
        });
        assert.equal(resStats.status, 403);

        const resExport = await fetch(`${baseApi}/admin/statistics/export`, {
            headers: { Authorization: `Bearer ${makeToken(role, id)}` }
        });
        assert.equal(resExport.status, 403);
    }

    const badDate = await fetch(
        `${baseV1}/admin/statistics?startDate=2026-12-10&endDate=2026-12-01`,
        { headers: { Authorization: `Bearer ${makeToken("ADMIN", ADMIN_ACCOUNT_ID)}` } }
    );
    assert.equal(badDate.status, 400);
    const badJson = await badDate.json();
    assert.equal(badJson.errorCode, "VALIDATION_ERROR");
});

test("Tổng hợp số liệu toàn hệ thống, tăng trưởng kỳ trước và các sub-API Admin chính xác", async () => {
    const headers = { Authorization: `Bearer ${makeToken("ADMIN", ADMIN_ACCOUNT_ID)}` };

    const res = await fetch(
        `${baseV1}/admin/statistics?startDate=2026-12-03&endDate=2026-12-09&groupBy=day`,
        { headers }
    );
    assert.equal(res.status, 200);
    const { data } = await res.json();

    // Kỳ hiện tại: 2 đơn COMPLETED+PAID (135k + 90k = 225k), 1 đơn hoàn tiền 60k -> gross = 285k
    assert.equal(data.revenue.netRevenue, 225000);
    assert.equal(data.revenue.totalRefunded, 60000);
    assert.equal(data.revenue.grossRevenue, 285000);
    assert.equal(data.revenue.completedOrders, 2);
    // Kỳ trước: 100k -> tăng trưởng (225 - 100)/100 = +125%
    assert.equal(data.revenue.previousNetRevenue, 100000);
    assert.equal(data.revenue.growthPercent, 125);

    // Đơn hàng trong kỳ: #2..#6 = 5 đơn (2 completed, 1 processing, 1 cancelled, 1 rejected)
    assert.equal(data.orders.total, 5);
    assert.equal(data.orders.completed, 2);
    assert.equal(data.orders.processing, 1);
    assert.equal(data.orders.cancelled, 1);
    assert.equal(data.orders.rejected, 1);
    assert.equal(data.growth.orders, 400); // kỳ trước 1 đơn -> (5-1)/1 = +400%

    // Khách hàng mới trong kỳ: #5, #6 = 2; kỳ trước: #4 = 1 -> +100%
    assert.equal(data.users.customers, 3);
    assert.equal(data.users.sellers, 2);
    assert.equal(data.users.newCustomersInPeriod, 2);
    assert.equal(data.growth.customers, 100);

    // Sub-API lọc đơn hàng gần đây & giao dịch
    const ordersFiltered = await fetch(
        `${baseApi}/admin/statistics/recent-orders?startDate=2026-12-03&endDate=2026-12-09&status=COMPLETED`,
        { headers }
    );
    assert.equal(ordersFiltered.status, 200);
    const ordJson = await ordersFiltered.json();
    assert.equal(ordJson.data.items.length, 2);

    const payFiltered = await fetch(
        `${baseApi}/admin/statistics/payments?startDate=2026-12-03&endDate=2026-12-09&status=REFUNDED`,
        { headers }
    );
    assert.equal(payFiltered.status, 200);
    const payJson = await payFiltered.json();
    assert.equal(payJson.data.items.length, 1);
    assert.equal(payJson.data.items[0].transactionCode, "TX04");
});

test("Xuất Excel Admin đủ 4 sheet hoa hồng & doanh thu, autoFilter, tên file chuẩn và số liệu khớp 100% với giao diện", async () => {
    const headers = { Authorization: `Bearer ${makeToken("ADMIN", ADMIN_ACCOUNT_ID)}` };

    const [statsRes, exportRes] = await Promise.all([
        fetch(`${baseV1}/admin/statistics?startDate=2026-12-03&endDate=2026-12-09&preset=7days`, { headers }),
        fetch(`${baseApi}/admin/statistics/export?startDate=2026-12-03&endDate=2026-12-09&preset=7days`, { headers })
    ]);

    const stats = (await statsRes.json()).data;

    assert.equal(exportRes.status, 200);
    assert.equal(
        exportRes.headers.get("content-type"),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    assert.equal(
        exportRes.headers.get("content-disposition"),
        'attachment; filename="BaoCaoHoaHongDoanhThu_FoodOrderVN_2026-12-09.xlsx"'
    );

    const buf = Buffer.from(await exportRes.arrayBuffer());
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);

    assert.deepEqual(
        wb.worksheets.map((s) => s.name),
        [
            "Tổng quan doanh thu",
            "Hoa hồng theo cửa hàng",
            "Chi tiết đơn hàng",
            "Thống kê theo ngày"
        ]
    );

    // Sheet 1: Tổng quan doanh thu
    const s1 = wb.getWorksheet("Tổng quan doanh thu");
    assert.equal(s1.getCell("B2").value, "foodOrder VN");
    assert.equal(s1.getCell("B7").value, stats.commission.totalFoodRevenue);
    assert.equal(s1.getCell("B8").value, stats.commission.platformCommission);
    assert.equal(s1.getCell("B9").value, stats.commission.storeNetEarnings);
    assert.equal(s1.getCell("B10").value, stats.commission.eligibleOrders);
    assert.equal(s1.getCell("B11").value, stats.commission.totalRefunded);
    assert.equal(s1.getCell("B12").value, "3%");

    // Sheet 2: Hoa hồng theo cửa hàng (9 cột + autoFilter + khớp tổng hoa hồng)
    const s2 = wb.getWorksheet("Hoa hồng theo cửa hàng");
    assert.ok(s2.autoFilter);
    assert.deepEqual(s2.getRow(1).values.slice(1), [
        "STT",
        "Tên cửa hàng",
        "Số đơn hợp lệ",
        "Doanh thu tính hoa hồng",
        "Tỷ lệ hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Tiền hoàn trả",
        "Trạng thái"
    ]);
    const s2Total = s2.getRow(s2.rowCount);
    assert.equal(s2Total.getCell(3).value, stats.commission.eligibleOrders);
    assert.equal(s2Total.getCell(4).value, stats.commission.commissionableRevenue);
    assert.equal(s2Total.getCell(6).value, stats.commission.platformCommission);
    assert.equal(s2Total.getCell(7).value, stats.commission.storeNetEarnings);

    // Sheet 3: Chi tiết đơn hàng (11 cột + khớp tổng hoa hồng)
    const s3 = wb.getWorksheet("Chi tiết đơn hàng");
    assert.ok(s3.autoFilter);
    assert.deepEqual(s3.getRow(1).values.slice(1), [
        "Mã đơn",
        "Ngày đặt",
        "Cửa hàng",
        "Giá trị món ăn",
        "Giảm giá cửa hàng",
        "Giảm giá sàn",
        "Doanh thu tính hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Trạng thái thanh toán",
        "Trạng thái"
    ]);
    const s3Total = s3.getRow(s3.rowCount);
    assert.equal(s3Total.getCell(4).value, stats.commission.totalFoodRevenue);
    assert.equal(s3Total.getCell(7).value, stats.commission.commissionableRevenue);
    assert.equal(s3Total.getCell(8).value, stats.commission.platformCommission);
    assert.equal(s3Total.getCell(9).value, stats.commission.storeNetEarnings);

    // Sheet 4: Thống kê theo ngày (6 cột + khớp tổng hoa hồng)
    const s4 = wb.getWorksheet("Thống kê theo ngày");
    assert.ok(s4.autoFilter);
    assert.deepEqual(s4.getRow(1).values.slice(1), [
        "Ngày",
        "Tổng đơn hợp lệ",
        "Doanh thu tính hoa hồng",
        "Hoa hồng sàn",
        "Doanh thu cửa hàng được hưởng",
        "Tiền hoàn trả"
    ]);
    const s4Total = s4.getRow(s4.rowCount);
    assert.equal(s4Total.getCell(2).value, stats.commission.eligibleOrders);
    assert.equal(s4Total.getCell(3).value, stats.commission.commissionableRevenue);
    assert.equal(s4Total.getCell(4).value, stats.commission.platformCommission);
    assert.equal(s4Total.getCell(5).value, stats.commission.storeNetEarnings);
});
