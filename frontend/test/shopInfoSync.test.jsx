import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { getMockAdminStore } from '../src/mocks/mockSessionStore';
import { initialMockDb } from '../src/mocks/mockDatabase';

const renderApp = (route) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );

const loginAsMockSeller = () => {
  localStorage.setItem('accessToken', 'mock-seller-token');
  localStorage.setItem(
    'currentUser',
    JSON.stringify({
      accountId: 5,
      username: 'nb_hung',
      role: 'SELLER',
      fullName: 'Phạm Quốc Hùng',
    })
  );
};

describe('ShopInfoPage -> Đồng bộ thông tin cửa hàng sang phía Khách hàng', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
  });

  afterEach(() => {
    vi.doUnmock('../src/api/axiosClient');
    vi.resetModules();
    localStorage.clear();
    const store = getMockAdminStore();
    const originalShop1 = initialMockDb.shops.find((s) => s.id === 1);
    const targetShop1 = store.shops.find((s) => s.id === 1);
    if (originalShop1 && targetShop1) {
      Object.assign(targetShop1, { ...originalShop1 });
    }
  });

  it('chủ quán sửa toàn bộ thông tin + ảnh và lưu -> trang chủ khách hàng & trang chi tiết nhà hàng hiển thị ngay dữ liệu mới', async () => {
    loginAsMockSeller();

    const sellerView = renderApp('/seller/shop-info');

    const nameInput = await screen.findByLabelText(/Tên cửa hàng/i);
    const phoneInput = screen.getByLabelText(/Số điện thoại liên hệ/i);
    const addressInput = screen.getByLabelText(/Địa chỉ cửa hàng/i);
    const openInput = screen.getByLabelText('Giờ mở cửa');
    const closeInput = screen.getByLabelText('Giờ đóng cửa');
    const descInput = screen.getByLabelText(/Mô tả cửa hàng/i);

    fireEvent.change(nameInput, { target: { value: 'Cơm Tấm Cô Ba Phiên Bản Mới' } });
    fireEvent.change(phoneInput, { target: { value: '024 3000 0999' } });
    fireEvent.change(addressInput, { target: { value: '99 Đại Cồ Việt, Hai Bà Trưng, Hà Nội' } });
    fireEvent.change(openInput, { target: { value: '06:30' } });
    fireEvent.change(closeInput, { target: { value: '22:30' } });
    fireEvent.change(descInput, { target: { value: 'Sườn nướng than hoa, giao siêu tốc trong 20 phút.' } });

    const coverFile = new File(['cover-binary'], 'cover.png', { type: 'image/png' });
    const avatarFile = new File(['avatar-binary'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Đổi ảnh bìa'), { target: { files: [coverFile] } });
    fireEvent.change(screen.getByLabelText('Đổi ảnh đại diện'), { target: { files: [avatarFile] } });

    await waitFor(() => {
      expect(screen.getByAltText('Ảnh bìa quán')).toBeInTheDocument();
      expect(screen.getByAltText('Cơm Tấm Cô Ba Phiên Bản Mới')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    expect(
      await screen.findByText('Đã lưu thông tin cửa hàng thành công')
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Số điện thoại liên hệ/i)).toHaveValue('02430000999');

    sellerView.unmount();

    // 2. Sang trang chủ khách hàng (/) kiểm tra ShopCard đã cập nhật ngay
    localStorage.removeItem('accessToken');
    localStorage.removeItem('currentUser');

    const homeView = renderApp('/');
    expect(await screen.findByText('Cơm Tấm Cô Ba Phiên Bản Mới')).toBeInTheDocument();
    expect(screen.getByText('99 Đại Cồ Việt, Hai Bà Trưng, Hà Nội')).toBeInTheDocument();
    expect(screen.getByText('06:30 - 22:30')).toBeInTheDocument();
    expect(
      screen.getByText('Sườn nướng than hoa, giao siêu tốc trong 20 phút.')
    ).toBeInTheDocument();
    expect(
      screen.getByAltText('Ảnh bìa Cơm Tấm Cô Ba Phiên Bản Mới')
    ).toBeInTheDocument();
    expect(
      screen.getByAltText('Ảnh đại diện Cơm Tấm Cô Ba Phiên Bản Mới')
    ).toBeInTheDocument();

    // 3. Bấm vào cửa hàng để sang /restaurants/1 -> kiểm tra RestaurantHero & RestaurantInfo
    fireEvent.click(screen.getByText('Cơm Tấm Cô Ba Phiên Bản Mới'));
    expect(
      await screen.findByRole('heading', { name: 'Cơm Tấm Cô Ba Phiên Bản Mới' })
    ).toBeInTheDocument();
    expect(screen.getByText('99 Đại Cồ Việt, Hai Bà Trưng, Hà Nội')).toBeInTheDocument();
    expect(screen.getByText('02430000999')).toBeInTheDocument();
    expect(screen.getByText('06:30 - 22:30')).toBeInTheDocument();
    homeView.unmount();
  });

  it('chủ quán bật trạng thái Tạm nghỉ (CLOSED) -> quán ẩn khỏi trang chủ và hiện cảnh báo đóng cửa ở trang chi tiết', async () => {
    loginAsMockSeller();
    const sellerView = renderApp('/seller/shop-info');

    const toggleSwitch = await screen.findByRole('switch');
    expect(toggleSwitch).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggleSwitch);

    expect(await screen.findByText('Cửa hàng đã tạm nghỉ')).toBeInTheDocument();
    sellerView.unmount();

    localStorage.removeItem('accessToken');
    localStorage.removeItem('currentUser');

    const homeView = renderApp('/');
    await screen.findByText('Phở Gia Truyền & Trà Sữa');
    expect(screen.queryByText('Cơm Tấm Cô Ba')).toBeNull();
    homeView.unmount();

    const detailView = renderApp('/restaurants/1');
    expect(
      await screen.findByText(/Nhà hàng hiện đang đóng cửa hoặc tạm ngừng nhận đơn/i)
    ).toBeInTheDocument();
    detailView.unmount();
  });

  it('hiển thị thông báo lỗi rõ ràng trên form khi chủ quán nhập số điện thoại không hợp lệ', async () => {
    loginAsMockSeller();
    const view = renderApp('/seller/shop-info');

    const phoneInput = await screen.findByLabelText(/Số điện thoại liên hệ/i);
    fireEvent.change(phoneInput, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Số điện thoại không hợp lệ/i);
    view.unmount();
  });

  it('ở chế độ API thật (USE_MOCK: false), updateMyShop gọi PUT /seller/shop chuẩn hóa và getShops/getRestaurantById trả về đầy đủ media mới', async () => {
    vi.resetModules();

    let serverShop = {
      id: 10,
      name: 'Bún Bò Huế Gia Truyền',
      address: 'Thôn Bầu, Xã Vĩnh Thanh',
      phone: '0987654321',
      description: 'Quán cũ',
      openingHours: '07:00 - 21:00',
      status: 'OPEN',
    };

    const mockPut = vi.fn(async (url, body) => {
      if (url === '/seller/shop') {
        serverShop = { ...serverShop, ...body };
        return {
          success: true,
          message: 'Cập nhật cửa hàng thành công',
          data: serverShop,
        };
      }
      return { success: true, data: body };
    });

    const mockGet = vi.fn(async (url) => {
      if (url === '/shops') {
        return {
          success: true,
          data: {
            items: [serverShop],
            pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
          },
        };
      }
      if (url === '/restaurants/10') {
        return {
          success: true,
          data: {
            ...serverShop,
            coverImage: serverShop.coverImage ?? null,
            logoImage: serverShop.avatar ?? null,
            prepTime: '15 - 25 phút',
            deliveryFee: 0,
            averageRating: 0,
            reviewCount: 0,
            totalDishes: 0,
            availableDishes: 0,
          },
        };
      }
      return { success: true, data: [] };
    });

    const mockPost = vi.fn(async (url, body) => {
      if (url === '/uploads/base64') {
        const suffix = body?.prefix === 'shop-cover' ? 'cover-10.jpg' : 'avatar-10.jpg';
        return {
          success: true,
          message: 'Tải ảnh thành công',
          data: { url: `/uploads/media/${suffix}` },
        };
      }
      return { success: true, data: body };
    });

    vi.doMock('../src/api/axiosClient', () => ({
      USE_MOCK: false,
      default: { get: mockGet, put: mockPut, patch: vi.fn(), post: mockPost, delete: vi.fn() },
    }));

    const { sellerApi } = await import('../src/api/sellerApi');
    const { menuApi } = await import('../src/api/menuApi');
    const { restaurantApi } = await import('../src/api/restaurantApi');

    const updateRes = await sellerApi.updateMyShop({
      name: '  Bún Bò Huế Gia Truyền Mới  ',
      address: 'Số 10 Thôn Bầu, Đông Anh, Hà Nội',
      phone: '098 765 4321',
      description: 'Nước dùng xương hầm 12 giờ',
      openingHours: '06:00 - 22:00',
      avatar: 'data:image/jpeg;base64,avatar-10',
      cover: 'data:image/jpeg;base64,cover-10',
    });

    expect(mockPost).toHaveBeenCalledWith('/uploads/base64', {
      dataUrl: 'data:image/jpeg;base64,avatar-10',
      prefix: 'shop-avatar',
    });
    expect(mockPost).toHaveBeenCalledWith('/uploads/base64', {
      dataUrl: 'data:image/jpeg;base64,cover-10',
      prefix: 'shop-cover',
    });
    expect(mockPut).toHaveBeenCalledWith('/seller/shop', {
      name: 'Bún Bò Huế Gia Truyền Mới',
      address: 'Số 10 Thôn Bầu, Đông Anh, Hà Nội',
      phone: '0987654321',
      description: 'Nước dùng xương hầm 12 giờ',
      openingHours: '06:00 - 22:00',
      avatar: '/uploads/media/avatar-10.jpg',
      coverImage: '/uploads/media/cover-10.jpg',
    });
    expect(updateRes.data.name).toBe('Bún Bò Huế Gia Truyền Mới');

    const shopsRes = await menuApi.getShops({ limit: 50 });
    expect(shopsRes.data.items[0].name).toBe('Bún Bò Huế Gia Truyền Mới');
    expect(shopsRes.data.items[0].coverImage).toBe('/uploads/media/cover-10.jpg');
    expect(shopsRes.data.items[0].avatar).toBe('/uploads/media/avatar-10.jpg');

    const detailRes = await restaurantApi.getRestaurantById(10);
    expect(detailRes.data.name).toBe('Bún Bò Huế Gia Truyền Mới');
    expect(detailRes.data.phone).toBe('0987654321');
    expect(detailRes.data.coverImage).toBe('/uploads/media/cover-10.jpg');
    expect(detailRes.data.avatar).toBe('/uploads/media/avatar-10.jpg');
  });
});
