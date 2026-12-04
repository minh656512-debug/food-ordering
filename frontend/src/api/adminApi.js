import axiosClient, { USE_MOCK } from './axiosClient.js';
import { initialMockDb } from '../mocks/mockDatabase.js';
import {
  getMockAdminStore,
  isNetworkFallbackError,
  createMockHttpError,
} from '../mocks/mockSessionStore.js';

const CATEGORY_META_KEY = 'foodorder_category_meta';

const readCategoryMeta = () => {
  try {
    const raw = localStorage.getItem(CATEGORY_META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeCategoryMeta = (metaMap) => {
  try {
    localStorage.setItem(CATEGORY_META_KEY, JSON.stringify(metaMap));
  } catch {
    // Bỏ qua lỗi quota / chế độ ẩn danh
  }
};

const DEFAULT_CATEGORY_ICONS = {
  1: 'utensils',
  2: 'soup',
  3: 'coffee',
  4: 'cookie',
  5: 'cake',
};

const enrichCategory = (cat, dishes = [], metaMap = {}) => {
  const m = metaMap[cat.id] || {};
  const dishCount = dishes.filter(
    (d) => (d.categoryId ?? d.category?.id ?? d.DANH_MUCMaDanhMuc) === cat.id
  ).length;
  return {
    id: cat.id,
    name: cat.name,
    description: cat.description || '',
    icon: m.icon || cat.icon || DEFAULT_CATEGORY_ICONS[cat.id] || 'tag',
    status: m.status || cat.status || 'VISIBLE',
    dishCount,
  };
};

async function withFallback(real, mock) {
  if (USE_MOCK) return { ...mock(), fromMock: true };
  try {
    return await real();
  } catch (err) {
    if (!isNetworkFallbackError(err)) throw err;
    return { ...mock(), fromMock: true };
  }
}

// ---------------------------------------------------------------------------
// 1. Thống kê toàn hệ thống (Use Case 24)
// ---------------------------------------------------------------------------
const formatBucket = (iso, groupBy) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  if (groupBy === 'month') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  if (groupBy === 'week') {
    const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = copy.getUTCDay() || 7;
    copy.setUTCDate(copy.getUTCDate() - day + 1);
    return copy.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
};

function computeMockStatistics({ groupBy = 'day' } = {}) {
  const s = getMockAdminStore();
  const customers = s.accounts.filter((a) => a.role === 'CUSTOMER').length;
  const sellers = s.accounts.filter((a) => a.role === 'SELLER').length;
  const admins = s.accounts.filter((a) => a.role === 'ADMIN').length;

  const shopCounts = s.shops.reduce((acc, sh) => {
    acc[sh.status] = (acc[sh.status] || 0) + 1;
    return acc;
  }, {});

  const byStatus = {};
  s.orders.forEach((o) => {
    byStatus[o.status] = (byStatus[o.status] || 0) + 1;
  });

  // Doanh thu: tính trên các đơn đã thu tiền (PAID) hoặc COMPLETED+PAID (khớp báo cáo hệ thống)
  const paidOrders = s.orders.filter((o) => {
    const p = s.payments.find((pay) => pay.orderId === o.id);
    return p?.status === 'PAID' && !s.localApprovedRefunds[o.id];
  });

  const completedPaidOrders = paidOrders.filter((o) => o.status === 'COMPLETED');
  const revenueOrders = completedPaidOrders.length > 0 ? completedPaidOrders : paidOrders;
  const totalRevenue = paidOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  const seriesMap = new Map();
  // Đưa toàn bộ đơn vào chuỗi thống kê theo kỳ (doanh thu cộng phần đã thanh toán, đơn đếm tổng đơn không hủy)
  s.orders.forEach((o) => {
    const key = formatBucket(o.createdAt, groupBy);
    const cur = seriesMap.get(key) || { period: key, revenue: 0, orders: 0 };
    const p = s.payments.find((pay) => pay.orderId === o.id);
    if (o.status !== 'CANCELLED' && o.status !== 'REJECTED') {
      cur.orders += 1;
    }
    if (p?.status === 'PAID' && !s.localApprovedRefunds[o.id]) {
      cur.revenue += Number(o.totalAmount || 0);
    }
    seriesMap.set(key, cur);
  });

  const series = [...seriesMap.values()].sort((a, b) => a.period.localeCompare(b.period));

  const shopMap = new Map();
  s.shops
    .filter((sh) => sh.status === 'OPEN')
    .forEach((sh) => shopMap.set(sh.id, { shopId: sh.id, name: sh.name, revenue: 0, orders: 0 }));

  s.orders.forEach((o) => {
    const entry = shopMap.get(o.shopId);
    if (!entry) return;
    const p = s.payments.find((pay) => pay.orderId === o.id);
    if (o.status !== 'CANCELLED' && o.status !== 'REJECTED') entry.orders += 1;
    if (p?.status === 'PAID' && !s.localApprovedRefunds[o.id]) entry.revenue += Number(o.totalAmount || 0);
  });

  const topShops = [...shopMap.values()].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders).slice(0, 5);

  const recentOrders = [...s.orders]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 6)
    .map((o) => {
      const c = s.customers.find((x) => x.id === o.customerId);
      const sh = s.shops.find((x) => x.id === o.shopId);
      const p = s.payments.find((x) => x.orderId === o.id);
      return {
        id: o.id,
        status: o.status,
        totalAmount: o.totalAmount,
        createdAt: o.createdAt,
        receiverName: c?.fullName || o.receiverName,
        shop: sh ? { id: sh.id, name: sh.name } : null,
        paymentMethod: p?.method || null,
        paymentStatus: p?.status || 'UNPAID',
      };
    });

  const totalRefunded = s.refunds.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return {
    success: true,
    data: {
      users: { customers, sellers, admins },
      shops: {
        total: s.shops.length,
        open: shopCounts.OPEN || 0,
        closed: shopCounts.CLOSED || 0,
        pendingApproval: shopCounts.PENDING_APPROVAL || 0,
        rejected: shopCounts.REJECTED || 0,
      },
      orders: { total: s.orders.length, byStatus },
      revenue: {
        totalRevenue,
        completedOrders: revenueOrders.length,
        totalRefunded,
        refundCount: s.refunds.length,
      },
      groupBy,
      rangeSummary: {
        totalRevenue: series.reduce((a, b) => a + b.revenue, 0),
        totalOrders: series.reduce((a, b) => a + b.orders, 0),
      },
      series,
      topShops,
      recentOrders,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Duyệt người bán (Use Case 20)
// ---------------------------------------------------------------------------
function buildMockSellerApps() {
  const s = getMockAdminStore();
  return s.shops.map((shop) => {
    const seller = s.sellers.find((x) => x.id === shop.sellerId) || {};
    const acc = s.accounts.find((x) => x.id === seller.accountId) || {};
    return {
      sellerId: seller.id || shop.sellerId,
      accountId: acc.id || seller.accountId,
      username: acc.username || `seller_${shop.sellerId}`,
      fullName: seller.fullName || 'Chủ cửa hàng',
      email: seller.email || '',
      phone: seller.phone || shop.phone || '',
      accountStatus: acc.status || 'PENDING_APPROVAL',
      shop: { ...shop },
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Tài khoản hệ thống (Use Case 21)
// ---------------------------------------------------------------------------
function buildMockAccounts() {
  const s = getMockAdminStore();
  return s.accounts.map((acc) => {
    const customer = s.customers.find((c) => c.accountId === acc.id);
    const seller = s.sellers.find((se) => se.accountId === acc.id);
    const shop = seller ? s.shops.find((sh) => sh.sellerId === seller.id) : null;
    const profile = customer || seller || null;
    return {
      id: acc.id,
      username: acc.username,
      role: acc.role,
      status: acc.status,
      fullName: profile?.fullName || (acc.role === 'ADMIN' ? 'Quản trị viên hệ thống' : acc.username),
      email: profile?.email || (acc.role === 'ADMIN' ? 'admin@foodorder.vn' : ''),
      phone: profile?.phone || '',
      address: customer?.address || shop?.address || '',
      loyaltyPoints: customer ? Number(customer.loyaltyPoints ?? 0) : null,
      shopName: shop?.name || null,
      createdAt: acc.createdAt,
    };
  });
}

export const adminApi = {
  async getSystemStatistics(params = { groupBy: 'day' }) {
    return withFallback(
      async () => {
        const [statRes, recentRes] = await Promise.all([
          axiosClient.get('/admin/statistics', { params }),
          axiosClient.get('/admin/orders', { params: { page: 1, limit: 6 } }).catch(() => null),
        ]);
        const data = statRes?.data || {};
        return {
          success: true,
          data: {
            ...data,
            recentOrders: recentRes?.data?.items || [],
          },
        };
      },
      () => computeMockStatistics(params)
    );
  },

  async getSellerApplications() {
    return withFallback(
      async () => {
        const [pendingRes, shopsRes, sellerAccRes] = await Promise.all([
          axiosClient.get('/admin/sellers/pending', { params: { page: 1, limit: 50 } }),
          axiosClient.get('/shops', { params: { page: 1, limit: 50 } }).catch(() => null),
          axiosClient.get('/admin/accounts', { params: { role: 'SELLER', page: 1, limit: 50 } }).catch(() => null),
        ]);

        const map = new Map();
        const pendingItems = pendingRes?.data?.items || [];
        pendingItems.forEach((item) => {
          map.set(item.sellerId, { ...item });
        });

        const sellerAccounts = sellerAccRes?.data?.items || [];
        const openShops = shopsRes?.data?.items || [];

        // Ghép các cửa hàng đang mở (OPEN) vào tab Đã duyệt
        openShops.forEach((shop) => {
          if (map.has(shop.sellerId)) return;
          const matchedMock = initialMockDb.sellers.find((x) => x.id === shop.sellerId);
          const matchedAcc = matchedMock
            ? sellerAccounts.find((a) => a.id === matchedMock.accountId)
            : null;
          map.set(shop.sellerId, {
            sellerId: shop.sellerId,
            accountId: matchedAcc?.id ?? matchedMock?.accountId ?? null,
            username: matchedAcc?.username || `seller_${shop.sellerId}`,
            fullName: matchedAcc?.fullName || matchedMock?.fullName || 'Đối tác nhà hàng',
            email: matchedAcc?.email || matchedMock?.email || '—',
            phone: matchedAcc?.phone || matchedMock?.phone || shop.phone,
            accountStatus: matchedAcc?.status || 'ACTIVE',
            shop,
          });
        });

        // Giữ lại các hồ sơ vừa từ chối trong phiên làm việc (vì backend chưa có GET /admin/sellers/rejected)
        const s = getMockAdminStore();
        Object.values(s.localRejectedSellers).forEach((rej) => {
          if (!map.has(rej.sellerId)) {
            map.set(rej.sellerId, rej);
          }
        });

        return { success: true, data: { items: [...map.values()] } };
      },
      () => ({ success: true, data: { items: buildMockSellerApps() } })
    );
  },

  async approveSeller(sellerId) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch(`/admin/sellers/${sellerId}/approve`);
        const s = getMockAdminStore();
        delete s.localRejectedSellers[sellerId];
        return res;
      },
      () => {
        const s = getMockAdminStore();
        const shop = s.shops.find((x) => x.sellerId === Number(sellerId));
        const seller = s.sellers.find((x) => x.id === Number(sellerId));
        if (!seller || !shop) throw createMockHttpError(404, 'Không tìm thấy hồ sơ người bán', 'SELLER_NOT_FOUND');
        if (shop.status !== 'PENDING_APPROVAL') {
          throw createMockHttpError(409, 'Cửa hàng không ở trạng thái chờ duyệt', 'SHOP_NOT_PENDING');
        }
        shop.status = 'OPEN';
        shop.rejectReason = null;
        const acc = s.accounts.find((a) => a.id === seller.accountId);
        if (acc) acc.status = 'ACTIVE';
        return {
          success: true,
          message: 'Đã phê duyệt cửa hàng',
          data: { sellerId: seller.id, accountStatus: 'ACTIVE', shop: { ...shop } },
        };
      }
    );
  },

  async rejectSeller(sellerId, reason, snapshot = null) {
    return withFallback(
      async () => {
        const res = await axiosClient.patch(`/admin/sellers/${sellerId}/reject`, { reason });
        if (snapshot) {
          getMockAdminStore().localRejectedSellers[sellerId] = {
            ...snapshot,
            shop: { ...(snapshot.shop || {}), status: 'REJECTED', rejectReason: reason },
          };
        }
        return res;
      },
      () => {
        const s = getMockAdminStore();
        const shop = s.shops.find((x) => x.sellerId === Number(sellerId));
        const seller = s.sellers.find((x) => x.id === Number(sellerId));
        if (!seller || !shop) throw createMockHttpError(404, 'Không tìm thấy hồ sơ người bán', 'SELLER_NOT_FOUND');
        if (shop.status !== 'PENDING_APPROVAL') {
          throw createMockHttpError(409, 'Cửa hàng không ở trạng thái chờ duyệt', 'SHOP_NOT_PENDING');
        }
        shop.status = 'REJECTED';
        shop.rejectReason = reason;
        return {
          success: true,
          message: 'Đã từ chối hồ sơ cửa hàng',
          data: { sellerId: seller.id, shop: { ...shop } },
        };
      }
    );
  },

  async getAccounts(params = {}) {
    return withFallback(
      async () => {
        let page = 1;
        let all = [];
        let totalPages = 1;
        do {
          const res = await axiosClient.get('/admin/accounts', {
            params: { ...params, page, limit: 50 },
          });
          const data = res?.data;
          all = all.concat(data?.items || []);
          totalPages = Number(data?.pagination?.totalPages) || 1;
          page += 1;
        } while (page <= totalPages && page <= 10);

        const items = all.map((acc) => {
          const mockCust = initialMockDb.customers.find((c) => c.accountId === acc.id);
          return {
            ...acc,
            loyaltyPoints: acc.loyaltyPoints ?? mockCust?.loyaltyPoints ?? null,
            address: acc.address ?? mockCust?.address ?? '',
          };
        });
        return { success: true, data: { items } };
      },
      () => ({ success: true, data: { items: buildMockAccounts() } })
    );
  },

  async lockAccount(accountId) {
    return withFallback(
      async () => axiosClient.patch(`/admin/accounts/${accountId}/lock`),
      () => {
        const s = getMockAdminStore();
        const acc = s.accounts.find((a) => a.id === Number(accountId));
        if (!acc) throw createMockHttpError(404, 'Không tìm thấy tài khoản', 'ACCOUNT_NOT_FOUND');
        if (acc.role === 'ADMIN') throw createMockHttpError(400, 'Không thể tự khóa tài khoản quản trị', 'CANNOT_LOCK_SELF');
        if (acc.status !== 'ACTIVE') {
          throw createMockHttpError(409, 'Chỉ khóa được tài khoản đang hoạt động', 'ACCOUNT_NOT_ACTIVE');
        }
        acc.status = 'LOCKED';
        return { success: true, message: 'Đã khóa tài khoản', data: buildMockAccounts().find((x) => x.id === acc.id) };
      }
    );
  },

  async unlockAccount(accountId) {
    return withFallback(
      async () => axiosClient.patch(`/admin/accounts/${accountId}/unlock`),
      () => {
        const s = getMockAdminStore();
        const acc = s.accounts.find((a) => a.id === Number(accountId));
        if (!acc) throw createMockHttpError(404, 'Không tìm thấy tài khoản', 'ACCOUNT_NOT_FOUND');
        if (acc.status !== 'LOCKED') throw createMockHttpError(409, 'Tài khoản này không bị khóa', 'ACCOUNT_NOT_LOCKED');
        acc.status = 'ACTIVE';
        return { success: true, message: 'Đã mở khóa tài khoản', data: buildMockAccounts().find((x) => x.id === acc.id) };
      }
    );
  },

  async getCategories() {
    return withFallback(
      async () => {
        const [catRes, dishRes] = await Promise.all([
          axiosClient.get('/categories'),
          axiosClient.get('/dishes', { params: { page: 1, limit: 50 } }).catch(() => null),
        ]);
        const metaMap = readCategoryMeta();
        const rawCats = Array.isArray(catRes?.data) ? catRes.data : catRes?.data?.items || [];
        const dishes = Array.isArray(dishRes?.data) ? dishRes.data : dishRes?.data?.items || [];
        return {
          success: true,
          data: { items: rawCats.map((c) => enrichCategory(c, dishes, metaMap)) },
        };
      },
      () => {
        const s = getMockAdminStore();
        const metaMap = readCategoryMeta();
        return {
          success: true,
          data: { items: s.categories.map((c) => enrichCategory(c, s.dishes, metaMap)) },
        };
      }
    );
  },

  async createCategory({ name, description, icon = 'utensils', status = 'VISIBLE' }) {
    return withFallback(
      async () => {
        // Backend Prisma DANH_MUC chỉ nhận { name, description }; lưu icon & trạng thái hiển thị ở meta local
        const res = await axiosClient.post('/categories', {
          name: name.trim(),
          description: description?.trim() || '',
        });
        const created = res?.data;
        const metaMap = readCategoryMeta();
        if (created?.id) {
          metaMap[created.id] = { icon, status };
          writeCategoryMeta(metaMap);
        }
        return {
          success: true,
          message: 'Đã thêm danh mục mới',
          data: enrichCategory(created, [], metaMap),
        };
      },
      () => {
        const s = getMockAdminStore();
        const cleanName = name.trim();
        if (s.categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
          throw createMockHttpError(409, 'Tên danh mục đã tồn tại', 'CATEGORY_DUPLICATE');
        }
        const nextId = s.categories.reduce((m, c) => Math.max(m, c.id), 0) + 1;
        const created = {
          id: nextId,
          name: cleanName,
          description: description?.trim() || '',
          icon,
          status,
        };
        s.categories.push(created);
        const metaMap = readCategoryMeta();
        metaMap[nextId] = { icon, status };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã thêm danh mục mới',
          data: enrichCategory(created, s.dishes, metaMap),
        };
      }
    );
  },

  async updateCategory(id, { name, description, icon, status }) {
    return withFallback(
      async () => {
        const res = await axiosClient.put(`/categories/${id}`, {
          name: name.trim(),
          description: description?.trim() || '',
        });
        const metaMap = readCategoryMeta();
        metaMap[id] = { ...(metaMap[id] || {}), ...(icon ? { icon } : {}), ...(status ? { status } : {}) };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã cập nhật danh mục',
          data: enrichCategory(res?.data || { id, name, description }, [], metaMap),
        };
      },
      () => {
        const s = getMockAdminStore();
        const cat = s.categories.find((c) => c.id === Number(id));
        if (!cat) throw createMockHttpError(404, 'Không tìm thấy danh mục', 'CATEGORY_NOT_FOUND');
        const cleanName = name.trim();
        if (s.categories.some((c) => c.id !== cat.id && c.name.toLowerCase() === cleanName.toLowerCase())) {
          throw createMockHttpError(409, 'Tên danh mục đã tồn tại', 'CATEGORY_DUPLICATE');
        }
        cat.name = cleanName;
        cat.description = description?.trim() || '';
        if (icon) cat.icon = icon;
        if (status) cat.status = status;
        const metaMap = readCategoryMeta();
        metaMap[cat.id] = { icon: cat.icon, status: cat.status };
        writeCategoryMeta(metaMap);
        return {
          success: true,
          message: 'Đã cập nhật danh mục',
          data: enrichCategory(cat, s.dishes, metaMap),
        };
      }
    );
  },

  async deleteCategory(id) {
    return withFallback(
      async () => {
        try {
          const res = await axiosClient.delete(`/categories/${id}`);
          const metaMap = readCategoryMeta();
          delete metaMap[id];
          writeCategoryMeta(metaMap);
          return res;
        } catch (err) {
          if (!isNetworkFallbackError(err)) {
            const msg = err?.message || '';
            if (err?.errorCode === 'FOREIGN_KEY_CONSTRAINT' || /foreign key|constraint/i.test(msg)) {
              throw createMockHttpError(409, 'Không thể xóa danh mục đang có món ăn', 'CATEGORY_IN_USE');
            }
            throw err;
          }
          throw err;
        }
      },
      () => {
        const s = getMockAdminStore();
        const idx = s.categories.findIndex((c) => c.id === Number(id));
        if (idx === -1) throw createMockHttpError(404, 'Không tìm thấy danh mục', 'CATEGORY_NOT_FOUND');
        const hasDishes = s.dishes.some((d) => d.categoryId === Number(id));
        if (hasDishes) {
          throw createMockHttpError(409, 'Không thể xóa danh mục đang chứa món ăn', 'CATEGORY_IN_USE');
        }
        s.categories.splice(idx, 1);
        const metaMap = readCategoryMeta();
        delete metaMap[id];
        writeCategoryMeta(metaMap);
        return { success: true, message: 'Đã xóa danh mục' };
      }
    );
  },
};
