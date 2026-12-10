import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-export-secret";

const SELLER_ACCOUNT_ID = 10;
const SELLER_ID = 5;
const SHOP_ID = 3;

let mockShop;
let mockOrders = [];

const resetMockData = () => {
    mockShop = {
        id: SHOP_ID,
        name: "Cơm Tấm Cô Ba",
        status: "OPEN",
        sellerId: SELLER_ID
    };
    mockOrders = [];
};
resetMockData();

const filterOrdersByRange = (params, dateStartIndex) => {
    const from = params[dateStartIndex];
    const to = params[dateStartIndex + 1];
    return mockOrders.filter((o) => {
        if (o.shopId !== SHOP_ID) return false;
        const t = o.createdAt.getTime();
        if (from && t < from.getTime()) return false;
        if (to && t >= to.getTime()) return false;
        return true;
    });
};

const isRevenueOrder = (o) =>
    o.status === "COMPLETED" &&
    o.payments.some((p) => p.status === "PAID") &&
    !o.payments.some((p) => p.status === "REFUNDED" || Boolean(p.refund));

const calcMockOrderFinancials = (o) => {
    const subtotal = (o.items || []).reduce(
        (s, it) => s + Number(it.quantity || 0) * Number(it.price || 0),
        0
    );
    const storeDisc = Number(o.storeDiscountAmount || 0);
    const commissionable = Math.max(0, subtotal - storeDisc);
    const platformCommission = Math.round((commissionable * 3) / 100);
    const storeNet = Math.max(0, commissionable - platformCommission - Number(o.serviceFee || 0));
    return { subtotal, storeDisc, commissionable, platformCommission, storeNet };
};

const isCancelledOrder = (o) => o.status === "CANCELLED" || o.status === "REJECTED";

mock.module("@prisma/client", {
    namedExports: {
        PrismaClient: class {
            account = {
                findUnique: async ({ where }) =>
                    where?.id === SELLER_ACCOUNT_ID
                        ? { id: SELLER_ACCOUNT_ID, role: "SELLER", status: "ACTIVE" }
                        : { id: where?.id || 1, role: "CUSTOMER", status: "ACTIVE" }
            };
            seller = {
                findUnique: async ({ where }) =>
                    where?.accountId === SELLER_ACCOUNT_ID ? { id: SELLER_ID } : null
            };
            customer = {
                findUnique: async () => ({ id: 99 })
            };
            shop = {
                findFirst: async ({ where }) =>
                    where?.sellerId === SELLER_ID ? mockShop : null
            };
            order = {
                findMany: async ({ where }) => {
                    return mockOrders
                        .filter((o) => {
                            if (where?.shopId && o.shopId !== where.shopId) return false;
                            if (where?.createdAt?.gte && o.createdAt < where.createdAt.gte) return false;
                            if (where?.createdAt?.lt && o.createdAt >= where.createdAt.lt) return false;
                            return true;
                        })
                        .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
                }
            };
            $queryRawUnsafe = async (sql, ...params) => {
                if (sql.includes("AS totalAllOrders")) {
                    // params: [CANCELLED, REJECTED, shopId, from, to]
                    const scoped = filterOrdersByRange(params, 3);
                    const cancelledOrders = scoped.filter(isCancelledOrder).length;
                    return [
                        {
                            totalAllOrders: BigInt(scoped.length),
                            cancelledOrders: BigInt(cancelledOrders)
                        }
                    ];
                }

                if (sql.includes("AS successfulOrders")) {
                    // params: [COMPLETED, PAID, CANCELLED, REJECTED, COMPLETED, PAID, shopId, from, to]
                    const scoped = filterOrdersByRange(params, 7);
                    const byDay = new Map();
                    for (const o of scoped) {
                        const period = o.createdAt.toISOString().slice(0, 10);
                        const cur = byDay.get(period) || {
                            period,
                            totalOrders: 0,
                            successfulOrders: 0,
                            cancelledOrders: 0,
                            revenue: 0
                        };
                        cur.totalOrders += 1;
                        if (isRevenueOrder(o)) {
                            cur.successfulOrders += 1;
                            cur.revenue += calcMockOrderFinancials(o).storeNet;
                        }
                        if (isCancelledOrder(o)) {
                            cur.cancelledOrders += 1;
                        }
                        byDay.set(period, cur);
                    }
                    return [...byDay.values()]
                        .sort((a, b) => a.period.localeCompare(b.period))
                        .map((r) => ({
                            period: r.period,
                            totalOrders: BigInt(r.totalOrders),
                            successfulOrders: BigInt(r.successfulOrders),
                            cancelledOrders: BigInt(r.cancelledOrders),
                            revenue: r.revenue
                        }));
                }

                if (sql.includes("AS dishId")) {
                    // params: [COMPLETED, PAID, shopId, from, to]
                    const scoped = filterOrdersByRange(params, 3).filter(isRevenueOrder);
                    const dishMap = new Map();
                    for (const o of scoped) {
                        for (const it of o.items) {
                            const cur = dishMap.get(it.dishId) || {
                                dishId: it.dishId,
                                name: it.dishName,
                                quantity: 0,
                                revenue: 0
                            };
                            cur.quantity += Number(it.quantity);
                            cur.revenue += Number(it.quantity) * Number(it.price);
                            dishMap.set(it.dishId, cur);
                        }
                    }
                    return [...dishMap.values()]
                        .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
                        .slice(0, 5)
                        .map((d) => ({
                            dishId: d.dishId,
                            name: d.name,
                            quantity: BigInt(d.quantity),
                            revenue: d.revenue
                        }));
                }

                if (sql.includes("AS period, COALESCE(SUM(")) {
                    // params: [COMPLETED, PAID, shopId, from, to]
                    const scoped = filterOrdersByRange(params, 3).filter(isRevenueOrder);
                    const dayMap = new Map();
                    for (const o of scoped) {
                        const period = o.createdAt.toISOString().slice(0, 10);
                        const cur = dayMap.get(period) || { period, revenue: 0, orders: 0 };
                        cur.revenue += calcMockOrderFinancials(o).storeNet;
                        cur.orders += 1;
                        dayMap.set(period, cur);
                    }
                    return [...dayMap.values()]
                        .sort((a, b) => a.period.localeCompare(b.period))
                        .map((r) => ({
                            period: r.period,
                            revenue: r.revenue,
                            orders: BigInt(r.orders)
                        }));
                }

                if (sql.includes("AS grossFoodRevenue")) {
                    const scoped = filterOrdersByRange(params, 3).filter(isRevenueOrder);
                    const fins = scoped.map(calcMockOrderFinancials);
                    const grossFoodRevenue = fins.reduce((s, f) => s + f.subtotal, 0);
                    const storeDiscountCost = fins.reduce((s, f) => s + f.storeDisc, 0);
                    const commissionableRevenue = fins.reduce((s, f) => s + f.commissionable, 0);
                    const platformCommission = fins.reduce((s, f) => s + f.platformCommission, 0);
                    const storeNetRevenue = fins.reduce((s, f) => s + f.storeNet, 0);
                    return [
                        {
                            grossFoodRevenue,
                            storeDiscountCost,
                            commissionableRevenue,
                            platformCommission,
                            storeNetRevenue
                        }
                    ];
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
let baseApi;
let baseV1;

before(async () => {
    server = app.listen(0);
    const port = server.address().port;
    baseApi = `http://127.0.0.1:${port}/api`;
    baseV1 = `http://127.0.0.1:${port}/api/v1`;
});

after(() => server.close());
beforeEach(() => resetMockData());

const makeToken = (role, accountId = SELLER_ACCOUNT_ID) => signToken({ accountId, role });

const createSampleOrder = ({
    id,
    createdAt,
    status = "COMPLETED",
    paymentMethod = "COD",
    paymentStatus = "PAID",
    items = [{ dishId: 1, dishName: "Cơm sườn nướng", quantity: 1, price: 45000 }],
    discount = 0,
    platformDiscountAmount = 0,
    storeDiscountAmount = null,
    shippingFee = 0,
    customerName = "Nguyễn Văn A"
}) => {
    const subtotal = items.reduce((s, it) => s + it.quantity * it.price, 0);
    const resolvedStoreDiscount =
        storeDiscountAmount !== null
            ? storeDiscountAmount
            : discount > 0 && platformDiscountAmount === 0
              ? discount
              : 0;
    const effectiveDiscount = discount || platformDiscountAmount + resolvedStoreDiscount;
    const totalAmount = Math.max(0, subtotal + shippingFee - effectiveDiscount);
    return {
        id,
        shopId: SHOP_ID,
        customerId: id + 100,
        status,
        createdAt: new Date(createdAt),
        foodSubtotal: subtotal,
        discountAmount: effectiveDiscount,
        platformDiscountAmount,
        storeDiscountAmount: resolvedStoreDiscount,
        totalDiscountAmount: effectiveDiscount,
        shippingFee,
        serviceFee: 0,
        totalAmount,
        receiverName: customerName,
        customer: { id: id + 100, fullName: customerName },
        items,
        payments: [{ id: id * 10, method: paymentMethod, status: paymentStatus, amount: totalAmount }]
    };
};

test("Phân quyền & validate: chặn 401/403, khác shopId và ngày không hợp lệ", async () => {
    const unauth = await fetch(`${baseApi}/seller/revenue/export`);
    assert.equal(unauth.status, 401);

    for (const role of ["CUSTOMER", "ADMIN"]) {
        const res = await fetch(`${baseApi}/seller/revenue/export`, {
            headers: { Authorization: `Bearer ${makeToken(role, 2)}` }
        });
        assert.equal(res.status, 403);
    }

    const otherShop = await fetch(`${baseApi}/seller/revenue/export?shopId=999`, {
        headers: { Authorization: `Bearer ${makeToken("SELLER")}` }
    });
    assert.equal(otherShop.status, 403);
    const otherShopJson = await otherShop.json();
    assert.equal(otherShopJson.errorCode, "FORBIDDEN");

    const badDates = await fetch(
        `${baseApi}/seller/revenue/export?startDate=2026-12-10&endDate=2026-12-01`,
        { headers: { Authorization: `Bearer ${makeToken("SELLER")}` } }
    );
    assert.equal(badDates.status, 400);
    const badDatesJson = await badDates.json();
    assert.equal(badDatesJson.errorCode, "VALIDATION_ERROR");
});

test("Không có dữ liệu trong khoảng thời gian: trả 404 NO_EXPORT_DATA", async () => {
    const res = await fetch(
        `${baseApi}/seller/revenue/export?startDate=2026-12-01&endDate=2026-12-09&preset=month`,
        { headers: { Authorization: `Bearer ${makeToken("SELLER")}` } }
    );
    assert.equal(res.status, 404);
    const json = await res.json();
    assert.equal(json.errorCode, "NO_EXPORT_DATA");
    assert.equal(json.message, "Không có dữ liệu để xuất trong khoảng thời gian này");
});

test("Kỳ chỉ có đơn hủy/hoàn tiền/thất bại (doanh thu = 0): vẫn xuất đủ 4 sheet và tính đúng tỷ lệ hủy", async () => {
    mockOrders.push(
        createSampleOrder({
            id: 11,
            createdAt: "2026-12-09T09:00:00.000Z",
            status: "CANCELLED",
            paymentMethod: "COD",
            paymentStatus: "UNPAID"
        }),
        createSampleOrder({
            id: 12,
            createdAt: "2026-12-09T10:00:00.000Z",
            status: "COMPLETED",
            paymentMethod: "VNPAY",
            paymentStatus: "REFUNDED"
        })
    );

    const res = await fetch(
        `${baseApi}/seller/revenue/export?startDate=2026-12-09&endDate=2026-12-09&preset=today`,
        { headers: { Authorization: `Bearer ${makeToken("SELLER")}` } }
    );
    assert.equal(res.status, 200);
    assert.equal(
        res.headers.get("content-disposition"),
        'attachment; filename="ThongKeDoanhThu_ComTamCoBa_2026-12-09.xlsx"'
    );

    const buffer = Buffer.from(await res.arrayBuffer());
    assert.equal(buffer[0], 0x50);
    assert.equal(buffer[1], 0x4b);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    assert.deepEqual(
        wb.worksheets.map((s) => s.name),
        ["Tổng quan doanh thu", "Chi tiết đơn hàng", "Doanh thu theo ngày", "Món bán chạy nhất"]
    );

    const overview = wb.getWorksheet("Tổng quan doanh thu");
    assert.equal(overview.getCell("B7").value, 0); // Doanh thu thuần
    assert.equal(overview.getCell("B8").value, 0); // Tổng đơn thành công
    assert.equal(overview.getCell("B10").value, 0.5); // 1/2 đơn hủy = 50%

    const dishes = wb.getWorksheet("Món bán chạy nhất");
    assert.match(String(dishes.getCell("B2").value), /Chưa có món ăn/);
});

test("Xuất Excel với nhiều đơn hàng (60 đơn): khớp 100% với GET /statistics/revenue & đủ 4 sheet chuẩn", async () => {
    // 55 đơn COMPLETED PAID trong khoảng 7 ngày (2026-12-03 .. 2026-12-09), mỗi đơn có giảm giá & món
    for (let i = 1; i <= 55; i += 1) {
        const day = 3 + (i % 7);
        const dayStr = String(day).padStart(2, "0");
        mockOrders.push(
            createSampleOrder({
                id: 100 + i,
                createdAt: `2026-12-${dayStr}T11:30:00.000Z`,
                status: "COMPLETED",
                paymentMethod: i % 2 === 0 ? "SEPAY" : "COD",
                paymentStatus: "PAID",
                customerName: `Khách ${i}`,
                discount: i <= 5 ? 10000 : 0,
                items: [
                    { dishId: 1, dishName: "Cơm sườn bì chả", quantity: 2, price: 45000 },
                    { dishId: 2, dishName: "Trà đào cam sả", quantity: 1, price: 25000 }
                ]
            })
        );
    }

    // Thêm đơn hủy, từ chối, hoàn tiền, thanh toán thất bại và 1 đơn ngoài khoảng 7 ngày
    mockOrders.push(
        createSampleOrder({
            id: 201,
            createdAt: "2026-12-08T12:00:00.000Z",
            status: "CANCELLED",
            paymentStatus: "UNPAID"
        }),
        createSampleOrder({
            id: 202,
            createdAt: "2026-12-08T13:00:00.000Z",
            status: "REJECTED",
            paymentStatus: "REFUNDED"
        }),
        createSampleOrder({
            id: 203,
            createdAt: "2026-12-08T14:00:00.000Z",
            status: "COMPLETED",
            paymentMethod: "MOMO",
            paymentStatus: "FAILED"
        }),
        createSampleOrder({
            id: 204,
            createdAt: "2026-12-09T15:00:00.000Z",
            status: "COMPLETED",
            paymentMethod: "MOMO",
            paymentStatus: "REFUNDED"
        }),
        createSampleOrder({
            id: 205,
            createdAt: "2026-11-28T10:00:00.000Z",
            status: "COMPLETED",
            paymentMethod: "COD",
            paymentStatus: "PAID"
        })
    );

    const headers = { Authorization: `Bearer ${makeToken("SELLER")}` };

    const [statsRes, exportRes] = await Promise.all([
        fetch(
            `${baseV1}/shops/${SHOP_ID}/statistics/revenue?groupBy=day&from=2026-12-03&to=2026-12-09`,
            { headers }
        ),
        fetch(
            `${baseV1}/seller/revenue/export?startDate=2026-12-03&endDate=2026-12-09&preset=7days`,
            { headers }
        )
    ]);

    assert.equal(statsRes.status, 200);
    const statsJson = await statsRes.json();
    const uiReport = statsJson.data;

    assert.equal(exportRes.status, 200);
    assert.equal(
        exportRes.headers.get("content-type"),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    assert.equal(
        exportRes.headers.get("content-disposition"),
        'attachment; filename="ThongKeDoanhThu_ComTamCoBa_2026-12-09.xlsx"'
    );

    const buffer = Buffer.from(await exportRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);

    assert.equal(wb.worksheets.length, 4);

    // 1. Sheet 1 khớp 4 thẻ KPI trên UI
    const overview = wb.getWorksheet("Tổng quan doanh thu");
    assert.equal(overview.getCell("B2").value, "Cơm Tấm Cô Ba");
    assert.equal(overview.getCell("B7").value, uiReport.summary.totalRevenue);
    assert.equal(overview.getCell("B8").value, uiReport.summary.totalOrders);
    assert.equal(overview.getCell("B9").value, uiReport.summary.averageOrderValue);
    assert.equal(
        Number((overview.getCell("B10").value * 100).toFixed(1)),
        uiReport.summary.cancelRate
    );

    // 2. Sheet 2 đủ 12 cột (có Hoa hồng sàn 3%), 59 đơn trong kỳ, tổng doanh thu thuần khớp Sheet 1
    const ordersSheet = wb.getWorksheet("Chi tiết đơn hàng");
    assert.deepEqual(ordersSheet.getRow(1).values.slice(1), [
        "STT",
        "Mã đơn hàng",
        "Ngày đặt hàng",
        "Tên khách hàng",
        "Tổng tiền món ăn",
        "Giảm giá",
        "Phí giao hàng",
        "Hoa hồng sàn (3%)",
        "Doanh thu thuần",
        "Phương thức thanh toán",
        "Trạng thái thanh toán",
        "Trạng thái đơn hàng"
    ]);
    // 1 header + 59 data rows + 1 total row = 61 rows
    assert.equal(ordersSheet.rowCount, 61);
    const ordersTotalRow = ordersSheet.getRow(61);
    assert.equal(ordersTotalRow.getCell(8).value, uiReport.summary.platformCommission);
    assert.equal(ordersTotalRow.getCell(9).value, uiReport.summary.totalRevenue);
    assert.equal(ordersTotalRow.getCell(6).value, 50000); // 5 đơn * 10.000đ

    // 3. Sheet 3 khớp chuỗi doanh thu theo ngày và tổng số đơn thành công / hủy
    const dailySheet = wb.getWorksheet("Doanh thu theo ngày");
    assert.deepEqual(dailySheet.getRow(1).values.slice(1), [
        "Ngày",
        "Số đơn hàng",
        "Số đơn thành công",
        "Số đơn hủy",
        "Doanh thu thuần",
        "Giá trị đơn trung bình"
    ]);
    const dailyTotalRow = dailySheet.getRow(dailySheet.rowCount);
    assert.equal(dailyTotalRow.getCell(2).value, 59);
    assert.equal(dailyTotalRow.getCell(3).value, 55);
    assert.equal(dailyTotalRow.getCell(4).value, 2);
    assert.equal(dailyTotalRow.getCell(5).value, uiReport.summary.totalRevenue);

    // 4. Sheet 4 khớp danh sách món bán chạy trên UI
    const dishesSheet = wb.getWorksheet("Món bán chạy nhất");
    assert.deepEqual(dishesSheet.getRow(1).values.slice(1), [
        "STT",
        "Tên món ăn",
        "Số lượng đã bán",
        "Doanh thu từ món ăn",
        "Giá bán trung bình"
    ]);
    uiReport.topDishes.forEach((dish, idx) => {
        const row = dishesSheet.getRow(idx + 2);
        assert.equal(row.getCell(2).value, dish.name);
        assert.equal(row.getCell(3).value, dish.quantity);
        assert.equal(row.getCell(4).value, dish.revenue);
        assert.equal(row.getCell(5).value, dish.averagePrice);
    });
});

test("Đối soát voucher sàn + cửa hàng trên doanh thu & file Excel: không trừ voucher sàn vào cửa hàng", async () => {
    mockOrders = [
        createSampleOrder({
            id: 7001,
            createdAt: "2026-12-05T11:30:00.000Z",
            status: "COMPLETED",
            paymentMethod: "COD",
            paymentStatus: "PAID",
            items: [{ dishId: 10, dishName: "Cơm tấm đặc biệt", quantity: 2, price: 100000 }],
            platformDiscountAmount: 30000,
            storeDiscountAmount: 20000,
            shippingFee: 0,
            customerName: "Trần Minh Tâm"
        })
    ];

    const headers = { Authorization: `Bearer ${makeToken("SELLER")}` };
    const uiRes = await fetch(
        `${baseV1}/shops/${SHOP_ID}/statistics/revenue?from=2026-12-01&to=2026-12-10`,
        { headers }
    );
    assert.equal(uiRes.status, 200);
    const uiBody = await uiRes.json();
    const uiReport = uiBody.data;

    // Món ăn 200.000đ - voucher sàn 30.000đ - voucher cửa hàng 20.000đ = khách trả 150.000đ
    // Doanh thu tính hoa hồng = 200.000đ - 20.000đ = 180.000đ (sàn chịu 30.000đ)
    // Hoa hồng sàn 3% = 5.400đ -> Thực nhận cửa hàng = 180.000đ - 5.400đ = 174.600đ
    assert.equal(uiReport.summary.grossFoodRevenue, 200000);
    assert.equal(uiReport.summary.storeDiscountCost, 20000);
    assert.equal(uiReport.summary.platformCommission, 5400);
    assert.equal(uiReport.summary.totalRevenue, 174600);

    const exportRes = await fetch(
        `${baseApi}/seller/revenue/export?from=2026-12-01&to=2026-12-10`,
        { headers }
    );
    assert.equal(exportRes.status, 200);
    const buffer = Buffer.from(await exportRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);

    const summarySheet = wb.getWorksheet("Tổng quan doanh thu");
    assert.equal(summarySheet.getCell("B7").value, 174600);

    const ordersSheet = wb.getWorksheet("Chi tiết đơn hàng");
    const orderTotalRow = ordersSheet.getRow(ordersSheet.rowCount);
    assert.equal(orderTotalRow.getCell(8).value, 5400);
    assert.equal(orderTotalRow.getCell(9).value, 174600);

    const dailySheet = wb.getWorksheet("Doanh thu theo ngày");
    const dailyTotalRow = dailySheet.getRow(dailySheet.rowCount);
    assert.equal(dailyTotalRow.getCell(5).value, 174600);

    // Kiểm tra thêm ví dụ đơn 45.000đ: hoa hồng 3% = 1.350đ -> thực nhận 43.650đ
    mockOrders = [
        createSampleOrder({
            id: 7002,
            createdAt: "2026-12-06T12:00:00.000Z",
            status: "COMPLETED",
            paymentMethod: "SEPAY",
            paymentStatus: "PAID",
            items: [{ dishId: 1, dishName: "Cơm tấm sườn nướng", quantity: 1, price: 45000 }]
        })
    ];
    const singleRes = await fetch(
        `${baseV1}/shops/${SHOP_ID}/statistics/revenue?from=2026-12-01&to=2026-12-10`,
        { headers }
    );
    assert.equal(singleRes.status, 200);
    const singleSummary = (await singleRes.json()).data.summary;
    assert.equal(singleSummary.grossFoodRevenue, 45000);
    assert.equal(singleSummary.platformCommission, 1350);
    assert.equal(singleSummary.totalRevenue, 43650);
});
