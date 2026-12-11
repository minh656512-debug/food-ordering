import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { menuApi } from '../src/api/menuApi';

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

const renderMenuPage = (route = '/search') =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );

describe('Trang Thực đơn - Menu lọc nhiều cấp (Tree Accordion) & Responsive', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    loginAsCustomer();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('hiển thị tiêu đề Thực đơn, tổng số món, 4 nhóm lọc thu gọn/mở rộng được và ẩn shop chưa duyệt', async () => {
    renderMenuPage('/search');

    expect(await screen.findByRole('heading', { name: 'Thực đơn' })).toBeInTheDocument();
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Bộ lọc món ăn' });
    expect(within(sidebar).getByText('Danh mục')).toBeInTheDocument();
    expect(within(sidebar).getByText('Khoảng giá')).toBeInTheDocument();
    expect(within(sidebar).getByText('Cửa hàng')).toBeInTheDocument();
    expect(within(sidebar).getByText('Tình trạng')).toBeInTheDocument();

    // Thu gọn nhóm Khoảng giá bằng nút tiêu đề
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Khoảng giá' }));
    expect(within(sidebar).queryByRole('button', { name: 'Dưới 30.000đ' })).not.toBeInTheDocument();
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Khoảng giá' }));
    expect(within(sidebar).getByRole('button', { name: 'Dưới 30.000đ' })).toBeInTheDocument();

    // Chỉ hiện shop OPEN, không hiện shop PENDING_APPROVAL / REJECTED
    expect(within(sidebar).getByRole('button', { name: 'Cơm Tấm Cô Ba' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('button', { name: 'Phở Gia Truyền & Trà Sữa' })).toBeInTheDocument();
    expect(within(sidebar).queryByText('Bánh Mì Chảo Minh Béo')).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Bún Đậu Mắm Tôm Tuấn Kiệt')).not.toBeInTheDocument();
  });

  it('mở/thu gọn cây danh mục 3 cấp không đổi trạng thái chọn, chọn cha tự chọn toàn bộ con và chọn 1 con không chọn anh chị em khác', async () => {
    renderMenuPage('/search');
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Bộ lọc món ăn' });

    // Mở rộng cấp 1 "Cơm" -> thấy cấp 2 "Cơm tấm", "Cơm gà", "Cơm chiên & Cơm rang" nhưng chưa thay đổi lựa chọn
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Mở rộng Cơm' }));
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm tấm' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm gà' })).toBeInTheDocument();
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    // Mở rộng cấp 2 "Cơm tấm" -> thấy cấp 3 "Cơm tấm sườn" & "Cơm tấm sườn bì chả"
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Mở rộng Cơm tấm' }));
    const suonBox = within(sidebar).getByRole('checkbox', { name: 'Cơm tấm sườn' });
    const biChaBox = within(sidebar).getByRole('checkbox', { name: 'Cơm tấm sườn bì chả' });
    expect(suonBox).toBeInTheDocument();
    expect(biChaBox).toBeInTheDocument();

    // Chỉ chọn cấp 3 "Cơm tấm sườn" -> lọc đúng 1 món, anh chị em "Cơm tấm sườn bì chả" không tự chọn
    fireEvent.click(suonBox);
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 1 món ăn')).toBeInTheDocument();
    expect(screen.getByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm tấm sườn bì chả' })).toHaveAttribute('aria-checked', 'false');
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm tấm' })).toHaveAttribute('aria-checked', 'mixed');

    // Chọn thêm nhiều danh mục khác ("Cơm gà") -> tăng thành 2 món
    fireEvent.click(within(sidebar).getByRole('checkbox', { name: 'Cơm gà' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 2 món ăn')).toBeInTheDocument();

    // Chọn danh mục cha "Cơm" -> tự động chọn toàn bộ con bên dưới (5 món Cơm)
    fireEvent.click(within(sidebar).getByRole('checkbox', { name: 'Cơm' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 5 món ăn')).toBeInTheDocument();
    expect(within(sidebar).getByRole('checkbox', { name: 'Cơm tấm sườn bì chả' })).toHaveAttribute('aria-checked', 'true');
  });

  it('kết hợp nhiều danh mục với khoảng giá, cửa hàng, tình trạng, sắp xếp, phân trang và Đặt lại', async () => {
    const spyGetDishes = vi.spyOn(menuApi, 'getDishes');
    renderMenuPage('/search');
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Bộ lọc món ăn' });

    // Kết hợp: Cơm + 30k-50k + Cơm Tấm Cô Ba -> 2 món (45k, 50k)
    fireEvent.click(within(sidebar).getByRole('checkbox', { name: 'Cơm' }));
    fireEvent.click(within(sidebar).getByRole('button', { name: '30.000đ – 50.000đ' }));
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Cơm Tấm Cô Ba' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 2 món ăn')).toBeInTheDocument();

    // Kết hợp thêm Hết hàng -> 0 món -> "Không tìm thấy món ăn phù hợp"
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Hết hàng' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 0 món ăn')).toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy món ăn phù hợp')).toBeInTheDocument();

    // Bấm Đặt lại ở sidebar -> khôi phục mặc định 20 món
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Đặt lại' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    // Nhập khoảng giá min > max -> báo lỗi
    fireEvent.change(within(sidebar).getByLabelText('Giá tối thiểu'), { target: { value: '90000' } });
    fireEvent.change(within(sidebar).getByLabelText('Giá tối đa'), { target: { value: '30000' } });
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Áp dụng' }));
    expect(within(sidebar).getByText('Giá tối thiểu không được lớn hơn giá tối đa')).toBeInTheDocument();

    // Nhập min=30000, max=55000 -> 15 món, chuyển trang 2 vẫn giữ điều kiện lọc
    fireEvent.change(within(sidebar).getByLabelText('Giá tối thiểu'), { target: { value: '30000' } });
    fireEvent.change(within(sidebar).getByLabelText('Giá tối đa'), { target: { value: '55000' } });
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 15 món ăn')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Sắp xếp/i), { target: { value: 'price_asc' } });
    fireEvent.click(await screen.findByRole('button', { name: '2' }));
    await waitFor(() => {
      expect(spyGetDishes).toHaveBeenCalledWith(
        expect.objectContaining({
          minPrice: '30000',
          maxPrice: '55000',
          sort: 'price_asc',
          page: 2,
        })
      );
    });
  });

  it('hoạt động đầy đủ trên Mobile Drawer (cây nhiều cấp + Áp dụng + Đặt lại) và nút Thêm vào giỏ hàng', async () => {
    const spyAddToCart = vi.spyOn(menuApi, 'addToCart');
    renderMenuPage('/search');
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 20 món ăn')).toBeInTheDocument();

    // Giỏ hàng vẫn hoạt động bình thường
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Cơm tấm sườn nướng vào giỏ hàng' }));
    await waitFor(() => {
      expect(spyAddToCart).toHaveBeenCalledWith({ dishId: 1, quantity: 1 });
    });

    // Mở drawer mobile, mở nhánh Đồ uống -> chọn Cà phê -> Áp dụng -> đóng drawer & lọc đúng 1 món
    fireEvent.click(screen.getByRole('button', { name: /Lọc món ăn/i }));
    const dialog = screen.getByRole('dialog', { name: 'Bộ lọc món ăn' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mở rộng Đồ uống' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Cà phê' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Áp dụng' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Bộ lọc món ăn' })).not.toBeInTheDocument();
    });
    expect(await screen.findByText((_, el) => el?.textContent === 'Tìm thấy 1 món ăn')).toBeInTheDocument();
    expect(screen.getByText('Cà phê sữa đá')).toBeInTheDocument();
  });
});
