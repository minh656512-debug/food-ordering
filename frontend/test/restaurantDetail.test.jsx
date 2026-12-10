import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { getMockAdminStore } from '../src/mocks/mockSessionStore';
import RestaurantDishGrid from '../src/components/restaurant/RestaurantDishGrid';

describe('RestaurantDetailPage', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
  });

  afterEach(() => {
    vi.doUnmock('../src/api/axiosClient');
    vi.resetModules();
  });

  it('hiển thị đầy đủ thông tin nhà hàng, thực đơn, đánh giá và mở modal chi tiết món', async () => {
    render(
      <MemoryRouter initialEntries={['/restaurants/1']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Cơm Tấm Cô Ba' })).toBeInTheDocument();
    expect(screen.getByText(/25 Tạ Quang Bửu/)).toBeInTheDocument();
    expect(screen.getByText('Đánh giá từ khách hàng')).toBeInTheDocument();
    expect((await screen.findAllByText('Cơm tấm sườn nướng')).length).toBeGreaterThan(0);

    // Tìm món ăn trong nhà hàng
    const searchInput = screen.getByLabelText('Tìm món ăn trong nhà hàng');
    fireEvent.change(searchInput, { target: { value: 'Bún chả' } });
    expect(screen.getByText('Bún chả Hà Nội')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thêm Nước chanh vào giỏ hàng/i })).toBeNull();

    // Xóa tìm kiếm và mở modal chi tiết món
    fireEvent.change(searchInput, { target: { value: '' } });
    const dishTitle = (await screen.findAllByText('Cơm tấm sườn nướng'))[0];
    fireEvent.click(dishTitle);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Ghi chú cho nhà hàng')).toBeInTheDocument();
  });

  it('cho phép khách hàng đã đăng nhập thêm món vào giỏ hàng ngay trên trang nhà hàng', async () => {
    localStorage.setItem('accessToken', 'mock-token');
    localStorage.setItem(
      'currentUser',
      JSON.stringify({ accountId: 2, username: 'kh_an', role: 'CUSTOMER', fullName: 'Nguyễn Văn An' })
    );

    render(
      <MemoryRouter initialEntries={['/restaurants/1']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Cơm Tấm Cô Ba' })).toBeInTheDocument();
    const addButtons = await screen.findAllByRole('button', { name: /Thêm Cơm tấm sườn nướng vào giỏ hàng/i });
    fireEvent.click(addButtons[0]);

    expect(await screen.findByText(/Đã thêm "Cơm tấm sườn nướng" vào giỏ hàng/)).toBeInTheDocument();
  });

  it('báo không tìm thấy nhà hàng khi id không hợp lệ hoặc chưa được duyệt', async () => {
    render(
      <MemoryRouter initialEntries={['/restaurants/999']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Không tìm thấy nhà hàng' })).toBeInTheDocument();
  });

  it('bấm trực tiếp vào ShopCard trên trang chủ chuyển sang trang chi tiết nhà hàng và hiển thị thực đơn', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const shopHeading = await screen.findByText('Phở Gia Truyền & Trà Sữa');
    fireEvent.click(shopHeading);

    expect(
      await screen.findByRole('heading', { name: 'Phở Gia Truyền & Trà Sữa' })
    ).toBeInTheDocument();
    expect(screen.getByText(/102 Xuân Thủy/)).toBeInTheDocument();
    expect((await screen.findAllByText('Phở bò tái')).length).toBeGreaterThan(0);
  });

  it('tự động fallback sang API thật cũ (/shops/:id, /dishes?shopId) khi backend trả về 404 NOT_FOUND cho /restaurants/:id', async () => {
    vi.resetModules();
    const mockGet = vi.fn(async (url) => {
      if (url.startsWith('/restaurants/')) {
        throw {
          success: false,
          errorCode: 'NOT_FOUND',
          message: `Không tìm thấy GET ${url}`,
        };
      }
      if (url === '/shops/3') {
        return {
          success: true,
          data: {
            id: 3,
            name: 'Bún Bò Huế Gia Truyền',
            address: 'Thôn Bầu, Xã Vĩnh Thanh',
            phone: '0987654321',
            description: 'Loại hình: Cơm & Món mặn.',
            openingHours: '07:00 - 21:00',
            status: 'OPEN',
          },
        };
      }
      if (url === '/dishes') {
        return {
          success: true,
          data: {
            items: [
              {
                id: 301,
                name: 'Bún bò Huế đặc biệt',
                description: 'Nước dùng đậm đà',
                price: 55000,
                status: 'AVAILABLE',
                category: { id: 2, name: 'Bún - Phở - Mì' },
                shop: { id: 3, name: 'Bún Bò Huế Gia Truyền', address: 'Thôn Bầu, Xã Vĩnh Thanh', openingHours: '07:00 - 21:00' },
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
          },
        };
      }
      if (url === '/reviews/dish/301') {
        return {
          success: true,
          data: [
            {
              id: 77,
              rating: 5,
              comment: 'Ngon chuẩn vị Huế',
              createdAt: '2026-12-09T10:00:00Z',
              customer: { id: 5, fullName: 'Minh Anh' },
            },
          ],
        };
      }
      return { success: true, data: [] };
    });

    vi.doMock('../src/api/axiosClient', () => ({
      USE_MOCK: false,
      default: { get: mockGet, post: vi.fn(), delete: vi.fn() },
    }));

    const { restaurantApi } = await import('../src/api/restaurantApi');
    const [shopRes, dishRes, catRes, reviewRes] = await Promise.all([
      restaurantApi.getRestaurantById(3),
      restaurantApi.getRestaurantDishes(3),
      restaurantApi.getRestaurantCategories(3),
      restaurantApi.getRestaurantReviews(3),
    ]);

    expect(shopRes.data.name).toBe('Bún Bò Huế Gia Truyền');
    expect(shopRes.data.totalDishes).toBe(1);
    expect(dishRes.data).toHaveLength(1);
    expect(dishRes.data[0].name).toBe('Bún bò Huế đặc biệt');
    expect(catRes.data).toHaveLength(1);
    expect(catRes.data[0].name).toBe('Bún - Phở - Mì');
    expect(reviewRes.data.summary.totalReviews).toBe(1);
    expect(reviewRes.data.items[0].comment).toBe('Ngon chuẩn vị Huế');
  });

  it('vẫn hiển thị chi tiết nhà hàng và thông báo thân thiện khi nhà hàng mới chưa có món ăn', async () => {
    const store = getMockAdminStore();
    const emptyShop = {
      id: 888,
      name: 'Quán Mới Khai Trương',
      address: '123 Cầu Giấy, Hà Nội',
      phone: '0911222333',
      description: 'Quán mới mở đang chuẩn bị thực đơn',
      openingHours: '08:00 - 21:00',
      status: 'OPEN',
    };
    store.shops.push(emptyShop);

    try {
      render(
        <MemoryRouter initialEntries={['/restaurants/888']}>
          <ToastProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      );

      expect(await screen.findByRole('heading', { name: 'Quán Mới Khai Trương' })).toBeInTheDocument();
      expect(await screen.findByText('Nhà hàng hiện chưa cập nhật món ăn')).toBeInTheDocument();
    } finally {
      store.shops = store.shops.filter((s) => s.id !== 888);
    }
  });

  it('RestaurantDishGrid vẫn hiển thị món ăn chưa phân loại danh mục khi không lọc', () => {
    render(
      <MemoryRouter>
        <RestaurantDishGrid
          dishes={[
            {
              id: 501,
              name: 'Món đặc sản chưa gắn danh mục',
              price: 65000,
              status: 'AVAILABLE',
              categoryId: null,
              category: null,
            },
          ]}
          categories={[]}
          popularDishes={[]}
          isFiltering={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Thực đơn nhà hàng')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Món đặc sản chưa gắn danh mục' })
    ).toBeInTheDocument();
  });
});
