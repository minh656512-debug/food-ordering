import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, beforeEach, mock, test } from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-refund-workflow-secret";

const ADMIN_ACC_ID = 1;
const CUST1_ACC_ID = 2;
const CUST2_ACC_ID = 3;
const SELLER1_ACC_ID = 5;
const SELLER2_ACC_ID = 6;

let mem;

const resetMem = () => {
    mem = {
        nextId: { order: 1000, item: 1, payment: 1, refund: 1, history: 1, notification: 1, allocation: 1 },
        accounts: [
            { id: ADMIN_ACC_ID, username: "admin", role: "ADMIN", status: "ACTIVE" },
            { id: CUST1_ACC_ID, username: "kh_an", role: "CUSTOMER", status: "ACTIVE" },
            { id: CUST2_ACC_ID, username: "kh_binh", role: "CUSTOMER", status: "ACTIVE" },
            { id: SELLER1_ACC_ID, username: "nb_hung", role: "SELLER", status: "ACTIVE" },
            { id: SELLER2_ACC_ID, username: "nb_lan", role: "SELLER", status: "ACTIVE" }
        ],
        customers: [
            { id: 10, fullName: "Nguyễn Văn An", phone: "0901000001", accountId: CUST1_ACC_ID },
            { id: 20, fullName: "Trần Thị Bình", phone: "0901000002", accountId: CUST2_ACC_ID }
        ],
        sellers: [
            { id: 100, fullName: "Phạm Quốc Hùng", accountId: SELLER1_ACC_ID },
            { id: 200, fullName: "Đỗ Thị Lan", accountId: SELLER2_ACC_ID }
        ],
        shops: [
            { id: 1, name: "Cơm Tấm Cô Ba", address: "25 Tạ Quang Bửu", phone: "0243000001", status: "OPEN", sellerId: 100 },
            { id: 2, name: "Phở Bò Hà Nội", address: "102 Xuân Thủy", phone: "0243000002", status: "OPEN", sellerId: 200 }
        ],
        dishes: [
            { id: 1, name: "Cơm sườn", price: 100000, status: "AVAILABLE", shopId: 1 },
            { id: 2, name: "Trà đào", price: 50000, status: "AVAILABLE", shopId: 1 },
            { id: 3, name: "Phở bò tái", price: 80000, status: "AVAILABLE", shopId: 2 }
        ],
        orders: [],
        orderItems: [],
        payments: [],
        refunds: [],
        refundHistories: [],
        notifications: [],
        costAllocations: [],
        voucherUsages: []
    };
};
resetMem();

const matchWhere = (row, where = {}) => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
        if (v === undefined) continue;
        if (k === "OR" && Array.isArray(v)) {
            if (!v.some((sub) => matchWhere(row, sub))) return false;
            continue;
        }
        if (k === "customer" && v && typeof v === "object") {
            const cust = mem.customers.find((c) => c.id === row.customerId);
            if (!cust || !matchWhere(cust, v)) return false;
            continue;
        }
        if (k === "shop" && v && typeof v === "object") {
            const sh = mem.shops.find((s) => s.id === row.shopId);
            if (!sh || !matchWhere(sh, v)) return false;
            continue;
        }
        if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
            if ("in" in v) {
                if (!v.in.includes(row[k])) return false;
                continue;
            }
            if ("contains" in v) {
                if (!String(row[k] ?? "").toLowerCase().includes(String(v.contains).toLowerCase())) return false;
                continue;
            }
            if ("gte" in v || "lt" in v) {
                const t = new Date(row[k]).getTime();
                if (v.gte && t < new Date(v.gte).getTime()) return false;
                if (v.lt && t >= new Date(v.lt).getTime()) return false;
                continue;
            }
        }
        if (row[k] !== v) return false;
    }
    return true;
};

const applyPatch = (row, data) => {
    const next = { ...row };
    for (const [k, v] of Object.entries(data || {})) {
        if (v !== undefined) next[k] = v;
    }
    return next;
};

const enrichOrder = (o) => {
    if (!o) return null;
    const shop = mem.shops.find((s) => s.id === o.shopId) || null;
    const customer = mem.customers.find((c) => c.id === o.customerId) || null;
    const items = mem.orderItems
        .filter((it) => it.orderId === o.id)
        .map((it) => {
            const dish = mem.dishes.find((d) => d.id === it.dishId) || { id: it.dishId, name: "Món", shopId: o.shopId };
            const dShop = mem.shops.find((s) => s.id === dish.shopId) || shop;
            return { ...it, dish: { ...dish, shop: dShop } };
        });
    const refunds = mem.refunds
        .filter((r) => r.orderId === o.id)
        .sort((a, b) => b.id - a.id)
        .map((r) => ({
            ...r,
            shop: mem.shops.find((s) => s.id === r.shopId) || null,
            histories: mem.refundHistories.filter((h) => h.refundId === r.id)
        }));
    const payments = mem.payments
        .filter((p) => p.orderId === o.id)
        .sort((a, b) => b.id - a.id)
        .map((p) => ({
            ...p,
            refunds: refunds.filter((r) => r.paymentId === p.id)
        }));
    const costAllocations = mem.costAllocations
        .filter((a) => a.orderId === o.id)
        .map((a) => ({ ...a, shop: mem.shops.find((s) => s.id === a.shopId) || null }));
    return { ...o, shop, customer, items, payments, refunds, costAllocations };
};

const enrichRefund = (r) => {
    if (!r) return null;
    const shop = mem.shops.find((s) => s.id === r.shopId) || null;
    const seller = shop ? mem.sellers.find((se) => se.id === shop.sellerId) || null : null;
    const customer = mem.customers.find((c) => c.id === r.customerId) || null;
    const payment = mem.payments.find((p) => p.id === r.paymentId) || null;
    const ord = mem.orders.find((o) => o.id === r.orderId) || null;
    const order = ord ? enrichOrder(ord) : null;
    const histories = mem.refundHistories
        .filter((h) => h.refundId === r.id)
        .sort((a, b) => a.id - b.id);
    return {
        ...r,
        customer,
        shop: shop ? { ...shop, seller } : null,
        payment,
        order,
        histories
    };
};

class MockPrismaClient {
    account = {
        findUnique: async ({ where }) => {
            const acc = mem.accounts.find((a) => matchWhere(a, where)) ?? null;
            if (!acc) return null;
            return {
                ...acc,
                customer: mem.customers.find((c) => c.accountId === acc.id) || null,
                seller: mem.sellers.find((s) => s.accountId === acc.id) || null
            };
        },
        findMany: async ({ where } = {}) => mem.accounts.filter((a) => matchWhere(a, where))
    };
    customer = {
        findUnique: async ({ where }) => mem.customers.find((c) => matchWhere(c, where)) ?? null
    };
    seller = {
        findUnique: async ({ where }) => mem.sellers.find((s) => matchWhere(s, where)) ?? null
    };
    shop = {
        findFirst: async ({ where, orderBy } = {}) => {
            const rows = mem.shops.filter((s) => matchWhere(s, where));
            if (orderBy?.id === "desc") rows.sort((a, b) => b.id - a.id);
            return rows[0] ?? null;
        },
        findUnique: async ({ where }) => {
            const sh = mem.shops.find((s) => matchWhere(s, where)) ?? null;
            if (!sh) return null;
            return { ...sh, seller: mem.sellers.find((se) => se.id === sh.sellerId) || null };
        },
        findMany: async ({ where } = {}) => mem.shops.filter((s) => matchWhere(s, where))
    };
    order = {
        findUnique: async ({ where }) => enrichOrder(mem.orders.find((o) => matchWhere(o, where)) ?? null),
        findMany: async ({ where = {} } = {}) =>
            mem.orders.filter((o) => matchWhere(o, where)).map(enrichOrder),
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.orders = mem.orders.map((o) => {
                if (!matchWhere(o, where)) return o;
                count += 1;
                return applyPatch(o, data);
            });
            return { count };
        }
    };
    payment = {
        findUnique: async ({ where }) => {
            const p = mem.payments.find((x) => matchWhere(x, where)) ?? null;
            if (!p) return null;
            return { ...p, order: mem.orders.find((o) => o.id === p.orderId) || null };
        },
        update: async ({ where, data }) => {
            const idx = mem.payments.findIndex((p) => matchWhere(p, where));
            if (idx < 0) return null;
            mem.payments[idx] = applyPatch(mem.payments[idx], data);
            return mem.payments[idx];
        }
    };
    refund = {
        create: async ({ data }) => {
            const now = new Date();
            const row = {
                id: mem.nextId.refund++,
                createdAt: now,
                updatedAt: now,
                reconciledAt: null,
                ...data
            };
            mem.refunds.push(row);
            return row;
        },
        findFirst: async ({ where } = {}) =>
            enrichRefund(mem.refunds.find((r) => matchWhere(r, where)) ?? null),
        findUnique: async ({ where }) =>
            enrichRefund(mem.refunds.find((r) => matchWhere(r, where)) ?? null),
        findMany: async ({ where = {}, skip = 0, take } = {}) => {
            const list = mem.refunds
                .filter((r) => matchWhere(r, where))
                .sort((a, b) => b.id - a.id)
                .map(enrichRefund);
            return typeof take === "number" ? list.slice(skip, skip + take) : list;
        },
        count: async ({ where = {} } = {}) => mem.refunds.filter((r) => matchWhere(r, where)).length,
        groupBy: async ({ where = {} } = {}) => {
            const map = new Map();
            for (const r of mem.refunds.filter((x) => matchWhere(x, where))) {
                const cur = map.get(r.status) || { status: r.status, _count: { _all: 0 } };
                cur._count._all += 1;
                map.set(r.status, cur);
            }
            return [...map.values()];
        },
        update: async ({ where, data }) => {
            const idx = mem.refunds.findIndex((r) => matchWhere(r, where));
            if (idx < 0) return null;
            mem.refunds[idx] = applyPatch({ ...mem.refunds[idx], updatedAt: new Date() }, data);
            return mem.refunds[idx];
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.refunds = mem.refunds.map((r) => {
                if (!matchWhere(r, where)) return r;
                count += 1;
                return applyPatch({ ...r, updatedAt: new Date() }, data);
            });
            return { count };
        }
    };
    refundHistory = {
        create: async ({ data }) => {
            const row = { id: mem.nextId.history++, createdAt: new Date(), ...data };
            mem.refundHistories.push(row);
            return row;
        }
    };
    notification = {
        create: async ({ data }) => {
            const row = { id: mem.nextId.notification++, isRead: false, createdAt: new Date(), ...data };
            mem.notifications.push(row);
            return row;
        },
        findMany: async ({ where = {} } = {}) =>
            mem.notifications.filter((n) => matchWhere(n, where)).sort((a, b) => b.id - a.id),
        count: async ({ where = {} } = {}) => mem.notifications.filter((n) => matchWhere(n, where)).length,
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.notifications = mem.notifications.map((n) => {
                if (!matchWhere(n, where)) return n;
                count += 1;
                return applyPatch(n, data);
            });
            return { count };
        }
    };
    voucherUsage = {
        findMany: async ({ where = {} } = {}) => mem.voucherUsages.filter((u) => matchWhere(u, where)),
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.voucherUsages = mem.voucherUsages.map((u) => {
                if (!matchWhere(u, where)) return u;
                count += 1;
                return applyPatch(u, data);
            });
            return { count };
        }
    };
    orderCostAllocation = {
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.costAllocations = mem.costAllocations.map((a) => {
                if (!matchWhere(a, where)) return a;
                count += 1;
                return applyPatch(a, data);
            });
            return { count };
        }
    };
    $transaction = async (fn) => fn(this);
    $queryRawUnsafe = async () => [{ COLUMN_NAME: "MaYeuCau" }];
    $executeRawUnsafe = async () => 1;
    $connect = async () => {};
}

mock.module("@prisma/client", { namedExports: { PrismaClient: MockPrismaClient } });

const { default: app } = await import("../src/app.js");
const { signToken } = await import("../src/common/utils/jwt.js");
const { aggregateCommissionAnalytics, evaluateOrderCommission } = await import(
    "../src/modules/order/statistic.commission.js"
);
const { buildAdminSystemExcelWorkbook } = await import("../src/modules/order/statistic.admin.excel.js");
const { buildRevenueExcelWorkbook } = await import("../src/modules/order/statistic.excel.js");
const statisticRepository = await import("../src/modules/order/statistic.repository.js");

let server;
let baseV1;
const createdUploadedFiles = [];

before(async () => {
    server = app.listen(0);
    baseV1 = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => {
    server.close();
    for (const rel of createdUploadedFiles) {
        const abs = path.resolve("uploads/refunds", path.basename(rel));
        if (fs.existsSync(abs)) {
            try {
                fs.unlinkSync(abs);
            } catch {
                // ignore
            }
        }
    }
});

beforeEach(() => resetMem());

const token = (accountId, role) => signToken({ accountId, role });

const seedOrder = ({
    id = 1001,
    customerId = 10,
    shopId = 1,
    status = "COMPLETED",
    paymentStatus = "PAID",
    paymentMethod = "SEPAY",
    foodSubtotal = 100000,
    shippingFee = 0,
    platformDiscountAmount = 0,
    storeDiscountAmount = 0,
    items = [{ dishId: 1, quantity: 1, price: 100000 }],
    costAllocations = []
} = {}) => {
    const totalDiscountAmount = platformDiscountAmount + storeDiscountAmount;
    const totalAmount = Math.max(0, foodSubtotal + shippingFee - totalDiscountAmount);
    const storeNetRevenue = Math.max(0, foodSubtotal - storeDiscountAmount);
    const order = {
        id,
        customerId,
        shopId,
        status,
        foodSubtotal,
        shippingFee,
        platformDiscountAmount,
        storeDiscountAmount,
        totalDiscountAmount,
        serviceFee: 0,
        commissionRate: 3,
        storeNetRevenue,
        totalAmount,
        receiverName: "Nguyễn Văn An",
        receiverPhone: "0901000001",
        deliveryAddr: "Hà Nội",
        createdAt: new Date("2026-12-10T10:00:00Z"),
        updatedAt: new Date("2026-12-10T11:00:00Z")
    };
    mem.orders.push(order);
    items.forEach((it) => {
        mem.orderItems.push({ id: mem.nextId.item++, orderId: id, ...it });
    });
    const payId = mem.nextId.payment++;
    mem.payments.push({
        id: payId,
        orderId: id,
        method: paymentMethod,
        amount: totalAmount,
        status: paymentStatus,
        transactionId: `TX-${id}`,
        paidAt: paymentStatus === "PAID" ? new Date("2026-12-10T10:02:00Z") : null
    });
    costAllocations.forEach((a) => {
        mem.costAllocations.push({ id: mem.nextId.allocation++, orderId: id, status: "ACTIVE", ...a });
    });
    return order;
};

const api = async (method, urlPath, accId, role, body) => {
    const res = await fetch(`${baseV1}${urlPath}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(accId ? { Authorization: `Bearer ${token(accId, role)}` } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
};

// Minimal valid 1x1 PNG buffer
const VALID_PNG = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex"
);

const uploadPng = async (accId, role, filename = "proof.png") => {
    const fd = new FormData();
    fd.append("images", new Blob([VALID_PNG], { type: "image/png" }), filename);
    const res = await fetch(`${baseV1}/refunds/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token(accId, role)}` },
        body: fd
    });
    const json = await res.json();
    if (res.status === 200 && json?.data?.urls?.[0]) {
        createdUploadedFiles.push(json.data.urls[0]);
    }
    return { status: res.status, json };
};

test("Case 1-8 & 11 & 13 & 19: Toàn bộ quy trình hoàn tiền (Customer -> Seller -> Admin), ảnh PNG upload, tính 97%/3% & chống xác nhận 2 lần", async () => {
    seedOrder({ id: 1001, foodSubtotal: 100000, status: "COMPLETED", paymentStatus: "PAID" });

    // Upload ảnh minh chứng & biên lai hợp lệ; chặn file giả mạo PNG
    const badFd = new FormData();
    badFd.append("images", new Blob([Buffer.from("NOT_AN_IMAGE_PAYLOAD")], { type: "image/png" }), "fake.png");
    const badUp = await fetch(`${baseV1}/refunds/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token(CUST1_ACC_ID, "CUSTOMER")}` },
        body: badFd
    });
    assert.equal(badUp.status, 400);

    const custUpload = await uploadPng(CUST1_ACC_ID, "CUSTOMER", "evidence.png");
    assert.equal(custUpload.status, 200);
    const evidenceUrl = custUpload.json.data.urls[0];

    // Chặn tuyệt đối nếu cố gửi OTP/PIN/mật khẩu ngân hàng
    const otpReject = await api("POST", "/orders/1001/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "QUALITY_ISSUE",
        requestedAmount: 100000,
        receiveMethod: "BANK_ACCOUNT",
        bankName: "MBBank",
        bankAccountNumber: "0966517360",
        bankAccountHolder: "NGUYEN VAN AN",
        otp: "123456"
    });
    assert.equal(otpReject.status, 400);

    // Bước 1: Khách gửi yêu cầu hoàn toàn bộ 100.000đ bằng tài khoản ngân hàng
    const createRes = await api("POST", "/orders/1001/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "QUALITY_ISSUE",
        description: "Món bị nguội và đổ nước",
        evidenceImages: [evidenceUrl],
        requestedAmount: 100000,
        receiveMethod: "BANK_ACCOUNT",
        bankName: "MBBank",
        bankAccountNumber: "0966517360",
        bankAccountHolder: "NGUYEN VAN AN"
    });
    assert.equal(createRes.status, 201);
    const rf = createRes.json.data;
    assert.equal(rf.status, "PENDING_STORE");
    assert.equal(rf.requestedAmount, 100000);
    assert.equal(rf.storeRefundAmount, 97000);
    assert.equal(rf.commissionAdjustment, 3000);
    assert.equal(rf.settlementMode, "SETTLED_97_3");
    assert.ok(mem.notifications.some((n) => n.recipientAccountId === SELLER1_ACC_ID));

    // Khách không tự đổi trạng thái hoặc duyệt thay Seller/Admin
    const hackerApprove = await api("PATCH", `/seller/refunds/${rf.id}/approve`, CUST1_ACC_ID, "CUSTOMER", {});
    assert.equal(hackerApprove.status, 403);

    // Bước 2: Seller chấp nhận -> STORE_APPROVED
    const appRes = await api("PATCH", `/seller/refunds/${rf.id}/approve`, SELLER1_ACC_ID, "SELLER", {
        note: "Quán đồng ý hoàn tiền"
    });
    assert.equal(appRes.status, 200);
    assert.equal(appRes.json.data.status, "STORE_APPROVED");

    // Bước 3: Seller tải biên lai & gửi thông tin chuyển khoản 97.000đ -> PENDING_ADMIN
    const receiptUp = await uploadPng(SELLER1_ACC_ID, "SELLER", "receipt.png");
    assert.equal(receiptUp.status, 200);
    const receiptUrl = receiptUp.json.data.urls[0];

    const proofRes = await api("PATCH", `/seller/refunds/${rf.id}/transfer-proof`, SELLER1_ACC_ID, "SELLER", {
        transferredAmount: 97000,
        transferBankName: "Vietcombank",
        transferTransactionCode: "FT26120001",
        transferredAt: "2026-12-11T10:00:00.000Z",
        transferReceiptImage: receiptUrl,
        transferNote: "Đã chuyển 97%"
    });
    assert.equal(proofRes.status, 200);
    assert.equal(proofRes.json.data.status, "PENDING_ADMIN");
    assert.ok(mem.notifications.some((n) => n.recipientAccountId === ADMIN_ACC_ID));

    // Trước khi Admin xác minh, đơn vẫn còn doanh thu/hoa hồng (không bị trừ sớm)
    const commBefore = evaluateOrderCommission(enrichOrder(mem.orders[0]));
    assert.equal(commBefore.platformCommission, 3000);
    assert.equal(commBefore.storeNetEarnings, 97000);

    // Bước 4 & 5: Admin xác minh thành công -> REFUNDED + cập nhật đối soát + thông báo Customer & Seller
    const verRes = await api("PATCH", `/admin/refunds/${rf.id}/verify`, ADMIN_ACC_ID, "ADMIN", {
        note: "Biên lai hợp lệ"
    });
    assert.equal(verRes.status, 200);
    assert.equal(verRes.json.data.status, "REFUNDED");
    assert.ok(verRes.json.data.reconciledAt);
    assert.equal(mem.payments[0].status, "REFUNDED");

    const commAfter = evaluateOrderCommission(enrichOrder(mem.orders[0]));
    assert.equal(commAfter.platformCommission, 0);
    assert.equal(commAfter.storeNetEarnings, 0);
    assert.equal(commAfter.refundedAmount, 100000);

    // Case 19: Admin không thể xác nhận giao dịch hai lần
    const doubleVer = await api("PATCH", `/admin/refunds/${rf.id}/verify`, ADMIN_ACC_ID, "ADMIN", {});
    assert.equal(doubleVer.status, 409);
    assert.equal(doubleVer.json.errorCode, "REFUND_ALREADY_VERIFIED");

    // Chặn sửa biên lai sau khi Admin đã xác minh
    const editReceiptAfter = await api("PATCH", `/seller/refunds/${rf.id}/transfer-proof`, SELLER1_ACC_ID, "SELLER", {
        transferredAmount: 97000,
        transferBankName: "VCB",
        transferTransactionCode: "FAKE",
        transferredAt: "2026-12-11T10:00:00.000Z",
        transferReceiptImage: receiptUrl
    });
    assert.equal(editReceiptAfter.status, 409);
    assert.equal(editReceiptAfter.json.errorCode, "REFUND_RECEIPT_LOCKED");
});

test("Case 2, 5, 9, 10, 17, 18: Ảnh QR nhận tiền, Seller từ chối, Admin yêu cầu bổ sung, Admin từ chối, chống trùng & cô lập cửa hàng", async () => {
    seedOrder({ id: 1002, foodSubtotal: 100000, status: "PREPARING", paymentStatus: "PAID" });

    const qrUp = await uploadPng(CUST1_ACC_ID, "CUSTOMER", "my-qr.png");
    assert.equal(qrUp.status, 200);
    const qrUrl = qrUp.json.data.urls[0];

    // Đơn đang PREPARING: vẫn gửi yêu cầu được, không tự động hủy đơn!
    const req1 = await api("POST", "/orders/1002/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "MISSING_ITEM",
        description: "Thiếu 1 phần ăn",
        requestedAmount: 50000,
        receiveMethod: "BANK_QR",
        receiveQrImage: qrUrl
    });
    assert.equal(req1.status, 201);
    assert.equal(mem.orders.find((o) => o.id === 1002).status, "PREPARING");
    // Đơn chưa COMPLETED -> PLATFORM_HELD (sàn giữ tiền, chưa thu 3%)
    assert.equal(req1.json.data.settlementMode, "PLATFORM_HELD");
    assert.equal(req1.json.data.commissionAdjustment, 0);

    // Case 17: Chống gửi trùng lặp khi đang có yêu cầu đang xử lý
    const dupReq = await api("POST", "/orders/1002/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "MISSING_ITEM",
        requestedAmount: 50000,
        receiveMethod: "BANK_QR",
        receiveQrImage: qrUrl
    });
    assert.equal(dupReq.status, 409);
    assert.equal(dupReq.json.errorCode, "DUPLICATE_REFUND_REQUEST");

    // Case 18: Seller 2 (shop 2) không xem hoặc xử lý được yêu cầu của Seller 1 (shop 1) -> 404
    const crossView = await api("GET", `/refunds/${req1.json.data.id}`, SELLER2_ACC_ID, "SELLER");
    assert.equal(crossView.status, 404);
    const crossApprove = await api("PATCH", `/seller/refunds/${req1.json.data.id}/approve`, SELLER2_ACC_ID, "SELLER", {});
    assert.equal(crossApprove.status, 404);

    // Case 5: Seller 1 từ chối yêu cầu (bắt buộc nhập lý do)
    const missingReason = await api("PATCH", `/seller/refunds/${req1.json.data.id}/reject`, SELLER1_ACC_ID, "SELLER", {});
    assert.equal(missingReason.status, 400);
    const rejRes = await api("PATCH", `/seller/refunds/${req1.json.data.id}/reject`, SELLER1_ACC_ID, "SELLER", {
        reason: "Đã giao bù món cho khách"
    });
    assert.equal(rejRes.status, 200);
    assert.equal(rejRes.json.data.status, "STORE_REJECTED");

    // Sau khi bị từ chối, khách có thể gửi lại yêu cầu mới -> Seller duyệt -> gửi biên lai
    const req2 = await api("POST", "/orders/1002/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "CUSTOMER_CANCEL",
        requestedAmount: 50000,
        receiveMethod: "BANK_QR",
        receiveQrImage: qrUrl
    });
    assert.equal(req2.status, 201);
    const rf2Id = req2.json.data.id;
    await api("PATCH", `/seller/refunds/${rf2Id}/approve`, SELLER1_ACC_ID, "SELLER", {});
    const receiptUrl = (await uploadPng(SELLER1_ACC_ID, "SELLER", "rec2.png")).json.data.urls[0];
    await api("PATCH", `/seller/refunds/${rf2Id}/transfer-proof`, SELLER1_ACC_ID, "SELLER", {
        transferredAmount: 50000,
        transferBankName: "MBBank",
        transferTransactionCode: "FT2001",
        transferredAt: "2026-12-11T10:15:00.000Z",
        transferReceiptImage: receiptUrl
    });

    // Case 9: Admin yêu cầu bổ sung bằng chứng -> ADMIN_NEEDS_EVIDENCE -> Seller gửi lại -> Admin từ chối (Case 10)
    const needEv = await api("PATCH", `/admin/refunds/${rf2Id}/request-evidence`, ADMIN_ACC_ID, "ADMIN", {
        note: "Ảnh biên lai bị mờ số tài khoản"
    });
    assert.equal(needEv.status, 200);
    assert.equal(needEv.json.data.status, "ADMIN_NEEDS_EVIDENCE");

    const resubmit = await api("PATCH", `/seller/refunds/${rf2Id}/transfer-proof`, SELLER1_ACC_ID, "SELLER", {
        transferredAmount: 50000,
        transferBankName: "MBBank",
        transferTransactionCode: "FT2002",
        transferredAt: "2026-12-11T10:20:00.000Z",
        transferReceiptImage: receiptUrl
    });
    assert.equal(resubmit.status, 200);
    assert.equal(resubmit.json.data.status, "PENDING_ADMIN");

    // Case 10: Admin từ chối xác minh -> ADMIN_REJECTED (không đổi sang REFUNDED)
    const admRej = await api("PATCH", `/admin/refunds/${rf2Id}/reject`, ADMIN_ACC_ID, "ADMIN", {
        reason: "Mã giao dịch không khớp sao kê ngân hàng"
    });
    assert.equal(admRej.status, 200);
    assert.equal(admRej.json.data.status, "ADMIN_REJECTED");
    assert.notEqual(mem.payments[0].status, "REFUNDED");
});

test("Case 12, 13, 14, 15, 16: Hoàn một phần 50k/100k, phí ship 0% hoa hồng, voucher sàn, voucher cửa hàng & đơn nhiều cửa hàng", async () => {
    // 1. Hoàn một phần 50.000đ trên đơn 100.000đ -> cửa hàng 48.500đ, hoa hồng 1.500đ; phần còn lại vẫn tính doanh thu
    seedOrder({ id: 2001, foodSubtotal: 100000, status: "COMPLETED", paymentStatus: "PAID" });
    const partRes = await api("POST", "/orders/2001/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "QUALITY_ISSUE",
        refundScope: "PARTIAL",
        requestedAmount: 50000,
        receiveMethod: "BANK_ACCOUNT",
        bankName: "ACB",
        bankAccountNumber: "12345678",
        bankAccountHolder: "NGUYEN VAN AN"
    });
    assert.equal(partRes.status, 201);
    assert.equal(partRes.json.data.storeRefundAmount, 48500);
    assert.equal(partRes.json.data.commissionAdjustment, 1500);

    const rfPartId = partRes.json.data.id;
    await api("PATCH", `/seller/refunds/${rfPartId}/approve`, SELLER1_ACC_ID, "SELLER", {});
    const receiptUrl = (await uploadPng(SELLER1_ACC_ID, "SELLER")).json.data.urls[0];
    await api("PATCH", `/seller/refunds/${rfPartId}/transfer-proof`, SELLER1_ACC_ID, "SELLER", {
        transferredAmount: 48500,
        transferBankName: "ACB",
        transferTransactionCode: "FT-PART-50",
        transferredAt: "2026-12-12T10:00:00.000Z",
        transferReceiptImage: receiptUrl
    });
    await api("PATCH", `/admin/refunds/${rfPartId}/verify`, ADMIN_ACC_ID, "ADMIN", {});

    // Kiểm tra đối soát sau hoàn một phần: payment vẫn PAID cho 50k còn lại, hoa hồng còn 1.500đ, quán còn 48.500đ
    const p2001 = mem.payments.find((p) => p.orderId === 2001);
    assert.equal(p2001.status, "PAID");
    const commPart = evaluateOrderCommission(enrichOrder(mem.orders.find((o) => o.id === 2001)));
    assert.equal(commPart.commissionableRevenue, 50000);
    assert.equal(commPart.platformCommission, 1500);
    assert.equal(commPart.storeNetEarnings, 48500);

    // 2. Đơn có voucher sàn 30k + voucher cửa hàng 20k + ship 20k (tổng món 200k -> khách trả 170k = 150k món + 20k ship)
    // Hoàn toàn bộ 170k: chỉ tính hoa hồng trên phần món, KHÔNG tính hoa hồng trên phí ship 20k!
    seedOrder({
        id: 2002,
        foodSubtotal: 200000,
        shippingFee: 20000,
        platformDiscountAmount: 30000,
        storeDiscountAmount: 20000,
        status: "COMPLETED",
        paymentStatus: "PAID"
    });
    const dualRes = await api("POST", "/orders/2002/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "DELIVERY_FAILED",
        requestedAmount: 170000,
        receiveMethod: "BANK_ACCOUNT",
        bankName: "TPBank",
        bankAccountNumber: "88990011",
        bankAccountHolder: "NGUYEN VAN AN"
    });
    assert.equal(dualRes.status, 201);
    const dualRf = dualRes.json.data;
    assert.equal(dualRf.refundFoodAmount, 150000);
    assert.equal(dualRf.refundShippingAmount, 20000);
    // Hoa hồng gốc thu trên (200k - 20k storeDiscount) = 180k * 3% = 5.400đ (ship 20k không tính hoa hồng)
    assert.equal(dualRf.commissionableRefundBase, 180000);
    assert.equal(dualRf.commissionAdjustment, 5400);
    assert.equal(dualRf.platformVoucherAdjustment, 30000);
    assert.equal(dualRf.storeVoucherAdjustment, 20000);

    // 3. Đơn nhiều cửa hàng (Shop 1: 100k + Shop 2: 80k = 180k) -> tự tách thành 2 yêu cầu riêng cho từng cửa hàng
    seedOrder({
        id: 2003,
        shopId: 1,
        foodSubtotal: 180000,
        status: "COMPLETED",
        paymentStatus: "PAID",
        items: [
            { dishId: 1, quantity: 1, price: 100000 },
            { dishId: 3, quantity: 1, price: 80000 }
        ],
        costAllocations: [
            {
                shopId: 1,
                foodSubtotal: 100000,
                storeDiscountAmount: 0,
                platformDiscountAmount: 0,
                shippingFee: 0,
                customerPayableAmount: 100000,
                storeNetRevenue: 100000
            },
            {
                shopId: 2,
                foodSubtotal: 80000,
                storeDiscountAmount: 0,
                platformDiscountAmount: 0,
                shippingFee: 0,
                customerPayableAmount: 80000,
                storeNetRevenue: 80000
            }
        ]
    });
    const multiRes = await api("POST", "/orders/2003/refunds", CUST1_ACC_ID, "CUSTOMER", {
        reasonCode: "WRONG_ITEM",
        requestedAmount: 180000,
        receiveMethod: "BANK_ACCOUNT",
        bankName: "VPBank",
        bankAccountNumber: "55667788",
        bankAccountHolder: "NGUYEN VAN AN"
    });
    assert.equal(multiRes.status, 201);
    assert.ok(Array.isArray(multiRes.json.data));
    assert.equal(multiRes.json.data.length, 2);
    const rfShop1 = multiRes.json.data.find((x) => x.shopId === 1);
    const rfShop2 = multiRes.json.data.find((x) => x.shopId === 2);
    assert.equal(rfShop1.requestedAmount, 100000);
    assert.equal(rfShop1.storeRefundAmount, 97000);
    assert.equal(rfShop1.commissionAdjustment, 3000);
    assert.equal(rfShop2.requestedAmount, 80000);
    assert.equal(rfShop2.storeRefundAmount, 77600);
    assert.equal(rfShop2.commissionAdjustment, 2400);
});

test("Đối soát thống kê Admin & Cửa hàng (gồm Excel) tự động trừ chính xác khi hoàn tiền một phần và không trừ khi chờ duyệt", async () => {
    const ordersForStats = [
        {
            id: 3001,
            shopId: 1,
            customerId: 10,
            status: "COMPLETED",
            createdAt: new Date("2026-12-10T10:00:00.000Z"),
            foodSubtotal: 200000,
            storeDiscountAmount: 0,
            platformDiscountAmount: 0,
            shippingFee: 0,
            serviceFee: 0,
            commissionRate: 3,
            totalAmount: 200000,
            receiverName: "Nguyễn Văn An",
            customer: { id: 10, fullName: "Nguyễn Văn An" },
            shop: { id: 1, name: "Quán A" },
            items: [{ dishId: 1, quantity: 2, price: 100000 }],
            payments: [
                {
                    id: 901,
                    method: "SEPAY",
                    status: "PAID",
                    amount: 200000,
                    refunds: [
                        {
                            id: 1,
                            status: "REFUNDED",
                            amount: 50000,
                            approvedAmount: 50000,
                            refundFoodAmount: 50000,
                            commissionableRefundBase: 50000,
                            refundedAt: new Date("2026-12-10T12:00:00.000Z")
                        },
                        {
                            id: 2,
                            status: "PENDING_ADMIN",
                            amount: 30000,
                            approvedAmount: 30000,
                            refundFoodAmount: 30000,
                            commissionableRefundBase: 30000
                        }
                    ]
                }
            ]
        },
        {
            id: 3002,
            shopId: 1,
            customerId: 10,
            status: "COMPLETED",
            createdAt: new Date("2026-12-10T11:00:00.000Z"),
            foodSubtotal: 100000,
            storeDiscountAmount: 0,
            platformDiscountAmount: 0,
            shippingFee: 0,
            serviceFee: 0,
            commissionRate: 3,
            totalAmount: 100000,
            receiverName: "Nguyễn Văn An",
            customer: { id: 10, fullName: "Nguyễn Văn An" },
            shop: { id: 1, name: "Quán A" },
            items: [{ dishId: 2, quantity: 1, price: 100000 }],
            payments: [
                {
                    id: 902,
                    method: "SEPAY",
                    status: "REFUNDED",
                    amount: 100000,
                    refunds: [
                        {
                            id: 3,
                            status: "REFUNDED",
                            amount: 100000,
                            approvedAmount: 100000,
                            refundFoodAmount: 100000,
                            commissionableRefundBase: 100000,
                            refundedAt: new Date("2026-12-10T12:30:00.000Z")
                        }
                    ]
                }
            ]
        }
    ];

    // 1. evaluateOrderCommission + aggregateCommissionAnalytics
    const evalA = evaluateOrderCommission(ordersForStats[0]);
    assert.equal(evalA.isEligible, true);
    assert.equal(evalA.foodSubtotal, 200000);
    assert.equal(evalA.netFoodSubtotal, 150000);
    assert.equal(evalA.commissionableRevenue, 150000);
    assert.equal(evalA.platformCommission, 4500);
    assert.equal(evalA.storeNetEarnings, 145500);
    assert.equal(evalA.refundedAmount, 50000);

    const analytics = aggregateCommissionAnalytics(ordersForStats, {
        shops: [{ id: 1, name: "Quán A", status: "OPEN", seller: { fullName: "Hùng", account: { status: "ACTIVE" } } }],
        groupBy: "day"
    });
    assert.equal(analytics.overview.totalFoodRevenue, 150000);
    assert.equal(analytics.overview.commissionableRevenue, 150000);
    assert.equal(analytics.overview.platformCommission, 4500);
    assert.equal(analytics.overview.storeNetEarnings, 145500);
    assert.equal(analytics.overview.totalRefunded, 150000);
    assert.equal(analytics.overview.refundCount, 2);
    assert.equal(analytics.dailyBreakdown[0].netRevenue, 150000);
    assert.equal(analytics.dailyBreakdown[0].refundedAmount, 150000);
    assert.equal(analytics.dailyBreakdown[0].grossRevenue, 300000);

    // 2. Excel Admin: Sheet 1 & Sheet 3 khớp nhau và gắn nhãn Hoàn 1 phần
    const adminWbResult = await buildAdminSystemExcelWorkbook(
        {
            range: { from: "2026-12-10", to: "2026-12-10" },
            commission: analytics.overview,
            storeCommissions: analytics.stores,
            orderCommissions: analytics.orderRows,
            commissionDaily: analytics.dailyBreakdown,
            revenue: { totalRefunded: 150000, refundCount: 2 },
            ordersForExport: ordersForStats
        },
        { preset: "today" }
    );
    const adminWb = new ExcelJS.Workbook();
    await adminWb.xlsx.load(adminWbResult.buffer);
    const adminOverviewSheet = adminWb.getWorksheet("Tổng quan doanh thu");
    const adminOrderSheet = adminWb.getWorksheet("Chi tiết đơn hàng");
    const findSheetRowValue = (sheet, labelText) => {
        for (let r = 1; r <= sheet.rowCount; r += 1) {
            const row = sheet.getRow(r);
            if (String(row.getCell(1).value || "").trim() === labelText) {
                return row.getCell(2).value;
            }
        }
        return undefined;
    };

    assert.equal(findSheetRowValue(adminOverviewSheet, "Tổng doanh thu món ăn"), 150000);
    assert.equal(findSheetRowValue(adminOverviewSheet, "Tổng hoa hồng sàn"), 4500);
    assert.equal(findSheetRowValue(adminOverviewSheet, "Doanh thu cửa hàng được hưởng"), 145500);
    assert.equal(findSheetRowValue(adminOverviewSheet, "Tổng tiền hoàn trả"), 150000);
    const findOrderRow = (sheet, orderIdStr, colIdx = 1) => {
        for (let r = 2; r <= sheet.rowCount; r += 1) {
            const row = sheet.getRow(r);
            if (String(row.getCell(colIdx).value || "").trim() === orderIdStr) {
                return row;
            }
        }
        return null;
    };

    const adminOrderTotalRow = adminOrderSheet.getRow(adminOrderSheet.rowCount);
    assert.equal(adminOrderTotalRow.getCell(4).value, 150000);
    assert.equal(adminOrderTotalRow.getCell(8).value, 4500);
    assert.equal(adminOrderTotalRow.getCell(9).value, 145500);
    const adminRow3001 = findOrderRow(adminOrderSheet, "#3001", 1);
    assert.ok(adminRow3001);
    assert.equal(adminRow3001.getCell(10).value, "Thành công (Hoàn 1 phần)");

    // 3. Excel Seller: trừ đúng doanh thu, hoa hồng và hiển thị dòng tiền hoàn trả
    const sellerWbResult = await buildRevenueExcelWorkbook(
        {
            shopName: "Quán A",
            range: { from: "2026-12-10", to: "2026-12-10" },
            summary: {
                totalRevenue: 145500,
                totalOrders: 1,
                averageOrderValue: 145500,
                totalAllOrders: 2,
                cancelledOrders: 0,
                cancelRate: 0,
                grossFoodRevenue: 150000,
                storeDiscountCost: 0,
                commissionableRevenue: 150000,
                platformCommission: 4500,
                refundedAmount: 150000,
                commissionAdjusted: 1500,
                refundCount: 2,
                commissionRate: 3
            },
            orders: ordersForStats,
            dailyBreakdown: [
                {
                    period: "2026-12-10",
                    totalOrders: 2,
                    successfulOrders: 1,
                    cancelledOrders: 0,
                    revenue: 145500,
                    averageOrderValue: 145500
                }
            ],
            topDishes: [{ dishId: 1, name: "Món 1", quantity: 1, revenue: 100000 }]
        },
        { preset: "today" }
    );
    const sellerWb = new ExcelJS.Workbook();
    await sellerWb.xlsx.load(sellerWbResult.buffer);
    const sellerOverview = sellerWb.getWorksheet("Tổng quan doanh thu");
    const sellerOrders = sellerWb.getWorksheet("Chi tiết đơn hàng");
    assert.equal(findSheetRowValue(sellerOverview, "Doanh thu thuần"), 145500);
    assert.equal(findSheetRowValue(sellerOverview, "Tiền đã hoàn trả cho khách"), 150000);
    const sellerRow3001 = findOrderRow(sellerOrders, "#3001", 2);
    assert.ok(sellerRow3001);
    assert.equal(sellerRow3001.getCell(8).value, 4500);
    assert.equal(sellerRow3001.getCell(9).value, 145500);
    assert.equal(sellerRow3001.getCell(11).value, "Đã thanh toán (Hoàn 1 phần)");

    // 4. Kiểm tra các câu SQL thống kê trong statistic.repository.js đều trừ HOAN_TIEN.TrangThai = 'REFUNDED'
    const capturedSql = [];
    const fakeDb = {
        $queryRawUnsafe: async (sql) => {
            capturedSql.push(sql);
            return [];
        }
    };
    const range = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-15T00:00:00Z") };
    await statisticRepository.findSystemRevenueBreakdown(range, fakeDb);
    await statisticRepository.findSystemDailyBreakdown(range, fakeDb);
    await statisticRepository.findRevenueSeries(range, "day", fakeDb);
    await statisticRepository.findRevenueTotals(range, fakeDb);
    await statisticRepository.findTopStoresDetailed(range, fakeDb);
    await statisticRepository.findShopVoucherCostBreakdown({ ...range, shopId: 1 }, fakeDb);
    await statisticRepository.findSystemPaymentStats(range, fakeDb);
    assert.ok(capturedSql.length >= 9);
    for (const sql of capturedSql) {
        if (!sql.includes("GROUP BY t.TrangThai")) {
            assert.ok(
                sql.includes("ht.TrangThai = 'REFUNDED'") || sql.includes("r.TrangThai = 'REFUNDED'"),
                `Thiếu điều kiện trừ hoàn tiền REFUNDED trong SQL: ${sql.slice(0, 120)}`
            );
        }
    }
});
