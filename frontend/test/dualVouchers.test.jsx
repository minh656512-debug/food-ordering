import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { menuApi } from '../src/api/menuApi';
import { clearSelectedVoucherCode, resetMockPromotionStore } from '../src/api/promotionApi';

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

const loginAdmin = () => {
  localStorage.setItem('accessToken', 'mock-admin-token');
  localStorage.setItem(
    'currentUser',
    JSON.stringify({
      accountId: 1,
      username: 'admin',
      role: 'ADMIN',
      fullName: 'Quản trị viên',
    })
  );
};

const loginSeller1 = () => {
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

const loginCustomer = () => {
  localStorage.setItem('accessToken', 'mock-cust-token');
  localStorage.setItem(
    'currentUser',
    JSON.stringify({
      accountId: 4,
      username: 'kh_chau',
      role: 'CUSTOMER',
      fullName: 'Lê Minh Châu',
    })
  );
};

describe('Hệ thống Voucher hai nguồn (Sàn FoodOrder VN & Cửa hàng)', () => {
  beforeEach(async () => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    clearSelectedVoucherCode();
    resetMockPromotionStore();
    await menuApi.clearCart();
  });

  afterEach(() => {
    localStorage.clear();
    clearSelectedVoucherCode();
    resetMockPromotionStore();
  });

  it('Admin /admin/promotions hiển thị 6 KPI, nguồn chi phí SÀN FOODORDER VN, tạo voucher sàn và xem đối soát', async () => {
    loginAdmin();
    renderApp('/admin/promotions');

    expect(await screen.findByText('Quản lý khuyến mãi & Voucher')).toBeInTheDocument();
    expect(await screen.findByText('FOODORDER50')).toBeInTheDocument();

    // 6 KPI cards
    expect(screen.getByText('Tổng voucher sàn')).toBeInTheDocument();
    expect(screen.getAllByText('Đang hoạt động').length).toBeGreaterThan(0);
    expect(screen.getByText('Sắp diễn ra')).toBeInTheDocument();
    expect(screen.getByText('Đã hết hạn')).toBeInTheDocument();
    expect(screen.getByText('Tổng lượt sử dụng')).toBeInTheDocument();
    expect(screen.getByText('Chi phí sàn tài trợ')).toBeInTheDocument();

    // Mở modal Tạo voucher sàn
    fireEvent.click(screen.getByRole('button', { name: /Tạo voucher sàn/i }));
    expect(await screen.findByText('Bên chịu chi phí: SÀN FOODORDER VN')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Tên chương trình/i), {
      target: { value: 'Siêu tiệc Sàn Cuối Tuần' },
    });
    fireEvent.change(screen.getByLabelText(/Mã voucher/i), {
      target: { value: 'SANCUOITUAN' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Tạo voucher sàn' }).at(-1));

    await waitFor(() => {
      expect(screen.getByText('SANCUOITUAN')).toBeInTheDocument();
    });

    // Chuyển sang tab Đối soát chi phí sàn
    fireEvent.click(screen.getByRole('button', { name: /Đối soát chi phí sàn/i }));
    expect(await screen.findByText('Chi phí sàn theo từng chương trình')).toBeInTheDocument();
  });

  it('Seller /seller/promotions hiển thị 5 KPI, cố định CỬA HÀNG CỦA BẠN, không cho tạo voucher toàn sàn', async () => {
    loginSeller1();
    renderApp('/seller/promotions');

    expect(await screen.findByText('Quản lý voucher cửa hàng')).toBeInTheDocument();
    expect(await screen.findByText('COMTAM20')).toBeInTheDocument();

    // 5 KPI cards
    expect(screen.getByText('Tổng voucher cửa hàng')).toBeInTheDocument();
    expect(screen.getByText('Tiền quán đã tài trợ')).toBeInTheDocument();

    // Không hiển thị mã voucher sàn trong danh sách quản lý của Seller
    expect(screen.queryByText('FOODORDER50')).toBeNull();

    // Mở modal Tạo voucher cửa hàng
    fireEvent.click(screen.getByRole('button', { name: /Tạo voucher cửa hàng/i }));
    expect(await screen.findByText('Bên chịu chi phí: CỬA HÀNG CỦA BẠN')).toBeInTheDocument();
    expect(screen.queryByText('Toàn sàn FoodOrder VN')).toBeNull();
    expect(screen.queryByText('ALL_PLATFORM')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Tên voucher/i), {
      target: { value: 'Giảm riêng Cơm Tấm' },
    });
    fireEvent.change(screen.getByLabelText(/Mã voucher/i), {
      target: { value: 'COMTAM25' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Tạo voucher cửa hàng' }).at(-1));

    await waitFor(() => {
      expect(screen.getByText('COMTAM25')).toBeInTheDocument();
    });

    // Chuyển sang tab Đối soát chi phí voucher của Seller
    fireEvent.click(screen.getByRole('button', { name: /Đối soát chi phí voucher/i }));
    expect(await screen.findByText('Chi phí từng voucher cửa hàng')).toBeInTheDocument();
  });

  it('Khách hàng phân biệt Voucher sàn vs Voucher cửa hàng và kết hợp FOODORDER50 + COMTAM20 khi thanh toán', async () => {
    loginCustomer();

    // 1. Trang /promotions hiển thị nhãn rõ ràng giữa Voucher sàn và Voucher cửa hàng
    const promoView = renderApp('/promotions');
    expect((await screen.findAllByText('Voucher sàn')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Voucher cửa hàng').length).toBeGreaterThan(0);
    expect(screen.getAllByText('FOODORDER50').length).toBeGreaterThan(0);
    expect(screen.getAllByText('COMTAM20').length).toBeGreaterThan(0);
    promoView.unmount();

    // 2. Thêm 4 phần Cơm gà xối mỡ (4 x 50.000đ = 200.000đ) -> Checkout áp dụng đồng thời 2 mã
    await menuApi.addToCart({ dishId: 3, quantity: 4 });
    renderApp('/checkout');

    const input = await screen.findByLabelText('Nhập mã giảm giá');
    fireEvent.change(input, { target: { value: 'FOODORDER50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    expect(await screen.findByText(/Đã giảm 50\.000 ₫ · Sàn FoodOrder VN tài trợ/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nhập mã giảm giá'), { target: { value: 'COMTAM20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    expect(await screen.findByText(/Đã giảm 30\.000 ₫ · Cửa hàng tài trợ/i)).toBeInTheDocument();
    expect(screen.getByText(/Voucher sàn FOODORDER50/i)).toBeInTheDocument();
    expect(screen.getByText(/Voucher cửa hàng COMTAM20/i)).toBeInTheDocument();

    // Đặt hàng COD -> kiểm tra OrderDetailPage tách bạch 2 nguồn giảm giá
    fireEvent.click(screen.getByText('Tiền mặt khi nhận hàng (COD)'));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt hàng/i }));

    expect(await screen.findByText(/Voucher sàn \(FOODORDER50\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Voucher cửa hàng \(COMTAM20\)/i)).toBeInTheDocument();
    expect(screen.getByText('-50.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('-30.000 ₫')).toBeInTheDocument();
  });
});
