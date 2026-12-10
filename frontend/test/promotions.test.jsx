import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { menuApi } from '../src/api/menuApi';
import { orderApi } from '../src/api/orderApi';
import { clearSelectedVoucherCode, resetMockPromotionStore } from '../src/api/promotionApi';
import { getMockAdminStore } from '../src/mocks/mockSessionStore';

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

describe('Trang Ưu đãi (/promotions), Checkout & Admin Khuyến mãi', () => {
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

  it('khách chưa đăng nhập xem trang Ưu đãi đầy đủ và bấm Lưu mã chuyển hướng sang trang Đăng nhập', async () => {
    renderApp('/promotions');

    expect(await screen.findByText(/Ưu đãi hấp dẫn/i)).toBeInTheDocument();
    expect((await screen.findAllByText('FOOD50')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('FREESHIP20').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Ưu đãi nhà hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ưu đãi sắp kết thúc' })).toBeInTheDocument();
    expect(screen.queryByText('EXPIRED50')).toBeNull();

    expect(
      screen.getByText('Đăng nhập để xem và lưu trữ voucher của riêng bạn')
    ).toBeInTheDocument();

    const saveButtons = screen.getAllByRole('button', { name: 'Lưu mã' });
    fireEvent.click(saveButtons[0]);

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('khách đăng nhập lưu voucher, lọc danh mục, mở modal chi tiết và quản lý tại Voucher của tôi', async () => {
    loginCustomer();
    renderApp('/promotions');

    expect((await screen.findAllByText('FOOD50')).length).toBeGreaterThan(0);

    // Lưu mã đầu tiên (FOOD50)
    const saveButtons = screen.getAllByRole('button', { name: 'Lưu mã' });
    fireEvent.click(saveButtons[0]);
    expect(await screen.findByText(/Đã lưu mã FOOD50 vào ví voucher/i)).toBeInTheDocument();

    // Lọc danh mục Miễn phí giao hàng
    fireEvent.click(screen.getByRole('button', { name: 'Miễn phí giao hàng' }));
    const voucherListEl = document.getElementById('voucher-list');
    expect(voucherListEl?.textContent).toContain('FREESHIP20');
    expect(voucherListEl?.textContent).not.toContain('GIAM25K');

    // Mở modal chi tiết voucher
    fireEvent.click(screen.getAllByText('Miễn phí giao hàng toàn thành phố')[0]);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Điều kiện & Điều khoản:')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đóng chi tiết voucher'));

    // Chuyển sang tab Voucher của tôi
    fireEvent.click(screen.getByRole('button', { name: 'Voucher của tôi' }));
    expect((await screen.findAllByText('FOOD50')).length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: /Chưa sử dụng/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Đã sử dụng/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Hết hạn/ })).toBeInTheDocument();
  });

  it('Checkout kiểm tra điều kiện mã (không tồn tại, hết hạn, chưa đủ tối thiểu, sai quán, hết lượt), áp dụng thành công, đặt đơn và hủy hoàn lượt', async () => {
    loginCustomer();

    // Thêm 1 phần Cơm tấm sườn nướng (45.000đ) vào giỏ hàng shop 1
    await menuApi.addToCart({ dishId: 1, quantity: 1 });

    const view = renderApp('/checkout');
    const codeInput = await screen.findByLabelText('Nhập mã giảm giá');
    const applyBtn = screen.getByRole('button', { name: 'Áp dụng' });

    // 1. Mã không tồn tại
    fireEvent.change(codeInput, { target: { value: 'KHONGTONTAI' } });
    fireEvent.click(applyBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã giảm giá không tồn tại');

    // 2. Mã hết hạn
    fireEvent.change(codeInput, { target: { value: 'EXPIRED50' } });
    fireEvent.click(applyBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã giảm giá đã hết hạn sử dụng');

    // 3. Mã hết lượt
    fireEvent.change(codeInput, { target: { value: 'HETLUOT10' } });
    fireEvent.click(applyBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã giảm giá đã hết lượt sử dụng');

    // 4. Mã chỉ áp dụng cho nhà hàng 2
    fireEvent.change(codeInput, { target: { value: 'COMBOPHO35' } });
    fireEvent.click(applyBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mã giảm giá này chỉ áp dụng cho nhà hàng được chỉ định'
    );

    // 5. Đơn hàng 45.000đ chưa đủ tối thiểu 60.000đ cho FOOD50
    fireEvent.change(codeInput, { target: { value: 'FOOD50' } });
    fireEvent.click(applyBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Đơn hàng tối thiểu 60\.000đ/);

    view.unmount();

    // Thêm tiếp 2 phần -> tổng 3 x 45.000 = 135.000đ, áp dụng FOOD50 giảm 40.000đ còn 95.000đ
    await menuApi.addToCart({ dishId: 1, quantity: 2 });
    const view2 = renderApp('/checkout');
    const codeInput2 = await screen.findByLabelText('Nhập mã giảm giá');
    fireEvent.change(codeInput2, { target: { value: 'FOOD50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    expect(await screen.findByText(/Đã giảm 40\.000 ₫/)).toBeInTheDocument();
    expect(screen.getByText('-40.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('95.000 ₫')).toBeInTheDocument();

    // Hủy và áp dụng lại
    fireEvent.click(screen.getByRole('button', { name: 'Hủy voucher' }));
    expect(await screen.findByLabelText('Nhập mã giảm giá')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nhập mã giảm giá'), { target: { value: 'FOOD50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText(/Đã giảm 40\.000 ₫/)).toBeInTheDocument();

    // Chọn thanh toán COD và đặt hàng
    fireEvent.click(screen.getByText('Tiền mặt khi nhận hàng (COD)'));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt hàng/i }));

    expect(await screen.findByText(/Voucher sàn \(FOOD50\)/i)).toBeInTheDocument();
    expect(screen.getByText('-40.000 ₫')).toBeInTheDocument();

    const latestOrderId = getMockAdminStore().orders[0]?.id;
    view2.unmount();

    // Hủy đơn -> lượt sử dụng voucher được hoàn trả
    await orderApi.cancelOrder(latestOrderId, 'Đổi ý');
    await menuApi.addToCart({ dishId: 1, quantity: 2 });
    const recheck = await import('../src/api/promotionApi').then((m) =>
      m.promotionApi.applyVoucher({ code: 'FOOD50' })
    );
    expect(recheck.data.discountAmount).toBe(40000);
  });

  it('Admin quản lý khuyến mãi tạo chương trình khuyến mãi mới thành công', async () => {
    loginAdmin();
    renderApp('/admin/promotions');

    expect(await screen.findByText('Quản lý khuyến mãi & Voucher')).toBeInTheDocument();
    expect(await screen.findByText('FOOD50')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tạo voucher sàn/i }));
    fireEvent.change(screen.getByLabelText(/Tên chương trình/i), {
      target: { value: 'Ưu đãi Admin Test 50K' },
    });
    fireEvent.change(screen.getByLabelText(/Mã voucher/i), { target: { value: 'ADMIN50K' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Tạo voucher sàn' }).at(-1));

    await waitFor(() => {
      expect(screen.getByText('ADMIN50K')).toBeInTheDocument();
    });
  });
});
