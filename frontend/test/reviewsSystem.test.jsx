import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { resetMockReviews } from '../src/api/reviewApi';

const CUSTOMER_AN = {
  accountId: 2,
  username: 'kh_an',
  role: 'CUSTOMER',
  fullName: 'Nguyễn Văn An',
};

const SELLER_HUNG = {
  accountId: 5,
  username: 'nb_hung',
  role: 'SELLER',
  fullName: 'Phạm Quốc Hùng',
};

const ADMIN_USER = {
  accountId: 1,
  username: 'admin',
  role: 'ADMIN',
  fullName: 'Quản trị viên',
};

const loginAs = (user) => {
  localStorage.setItem('accessToken', `mock-token-${user.accountId}`);
  localStorage.setItem('currentUser', JSON.stringify(user));
};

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

describe('Hệ thống Đánh giá món ăn & cửa hàng (Customer - Seller - Admin)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
    resetMockReviews();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('1. Customer /orders: chỉ hiện nút Đánh giá đơn hàng cho đơn COMPLETED, gửi đánh giá món + cửa hàng và đổi sang Đã đánh giá', async () => {
    loginAs(CUSTOMER_AN);
    renderApp('/orders');

    expect(await screen.findByText('Đơn hàng #7')).toBeInTheDocument();

    // Đơn PENDING #1 và CANCELLED #16 KHÔNG được phép đánh giá
    const card1 = screen.getByText('Đơn hàng #1').closest('article');
    expect(within(card1).queryByRole('button', { name: /Đánh giá đơn hàng/i })).not.toBeInTheDocument();
    const card16 = screen.getByText('Đơn hàng #16').closest('article');
    expect(within(card16).queryByRole('button', { name: /Đánh giá đơn hàng/i })).not.toBeInTheDocument();

    // Đơn COMPLETED #7 chưa đánh giá -> hiển thị nút "Đánh giá đơn hàng"
    const card7 = screen.getByText('Đơn hàng #7').closest('article');
    const reviewBtn = await within(card7).findByRole('button', { name: /Đánh giá đơn hàng/i });
    fireEvent.click(reviewBtn);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Đánh giá đơn hàng #7/i)).toBeInTheDocument();

    // Chọn nhãn nhanh & nhập bình luận món + nhận xét cửa hàng
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ngon' }));
    const storeInput = within(dialog).getByPlaceholderText(/Nhận xét tổng quan về cửa hàng/i);
    fireEvent.change(storeInput, { target: { value: 'Quán phục vụ chu đáo, giao hàng rất nhanh' } });

    fireEvent.click(within(dialog).getByRole('button', { name: /Gửi đánh giá/i }));

    // Sau khi gửi thành công, đơn #7 chuyển sang trạng thái "Đã đánh giá"
    await waitFor(() => {
      expect(within(card7).getByText('Đã đánh giá')).toBeInTheDocument();
    });
  });

  it('2. Customer /my-reviews: xem, chỉnh sửa đánh giá trong hạn 7 ngày và xóa đánh giá', async () => {
    loginAs(CUSTOMER_AN);
    renderApp('/my-reviews');

    expect(await screen.findByRole('heading', { name: 'Đánh giá của tôi' })).toBeInTheDocument();
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Sửa đánh giá món ăn
    const editBtn = screen.getByRole('button', { name: /Sửa/i });
    fireEvent.click(editBtn);

    const textarea = screen.getByDisplayValue(/Sườn nướng thơm, cơm dẻo/i);
    fireEvent.change(textarea, { target: { value: 'Sườn nướng thơm mềm, vừa chỉnh sửa bình luận' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Lưu thay đổi/i })).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Sườn nướng thơm mềm, vừa chỉnh sửa bình luận')).toBeInTheDocument();

    // Xóa đánh giá vừa chỉnh sửa
    fireEvent.click(screen.getByRole('button', { name: /Xóa/i }));
    await waitFor(() => {
      expect(screen.queryByText('Sườn nướng thơm mềm, vừa chỉnh sửa bình luận')).not.toBeInTheDocument();
    });
  });

  it('3. Customer /dishes/1: hiển thị thống kê sao, biểu đồ phân bố, lọc sao / có hình ảnh và sắp xếp', async () => {
    loginAs(CUSTOMER_AN);
    renderApp('/dishes/1');

    expect(await screen.findByRole('heading', { name: 'Đánh giá món ăn' })).toBeInTheDocument();
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Lọc 5 sao vẫn hiển thị bình luận 5 sao
    fireEvent.click(screen.getByRole('button', { name: '5 sao' }));
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Lọc 1 sao -> trống
    fireEvent.click(screen.getByRole('button', { name: '1 sao' }));
    expect(await screen.findByText(/Chưa có đánh giá phù hợp cho bộ lọc hiện tại\./i)).toBeInTheDocument();

    // Quay về Tất cả + đổi sắp xếp
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }));
    const sortSelect = screen.getByLabelText('Sắp xếp đánh giá');
    fireEvent.change(sortSelect, { target: { value: 'highest' } });
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Lọc Có hình ảnh
    fireEvent.click(screen.getByRole('button', { name: /Có hình ảnh/i }));
    expect(await screen.findByText(/Chưa có đánh giá phù hợp cho bộ lọc hiện tại\./i)).toBeInTheDocument();
  });

  it('4. Seller /seller/reviews: xem đánh giá cửa hàng, gửi phản hồi, sửa phản hồi và xóa phản hồi', async () => {
    loginAs(SELLER_HUNG);
    renderApp('/seller/reviews');

    expect(await screen.findByRole('heading', { name: 'Quản lý đánh giá' })).toBeInTheDocument();
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Gửi phản hồi cho đánh giá đầu tiên
    const replyInputs = screen.getAllByPlaceholderText(/Nhập phản hồi cho khách hàng/i);
    fireEvent.change(replyInputs[0], { target: { value: 'Cảm ơn quý khách đã ủng hộ quán!' } });
    const sendButtons = screen.getAllByRole('button', { name: /Gửi phản hồi/i });
    fireEvent.click(sendButtons[0]);

    expect(await screen.findByText('Cảm ơn quý khách đã ủng hộ quán!')).toBeInTheDocument();

    // Sửa phản hồi
    fireEvent.click(screen.getByRole('button', { name: /^Sửa$/i }));
    const editInput = screen.getByDisplayValue('Cảm ơn quý khách đã ủng hộ quán!');
    fireEvent.change(editInput, { target: { value: 'Rất hân hạnh được phục vụ bạn lần sau!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/i }));

    expect(await screen.findByText('Rất hân hạnh được phục vụ bạn lần sau!')).toBeInTheDocument();

    // Xóa phản hồi
    fireEvent.click(screen.getByRole('button', { name: /^Xóa$/i }));
    await waitFor(() => {
      expect(screen.queryByText('Rất hân hạnh được phục vụ bạn lần sau!')).not.toBeInTheDocument();
    });
  });

  it('5. Admin /admin/reviews: hiển thị KPI thống kê, bảng đánh giá, ẩn và khôi phục đánh giá có lý do', async () => {
    loginAs(ADMIN_USER);
    renderApp('/admin/reviews');

    expect(await screen.findByRole('heading', { name: 'Quản lý đánh giá' })).toBeInTheDocument();
    expect(await screen.findByText('Tổng đánh giá')).toBeInTheDocument();
    expect(screen.getByText('Điểm TB sàn')).toBeInTheDocument();
    expect(await screen.findByText(/Sườn nướng thơm, cơm dẻo, giao đúng giờ\./i)).toBeInTheDocument();

    // Ẩn đánh giá đầu tiên
    const hideButtons = screen.getAllByRole('button', { name: /^Ẩn$/i });
    fireEvent.click(hideButtons[0]);

    const modDialog = await screen.findByRole('dialog', { name: 'Kiểm duyệt đánh giá' });
    fireEvent.change(within(modDialog).getByLabelText(/Lý do kiểm duyệt/i), {
      target: { value: 'Kiểm tra ẩn nội dung vi phạm' },
    });
    fireEvent.click(within(modDialog).getByRole('button', { name: 'Xác nhận' }));

    // Sau khi ẩn -> xuất hiện nút Khôi phục
    const restoreBtn = await screen.findByRole('button', { name: /Khôi phục/i });
    fireEvent.click(restoreBtn);

    const restoreDialog = await screen.findByRole('dialog', { name: 'Kiểm duyệt đánh giá' });
    fireEvent.change(within(restoreDialog).getByLabelText(/Lý do kiểm duyệt/i), {
      target: { value: 'Đã xác minh đánh giá hợp lệ' },
    });
    fireEvent.click(within(restoreDialog).getByRole('button', { name: 'Xác nhận' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Khôi phục/i })).not.toBeInTheDocument();
    });
  });
});
