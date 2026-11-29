// Kiểm thử giai đoạn 3 của BE1: duyệt người bán, quản lý tài khoản, quản lý cửa hàng, tích điểm.
// Chạy cả đường đi thật (route -> middleware -> controller -> service -> repository) trên
// một Prisma giả trong bộ nhớ nên không cần MySQL. Chạy: npm test
import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-secret";

// ---------- Prisma giả: chỉ hiện thực những lệnh mà code của BE1 dùng ----------
let data;
const resetData = () => {
    const d = new Date("2026-11-01T00:00:00Z");
    data = {
        accounts: [
            { id: 1, username: "admin", password: "HASH", role: "ADMIN", status: "ACTIVE", createdAt: d },
            { id: 2, username: "kh_an", password: "HASH", role: "CUSTOMER", status: "ACTIVE", createdAt: d },
            { id: 5, username: "nb_hung", password: "HASH", role: "SELLER", status: "ACTIVE", createdAt: d },
            { id: 7, username: "nb_minh", password: "HASH", role: "SELLER", status: "PENDING_APPROVAL", createdAt: d },
            { id: 8, username: "nb_moi", password: "HASH", role: "SELLER", status: "PENDING_APPROVAL", createdAt: d }
        ],
        customers: [{ id: 1, accountId: 2, fullName: "Nguyễn Văn An", email: "a@x.vn", phone: "0901000001", loyaltyPoints: 10 }],
        sellers: [
            { id: 1, accountId: 5, fullName: "Phạm Hùng", email: "h@x.vn", phone: "0902000001" },
            { id: 3, accountId: 7, fullName: "Vũ Minh", email: "m@x.vn", phone: "0902000003" },
            { id: 4, accountId: 8, fullName: "Mới Chưa Có Shop", email: "n@x.vn", phone: "0902000004" }
        ],
        shops: [
            { id: 1, sellerId: 1, name: "Cơm Tấm", address: "a", phone: "0243000001", description: null, openingHours: null, status: "OPEN", rejectReason: null, createdAt: d },
            { id: 3, sellerId: 3, name: "Bánh Mì", address: "b", phone: "0243000003", description: null, openingHours: null, status: "PENDING_APPROVAL", rejectReason: null, createdAt: d }
        ]
    };
};
resetData();

const matchIn = (cond, value) => (cond && cond.in ? cond.in.includes(value) : cond === undefined || cond === value);
const withAccount = (s) => ({ ...s, account: data.accounts.find((a) => a.id === s.accountId) });
const latestShop = (sellerId) => data.shops.filter((s) => s.sellerId === sellerId).sort((a, b) => b.id - a.id);

class FakePrisma {
    $transaction = async (fn) => fn(this);
    $connect = async () => {};

    account = {
        findUnique: async ({ where }) => {
            const a = where.id ? data.accounts.find((x) => x.id === where.id) : data.accounts.find((x) => x.username === where.username);
            if (!a) return null;
            return {
                ...a,
                customer: data.customers.find((c) => c.accountId === a.id) ?? null,
                seller: data.sellers.find((s) => s.accountId === a.id) ?? null
            };
        },
        findMany: async ({ where, skip, take }) =>
            data.accounts
                .filter((a) => (!where.role || a.role === where.role) && (!where.status || a.status === where.status))
                .slice(skip, skip + take)
                .map((a) => ({ ...a, customer: null, seller: null })),
        count: async ({ where }) =>
            data.accounts.filter((a) => (!where.role || a.role === where.role) && (!where.status || a.status === where.status)).length,
        updateMany: async ({ where, data: patch }) => {
            const rows = data.accounts.filter((a) => a.id === where.id && matchIn(where.status, a.status));
            rows.forEach((a) => Object.assign(a, patch));
            return { count: rows.length };
        }
    };

    seller = {
        findUnique: async ({ where }) => {
            const s = where.id ? data.sellers.find((x) => x.id === where.id) : data.sellers.find((x) => x.accountId === where.accountId);
            return s ? withAccount(s) : null;
        },
        findMany: async ({ skip, take }) => {
            const pending = data.sellers.filter((s) => {
                const acc = data.accounts.find((a) => a.id === s.accountId);
                return acc.status === "PENDING_APPROVAL" && data.shops.some((sh) => sh.sellerId === s.id && sh.status === "PENDING_APPROVAL");
            });
            return pending.slice(skip, skip + take).map((s) => ({ ...withAccount(s), shops: latestShop(s.id).slice(0, 1) }));
        },
        count: async () =>
            data.sellers.filter((s) => data.shops.some((sh) => sh.sellerId === s.id && sh.status === "PENDING_APPROVAL")).length
    };

    shop = {
        findFirst: async ({ where }) => latestShop(where.sellerId)[0] ?? null,
        findUnique: async ({ where }) => data.shops.find((s) => s.id === where.id) ?? null,
        update: async ({ where, data: patch }) => Object.assign(data.shops.find((s) => s.id === where.id), patch),
        updateMany: async ({ where, data: patch }) => {
            const rows = data.shops.filter((s) => s.id === where.id && matchIn(where.status, s.status));
            rows.forEach((s) => Object.assign(s, patch));
            return { count: rows.length };
        }
    };

    customer = {
        update: async ({ where, data: patch }) => {
            const c = data.customers.find((x) => x.id === where.id);
            c.loyaltyPoints += patch.loyaltyPoints.increment;
            return c;
        }
    };
}

mock.module("@prisma/client", { namedExports: { PrismaClient: FakePrisma } });

const { default: app } = await import("../src/app.js");
const { signToken } = await import("../src/common/utils/jwt.js");
const { awardLoyaltyPoints } = await import("../src/modules/account/customer.service.js");
const { calculateLoyaltyPoints } = await import("../src/modules/account/loyalty.rules.js");

let server;
let base;
before(() => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(() => server.close());
beforeEach(resetData);

// as: { id, role } -> gửi kèm JWT của tài khoản đó
const call = async (method, path, { as, body } = {}) => {
    const res = await fetch(base + path, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(as && { Authorization: `Bearer ${signToken({ accountId: as.id, role: as.role })}` })
        },
        ...(body && { body: JSON.stringify(body) })
    });
    return { status: res.status, json: await res.json() };
};
const ADMIN = { id: 1, role: "ADMIN" };
const CUSTOMER = { id: 2, role: "CUSTOMER" };
const SELLER = { id: 5, role: "SELLER" };
const accountOf = (id) => data.accounts.find((a) => a.id === id);

// ---------- Phân quyền ----------
test("API admin: không token -> 401, token khách/người bán -> 403", async () => {
    for (const [method, path] of [
        ["GET", "/admin/sellers/pending"],
        ["PATCH", "/admin/sellers/3/approve"],
        ["PATCH", "/admin/sellers/3/reject"],
        ["GET", "/admin/accounts"],
        ["PATCH", "/admin/accounts/2/lock"],
        ["PATCH", "/admin/accounts/2/unlock"]
    ]) {
        assert.equal((await call(method, path)).status, 401, `${method} ${path} không token`);
        assert.equal((await call(method, path, { as: CUSTOMER })).status, 403, `${method} ${path} khách`);
        assert.equal((await call(method, path, { as: SELLER })).status, 403, `${method} ${path} người bán`);
    }
});

test("API cửa hàng của tôi: không token -> 401, khách hàng -> 403", async () => {
    for (const [method, path] of [["GET", "/seller/shop"], ["PUT", "/seller/shop"], ["PATCH", "/seller/shop/status"]]) {
        assert.equal((await call(method, path)).status, 401);
        assert.equal((await call(method, path, { as: CUSTOMER })).status, 403);
    }
});

// ---------- Duyệt người bán ----------
test("danh sách chờ duyệt: chỉ người bán có cửa hàng PENDING_APPROVAL", async () => {
    const res = await call("GET", "/admin/sellers/pending", { as: ADMIN });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 1);
    const [item] = res.json.data.items;
    assert.equal(item.sellerId, 3);
    assert.equal(item.shop.status, "PENDING_APPROVAL");
    assert.equal(item.password, undefined);
});

test("duyệt: cửa hàng -> OPEN, tài khoản -> ACTIVE; duyệt lần 2 -> 409", async () => {
    const res = await call("PATCH", "/admin/sellers/3/approve", { as: ADMIN });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.shop.status, "OPEN");
    assert.equal(res.json.data.accountStatus, "ACTIVE");
    assert.equal(accountOf(7).status, "ACTIVE");

    const again = await call("PATCH", "/admin/sellers/3/approve", { as: ADMIN });
    assert.equal(again.status, 409);
    assert.equal(again.json.errorCode, "SHOP_NOT_PENDING");
});

test("duyệt: người bán không tồn tại -> 404; chưa đăng ký cửa hàng -> 409; id sai -> 400", async () => {
    assert.equal((await call("PATCH", "/admin/sellers/999/approve", { as: ADMIN })).status, 404);
    const noShop = await call("PATCH", "/admin/sellers/4/approve", { as: ADMIN });
    assert.equal(noShop.status, 409);
    assert.equal(noShop.json.errorCode, "SHOP_NOT_SUBMITTED");
    assert.equal((await call("PATCH", "/admin/sellers/abc/approve", { as: ADMIN })).status, 400);
});

test("từ chối: bắt buộc có lý do; lưu lý do, cửa hàng REJECTED, tài khoản vẫn chờ", async () => {
    const missing = await call("PATCH", "/admin/sellers/3/reject", { as: ADMIN, body: {} });
    assert.equal(missing.status, 400);
    assert.equal((await call("PATCH", "/admin/sellers/3/reject", { as: ADMIN, body: { reason: "   " } })).status, 400);
    assert.equal(data.shops.find((s) => s.id === 3).status, "PENDING_APPROVAL"); // chưa đổi gì

    const res = await call("PATCH", "/admin/sellers/3/reject", { as: ADMIN, body: { reason: "Địa chỉ không rõ" } });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.shop.status, "REJECTED");
    assert.equal(res.json.data.shop.rejectReason, "Địa chỉ không rõ");
    assert.equal(accountOf(7).status, "PENDING_APPROVAL");

    // Đã từ chối rồi thì không duyệt / từ chối lại được
    assert.equal((await call("PATCH", "/admin/sellers/3/approve", { as: ADMIN })).status, 409);
});

test("không duyệt người bán đang bị khóa", async () => {
    accountOf(7).status = "LOCKED";
    const res = await call("PATCH", "/admin/sellers/3/approve", { as: ADMIN });
    assert.equal(res.status, 409);
    assert.equal(res.json.errorCode, "ACCOUNT_LOCKED");
});

// ---------- Quản lý tài khoản ----------
test("danh sách tài khoản: có phân trang, lọc theo vai trò, không lộ mật khẩu", async () => {
    const res = await call("GET", "/admin/accounts?role=SELLER&limit=2", { as: ADMIN });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.items.length, 2);
    assert.equal(res.json.data.pagination.total, 3);
    assert.ok(res.json.data.items.every((a) => a.role === "SELLER" && a.password === undefined));
    assert.equal((await call("GET", "/admin/accounts?role=HACKER", { as: ADMIN })).status, 400);
});

test("khóa: tài khoản bị khóa không đăng nhập được và token cũ bị vô hiệu", async () => {
    const res = await call("PATCH", "/admin/accounts/2/lock", { as: ADMIN });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.status, "LOCKED");

    // Token cấp trước khi khóa không còn dùng được
    const withOldToken = await call("GET", "/customers/me", { as: CUSTOMER });
    assert.equal(withOldToken.status, 401);
    assert.equal(withOldToken.json.errorCode, "ACCOUNT_LOCKED");

    // Mở khóa thì dùng lại được token đó
    assert.equal((await call("PATCH", "/admin/accounts/2/unlock", { as: ADMIN })).status, 200);
    assert.equal(accountOf(2).status, "ACTIVE");
});

test("khóa: admin không tự khóa mình; khóa/mở khóa sai trạng thái -> 409; không tồn tại -> 404", async () => {
    const self = await call("PATCH", "/admin/accounts/1/lock", { as: ADMIN });
    assert.equal(self.status, 400);
    assert.equal(self.json.errorCode, "CANNOT_LOCK_SELF");
    assert.equal(accountOf(1).status, "ACTIVE");

    assert.equal((await call("PATCH", "/admin/accounts/2/unlock", { as: ADMIN })).json.errorCode, "ACCOUNT_NOT_LOCKED");
    assert.equal((await call("PATCH", "/admin/accounts/7/lock", { as: ADMIN })).json.errorCode, "ACCOUNT_NOT_ACTIVE");

    await call("PATCH", "/admin/accounts/2/lock", { as: ADMIN });
    assert.equal((await call("PATCH", "/admin/accounts/2/lock", { as: ADMIN })).json.errorCode, "ACCOUNT_ALREADY_LOCKED");
    assert.equal((await call("PATCH", "/admin/accounts/999/lock", { as: ADMIN })).status, 404);
});

// ---------- Quản lý thông tin cửa hàng ----------
const validShop = { name: "Cơm Tấm Cô Ba 2", address: "25 Tạ Quang Bửu", phone: "0243000009", description: "Mới", openingHours: "07:00 - 22:00" };

test("người bán sửa được cửa hàng của mình (shop đã duyệt)", async () => {
    const res = await call("PUT", "/seller/shop", { as: SELLER, body: validShop });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.name, "Cơm Tấm Cô Ba 2");
    assert.equal(data.shops.find((s) => s.id === 1).openingHours, "07:00 - 22:00");
    assert.equal((await call("GET", "/seller/shop", { as: SELLER })).json.data.id, 1);
});

test("sửa cửa hàng: dữ liệu sai -> 400", async () => {
    assert.equal((await call("PUT", "/seller/shop", { as: SELLER, body: { ...validShop, phone: "abc" } })).status, 400);
    assert.equal((await call("PUT", "/seller/shop", { as: SELLER, body: { ...validShop, name: "" } })).status, 400);
});

test("cửa hàng chưa duyệt: xem được nhưng không sửa / mở cửa được (403); chưa có shop -> 404", async () => {
    const pendingSeller = { id: 7, role: "SELLER" };
    assert.equal((await call("GET", "/seller/shop", { as: pendingSeller })).json.data.status, "PENDING_APPROVAL");
    const put = await call("PUT", "/seller/shop", { as: pendingSeller, body: validShop });
    assert.equal(put.status, 403);
    assert.equal(put.json.errorCode, "SHOP_NOT_APPROVED");
    assert.equal((await call("PATCH", "/seller/shop/status", { as: pendingSeller, body: { status: "OPEN" } })).status, 403);
    assert.equal((await call("GET", "/seller/shop", { as: { id: 8, role: "SELLER" } })).status, 404);
});

test("mở / đóng cửa: chỉ nhận OPEN hoặc CLOSED", async () => {
    const closed = await call("PATCH", "/seller/shop/status", { as: SELLER, body: { status: "CLOSED" } });
    assert.equal(closed.status, 200);
    assert.equal(data.shops.find((s) => s.id === 1).status, "CLOSED");

    const reopened = await call("PATCH", "/seller/shop/status", { as: SELLER, body: { status: "OPEN" } });
    assert.equal(reopened.json.data.status, "OPEN");

    // Người bán không được tự "duyệt" mình
    for (const status of ["PENDING_APPROVAL", "REJECTED", "XYZ"]) {
        assert.equal((await call("PATCH", "/seller/shop/status", { as: SELLER, body: { status } })).status, 400);
    }
});

// ---------- Tích điểm ----------
test("calculateLoyaltyPoints: 1 điểm / 10.000đ, làm tròn xuống, đầu vào xấu -> 0", () => {
    assert.equal(calculateLoyaltyPoints(75000), 7);
    assert.equal(calculateLoyaltyPoints(9999), 0);
    assert.equal(calculateLoyaltyPoints("105000"), 10);
    for (const bad of [0, -5000, NaN, undefined, "abc"]) assert.equal(calculateLoyaltyPoints(bad), 0);
});

test("awardLoyaltyPoints: cộng đúng điểm vào khách, đơn nhỏ không cộng", async () => {
    const { default: prisma } = await import("../src/config/prisma.js");
    assert.equal(await awardLoyaltyPoints(1, 75000, prisma), 7);
    assert.equal(data.customers[0].loyaltyPoints, 17); // 10 điểm sẵn có + 7
    assert.equal(await awardLoyaltyPoints(1, 5000, prisma), 0);
    assert.equal(data.customers[0].loyaltyPoints, 17);
});
