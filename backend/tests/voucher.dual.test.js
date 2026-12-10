import assert from "node:assert/strict";
import { after, before, beforeEach, mock, test } from "node:test";

process.env.DATABASE_URL ??= "mysql://u:p@localhost:3306/x";
process.env.JWT_SECRET = "test-dual-voucher-secret";
process.env.VNP_TMN_CODE = "TESTCODE";
process.env.VNP_HASH_SECRET = "SECRETKEY";

const ADMIN_ACCOUNT_ID = 1;
const SELLER1_ACCOUNT_ID = 10;
const SELLER1_ID = 101;
const SHOP1_ID = 201;
const SELLER2_ACCOUNT_ID = 20;
const SELLER2_ID = 102;
const SHOP2_ID = 202;

const CUST_ACCOUNTS = [31, 32, 33, 34, 35];
const CUSTOMERS = [301, 302, 303, 304, 305];

let mem;

const resetMem = () => {
    const now = Date.now();
    const days = (d) => new Date(now + d * 86400000);
    mem = {
        nextId: {
            promotion: 10,
            voucher: 10,
            userVoucher: 1,
            voucherUsage: 1,
            orderCostAllocation: 1,
            order: 1000,
            orderItem: 1,
            payment: 5000,
            refund: 8000,
            cartItem: 100
        },
        accounts: [
            { id: ADMIN_ACCOUNT_ID, email: "admin@foodorder.vn", role: "ADMIN", status: "ACTIVE" },
            { id: SELLER1_ACCOUNT_ID, email: "seller1@foodorder.vn", role: "SELLER", status: "ACTIVE" },
            { id: SELLER2_ACCOUNT_ID, email: "seller2@foodorder.vn", role: "SELLER", status: "ACTIVE" },
            ...CUST_ACCOUNTS.map((accId, idx) => ({
                id: accId,
                email: `cust${idx + 1}@foodorder.vn`,
                role: "CUSTOMER",
                status: "ACTIVE"
            }))
        ],
        sellers: [
            { id: SELLER1_ID, accountId: SELLER1_ACCOUNT_ID, storeName: "Cơm Tấm Cô Ba" },
            { id: SELLER2_ID, accountId: SELLER2_ACCOUNT_ID, storeName: "Phở Bò Hà Nội" }
        ],
        shops: [
            {
                id: SHOP1_ID,
                sellerId: SELLER1_ID,
                name: "Cơm Tấm Cô Ba",
                address: "123 Lê Lợi, Q1",
                phone: "0901111111",
                status: "OPEN"
            },
            {
                id: SHOP2_ID,
                sellerId: SELLER2_ID,
                name: "Phở Bò Hà Nội",
                address: "45 Nguyễn Huệ, Q1",
                phone: "0902222222",
                status: "OPEN"
            }
        ],
        categories: [
            { id: 1, name: "Cơm tấm", shopId: SHOP1_ID },
            { id: 2, name: "Phở & Bún", shopId: SHOP2_ID }
        ],
        dishes: [
            {
                id: 501,
                shopId: SHOP1_ID,
                categoryId: 1,
                name: "Cơm tấm sườn bì chả",
                price: 100000,
                status: "AVAILABLE"
            },
            {
                id: 502,
                shopId: SHOP1_ID,
                categoryId: 1,
                name: "Trà đào cam sả",
                price: 30000,
                status: "AVAILABLE"
            },
            {
                id: 601,
                shopId: SHOP2_ID,
                categoryId: 2,
                name: "Phở bò tái nạm",
                price: 100000,
                status: "AVAILABLE"
            }
        ],
        customers: CUSTOMERS.map((cid, idx) => ({
            id: cid,
            accountId: CUST_ACCOUNTS[idx],
            fullName: `Khách ${idx + 1}`,
            phone: `098000000${idx + 1}`,
            address: "100 Hai Bà Trưng, Q1",
            loyaltyPoints: 0,
            orders: []
        })),
        carts: CUSTOMERS.map((cid, idx) => ({
            id: idx + 1,
            customerId: cid,
            subtotal: 0
        })),
        cartItems: [],
        promotions: [
            {
                id: 1,
                code: "FOODORDER30",
                name: "Voucher sàn giảm 30K",
                description: "Sàn FoodOrder VN tài trợ 30.000đ",
                bannerImage: null,
                promotionType: "FIXED_AMOUNT",
                discountMode: "FIXED",
                discountValue: 30000,
                maxDiscount: 30000,
                minOrderValue: 150000,
                startDate: days(-5),
                endDate: days(15),
                usageLimit: 1000,
                usedCount: 0,
                perUserLimit: 5,
                status: "ACTIVE",
                fundingSource: "PLATFORM",
                creatorRole: "ADMIN",
                createdBy: ADMIN_ACCOUNT_ID,
                applicableScope: "ALL_PLATFORM",
                applicableShopIds: null,
                applicableCategoryIds: null,
                applicableDishIds: null,
                shopId: null,
                dishId: null,
                terms: "Áp dụng toàn sàn",
                createdAt: days(-5),
                updatedAt: days(-5)
            },
            {
                id: 2,
                code: "COMTAM20",
                name: "Voucher Cơm Tấm Cô Ba giảm 20K",
                description: "Cửa hàng tự tài trợ",
                bannerImage: null,
                promotionType: "FIXED_AMOUNT",
                discountMode: "FIXED",
                discountValue: 20000,
                maxDiscount: 20000,
                minOrderValue: 100000,
                startDate: days(-5),
                endDate: days(15),
                usageLimit: 200,
                usedCount: 0,
                perUserLimit: 5,
                status: "ACTIVE",
                fundingSource: "STORE",
                creatorRole: "SELLER",
                createdBy: SELLER1_ACCOUNT_ID,
                applicableScope: "SHOP_ALL",
                applicableShopIds: null,
                applicableCategoryIds: null,
                applicableDishIds: null,
                shopId: SHOP1_ID,
                dishId: null,
                terms: "Riêng Cơm Tấm Cô Ba",
                createdAt: days(-5),
                updatedAt: days(-5)
            }
        ],
        vouchers: [
            {
                id: 1,
                promotionId: 1,
                code: "FOODORDER30",
                usageLimit: 1000,
                usedCount: 0,
                perUserLimit: 5,
                status: "ACTIVE",
                createdAt: days(-5),
                updatedAt: days(-5)
            },
            {
                id: 2,
                promotionId: 2,
                code: "COMTAM20",
                usageLimit: 200,
                usedCount: 0,
                perUserLimit: 5,
                status: "ACTIVE",
                createdAt: days(-5),
                updatedAt: days(-5)
            }
        ],
        userVouchers: [],
        voucherUsages: [],
        orderCostAllocations: [],
        orders: [],
        orderItems: [],
        payments: [],
        refunds: []
    };
};
resetMem();

const matchField = (val, cond) => {
    if (cond === undefined) return true;
    if (cond === null || typeof cond !== "object" || cond instanceof Date) {
        if (val instanceof Date && cond instanceof Date) return val.getTime() === cond.getTime();
        return val === cond;
    }
    if ("in" in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
    }
    if ("notIn" in cond && Array.isArray(cond.notIn)) {
        if (cond.notIn.includes(val)) return false;
    }
    if ("equals" in cond) {
        if (val !== cond.equals) return false;
    }
    if ("not" in cond) {
        if (val === cond.not) return false;
    }
    if ("gte" in cond) {
        if (val == null || new Date(val).getTime() < new Date(cond.gte).getTime()) return false;
    }
    if ("gt" in cond) {
        if (val == null || new Date(val).getTime() <= new Date(cond.gt).getTime()) return false;
    }
    if ("lte" in cond) {
        if (val == null || new Date(val).getTime() > new Date(cond.lte).getTime()) return false;
    }
    if ("lt" in cond) {
        if (val == null || new Date(val).getTime() >= new Date(cond.lt).getTime()) return false;
    }
    if ("contains" in cond) {
        if (!String(val ?? "").toLowerCase().includes(String(cond.contains).toLowerCase())) return false;
    }
    return true;
};

const matchWhere = (row, where) => {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
        if (cond === undefined) continue;
        if (k === "AND") {
            const arr = Array.isArray(cond) ? cond : [cond];
            if (!arr.every((sub) => matchWhere(row, sub))) return false;
            continue;
        }
        if (k === "OR") {
            const arr = Array.isArray(cond) ? cond : [cond];
            if (!arr.some((sub) => matchWhere(row, sub))) return false;
            continue;
        }
        if (k === "NOT") {
            if (matchWhere(row, cond)) return false;
            continue;
        }
        if (k === "order" && typeof cond === "object" && row.orderId != null) {
            const ord = mem.orders.find((o) => o.id === row.orderId);
            if (!ord || !matchWhere(ord, cond)) return false;
            continue;
        }
        if (k === "shop" && typeof cond === "object" && row.shopId != null) {
            const sh = mem.shops.find((s) => s.id === row.shopId);
            if (!sh || !matchWhere(sh, cond)) return false;
            continue;
        }
        if (k === "promotion" && typeof cond === "object" && cond !== null && row.promotionId != null) {
            const pr = mem.promotions.find((p) => p.id === row.promotionId);
            if (!pr || !matchWhere(pr, cond)) return false;
            continue;
        }
        if (k === "voucher" && typeof cond === "object" && cond !== null && row.voucherId != null) {
            const vc = mem.vouchers.find((v) => v.id === row.voucherId);
            if (!vc || !matchWhere(vc, cond)) return false;
            continue;
        }
        if (!matchField(row[k], cond)) return false;
    }
    return true;
};

const applyPatch = (row, data) => {
    const out = { ...row };
    for (const [k, v] of Object.entries(data)) {
        if (v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v)) {
            if ("increment" in v) out[k] = Number(out[k] ?? 0) + Number(v.increment);
            else if ("decrement" in v) out[k] = Number(out[k] ?? 0) - Number(v.decrement);
            else if ("set" in v) out[k] = v.set;
            else out[k] = v;
        } else if (v !== undefined) {
            out[k] = v;
        }
    }
    return out;
};

const enrichPromotion = (p, include) => {
    if (!p) return null;
    const copy = { ...p };
    if (include?.shop) copy.shop = p.shopId ? mem.shops.find((s) => s.id === p.shopId) ?? null : null;
    if (include?.dish) copy.dish = p.dishId ? mem.dishes.find((d) => d.id === p.dishId) ?? null : null;
    copy.vouchers = mem.vouchers.filter((v) => v.promotionId === p.id);
    if (include?._count) {
        copy._count = {
            voucherUsages: mem.voucherUsages.filter((u) => u.promotionId === p.id).length,
            userVouchers: mem.userVouchers.filter((uv) => uv.promotionId === p.id).length
        };
    }
    return copy;
};

const enrichVoucher = (v, include) => {
    if (!v) return null;
    const copy = { ...v };
    if (include?.promotion) {
        const p = mem.promotions.find((x) => x.id === v.promotionId) ?? null;
        copy.promotion = enrichPromotion(p, include.promotion.include || { shop: true, dish: true });
    }
    return copy;
};

const enrichOrder = (o) => {
    if (!o) return null;
    const shop = mem.shops.find((s) => s.id === o.shopId) || null;
    const customer = mem.customers.find((c) => c.id === o.customerId) || null;
    const items = mem.orderItems
        .filter((it) => it.orderId === o.id)
        .map((it) => ({
            ...it,
            dish: mem.dishes.find((d) => d.id === it.dishId) || { id: it.dishId, name: "Món ăn", image: null }
        }));
    const payments = mem.payments
        .filter((p) => p.orderId === o.id)
        .sort((a, b) => b.id - a.id)
        .map((p) => ({
            ...p,
            refund: mem.refunds.find((r) => r.paymentId === p.id) || null
        }));
    const voucherUsages = mem.voucherUsages
        .filter((u) => u.orderId === o.id)
        .map((u) => ({
            ...u,
            voucher: mem.vouchers.find((v) => v.id === u.voucherId) || null,
            promotion: mem.promotions.find((p) => p.id === u.promotionId) || null
        }));
    const costAllocations = mem.orderCostAllocations.filter((a) => a.orderId === o.id);
    return {
        ...o,
        shop,
        customer,
        items,
        payments,
        voucherUsages,
        costAllocations
    };
};

class MockPrismaClient {
    account = {
        findUnique: async ({ where }) => mem.accounts.find((a) => matchWhere(a, where)) ?? null,
        findFirst: async ({ where }) => mem.accounts.find((a) => matchWhere(a, where)) ?? null
    };
    seller = {
        findUnique: async ({ where }) => mem.sellers.find((s) => matchWhere(s, where)) ?? null,
        findFirst: async ({ where }) => mem.sellers.find((s) => matchWhere(s, where)) ?? null
    };
    shop = {
        findUnique: async ({ where }) => mem.shops.find((s) => matchWhere(s, where)) ?? null,
        findFirst: async ({ where }) => mem.shops.find((s) => matchWhere(s, where)) ?? null,
        findMany: async ({ where } = {}) => mem.shops.filter((s) => matchWhere(s, where))
    };
    category = {
        findMany: async ({ where } = {}) => mem.categories.filter((c) => matchWhere(c, where))
    };
    dish = {
        findMany: async ({ where } = {}) => mem.dishes.filter((d) => matchWhere(d, where)),
        findUnique: async ({ where }) => mem.dishes.find((d) => matchWhere(d, where)) ?? null
    };
    customer = {
        findUnique: async ({ where, include } = {}) => {
            const c = mem.customers.find((x) => matchWhere(x, where)) ?? null;
            if (!c) return null;
            if (include?.orders) {
                return { ...c, orders: mem.orders.filter((o) => o.customerId === c.id) };
            }
            return { ...c };
        },
        update: async ({ where, data }) => {
            const idx = mem.customers.findIndex((c) => matchWhere(c, where));
            if (idx < 0) return null;
            mem.customers[idx] = applyPatch(mem.customers[idx], data);
            return mem.customers[idx];
        }
    };
    cart = {
        findUnique: async ({ where, include } = {}) => {
            const c = mem.carts.find((x) => matchWhere(x, where)) ?? null;
            if (!c) return null;
            if (include?.items) {
                const items = mem.cartItems
                    .filter((it) => it.cartId === c.id)
                    .map((it) => {
                        const dish = mem.dishes.find((d) => d.id === it.dishId);
                        const shop = dish ? mem.shops.find((s) => s.id === dish.shopId) : null;
                        const category = dish
                            ? mem.categories.find((cat) => cat.id === dish.categoryId) || null
                            : null;
                        return { ...it, dish: dish ? { ...dish, shop, category } : null };
                    });
                return { ...c, items };
            }
            return { ...c };
        },
        update: async ({ where, data }) => {
            const idx = mem.carts.findIndex((c) => matchWhere(c, where));
            if (idx >= 0) mem.carts[idx] = applyPatch(mem.carts[idx], data);
            return mem.carts[idx] ?? null;
        }
    };
    cartItem = {
        deleteMany: async ({ where } = {}) => {
            const beforeLen = mem.cartItems.length;
            mem.cartItems = mem.cartItems.filter((it) => !matchWhere(it, where));
            return { count: beforeLen - mem.cartItems.length };
        }
    };
    promotion = {
        findMany: async ({ where, include, orderBy } = {}) => {
            let list = mem.promotions.filter((p) => matchWhere(p, where));
            if (orderBy) {
                const ob = Array.isArray(orderBy) ? orderBy[0] : orderBy;
                const [field, dir] = Object.entries(ob)[0] || ["id", "desc"];
                list = [...list].sort((a, b) =>
                    dir === "asc" ? (a[field] > b[field] ? 1 : -1) : a[field] < b[field] ? 1 : -1
                );
            }
            return list.map((p) => enrichPromotion(p, include));
        },
        findUnique: async ({ where, include } = {}) => {
            const p = mem.promotions.find((x) => matchWhere(x, where)) ?? null;
            return enrichPromotion(p, include);
        },
        findFirst: async ({ where, include } = {}) => {
            const p = mem.promotions.find((x) => matchWhere(x, where)) ?? null;
            return enrichPromotion(p, include);
        },
        count: async ({ where } = {}) => mem.promotions.filter((p) => matchWhere(p, where)).length,
        create: async ({ data, include }) => {
            const { vouchers: nestedVouchers, ...rest } = data;
            const id = mem.nextId.promotion++;
            const row = {
                id,
                usedCount: 0,
                applicableShopIds: null,
                applicableCategoryIds: null,
                applicableDishIds: null,
                createdAt: new Date(),
                updatedAt: new Date(),
                ...rest
            };
            mem.promotions.push(row);
            if (nestedVouchers?.create) {
                const list = Array.isArray(nestedVouchers.create)
                    ? nestedVouchers.create
                    : [nestedVouchers.create];
                for (const v of list) {
                    mem.vouchers.push({
                        id: mem.nextId.voucher++,
                        promotionId: id,
                        usedCount: 0,
                        perUserLimit: 1,
                        status: "ACTIVE",
                        createdAt: new Date(),
                        updatedAt: new Date(),
                        ...v
                    });
                }
            }
            return enrichPromotion(row, include);
        },
        update: async ({ where, data, include }) => {
            const idx = mem.promotions.findIndex((p) => matchWhere(p, where));
            if (idx < 0) throw new Error("Promotion not found");
            mem.promotions[idx] = applyPatch({ ...mem.promotions[idx], updatedAt: new Date() }, data);
            return enrichPromotion(mem.promotions[idx], include);
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.promotions = mem.promotions.map((p) => {
                if (!matchWhere(p, where)) return p;
                count += 1;
                return applyPatch({ ...p, updatedAt: new Date() }, data);
            });
            return { count };
        },
        delete: async ({ where }) => {
            const idx = mem.promotions.findIndex((p) => matchWhere(p, where));
            if (idx < 0) throw new Error("Promotion not found");
            const [removed] = mem.promotions.splice(idx, 1);
            mem.vouchers = mem.vouchers.filter((v) => v.promotionId !== removed.id);
            return removed;
        }
    };
    voucher = {
        findMany: async ({ where, include, orderBy } = {}) => {
            let list = mem.vouchers.filter((v) => matchWhere(v, where));
            if (orderBy) {
                const ob = Array.isArray(orderBy) ? orderBy[0] : orderBy;
                const [field, dir] = Object.entries(ob)[0] || ["id", "asc"];
                list = [...list].sort((a, b) =>
                    dir === "asc" ? (a[field] > b[field] ? 1 : -1) : a[field] < b[field] ? 1 : -1
                );
            }
            return list.map((v) => enrichVoucher(v, include));
        },
        findUnique: async ({ where, include } = {}) => {
            const v = mem.vouchers.find((x) => matchWhere(x, where)) ?? null;
            return enrichVoucher(v, include);
        },
        findFirst: async ({ where, include } = {}) => {
            const v = mem.vouchers.find((x) => matchWhere(x, where)) ?? null;
            return enrichVoucher(v, include);
        },
        create: async ({ data, include }) => {
            const row = {
                id: mem.nextId.voucher++,
                usedCount: 0,
                perUserLimit: 1,
                status: "ACTIVE",
                createdAt: new Date(),
                updatedAt: new Date(),
                ...data
            };
            mem.vouchers.push(row);
            return enrichVoucher(row, include);
        },
        update: async ({ where, data, include }) => {
            const idx = mem.vouchers.findIndex((v) => matchWhere(v, where));
            if (idx < 0) throw new Error("Voucher not found");
            mem.vouchers[idx] = applyPatch({ ...mem.vouchers[idx], updatedAt: new Date() }, data);
            return enrichVoucher(mem.vouchers[idx], include);
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.vouchers = mem.vouchers.map((v) => {
                if (!matchWhere(v, where)) return v;
                count += 1;
                return applyPatch({ ...v, updatedAt: new Date() }, data);
            });
            return { count };
        },
        delete: async ({ where }) => {
            const idx = mem.vouchers.findIndex((v) => matchWhere(v, where));
            if (idx < 0) throw new Error("Voucher not found");
            const [removed] = mem.vouchers.splice(idx, 1);
            return removed;
        },
        count: async ({ where } = {}) => mem.vouchers.filter((v) => matchWhere(v, where)).length
    };
    userVoucher = {
        findMany: async ({ where } = {}) => mem.userVouchers.filter((uv) => matchWhere(uv, where)),
        findFirst: async ({ where } = {}) => mem.userVouchers.find((uv) => matchWhere(uv, where)) ?? null,
        findUnique: async ({ where } = {}) => {
            if (where?.customerId_voucherId) {
                const { customerId, voucherId } = where.customerId_voucherId;
                return (
                    mem.userVouchers.find(
                        (uv) => uv.customerId === customerId && uv.voucherId === voucherId
                    ) ?? null
                );
            }
            if (where?.customerId_promotionId) {
                const { customerId, promotionId } = where.customerId_promotionId;
                return (
                    mem.userVouchers.find(
                        (uv) => uv.customerId === customerId && uv.promotionId === promotionId
                    ) ?? null
                );
            }
            return mem.userVouchers.find((uv) => matchWhere(uv, where)) ?? null;
        },
        create: async ({ data }) => {
            const row = { id: mem.nextId.userVoucher++, status: "SAVED", savedAt: new Date(), ...data };
            mem.userVouchers.push(row);
            return row;
        },
        upsert: async ({ where, create, update }) => {
            let idx = -1;
            if (where?.customerId_voucherId) {
                const { customerId, voucherId } = where.customerId_voucherId;
                idx = mem.userVouchers.findIndex(
                    (uv) => uv.customerId === customerId && uv.voucherId === voucherId
                );
            } else if (where?.customerId_promotionId) {
                const { customerId, promotionId } = where.customerId_promotionId;
                idx = mem.userVouchers.findIndex(
                    (uv) => uv.customerId === customerId && uv.promotionId === promotionId
                );
            }
            if (idx >= 0) {
                mem.userVouchers[idx] = applyPatch(mem.userVouchers[idx], update);
                return mem.userVouchers[idx];
            }
            const row = { id: mem.nextId.userVoucher++, savedAt: new Date(), ...create };
            mem.userVouchers.push(row);
            return row;
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.userVouchers = mem.userVouchers.map((uv) => {
                if (!matchWhere(uv, where)) return uv;
                count += 1;
                return applyPatch(uv, data);
            });
            return { count };
        }
    };
    voucherUsage = {
        findMany: async ({ where, include, orderBy, skip, take } = {}) => {
            let rows = mem.voucherUsages.filter((u) => matchWhere(u, where));
            if (orderBy) {
                const ob = Array.isArray(orderBy) ? orderBy[0] : orderBy;
                const [field, dir] = Object.entries(ob)[0] || ["id", "desc"];
                rows = [...rows].sort((a, b) =>
                    dir === "asc"
                        ? new Date(a[field] || 0) - new Date(b[field] || 0)
                        : new Date(b[field] || 0) - new Date(a[field] || 0)
                );
            }
            if (typeof skip === "number" && skip > 0) rows = rows.slice(skip);
            if (typeof take === "number") rows = rows.slice(0, take);
            return rows.map((u) => {
                const copy = { ...u };
                if (include?.promotion) {
                    copy.promotion = mem.promotions.find((p) => p.id === u.promotionId) || null;
                }
                if (include?.voucher) {
                    const vc = mem.vouchers.find((v) => v.id === u.voucherId) || null;
                    copy.voucher = vc
                        ? {
                              ...vc,
                              ...(include.voucher.include?.promotion || include.voucher.select?.promotion
                                  ? {
                                        promotion:
                                            mem.promotions.find((p) => p.id === vc.promotionId) || null
                                    }
                                  : {})
                          }
                        : null;
                }
                if (include?.customer) {
                    copy.customer = mem.customers.find((c) => c.id === u.customerId) || null;
                }
                if (include?.order) {
                    const ord = mem.orders.find((o) => o.id === u.orderId) || null;
                    copy.order = ord
                        ? {
                              ...ord,
                              shop: mem.shops.find((s) => s.id === ord.shopId) || null
                          }
                        : null;
                }
                if (include?.shop) {
                    copy.shop = u.shopId ? mem.shops.find((s) => s.id === u.shopId) || null : null;
                }
                return copy;
            });
        },
        findFirst: async ({ where } = {}) => mem.voucherUsages.find((u) => matchWhere(u, where)) ?? null,
        findUnique: async ({ where } = {}) => mem.voucherUsages.find((u) => matchWhere(u, where)) ?? null,
        count: async ({ where } = {}) => mem.voucherUsages.filter((u) => matchWhere(u, where)).length,
        create: async ({ data }) => {
            const row = { id: mem.nextId.voucherUsage++, usedAt: new Date(), status: "APPLIED", ...data };
            mem.voucherUsages.push(row);
            return row;
        },
        update: async ({ where, data }) => {
            const idx = mem.voucherUsages.findIndex((u) => matchWhere(u, where));
            if (idx < 0) return null;
            mem.voucherUsages[idx] = applyPatch(mem.voucherUsages[idx], data);
            return mem.voucherUsages[idx];
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.voucherUsages = mem.voucherUsages.map((u) => {
                if (!matchWhere(u, where)) return u;
                count += 1;
                return applyPatch(u, data);
            });
            return { count };
        },
        aggregate: async ({ where, _sum } = {}) => {
            const rows = mem.voucherUsages.filter((u) => matchWhere(u, where));
            const sum = {};
            if (_sum?.discountAmount) {
                sum.discountAmount = rows.reduce((s, r) => s + Number(r.discountAmount || 0), 0);
            }
            return { _sum: sum, _count: { _all: rows.length } };
        },
        groupBy: async ({ by, where, _sum, _count } = {}) => {
            const rows = mem.voucherUsages.filter((u) => matchWhere(u, where));
            const map = new Map();
            for (const r of rows) {
                const key = by.map((b) => r[b]).join("|");
                if (!map.has(key)) {
                    const base = {};
                    by.forEach((b) => (base[b] = r[b]));
                    map.set(key, { base, count: 0, discountAmount: 0 });
                }
                const cur = map.get(key);
                cur.count += 1;
                cur.discountAmount += Number(r.discountAmount || 0);
            }
            return [...map.values()].map((v) => ({
                ...v.base,
                ...(_sum ? { _sum: { discountAmount: v.discountAmount } } : {}),
                ...(_count ? { _count: { _all: v.count } } : {})
            }));
        }
    };
    orderCostAllocation = {
        findMany: async ({ where, include } = {}) =>
            mem.orderCostAllocations
                .filter((a) => matchWhere(a, where))
                .map((a) => ({
                    ...a,
                    ...(include?.shop ? { shop: mem.shops.find((s) => s.id === a.shopId) || null } : {}),
                    ...(include?.order ? { order: mem.orders.find((o) => o.id === a.orderId) || null } : {})
                })),
        create: async ({ data }) => {
            const row = {
                id: mem.nextId.orderCostAllocation++,
                status: "ACTIVE",
                createdAt: new Date(),
                updatedAt: new Date(),
                ...data
            };
            mem.orderCostAllocations.push(row);
            return row;
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.orderCostAllocations = mem.orderCostAllocations.map((a) => {
                if (!matchWhere(a, where)) return a;
                count += 1;
                return applyPatch({ ...a, updatedAt: new Date() }, data);
            });
            return { count };
        },
        aggregate: async ({ where, _sum } = {}) => {
            const rows = mem.orderCostAllocations.filter((a) => matchWhere(a, where));
            const sum = {};
            for (const f of Object.keys(_sum || {})) {
                sum[f] = rows.reduce((s, r) => s + Number(r[f] || 0), 0);
            }
            return { _sum: sum, _count: { _all: rows.length } };
        }
    };
    order = {
        findMany: async ({ where, orderBy } = {}) => {
            let rows = mem.orders.filter((o) => matchWhere(o, where));
            if (orderBy?.createdAt) {
                rows = [...rows].sort((a, b) =>
                    orderBy.createdAt === "asc" ? a.createdAt - b.createdAt : b.createdAt - a.createdAt
                );
            }
            return rows.map(enrichOrder);
        },
        findUnique: async ({ where } = {}) => {
            const o = mem.orders.find((x) => matchWhere(x, where)) ?? null;
            return enrichOrder(o);
        },
        findFirst: async ({ where } = {}) => {
            const o = mem.orders.find((x) => matchWhere(x, where)) ?? null;
            return enrichOrder(o);
        },
        count: async ({ where } = {}) => mem.orders.filter((o) => matchWhere(o, where)).length,
        create: async ({ data }) => {
            const { items, ...rest } = data;
            const id = mem.nextId.order++;
            const row = {
                id,
                createdAt: new Date(),
                updatedAt: new Date(),
                ...rest
            };
            mem.orders.push(row);
            const itemRows = items?.create || [];
            for (const it of itemRows) {
                mem.orderItems.push({ id: mem.nextId.orderItem++, orderId: id, ...it });
            }
            return enrichOrder(row);
        },
        update: async ({ where, data }) => {
            const idx = mem.orders.findIndex((o) => matchWhere(o, where));
            if (idx < 0) return null;
            mem.orders[idx] = applyPatch({ ...mem.orders[idx], updatedAt: new Date() }, data);
            return enrichOrder(mem.orders[idx]);
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.orders = mem.orders.map((o) => {
                if (!matchWhere(o, where)) return o;
                count += 1;
                return applyPatch({ ...o, updatedAt: new Date() }, data);
            });
            return { count };
        }
    };
    payment = {
        findMany: async ({ where } = {}) => mem.payments.filter((p) => matchWhere(p, where)),
        findFirst: async ({ where } = {}) => mem.payments.find((p) => matchWhere(p, where)) ?? null,
        create: async ({ data }) => {
            const row = { id: mem.nextId.payment++, createdAt: new Date(), ...data };
            mem.payments.push(row);
            return row;
        },
        update: async ({ where, data }) => {
            const idx = mem.payments.findIndex((p) => matchWhere(p, where));
            if (idx < 0) return null;
            mem.payments[idx] = applyPatch(mem.payments[idx], data);
            return mem.payments[idx];
        },
        updateMany: async ({ where, data }) => {
            let count = 0;
            mem.payments = mem.payments.map((p) => {
                if (!matchWhere(p, where)) return p;
                count += 1;
                return applyPatch(p, data);
            });
            return { count };
        }
    };
    refund = {
        findFirst: async ({ where } = {}) => mem.refunds.find((r) => matchWhere(r, where)) ?? null,
        create: async ({ data }) => {
            const row = { id: mem.nextId.refund++, createdAt: new Date(), ...data };
            mem.refunds.push(row);
            return row;
        },
        update: async ({ where, data }) => {
            const idx = mem.refunds.findIndex((r) => matchWhere(r, where));
            if (idx < 0) return null;
            mem.refunds[idx] = applyPatch(mem.refunds[idx], data);
            return mem.refunds[idx];
        }
    };
    $transaction = async (arg) => {
        if (typeof arg === "function") return await arg(this);
        if (Array.isArray(arg)) return await Promise.all(arg);
        return null;
    };
    $queryRawUnsafe = async (sql, ...params) => {
        const isRev = (o) =>
            o.status === "COMPLETED" &&
            mem.payments.some((p) => p.orderId === o.id && p.status === "PAID");
        const calcNet = (o) => {
            const sub = Number(o.foodSubtotal || 0);
            const disc = Number(o.storeDiscountAmount || 0);
            const commissionable = Math.max(0, sub - disc);
            const commission = Math.round((commissionable * 3) / 100);
            return {
                sub,
                disc,
                commissionable,
                commission,
                net: Math.max(0, commissionable - commission - Number(o.serviceFee || 0))
            };
        };

        if (sql.includes("AS successfulOrders")) {
            const shopId = Number(params.find((p) => Number(p) === SHOP1_ID || Number(p) === SHOP2_ID) || SHOP1_ID);
            const scoped = mem.orders.filter((o) => o.shopId === shopId);
            const revOrders = scoped.filter(isRev);
            const revenue = revOrders.reduce((s, o) => s + calcNet(o).net, 0);
            return [
                {
                    period: new Date().toISOString().slice(0, 10),
                    totalOrders: BigInt(scoped.length),
                    successfulOrders: BigInt(revOrders.length),
                    cancelledOrders: BigInt(
                        scoped.filter((o) => o.status === "CANCELLED" || o.status === "REJECTED").length
                    ),
                    revenue
                }
            ];
        }
        if (sql.includes("AS grossFoodRevenue")) {
            const shopId = Number(params.find((p) => Number(p) === SHOP1_ID || Number(p) === SHOP2_ID) || SHOP1_ID);
            const revOrders = mem.orders.filter((o) => o.shopId === shopId && isRev(o));
            const fins = revOrders.map(calcNet);
            return [
                {
                    grossFoodRevenue: fins.reduce((s, f) => s + f.sub, 0),
                    storeDiscountCost: fins.reduce((s, f) => s + f.disc, 0),
                    commissionableRevenue: fins.reduce((s, f) => s + f.commissionable, 0),
                    platformCommission: fins.reduce((s, f) => s + f.commission, 0),
                    storeNetRevenue: fins.reduce((s, f) => s + f.net, 0)
                }
            ];
        }
        if (sql.includes("AS orders") && sql.includes("AS period")) {
            const shopId = Number(params.find((p) => Number(p) === SHOP1_ID || Number(p) === SHOP2_ID) || SHOP1_ID);
            const revOrders = mem.orders.filter((o) => o.shopId === shopId && isRev(o));
            const revenue = revOrders.reduce((s, o) => s + calcNet(o).net, 0);
            return revOrders.length
                ? [
                      {
                          period: new Date().toISOString().slice(0, 10),
                          revenue,
                          orders: BigInt(revOrders.length)
                      }
                  ]
                : [];
        }
        if (sql.includes("AS totalAllOrders")) {
            const shopId = Number(params[2]);
            const scoped = mem.orders.filter((o) => o.shopId === shopId);
            return [
                {
                    totalAllOrders: BigInt(scoped.length),
                    cancelledOrders: BigInt(
                        scoped.filter((o) => o.status === "CANCELLED" || o.status === "REJECTED").length
                    )
                }
            ];
        }
        return [];
    };
    $queryRaw = async () => [{ c: BigInt(1) }];
    $executeRawUnsafe = async () => 1;
    $executeRaw = async () => 1;
    $connect = async () => {};
}

mock.module("@prisma/client", {
    namedExports: {
        PrismaClient: MockPrismaClient
    }
});

const { default: app } = await import("../src/app.js");
const { signToken } = await import("../src/common/utils/jwt.js");
const { allocateVouchersAcrossStores } = await import("../src/modules/promotion/promotion.rules.js");
const { rejectOrder } = await import("../src/modules/order/refund.service.js");

let server;
let baseV1;

before(async () => {
    server = app.listen(0);
    baseV1 = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => server.close());
beforeEach(() => resetMem());

const token = (accountId, role) => signToken({ accountId, role });
const api = async (path, { method = "GET", auth, body } = {}) => {
    const res = await fetch(`${baseV1}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(auth ? { Authorization: `Bearer ${auth}` } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const text = await res.text();
    let json = null;
    try {
        json = JSON.parse(text);
    } catch {
        json = { raw: text };
    }
    return { status: res.status, json };
};

const addCart = (customerIdx, dishId, quantity) => {
    const cid = CUSTOMERS[customerIdx];
    const cart = mem.carts.find((c) => c.customerId === cid);
    mem.cartItems = mem.cartItems.filter((it) => it.cartId !== cart.id);
    mem.cartItems.push({ id: mem.nextId.cartItem++, cartId: cart.id, dishId, quantity });
};

test("Case 1 & 2: Admin tạo voucher sàn (PLATFORM) và Seller tạo voucher cửa hàng (STORE)", async () => {
    const adminTok = token(ADMIN_ACCOUNT_ID, "ADMIN");
    const seller1Tok = token(SELLER1_ACCOUNT_ID, "SELLER");
    const now = new Date();
    const later = new Date(Date.now() + 7 * 86400000);

    // 1. Admin creates PLATFORM voucher scoped to SELECTED_SHOPS
    const rAdmin = await api("/admin/promotions", {
        method: "POST",
        auth: adminTok,
        body: {
            code: "PLAT2026",
            name: "Siêu hội FoodOrder",
            description: "Sàn tài trợ toàn bộ 50K",
            discountMode: "FIXED",
            discountValue: 50000,
            maxDiscount: 50000,
            minOrderValue: 200000,
            usageLimit: 1000,
            perUserLimit: 2,
            startDate: now.toISOString(),
            endDate: later.toISOString(),
            applicableScope: "SELECTED_SHOPS",
            applicableShopIds: [SHOP1_ID],
            status: "ACTIVE"
        }
    });
    assert.equal(rAdmin.status, 201, JSON.stringify(rAdmin.json));
    assert.equal(rAdmin.json.data.fundingSource, "PLATFORM");
    assert.equal(rAdmin.json.data.creatorRole, "ADMIN");
    assert.equal(rAdmin.json.data.createdBy, ADMIN_ACCOUNT_ID);
    assert.equal(rAdmin.json.data.applicableScope, "SELECTED_SHOPS");
    assert.deepEqual(rAdmin.json.data.applicableShopIds, [SHOP1_ID]);

    // Admin transitions status: ACTIVE -> PAUSED
    const st1 = await api(`/admin/promotions/${rAdmin.json.data.id}/status`, {
        method: "PATCH",
        auth: adminTok,
        body: { status: "PAUSED" }
    });
    assert.equal(st1.status, 200, JSON.stringify(st1.json));
    assert.equal(st1.json.data.status, "PAUSED");

    // 2. Seller creates STORE voucher scoped to SELECTED_DISHES of own shop
    const rSeller = await api("/seller/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: {
            code: "SUONBI15",
            name: "Giảm món sườn bì",
            description: "Cơm Tấm Cô Ba tự tài trợ",
            discountMode: "PERCENT",
            discountValue: 20,
            maxDiscount: 30000,
            minOrderValue: 100000,
            usageLimit: 50,
            perUserLimit: 1,
            startDate: now.toISOString(),
            endDate: later.toISOString(),
            applicableScope: "SELECTED_DISHES",
            applicableDishIds: [501],
            status: "ACTIVE"
        }
    });
    assert.equal(rSeller.status, 201, JSON.stringify(rSeller.json));
    assert.equal(rSeller.json.data.fundingSource, "STORE");
    assert.equal(rSeller.json.data.creatorRole, "SELLER");
    assert.equal(rSeller.json.data.storeId ?? rSeller.json.data.shopId, SHOP1_ID);
    assert.deepEqual(rSeller.json.data.applicableDishIds, [501]);
});

test("Case 3, 4 & 18: Seller không thể tạo voucher sàn, sửa voucher shop khác, hay vượt quyền RBAC", async () => {
    const seller1Tok = token(SELLER1_ACCOUNT_ID, "SELLER");
    const seller2Tok = token(SELLER2_ACCOUNT_ID, "SELLER");
    const custTok = token(CUST_ACCOUNTS[0], "CUSTOMER");

    // 3. Seller tries calling admin endpoint -> 403
    const sAdminCall = await api("/admin/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: { code: "FAKEPLAT", name: "Fake" }
    });
    assert.equal(sAdminCall.status, 403);

    // Seller tries passing fundingSource=PLATFORM / ALL_PLATFORM / foreign shopId / foreign dish -> 403
    const baseSellerBody = {
        name: "Cố tình vượt quyền",
        discountMode: "FIXED",
        discountValue: 20000,
        maxDiscount: 20000,
        minOrderValue: 50000,
        usageLimit: 10,
        perUserLimit: 1,
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 86400000).toISOString()
    };

    const sPlatAttempt = await api("/seller/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: { ...baseSellerBody, code: "ILLEGAL1", fundingSource: "PLATFORM" }
    });
    assert.equal(sPlatAttempt.status, 403, JSON.stringify(sPlatAttempt.json));

    const sGlobalScope = await api("/seller/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: { ...baseSellerBody, code: "ILLEGAL2", applicableScope: "ALL_PLATFORM" }
    });
    assert.equal(sGlobalScope.status, 403, JSON.stringify(sGlobalScope.json));

    const sForeignShop = await api("/seller/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: { ...baseSellerBody, code: "ILLEGAL3", shopId: SHOP2_ID }
    });
    assert.equal(sForeignShop.status, 403, JSON.stringify(sForeignShop.json));

    const sForeignDish = await api("/seller/promotions", {
        method: "POST",
        auth: seller1Tok,
        body: {
            ...baseSellerBody,
            code: "ILLEGAL4",
            applicableScope: "SELECTED_DISHES",
            applicableDishIds: [601]
        }
    });
    assert.equal(sForeignDish.status, 403, JSON.stringify(sForeignDish.json));

    // 4. Seller 2 tries viewing / editing / toggling / deleting Seller 1's voucher (id = 2)
    assert.equal((await api("/seller/promotions/2", { auth: seller2Tok })).status, 403);
    assert.equal(
        (
            await api("/seller/promotions/2", {
                method: "PUT",
                auth: seller2Tok,
                body: { name: "Sửa lén" }
            })
        ).status,
        403
    );
    assert.equal(
        (
            await api("/seller/promotions/2/status", {
                method: "PATCH",
                auth: seller2Tok,
                body: { status: "PAUSED" }
            })
        ).status,
        403
    );
    assert.equal((await api("/seller/promotions/2", { method: "DELETE", auth: seller2Tok })).status, 403);

    // Seller 1 cannot view Platform voucher #1 via seller endpoint -> 403
    assert.equal((await api("/seller/promotions/1", { auth: seller1Tok })).status, 403);

    // 18. Unauthenticated -> 401; Customer cannot access Admin or Seller stats -> 403
    assert.equal((await api("/admin/promotions")).status, 401);
    assert.equal((await api("/seller/promotions")).status, 401);
    assert.equal((await api("/admin/promotions/statistics", { auth: custTok })).status, 403);
    assert.equal((await api("/seller/promotions/statistics", { auth: custTok })).status, 403);
});

test("Case 5, 6, 7, 15, 16, 17: Chuẩn đối soát 200k - 30k (sàn) - 20k (quán) = 150k, doanh thu quán 180k & bất biến kế toán", async () => {
    const adminTok = token(ADMIN_ACCOUNT_ID, "ADMIN");
    const seller1Tok = token(SELLER1_ACCOUNT_ID, "SELLER");
    const custTok = token(CUST_ACCOUNTS[0], "CUSTOMER");

    // Food subtotal = 2 x 100.000đ = 200.000đ
    addCart(0, 501, 2);

    // Reject duplicate funding source (2 STORE vouchers)
    mem.promotions.push({
        ...mem.promotions[1],
        id: 3,
        code: "COMTAM10",
        discountValue: 10000,
        maxDiscount: 10000
    });
    mem.vouchers.push({
        id: 3,
        promotionId: 3,
        code: "COMTAM10",
        usageLimit: 100,
        usedCount: 0,
        perUserLimit: 5,
        status: "ACTIVE"
    });

    const dupRes = await api("/promotions/validate", {
        method: "POST",
        auth: custTok,
        body: {
            shopId: SHOP1_ID,
            shippingFee: 0,
            voucherCodes: ["COMTAM20", "COMTAM10"]
        }
    });
    assert.equal(dupRes.status, 409, JSON.stringify(dupRes.json));
    assert.equal(dupRes.json.errorCode, "VOUCHER_DUPLICATE_FUNDING_SOURCE");

    // Validate combined vouchers (Case 7)
    const valRes = await api("/promotions/validate", {
        method: "POST",
        auth: custTok,
        body: {
            shopId: SHOP1_ID,
            shippingFee: 0,
            voucherCodes: ["FOODORDER30", "COMTAM20"]
        }
    });
    assert.equal(valRes.status, 200, JSON.stringify(valRes.json));
    assert.equal(valRes.json.data.platformDiscountAmount, 30000);
    assert.equal(valRes.json.data.storeDiscountAmount, 20000);
    assert.equal(valRes.json.data.totalDiscountAmount, 50000);
    assert.equal(valRes.json.data.finalTotal, 150000);

    // Place real order with COD + dual vouchers (shippingFee = 0)
    const orderRes = await api("/orders", {
        method: "POST",
        auth: custTok,
        body: {
            paymentMethod: "COD",
            receiverName: "Nguyễn Văn An",
            receiverPhone: "0901234567",
            deliveryAddress: "100 Hai Bà Trưng, Q1",
            shippingFee: 0,
            voucherCodes: ["FOODORDER30", "COMTAM20"]
        }
    });
    assert.equal(orderRes.status, 201, JSON.stringify(orderRes.json));
    const created = orderRes.json.data;
    assert.equal(Number(created.foodSubtotal), 200000);
    assert.equal(Number(created.platformDiscountAmount), 30000);
    assert.equal(Number(created.storeDiscountAmount), 20000);
    assert.equal(Number(created.totalDiscountAmount), 50000);
    assert.equal(Number(created.totalAmount), 150000);
    assert.equal(Number(created.storeNetRevenue), 180000);

    // Complete order + mark payment PAID so Seller statistics include it
    mem.orders[0].status = "COMPLETED";
    const existingPay = mem.payments.find((p) => p.orderId === created.id);
    if (existingPay) {
        existingPay.status = "PAID";
    } else {
        mem.payments.push({
            id: mem.nextId.payment++,
            orderId: created.id,
            method: "COD",
            status: "PAID",
            amount: Number(created.totalAmount),
            createdAt: new Date()
        });
    }

    // Case 15: Seller views order detail -> platform subsidy must be masked from Seller!
    const sellerOrderRes = await api(`/orders/${created.id}`, { auth: seller1Tok });
    assert.equal(sellerOrderRes.status, 200, JSON.stringify(sellerOrderRes.json));
    assert.equal(sellerOrderRes.json.data.storeDiscountAmount, 20000);
    assert.equal(sellerOrderRes.json.data.storeNetRevenue, 180000);
    assert.equal(sellerOrderRes.json.data.platformDiscountAmount, undefined);

    // Seller revenue endpoint checks exact storeNetRevenue after 3% commission = 174600
    const revRes = await api(`/shops/${SHOP1_ID}/statistics/revenue`, { auth: seller1Tok });
    assert.equal(revRes.status, 200, JSON.stringify(revRes.json));
    assert.equal(revRes.json.data.summary.grossFoodRevenue, 200000);
    assert.equal(revRes.json.data.summary.storeDiscountCost, 20000);
    assert.equal(revRes.json.data.summary.platformCommission, 5400);
    assert.equal(revRes.json.data.summary.totalRevenue, 174600);

    // Seller voucher statistics shows ONLY store cost = 20000, no platform numbers
    const sellerStats = await api("/seller/promotions/statistics", { auth: seller1Tok });
    assert.equal(sellerStats.status, 200, JSON.stringify(sellerStats.json));
    assert.equal(sellerStats.json.data.totalStoreSponsoredCost, 20000);
    assert.equal(sellerStats.json.data.appliedUsages, 1);
    assert.equal(sellerStats.json.data.orders[0].platformDiscountAmount, undefined);

    // Case 16: Admin statistics shows 30000 platform subsidy
    const adminStats = await api("/admin/promotions/statistics", { auth: adminTok });
    assert.equal(adminStats.status, 200, JSON.stringify(adminStats.json));
    assert.equal(adminStats.json.data.totalPlatformSubsidy, 30000);
    assert.equal(adminStats.json.data.appliedUsages, 1);
    assert.equal(adminStats.json.data.byShop[0].shopId, SHOP1_ID);
    assert.equal(adminStats.json.data.byShop[0].totalSubsidy, 30000);

    // Mutate FOODORDER30 afterwards (change discountValue to 99000) -> historical stats remain 30000!
    const mutRes = await api("/admin/promotions/1", {
        method: "PUT",
        auth: adminTok,
        body: { name: "Voucher sàn giảm 30K (đã sửa)", discountValue: 99000, maxDiscount: 99000 }
    });
    assert.equal(mutRes.status, 200, JSON.stringify(mutRes.json));

    const adminStatsAfter = await api("/admin/promotions/statistics", { auth: adminTok });
    assert.equal(adminStatsAfter.json.data.totalPlatformSubsidy, 30000);

    // Case 17: Usage history endpoints
    const adminUsages = await api("/admin/promotions/1/usages", { auth: adminTok });
    assert.equal(adminUsages.status, 200, JSON.stringify(adminUsages.json));
    assert.equal(adminUsages.json.data.items.length, 1);
    assert.equal(Number(adminUsages.json.data.items[0].discountAmount), 30000);
    assert.equal(adminUsages.json.data.items[0].fundingSource, "PLATFORM");

    const sellerUsages = await api("/seller/promotions/2/usages", { auth: seller1Tok });
    assert.equal(sellerUsages.status, 200, JSON.stringify(sellerUsages.json));
    assert.equal(sellerUsages.json.data.items.length, 1);
    assert.equal(Number(sellerUsages.json.data.items[0].discountAmount), 20000);
    assert.equal(sellerUsages.json.data.items[0].fundingSource, "STORE");

    // Case 5 & 6: Platform-only and Store-only orders on remaining customers
    addCart(1, 501, 2);
    const platOnlyOrder = await api("/orders", {
        method: "POST",
        auth: token(CUST_ACCOUNTS[1], "CUSTOMER"),
        body: {
            paymentMethod: "COD",
            receiverName: "Khách 2",
            receiverPhone: "0902222222",
            deliveryAddress: "Q1",
            shippingFee: 0,
            voucherCodes: ["FOODORDER30"]
        }
    });
    assert.equal(platOnlyOrder.status, 201, JSON.stringify(platOnlyOrder.json));
    assert.equal(Number(platOnlyOrder.json.data.storeDiscountAmount), 0);
    assert.equal(Number(platOnlyOrder.json.data.storeNetRevenue), 200000);

    addCart(2, 501, 2);
    const storeOnlyOrder = await api("/orders", {
        method: "POST",
        auth: token(CUST_ACCOUNTS[2], "CUSTOMER"),
        body: {
            paymentMethod: "COD",
            receiverName: "Khách 3",
            receiverPhone: "0903333333",
            deliveryAddress: "Q1",
            shippingFee: 0,
            voucherCodes: ["COMTAM20"]
        }
    });
    assert.equal(storeOnlyOrder.status, 201, JSON.stringify(storeOnlyOrder.json));
    assert.equal(Number(storeOnlyOrder.json.data.platformDiscountAmount), 0);
    assert.equal(Number(storeOnlyOrder.json.data.storeDiscountAmount), 20000);
    assert.equal(Number(storeOnlyOrder.json.data.storeNetRevenue), 180000);
});

test("Case 8, 9, 10: Từ chối voucher hết hạn, hết lượt, vượt lượt/khách, không đủ đơn tối thiểu", async () => {
    const custTok = token(CUST_ACCOUNTS[0], "CUSTOMER");
    const past = new Date(Date.now() - 86400000);

    mem.promotions.push(
        {
            ...mem.promotions[0],
            id: 4,
            code: "EXPIRED99",
            endDate: past,
            status: "EXPIRED"
        },
        {
            ...mem.promotions[1],
            id: 5,
            code: "MAXEDOUT",
            usageLimit: 2,
            usedCount: 2
        }
    );
    mem.vouchers.push(
        {
            id: 4,
            promotionId: 4,
            code: "EXPIRED99",
            usageLimit: 100,
            usedCount: 0,
            perUserLimit: 5,
            status: "EXPIRED"
        },
        {
            id: 5,
            promotionId: 5,
            code: "MAXEDOUT",
            usageLimit: 2,
            usedCount: 2,
            perUserLimit: 5,
            status: "ACTIVE"
        }
    );

    // Giỏ hàng 200.000đ để kiểm tra EXPIRED99 và MAXEDOUT
    addCart(0, 501, 2);

    // 8. Expired
    const rExp = await api("/promotions/validate", {
        method: "POST",
        auth: custTok,
        body: { shopId: SHOP1_ID, voucherCodes: ["EXPIRED99"] }
    });
    assert.equal(rExp.status, 409, JSON.stringify(rExp.json));
    assert.equal(rExp.json.errorCode, "VOUCHER_EXPIRED");

    // 9. Usage limit exceeded
    const rMax = await api("/promotions/validate", {
        method: "POST",
        auth: custTok,
        body: { shopId: SHOP1_ID, voucherCodes: ["MAXEDOUT"] }
    });
    assert.equal(rMax.status, 409, JSON.stringify(rMax.json));
    assert.equal(rMax.json.errorCode, "VOUCHER_OUT_OF_STOCK");

    // 10. Below minOrderValue: đặt 2 Trà đào (60.000đ < 100.000đ tối thiểu của COMTAM20)
    addCart(0, 502, 2);
    const rMin = await api("/promotions/validate", {
        method: "POST",
        auth: custTok,
        body: { shopId: SHOP1_ID, voucherCodes: ["COMTAM20"] }
    });
    assert.equal(rMin.status, 400, JSON.stringify(rMin.json));
    assert.equal(rMin.json.errorCode, "VOUCHER_MIN_ORDER_NOT_MET");
});

test("Case 11 & 12: Hủy đơn (cancel) và Từ chối/Hoàn tiền (refund) hoàn lại lượt dùng và đảo chi phí", async () => {
    const custTok = token(CUST_ACCOUNTS[0], "CUSTOMER");
    const adminTok = token(ADMIN_ACCOUNT_ID, "ADMIN");

    // Order A -> Cancel
    addCart(0, 501, 2);
    const o1 = await api("/orders", {
        method: "POST",
        auth: custTok,
        body: {
            paymentMethod: "COD",
            receiverName: "An",
            receiverPhone: "0901234567",
            deliveryAddress: "100 Q1",
            shippingFee: 0,
            voucherCodes: ["FOODORDER30", "COMTAM20"]
        }
    });
    assert.equal(o1.status, 201, JSON.stringify(o1.json));
    assert.equal(mem.vouchers.find((v) => v.promotionId === 1).usedCount, 1);
    assert.equal(mem.vouchers.find((v) => v.promotionId === 2).usedCount, 1);

    const cancelRes = await api(`/orders/${o1.json.data.id}/cancel`, {
        method: "PATCH",
        auth: custTok,
        body: { reason: "Khách đổi ý" }
    });
    assert.equal(cancelRes.status, 200, JSON.stringify(cancelRes.json));
    assert.equal(mem.vouchers.find((v) => v.promotionId === 1).usedCount, 0);
    assert.equal(mem.vouchers.find((v) => v.promotionId === 2).usedCount, 0);
    assert.equal(mem.promotions.find((p) => p.id === 1).usedCount, 0);
    assert.equal(mem.promotions.find((p) => p.id === 2).usedCount, 0);
    assert.ok(mem.voucherUsages.every((u) => u.status === "RELEASED"));
    assert.ok(mem.orderCostAllocations.every((a) => a.status === "REVERSED"));

    // Order B (VNPay PAID) -> Admin Refund
    addCart(0, 501, 2);
    const o2 = await api("/orders", {
        method: "POST",
        auth: custTok,
        body: {
            paymentMethod: "VNPAY",
            receiverName: "An",
            receiverPhone: "0901234567",
            deliveryAddress: "100 Q1",
            shippingFee: 0,
            voucherCodes: ["FOODORDER30", "COMTAM20"]
        }
    });
    assert.equal(o2.status, 201, JSON.stringify(o2.json));
    const o2Id = o2.json.data.id;
    const pay2 = mem.payments.find((p) => p.orderId === o2Id);
    if (pay2) {
        pay2.status = "PAID";
    } else {
        mem.payments.push({
            id: mem.nextId.payment++,
            orderId: o2Id,
            method: "VNPAY",
            status: "PAID",
            amount: Number(o2.json.data.totalAmount),
            createdAt: new Date()
        });
    }
    assert.equal(mem.vouchers.find((v) => v.promotionId === 1).usedCount, 1);
    assert.equal(mem.vouchers.find((v) => v.promotionId === 2).usedCount, 1);

    const refRes = await api(`/admin/orders/${o2Id}/refund`, {
        method: "POST",
        auth: adminTok,
        body: { reason: "Hoàn tiền theo yêu cầu" }
    });
    assert.equal(refRes.status, 200, JSON.stringify(refRes.json));
    assert.equal(mem.vouchers.find((v) => v.promotionId === 1).usedCount, 0);
    assert.equal(mem.vouchers.find((v) => v.promotionId === 2).usedCount, 0);
    assert.ok(
        mem.voucherUsages.filter((u) => u.orderId === o2Id).every((u) => u.status === "RELEASED")
    );
    assert.ok(
        mem.orderCostAllocations
            .filter((a) => a.orderId === o2Id)
            .every((a) => a.status === "REVERSED")
    );

    // Order C -> Seller rejectOrder helper releases vouchers too
    addCart(1, 501, 2);
    const o3 = await api("/orders", {
        method: "POST",
        auth: token(CUST_ACCOUNTS[1], "CUSTOMER"),
        body: {
            paymentMethod: "VNPAY",
            receiverName: "Bình",
            receiverPhone: "0902222222",
            deliveryAddress: "100 Q1",
            shippingFee: 0,
            voucherCodes: ["FOODORDER30"]
        }
    });
    assert.equal(o3.status, 201, JSON.stringify(o3.json));
    const o3Id = o3.json.data.id;
    const pay3 = mem.payments.find((p) => p.orderId === o3Id);
    if (pay3) {
        pay3.status = "PAID";
    } else {
        mem.payments.push({
            id: mem.nextId.payment++,
            orderId: o3Id,
            method: "VNPAY",
            status: "PAID",
            amount: Number(o3.json.data.totalAmount),
            createdAt: new Date()
        });
    }
    await rejectOrder(SELLER1_ID, o3Id, "Hết món");
    assert.equal(mem.vouchers.find((v) => v.promotionId === 1).usedCount, 0);
});

test("Case 13: Chống vượt lượt khi nhiều khách hàng dùng đồng thời (Promise.all)", async () => {
    mem.promotions[0].usageLimit = 2;
    mem.promotions[0].usedCount = 0;
    mem.vouchers[0].usageLimit = 2;
    mem.vouchers[0].usedCount = 0;

    for (let i = 0; i < 5; i += 1) {
        addCart(i, 501, 2);
    }

    const results = await Promise.all(
        CUST_ACCOUNTS.map((accId, idx) =>
            api("/orders", {
                method: "POST",
                auth: token(accId, "CUSTOMER"),
                body: {
                    paymentMethod: "COD",
                    receiverName: `Khách ${idx + 1}`,
                    receiverPhone: "0909999999",
                    deliveryAddress: "100 Q1",
                    shippingFee: 0,
                    voucherCodes: ["FOODORDER30"]
                }
            })
        )
    );

    const succeeded = results.filter((r) => r.status === 201);
    const failed = results.filter((r) => r.status === 409);
    assert.equal(succeeded.length, 2, `Expected 2 successes, got ${JSON.stringify(results)}`);
    assert.equal(failed.length, 3);
    assert.equal(mem.vouchers[0].usedCount, 2);

    // Per-user limit = 1
    mem.promotions[1].perUserLimit = 1;
    mem.vouchers[1].perUserLimit = 1;
    addCart(0, 501, 2);
    const custTok = token(CUST_ACCOUNTS[0], "CUSTOMER");
    const resA = await api("/orders", {
        method: "POST",
        auth: custTok,
        body: {
            paymentMethod: "COD",
            receiverName: "Khách 1",
            receiverPhone: "0901234567",
            deliveryAddress: "100 Q1",
            shippingFee: 0,
            voucherCodes: ["COMTAM20"]
        }
    });
    assert.equal(resA.status, 201, JSON.stringify(resA.json));

    addCart(0, 501, 2);
    const resB = await api("/orders", {
        method: "POST",
        auth: custTok,
        body: {
            paymentMethod: "COD",
            receiverName: "Khách 1",
            receiverPhone: "0901234567",
            deliveryAddress: "100 Q1",
            shippingFee: 0,
            voucherCodes: ["COMTAM20"]
        }
    });
    assert.equal(resB.status, 409, JSON.stringify(resB.json));
    assert.equal(resB.json.errorCode, "VOUCHER_USER_LIMIT_REACHED");
});

test("Case 14: Phân bổ voucher cho đơn hàng nhiều cửa hàng (multi-store allocation)", async () => {
    const store1Promo = mem.promotions[1]; // COMTAM20 (SHOP1_ID, 20.000đ)
    const store1Voucher = mem.vouchers[1];
    const store2Promo = {
        ...mem.promotions[1],
        id: 8,
        code: "PHOBO10",
        discountValue: 10000,
        maxDiscount: 10000,
        minOrderValue: 80000,
        shopId: SHOP2_ID
    };
    const store2Voucher = {
        ...mem.vouchers[1],
        id: 8,
        promotionId: 8,
        code: "PHOBO10",
        usageLimit: 100,
        usedCount: 0
    };
    const platPromo = mem.promotions[0]; // FOODORDER30 (ALL_PLATFORM, 30.000đ)
    const platVoucher = mem.vouchers[0];

    const res = allocateVouchersAcrossStores({
        storeGroups: [
            {
                shopId: SHOP1_ID,
                subtotal: 200000,
                shippingFee: 0,
                items: [{ dishId: 501, categoryId: 1, price: 100000, quantity: 2 }],
                storeCandidate: { promotion: store1Promo, voucher: store1Voucher, userUsedCount: 0 }
            },
            {
                shopId: SHOP2_ID,
                subtotal: 100000,
                shippingFee: 0,
                items: [{ dishId: 601, categoryId: 2, price: 100000, quantity: 1 }],
                storeCandidate: { promotion: store2Promo, voucher: store2Voucher, userUsedCount: 0 }
            }
        ],
        platformCandidate: { promotion: platPromo, voucher: platVoucher, userUsedCount: 0 }
    });

    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.storeAllocations.length, 2);

    const a1 = res.storeAllocations.find((a) => a.shopId === SHOP1_ID);
    const a2 = res.storeAllocations.find((a) => a.shopId === SHOP2_ID);

    assert.equal(a1.storeDiscountAmount, 20000);
    assert.equal(a1.platformDiscountAmount, 20000);
    assert.equal(a1.storeNetRevenue, 180000);

    assert.equal(a2.storeDiscountAmount, 10000);
    assert.equal(a2.platformDiscountAmount, 10000);
    assert.equal(a2.storeNetRevenue, 90000);

    assert.equal(res.platformDiscountAmount, 30000);
    assert.equal(res.storeDiscountAmount, 30000);
    assert.equal(res.totalDiscountAmount, 60000);
});
