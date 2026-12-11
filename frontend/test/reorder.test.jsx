import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { getMockAdminStore } from '../src/mocks/mockSessionStore';
import { menuApi } from '../src/api/menuApi';
import { orderApi } from '../src/api/orderApi';

const CUSTOMER_AN = {
  accountId: 2,
  username: 'kh_an',
  role: 'CUSTOMER',
  fullName: 'Nguyễn Văn An',
};

const loginAsCustomer = () => {
  localStorage.setItem('accessToken', 'mock-token-2');
  localStorage.setItem('currentUser', JSON.stringify(CUSTOMER_AN));
};

const renderApp = (route = '/orders') =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );

describe('Chức năng Mua lại trong Lịch sử đơn hàng (/orders)', () => {
  beforeEach(async () => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    loginAsCustomer();
    await menuApi.clearCart();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await menuApi.clearCart();
    localStorage.clear();
  });

  it('chỉ hiển thị nút Mua lại đối với đơn đã hoàn thành, luôn có nút Xem chi tiết', async () => {
    renderApp('/orders');

    expect(await screen.findByText('Đơn hàng #7')).toBeInTheDocument();
    // Đơn #7 (COMPLETED, customer 1) có cả Xem chi tiết và Mua lại
    const card7 = screen.getByText('Đơn hàng #7').closest('article');
    expect(within(card7).getByRole('link', { name: /Xem chi tiết/i })).toBeInTheDocument();
    expect(within(card7).getByRole('button', { name: /Mua lại/i })).toBeInTheDocument();

    // Đơn #1 (PENDING), #4 (PREPARING), #16 (CANCELLED) chỉ có Xem chi tiết, KHÔNG có Mua lại
    const card1 = screen.getByText('Đơn hàng #1').closest('article');
    expect(within(card1).getByRole('link', { name: /Xem chi tiết/i })).toBeInTheDocument();
    expect(within(card1).queryByRole('button', { name: /Mua lại/i })).not.toBeInTheDocument();

    const card16 = screen.getByText('Đơn hàng #16').closest('article');
    expect(within(card16).queryByRole('button', { name: /Mua lại/i })).not.toBeInTheDocument();
  });

  it('mua lại đơn hoàn thành đầy đủ món còn bán: thêm vào giỏ, chuyển sang /cart và KHÔNG tự tạo đơn mới', async () => {
    const spyPlaceOrder = vi.spyOn(orderApi, 'placeOrder');
    renderApp('/orders');

    expect(await screen.findByText('Đơn hàng #7')).toBeInTheDocument();
    const card7 = screen.getByText('Đơn hàng #7').closest('article');
    fireEvent.click(within(card7).getByRole('button', { name: /Mua lại/i }));

    expect(await screen.findByRole('heading', { name: 'Giỏ hàng của bạn' })).toBeInTheDocument();
    expect(screen.getByText(/Mua lại thành công đơn hàng #7/i)).toBeInTheDocument();
    expect(screen.getByText('Bún chả Hà Nội')).toBeInTheDocument();
    expect(spyPlaceOrder).not.toHaveBeenCalled();
  });

  it('mua lại đơn có món hết hàng và món đổi giá: thêm món hợp lệ, hiển thị cảnh báo ở giỏ hàng và giữ món cũ trong giỏ', async () => {
    const store = getMockAdminStore();
    // Giỏ hàng đang có sẵn 1 Nước chanh (shop 1)
    await menuApi.addToCart({ dishId: 7, quantity: 1 });

    // Đơn #17 gồm dish 1 (Cơm tấm sườn nướng) & dish 8 (Trà đào cam sả) -> làm dish 8 hết hàng và dish 1 đổi giá
    const dish1 = store.dishes.find((d) => d.id === 1);
    const dish8 = store.dishes.find((d) => d.id === 8);
    const origPrice1 = dish1.price;
    const origStatus8 = dish8.status;
    dish1.price = 52000;
    dish8.status = 'UNAVAILABLE';

    try {
      renderApp('/orders');
      expect(await screen.findByText('Đơn hàng #17')).toBeInTheDocument();
      const card17 = screen.getByText('Đơn hàng #17').closest('article');
      fireEvent.click(within(card17).getByRole('button', { name: /Mua lại/i }));

      expect(await screen.findByRole('heading', { name: 'Giỏ hàng của bạn' })).toBeInTheDocument();
      // Món cũ Nước chanh vẫn còn trong giỏ
      expect(screen.getByText('Nước chanh')).toBeInTheDocument();
      expect(screen.getByText('Cơm tấm sườn nướng')).toBeInTheDocument();
      // Thông báo món bỏ qua + thay đổi giá
      expect(screen.getByText(/Trà đào cam sả \(Món ăn đã hết hàng\)/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Giá món ăn đã thay đổi/i).length).toBeGreaterThan(0);
    } finally {
      dish1.price = origPrice1;
      dish8.status = origStatus8;
    }
  });

  it('cửa hàng ngừng hoạt động hoặc giỏ đang chứa món cửa hàng khác -> báo lỗi rõ ràng, giữ nguyên giỏ cũ', async () => {
    const store = getMockAdminStore();
    // Giỏ đang có món từ shop 2 (Phở bò tái, dish 11)
    await menuApi.addToCart({ dishId: 11, quantity: 1 });

    renderApp('/orders');
    expect(await screen.findByText('Đơn hàng #7')).toBeInTheDocument();
    const card7 = screen.getByText('Đơn hàng #7').closest('article');
    fireEvent.click(within(card7).getByRole('button', { name: /Mua lại/i }));

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(/Giỏ hàng chỉ được chứa|cửa hàng khác/i);

    // Xóa giỏ hàng và cho shop 1 CLOSED -> báo "Cửa hàng đã ngừng hoạt động"
    await menuApi.clearCart();
    const shop1 = store.shops.find((s) => s.id === 1);
    const origShopStatus = shop1.status;
    shop1.status = 'CLOSED';
    try {
      fireEvent.click(within(card7).getByRole('button', { name: /Mua lại/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Cửa hàng đã ngừng hoạt động/i);
    } finally {
      shop1.status = origShopStatus;
    }
  });
});
