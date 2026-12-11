import axiosClient, { USE_MOCK } from './axiosClient.js';
import { getMockAdminStore, createMockHttpError } from '../mocks/mockSessionStore.js';

export const QUICK_REVIEW_TAGS = ['Ngon', 'Đúng mô tả', 'Đóng gói tốt', 'Khẩu phần đầy đủ'];

export const REPORT_REASON_OPTIONS = [
  { value: 'OFFENSIVE_CONTENT', label: 'Nội dung xúc phạm' },
  { value: 'SPAM_AD', label: 'Spam hoặc quảng cáo' },
  { value: 'INAPPROPRIATE_IMAGE', label: 'Hình ảnh không phù hợp' },
  { value: 'FAKE_REVIEW', label: 'Đánh giá giả mạo' },
  { value: 'IRRELEVANT_CONTENT', label: 'Nội dung không liên quan' },
  { value: 'OTHER', label: 'Lý do khác' },
];

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const createInitialMockReviews = () => ({
  nextId: 100,
  dishReviews: [
    {
      id: 1,
      targetType: 'DISH',
      customerId: 1,
      customerName: 'Nguyễn Văn An',
      orderId: 6,
      orderItemId: 61,
      dishId: 1,
      dishName: 'Cơm tấm sườn nướng',
      dishImage: '/database/anh/com-tam-suon.jpg',
      shopId: 1,
      shopName: 'Cơm Tấm Cô Ba',
      rating: 5,
      comment: 'Sườn nướng thơm, cơm dẻo, giao đúng giờ.',
      quickTags: ['Ngon', 'Đúng mô tả'],
      images: [],
      status: 'VISIBLE',
      hideReason: null,
      reply: null,
      reportCount: 0,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 2,
      targetType: 'DISH',
      customerId: 2,
      customerName: 'Trần Thị Bình',
      orderId: 18,
      orderItemId: 181,
      dishId: 3,
      dishName: 'Cơm gà xối mỡ',
      dishImage: '/database/anh/com-ga-xoi-mo.jpg',
      shopId: 1,
      shopName: 'Cơm Tấm Cô Ba',
      rating: 4,
      comment: 'Gà giòn ngon, đóng gói cẩn thận.',
      quickTags: ['Đóng gói tốt'],
      images: [],
      status: 'VISIBLE',
      hideReason: null,
      reply: null,
      reportCount: 0,
      createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ],
  storeReviews: [
    {
      id: 1,
      targetType: 'STORE',
      customerId: 1,
      customerName: 'Nguyễn Văn An',
      orderId: 6,
      shopId: 1,
      shopName: 'Cơm Tấm Cô Ba',
      foodQualityRating: 5,
      serviceRating: 5,
      preparationTimeRating: 4,
      packagingRating: 5,
      descriptionAccuracyRating: 5,
      overallRating: 4.8,
      rating: 4.8,
      comment: 'Quán phục vụ chu đáo, giao nhanh.',
      status: 'VISIBLE',
      hideReason: null,
      reply: null,
      reportCount: 0,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    },
  ],
  reports: [],
  logs: [],
});

let mockReviewStore = createInitialMockReviews();

export const resetMockReviews = () => {
  mockReviewStore = createInitialMockReviews();
};

const getCurrentAuthContext = () => {
  const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
  const s = getMockAdminStore();
  const customer = user ? s.customers.find((c) => c.accountId === user.accountId) : null;
  const seller = user ? s.sellers.find((sel) => sel.accountId === user.accountId) : null;
  const shop = seller ? s.shops.find((sh) => sh.sellerId === seller.id) : null;
  return { user, s, customer, seller, shop };
};

const withEditFlag = (r) => ({
  ...r,
  canEdit: r.status !== 'DELETED' && Date.now() - new Date(r.createdAt).getTime() <= SEVEN_DAYS_MS,
});

export const reviewApi = {
  // ---- Public ----
  async getDishReviews(dishId, params = {}) {
    if (USE_MOCK) {
      let rows = mockReviewStore.dishReviews.filter(
        (r) => Number(r.dishId) === Number(dishId) && r.status === 'VISIBLE'
      );
      const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let sum = 0;
      rows.forEach((r) => {
        dist[r.rating] = (dist[r.rating] || 0) + 1;
        sum += Number(r.rating);
      });
      const summary = {
        averageRating: rows.length > 0 ? Number((sum / rows.length).toFixed(2)) : 0,
        totalReviews: rows.length,
        distribution: dist,
      };
      if (params.rating) rows = rows.filter((r) => Number(r.rating) === Number(params.rating));
      if (params.hasImage === true || params.hasImage === 'true') {
        rows = rows.filter((r) => (r.images || []).length > 0);
      }
      if (params.sort === 'highest') rows = [...rows].sort((a, b) => b.rating - a.rating);
      else if (params.sort === 'lowest') rows = [...rows].sort((a, b) => a.rating - b.rating);
      else rows = [...rows].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      return {
        success: true,
        data: {
          summary,
          items: rows.map(withEditFlag),
          pagination: { page: 1, limit: 10, total: rows.length, totalPages: 1 },
        },
      };
    }
    return axiosClient.get(`/reviews/dish/${dishId}`, { params });
  },

  async getShopReviews(shopId, params = {}) {
    if (USE_MOCK) {
      const storeRows = mockReviewStore.storeReviews.filter(
        (r) => Number(r.shopId) === Number(shopId) && r.status === 'VISIBLE'
      );
      const dishRows = mockReviewStore.dishReviews.filter(
        (r) => Number(r.shopId) === Number(shopId) && r.status === 'VISIBLE'
      );
      const avg = (list, key) => {
        const vals = list.map((x) => x[key]).filter((v) => v !== null && v !== undefined).map(Number);
        return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
      };
      const avgOverall = storeRows.length
        ? avg(storeRows, 'overallRating')
        : dishRows.length
          ? avg(dishRows, 'rating')
          : 0;
      return {
        success: true,
        data: {
          summary: {
            averageRating: avgOverall,
            totalReviews: storeRows.length || dishRows.length,
            totalStoreReviews: storeRows.length,
            totalDishReviews: dishRows.length,
            foodQualityAvg: avg(storeRows, 'foodQualityRating'),
            serviceAvg: avg(storeRows, 'serviceRating'),
            preparationTimeAvg: avg(storeRows, 'preparationTimeRating'),
            packagingAvg: avg(storeRows, 'packagingRating'),
            descriptionAccuracyAvg: avg(storeRows, 'descriptionAccuracyRating'),
          },
          storeReviews: storeRows.map(withEditFlag),
          dishReviews: dishRows.map(withEditFlag),
          pagination: { page: 1, limit: 10, total: storeRows.length, totalPages: 1 },
        },
      };
    }
    return axiosClient.get(`/reviews/shop/${shopId}`, { params });
  },

  // ---- Customer ----
  async getOrderReviewStatus(orderId) {
    if (USE_MOCK) {
      const { s, customer } = getCurrentAuthContext();
      const order = s.orders.find((o) => o.id === Number(orderId));
      if (!order || !customer || Number(order.customerId) !== Number(customer.id)) {
        throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      const reviewedDishIds = mockReviewStore.dishReviews
        .filter((r) => Number(r.orderId) === order.id && r.status !== 'DELETED')
        .map((r) => Number(r.dishId));
      const hasStoreReview = mockReviewStore.storeReviews.some(
        (sr) => Number(sr.orderId) === order.id && sr.status !== 'DELETED'
      );
      const allReviewed =
        order.items.length > 0 && order.items.every((it) => reviewedDishIds.includes(Number(it.dishId)));
      return {
        success: true,
        data: {
          orderId: order.id,
          shopId: order.shopId,
          canReview: order.status === 'COMPLETED',
          reviewedDishIds,
          hasStoreReview,
          isFullyReviewed: allReviewed && hasStoreReview,
        },
      };
    }
    return axiosClient.get(`/reviews/order/${orderId}/status`);
  },

  async uploadImages(files = []) {
    if (USE_MOCK) {
      const urls = Array.from(files).map((f, idx) => `/uploads/reviews/mock_${Date.now()}_${idx}_${f.name || 'img.jpg'}`);
      return { success: true, data: { urls } };
    }
    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('images', file));
    return axiosClient.post('/reviews/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  async createDishReview(payload) {
    if (USE_MOCK) {
      const { s, customer } = getCurrentAuthContext();
      const order = s.orders.find((o) => o.id === Number(payload.orderId));
      if (!order || !customer || order.customerId !== customer.id) {
        throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'COMPLETED') {
        throw createMockHttpError(409, 'Chỉ có thể đánh giá đơn hàng đã giao thành công / hoàn thành', 'ORDER_NOT_COMPLETED');
      }
      const dup = mockReviewStore.dishReviews.find(
        (r) => r.orderId === order.id && r.dishId === Number(payload.dishId)
      );
      if (dup) throw createMockHttpError(409, 'Bạn đã đánh giá món ăn này trong đơn hàng rồi', 'REVIEW_ALREADY_EXISTS');
      const dish = s.dishes.find((d) => d.id === Number(payload.dishId));
      const shop = s.shops.find((sh) => sh.id === order.shopId);
      const id = mockReviewStore.nextId++;
      const now = new Date().toISOString();
      const created = {
        id,
        targetType: 'DISH',
        customerId: customer.id,
        customerName: customer.fullName,
        orderId: order.id,
        orderItemId: id,
        dishId: Number(payload.dishId),
        dishName: dish?.name || 'Món ăn',
        dishImage: dish?.image || null,
        shopId: order.shopId,
        shopName: shop?.name || 'Cửa hàng',
        rating: Number(payload.rating),
        comment: payload.comment || '',
        quickTags: payload.quickTags || [],
        images: (payload.images || []).map((url, idx) => ({ id: id * 10 + idx, imageUrl: url })),
        status: 'VISIBLE',
        hideReason: null,
        reply: null,
        reportCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      mockReviewStore.dishReviews.unshift(created);
      return { success: true, data: withEditFlag(created) };
    }
    return axiosClient.post('/reviews/dishes', payload);
  },

  async updateDishReview(id, payload) {
    if (USE_MOCK) {
      const { customer } = getCurrentAuthContext();
      const target = mockReviewStore.dishReviews.find((r) => r.id === Number(id) && r.status !== 'DELETED');
      if (!target) throw createMockHttpError(404, 'Không tìm thấy đánh giá', 'REVIEW_NOT_FOUND');
      if (!customer || target.customerId !== customer.id) throw createMockHttpError(403, 'Không có quyền', 'FORBIDDEN');
      if (Date.now() - new Date(target.createdAt).getTime() > SEVEN_DAYS_MS) {
        throw createMockHttpError(409, 'Đã quá thời hạn 7 ngày để chỉnh sửa đánh giá này', 'REVIEW_EDIT_EXPIRED');
      }
      if (payload.rating !== undefined) target.rating = Number(payload.rating);
      if (payload.comment !== undefined) target.comment = payload.comment || '';
      if (payload.quickTags !== undefined) target.quickTags = payload.quickTags || [];
      if (payload.images !== undefined) {
        target.images = payload.images.map((url, idx) => ({ id: idx + 1, imageUrl: url }));
      }
      target.updatedAt = new Date().toISOString();
      return { success: true, data: withEditFlag(target) };
    }
    return axiosClient.put(`/reviews/dishes/${id}`, payload);
  },

  async deleteDishReview(id) {
    if (USE_MOCK) {
      const { customer } = getCurrentAuthContext();
      const target = mockReviewStore.dishReviews.find((r) => r.id === Number(id) && r.status !== 'DELETED');
      if (!target) throw createMockHttpError(404, 'Không tìm thấy đánh giá', 'REVIEW_NOT_FOUND');
      if (!customer || target.customerId !== customer.id) throw createMockHttpError(403, 'Không có quyền', 'FORBIDDEN');
      target.status = 'DELETED';
      return { success: true, data: { deleted: true, id: target.id } };
    }
    return axiosClient.delete(`/reviews/dishes/${id}`);
  },

  async createStoreReview(payload) {
    if (USE_MOCK) {
      const { s, customer } = getCurrentAuthContext();
      const order = s.orders.find((o) => o.id === Number(payload.orderId));
      if (!order || !customer || order.customerId !== customer.id) {
        throw createMockHttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (order.status !== 'COMPLETED') {
        throw createMockHttpError(409, 'Chỉ có thể đánh giá đơn hàng đã hoàn thành', 'ORDER_NOT_COMPLETED');
      }
      const dup = mockReviewStore.storeReviews.find((sr) => sr.orderId === order.id && sr.shopId === order.shopId);
      if (dup) throw createMockHttpError(409, 'Bạn đã đánh giá cửa hàng cho đơn hàng này rồi', 'STORE_REVIEW_ALREADY_EXISTS');
      const vals = [
        payload.foodQualityRating,
        payload.serviceRating,
        payload.preparationTimeRating,
        payload.packagingRating,
        payload.descriptionAccuracyRating,
      ].filter((v) => v !== undefined && v !== null);
      const overall =
        payload.overallRating !== undefined
          ? Number(payload.overallRating)
          : vals.length
            ? Number((vals.reduce((a, b) => a + Number(b), 0) / vals.length).toFixed(2))
            : 5;
      const shop = s.shops.find((sh) => sh.id === order.shopId);
      const id = mockReviewStore.nextId++;
      const now = new Date().toISOString();
      const created = {
        id,
        targetType: 'STORE',
        customerId: customer.id,
        customerName: customer.fullName,
        orderId: order.id,
        shopId: order.shopId,
        shopName: shop?.name || 'Cửa hàng',
        foodQualityRating: payload.foodQualityRating ?? null,
        serviceRating: payload.serviceRating ?? null,
        preparationTimeRating: payload.preparationTimeRating ?? null,
        packagingRating: payload.packagingRating ?? null,
        descriptionAccuracyRating: payload.descriptionAccuracyRating ?? null,
        overallRating: overall,
        rating: overall,
        comment: payload.comment || '',
        status: 'VISIBLE',
        hideReason: null,
        reply: null,
        reportCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      mockReviewStore.storeReviews.unshift(created);
      return { success: true, data: withEditFlag(created) };
    }
    return axiosClient.post('/reviews/stores', payload);
  },

  async updateStoreReview(id, payload) {
    if (USE_MOCK) {
      const { customer } = getCurrentAuthContext();
      const target = mockReviewStore.storeReviews.find((r) => r.id === Number(id) && r.status !== 'DELETED');
      if (!target) throw createMockHttpError(404, 'Không tìm thấy đánh giá cửa hàng', 'REVIEW_NOT_FOUND');
      if (!customer || target.customerId !== customer.id) throw createMockHttpError(403, 'Không có quyền', 'FORBIDDEN');
      if (Date.now() - new Date(target.createdAt).getTime() > SEVEN_DAYS_MS) {
        throw createMockHttpError(409, 'Đã quá thời hạn 7 ngày để chỉnh sửa đánh giá này', 'REVIEW_EDIT_EXPIRED');
      }
      Object.assign(target, payload);
      if (payload.overallRating !== undefined) target.rating = Number(payload.overallRating);
      target.updatedAt = new Date().toISOString();
      return { success: true, data: withEditFlag(target) };
    }
    return axiosClient.put(`/reviews/stores/${id}`, payload);
  },

  async deleteStoreReview(id) {
    if (USE_MOCK) {
      const { customer } = getCurrentAuthContext();
      const target = mockReviewStore.storeReviews.find((r) => r.id === Number(id) && r.status !== 'DELETED');
      if (!target) throw createMockHttpError(404, 'Không tìm thấy đánh giá cửa hàng', 'REVIEW_NOT_FOUND');
      if (!customer || target.customerId !== customer.id) throw createMockHttpError(403, 'Không có quyền', 'FORBIDDEN');
      target.status = 'DELETED';
      return { success: true, data: { deleted: true, id: target.id } };
    }
    return axiosClient.delete(`/reviews/stores/${id}`);
  },

  async getMyReviews() {
    if (USE_MOCK) {
      const { customer } = getCurrentAuthContext();
      if (!customer) return { success: true, data: { dishReviews: [], storeReviews: [] } };
      return {
        success: true,
        data: {
          dishReviews: mockReviewStore.dishReviews
            .filter((r) => r.customerId === customer.id && r.status !== 'DELETED')
            .map(withEditFlag),
          storeReviews: mockReviewStore.storeReviews
            .filter((r) => r.customerId === customer.id && r.status !== 'DELETED')
            .map(withEditFlag),
        },
      };
    }
    return axiosClient.get('/reviews/my');
  },

  async reportReview(payload) {
    if (USE_MOCK) {
      const { user } = getCurrentAuthContext();
      const id = mockReviewStore.nextId++;
      const rp = {
        id,
        targetType: payload.targetType || 'DISH',
        reviewId: Number(payload.reviewId),
        reporterId: user?.accountId || 1,
        reporterName: user?.fullName || user?.username || 'Người dùng',
        reporterRole: user?.role || 'CUSTOMER',
        reason: payload.reason,
        description: payload.description || '',
        status: 'PENDING',
        adminNote: '',
        createdAt: new Date().toISOString(),
      };
      mockReviewStore.reports.unshift(rp);
      return { success: true, data: rp };
    }
    return axiosClient.post('/reviews/reports', payload);
  },

  // ---- Seller ----
  async getSellerReviews(params = {}) {
    if (USE_MOCK) {
      const { shop } = getCurrentAuthContext();
      if (!shop) throw createMockHttpError(404, 'Bạn chưa có cửa hàng', 'SHOP_NOT_FOUND');
      const type = params.type || 'ALL';
      let items = [
        ...(type === 'STORE' ? [] : mockReviewStore.dishReviews.filter((r) => r.shopId === shop.id && r.status !== 'DELETED')),
        ...(type === 'DISH' ? [] : mockReviewStore.storeReviews.filter((r) => r.shopId === shop.id && r.status !== 'DELETED')),
      ];
      if (params.rating) items = items.filter((r) => Math.round(Number(r.rating)) === Number(params.rating));
      if (params.keyword) {
        const kw = params.keyword.trim().toLowerCase();
        items = items.filter((r) => (r.dishName || '').toLowerCase().includes(kw));
      }
      const shopInfo = await reviewApi.getShopReviews(shop.id);
      return {
        success: true,
        data: {
          shop: { id: shop.id, name: shop.name },
          summary: shopInfo.data.summary,
          items: items.map(withEditFlag),
          pagination: { page: 1, limit: 15, total: items.length, totalPages: 1 },
        },
      };
    }
    return axiosClient.get('/seller/reviews', { params });
  },

  async replyToReview(reviewId, payload) {
    if (USE_MOCK) {
      const { seller, shop } = getCurrentAuthContext();
      const list = payload.targetType === 'STORE' ? mockReviewStore.storeReviews : mockReviewStore.dishReviews;
      const target = list.find((r) => r.id === Number(reviewId));
      if (!target || !shop || target.shopId !== shop.id) {
        throw createMockHttpError(403, 'Bạn chỉ được phản hồi đánh giá thuộc cửa hàng của mình', 'FORBIDDEN');
      }
      target.reply = {
        id: target.reply?.id || mockReviewStore.nextId++,
        sellerId: seller.id,
        shopId: shop.id,
        sellerName: seller.fullName,
        content: payload.content,
        createdAt: target.reply?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return { success: true, data: target.reply };
    }
    return axiosClient.post(`/seller/reviews/${reviewId}/reply`, payload);
  },

  async updateReply(replyId, content) {
    if (USE_MOCK) {
      const all = [...mockReviewStore.dishReviews, ...mockReviewStore.storeReviews];
      const host = all.find((r) => r.reply?.id === Number(replyId));
      if (!host) throw createMockHttpError(404, 'Không tìm thấy phản hồi', 'REPLY_NOT_FOUND');
      host.reply.content = content;
      host.reply.updatedAt = new Date().toISOString();
      return { success: true, data: host.reply };
    }
    return axiosClient.put(`/seller/reviews/replies/${replyId}`, { content });
  },

  async deleteReply(replyId) {
    if (USE_MOCK) {
      const all = [...mockReviewStore.dishReviews, ...mockReviewStore.storeReviews];
      const host = all.find((r) => r.reply?.id === Number(replyId));
      if (!host) throw createMockHttpError(404, 'Không tìm thấy phản hồi', 'REPLY_NOT_FOUND');
      host.reply = null;
      return { success: true, data: { deleted: true } };
    }
    return axiosClient.delete(`/seller/reviews/replies/${replyId}`);
  },

  // ---- Admin ----
  async adminGetStatistics(params = {}) {
    if (USE_MOCK) {
      const visible = mockReviewStore.dishReviews.filter((r) => r.status === 'VISIBLE');
      const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let sum = 0;
      visible.forEach((r) => {
        dist[r.rating] = (dist[r.rating] || 0) + 1;
        sum += r.rating;
      });
      return {
        success: true,
        data: {
          totalReviews: visible.length,
          averageRating: visible.length ? Number((sum / visible.length).toFixed(2)) : 0,
          rating5Count: dist[5],
          rating4Count: dist[4],
          rating3Count: dist[3],
          rating2Count: dist[2],
          rating1Count: dist[1],
          reportedCount: mockReviewStore.reports.filter((rp) => rp.status === 'PENDING').length,
          distribution: dist,
          series: [
            { period: '2026-12-11', totalReviews: visible.length, averageRating: visible.length ? Number((sum / visible.length).toFixed(2)) : 0 },
          ],
        },
      };
    }
    return axiosClient.get('/admin/reviews/statistics', { params });
  },

  async adminGetReviews(params = {}) {
    if (USE_MOCK) {
      const type = params.type || 'ALL';
      let items = [
        ...(type === 'STORE' ? [] : mockReviewStore.dishReviews),
        ...(type === 'DISH' ? [] : mockReviewStore.storeReviews),
      ].filter((r) => (params.status ? r.status === params.status : r.status !== 'DELETED'));
      if (params.shopId) items = items.filter((r) => Number(r.shopId) === Number(params.shopId));
      if (params.rating) items = items.filter((r) => Math.round(Number(r.rating)) === Number(params.rating));
      if (params.reportedOnly === 'true') {
        const repIds = new Set(mockReviewStore.reports.map((rp) => `${rp.targetType}:${rp.reviewId}`));
        items = items.filter((r) => repIds.has(`${r.targetType}:${r.id}`));
      }
      return {
        success: true,
        data: { items: items.map(withEditFlag), pagination: { page: 1, limit: 15, total: items.length, totalPages: 1 } },
      };
    }
    return axiosClient.get('/admin/reviews', { params });
  },

  async adminModerateReview(reviewId, payload) {
    if (USE_MOCK) {
      const list = payload.targetType === 'STORE' ? mockReviewStore.storeReviews : mockReviewStore.dishReviews;
      const target = list.find((r) => r.id === Number(reviewId));
      if (!target) throw createMockHttpError(404, 'Không tìm thấy đánh giá', 'REVIEW_NOT_FOUND');
      target.status = payload.action === 'HIDE' ? 'HIDDEN' : 'VISIBLE';
      target.hideReason = payload.action === 'HIDE' ? payload.reason : null;
      mockReviewStore.logs.unshift({
        id: mockReviewStore.nextId++,
        targetType: payload.targetType,
        reviewId: target.id,
        adminUsername: 'admin',
        action: payload.action,
        reason: payload.reason,
        createdAt: new Date().toISOString(),
      });
      return { success: true, data: withEditFlag(target) };
    }
    return axiosClient.patch(`/admin/reviews/${reviewId}/moderate`, payload);
  },

  async adminGetModerationLogs(targetType, reviewId) {
    if (USE_MOCK) {
      return {
        success: true,
        data: mockReviewStore.logs.filter((l) => l.targetType === targetType && l.reviewId === Number(reviewId)),
      };
    }
    return axiosClient.get(`/admin/reviews/${targetType}/${reviewId}/logs`);
  },

  async adminGetReports(params = {}) {
    if (USE_MOCK) {
      let rows = mockReviewStore.reports;
      if (params.status) rows = rows.filter((r) => r.status === params.status);
      return {
        success: true,
        data: { items: rows, pagination: { page: 1, limit: 15, total: rows.length, totalPages: 1 } },
      };
    }
    return axiosClient.get('/admin/reviews/reports', { params });
  },

  async adminResolveReport(reportId, payload) {
    if (USE_MOCK) {
      const rp = mockReviewStore.reports.find((r) => r.id === Number(reportId));
      if (!rp) throw createMockHttpError(404, 'Không tìm thấy báo cáo', 'REPORT_NOT_FOUND');
      rp.status = payload.status;
      rp.adminNote = payload.adminNote || '';
      if (payload.hideReview) {
        await reviewApi.adminModerateReview(rp.reviewId, {
          targetType: rp.targetType,
          action: 'HIDE',
          reason: payload.adminNote || 'Ẩn theo báo cáo',
        });
      }
      return { success: true, data: rp };
    }
    return axiosClient.patch(`/admin/reviews/reports/${reportId}`, payload);
  },
};
