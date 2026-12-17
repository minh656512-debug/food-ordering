import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { getMockAdminStore } from '../src/mocks/mockSessionStore';
import { resetMockRefundStore } from '../src/api/refundApi';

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

const renderAt = (route) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );

describe('Luồng hoàn tiền đầy đủ trên giao diện Customer -> Seller -> Admin', () => {
  let snapshot;

  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    window.confirm = vi.fn(() => true);
    const store = getMockAdminStore();
    snapshot = {
      orders: JSON.parse(JSON.stringify(store.orders)),
      payments: JSON.parse(JSON.stringify(store.payments)),
    };
    resetMockRefundStore();
    localStorage.clear();
  });

  afterEach(() => {
    const store = getMockAdminStore();
    store.orders = snapshot.orders;
    store.payments = snapshot.payments;
    resetMockRefundStore();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('Customer gửi yêu cầu -> Seller chấp nhận & gửi biên lai -> Admin xác minh thành công REFUNDED', async () => {
    // Đơn #17 trong mockDatabase: customer 1 (An), shop 1 (Hùng), COMPLETED, PAID (120.000đ)
    loginAs(CUSTOMER_AN);
    const custView = renderAt('/orders/17');

    expect(await screen.findByRole('heading', { name: 'Đơn hàng #17' })).toBeInTheDocument();
    const reqBtn = await screen.findByRole('button', { name: /Yêu cầu hoàn tiền/i });
    fireEvent.click(reqBtn);

    const modal = await screen.findByRole('dialog', { name: /Yêu cầu hoàn tiền/i });
    expect(within(modal).getByText(/Không bao giờ yêu cầu mật khẩu, mã OTP hay mã PIN/i)).toBeInTheDocument();

    fireEvent.change(within(modal).getByLabelText(/Lý do hoàn tiền/i), {
      target: { value: 'QUALITY_ISSUE' },
    });
    fireEvent.change(within(modal).getByLabelText(/Mô tả chi tiết/i), {
      target: { value: 'Cơm bị nguội và thiếu nước mắm' },
    });
    fireEvent.change(within(modal).getByLabelText(/Tên ngân hàng/i), {
      target: { value: 'MBBank' },
    });
    fireEvent.change(within(modal).getByLabelText(/Số tài khoản/i), {
      target: { value: '0966517360' },
    });
    fireEvent.change(within(modal).getByLabelText(/Tên chủ tài khoản/i), {
      target: { value: 'NGUYEN VAN AN' },
    });

    fireEvent.click(within(modal).getByRole('button', { name: /Gửi yêu cầu hoàn tiền/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Yêu cầu hoàn tiền/i })).not.toBeInTheDocument();
    });
    const custSection = await screen.findByRole('region', { name: /Thông tin yêu cầu hoàn tiền/i });
    expect(within(custSection).getByText('Chờ cửa hàng xử lý')).toBeInTheDocument();
    expect(within(custSection).getByRole('button', { name: /Hủy yêu cầu hoàn tiền/i })).toBeInTheDocument();
    custView.unmount();

    // Seller vào /seller/refunds -> duyệt -> gửi biên lai
    loginAs(SELLER_HUNG);
    const sellerView = renderAt('/seller/refunds');
    expect(await screen.findByRole('heading', { name: 'Quản lý hoàn tiền' })).toBeInTheDocument();
    expect(await screen.findByText('#17')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xử lý \/ Chi tiết/i }));
    const sellerModal = await screen.findByRole('dialog');
    expect(within(sellerModal).getByText(/Phần tiền cửa hàng phải hoàn/i)).toBeInTheDocument();

    fireEvent.click(within(sellerModal).getByRole('button', { name: /Chấp nhận yêu cầu hoàn tiền/i }));

    expect(await within(sellerModal).findByText(/Xác nhận đã chuyển khoản cho khách/i)).toBeInTheDocument();
    fireEvent.change(within(sellerModal).getByPlaceholderText(/Ví dụ: MBBank/i), {
      target: { value: 'Vietcombank' },
    });
    fireEvent.change(within(sellerModal).getByPlaceholderText(/FT2612/i), {
      target: { value: 'FT99887766' },
    });

    const receiptInput = sellerModal.querySelector('input[type="file"]');
    const fakePng = new File(['png'], 'receipt.png', { type: 'image/png' });
    fireEvent.change(receiptInput, { target: { files: [fakePng] } });

    await waitFor(() => {
      expect(within(sellerModal).getByAltText('Biên lai')).toBeInTheDocument();
    });

    fireEvent.click(within(sellerModal).getByRole('button', { name: /Gửi xác nhận chuyển tiền cho Admin/i }));

    expect(await within(sellerModal).findByText(/Thông tin chuyển khoản đã gửi Admin/i)).toBeInTheDocument();
    sellerView.unmount();

    // Admin vào /admin/refunds -> kiểm tra -> xác minh hoàn tiền thành công
    loginAs(ADMIN_USER);
    const adminView = renderAt('/admin/refunds');
    expect(await screen.findByRole('heading', { name: 'Quản lý hoàn tiền' })).toBeInTheDocument();
    expect(await screen.findByText('#17')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra/i }));
    const adminModal = await screen.findByRole('dialog');
    expect(within(adminModal).getByText('FT99887766')).toBeInTheDocument();

    fireEvent.click(within(adminModal).getByRole('button', { name: /Xác nhận hoàn tiền thành công/i }));

    await waitFor(() => {
      expect(within(adminModal).queryByRole('button', { name: /Xác nhận hoàn tiền thành công/i })).not.toBeInTheDocument();
    });
    expect(within(adminModal).getByText(/Admin xác minh hoàn tiền thành công/i)).toBeInTheDocument();
    adminView.unmount();

    // Khách vào lại /orders/17 -> thấy Hoàn tiền thành công, mã GD FT99887766 và lịch sử trạng thái
    loginAs(CUSTOMER_AN);
    const custAfterView = renderAt('/orders/17');
    const afterSection = await screen.findByRole('region', { name: /Thông tin yêu cầu hoàn tiền/i });
    expect(within(afterSection).getByText('Hoàn tiền thành công')).toBeInTheDocument();
    expect(within(afterSection).getByText('FT99887766')).toBeInTheDocument();
    expect(within(afterSection).getByText(/Lịch sử xử lý yêu cầu/i)).toBeInTheDocument();
    custAfterView.unmount();
  });

  it('OrderHistoryPage -> tải ảnh QR ngân hàng -> Seller từ chối -> gửi lại -> Admin yêu cầu bổ sung & từ chối xác minh', async () => {
    // 1. Customer vào /orders, bấm Yêu cầu hoàn tiền đơn #17, chọn Tải ảnh QR ngân hàng
    loginAs(CUSTOMER_AN);
    const histView = renderAt('/orders');
    expect(await screen.findByRole('heading', { name: 'Lịch sử đơn hàng' })).toBeInTheDocument();
    const order17Card = (await screen.findByText('Đơn hàng #17')).closest('article');
    fireEvent.click(within(order17Card).getByRole('button', { name: /Yêu cầu hoàn tiền/i }));

    const modal1 = await screen.findByRole('dialog', { name: /Yêu cầu hoàn tiền/i });
    fireEvent.click(within(modal1).getByRole('button', { name: /Tải ảnh QR ngân hàng/i }));

    const qrFileInput = within(modal1).getByLabelText(/Tải ảnh QR ngân hàng/i);
    const qrFile = new File(['qr-bytes'], 'my-qr.png', { type: 'image/png' });
    fireEvent.change(qrFileInput, { target: { files: [qrFile] } });

    expect(await within(modal1).findByAltText('QR nhận tiền hoàn')).toBeInTheDocument();
    fireEvent.click(within(modal1).getByRole('button', { name: /Gửi yêu cầu hoàn tiền/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Yêu cầu hoàn tiền/i })).not.toBeInTheDocument();
    });
    histView.unmount();

    // 2. Seller từ chối yêu cầu với lý do bắt buộc
    loginAs(SELLER_HUNG);
    const sellerRejectView = renderAt('/seller/refunds');
    expect(await screen.findByText('#17')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xử lý \/ Chi tiết/i }));

    const rejectModal = await screen.findByRole('dialog');
    expect(within(rejectModal).getByAltText('QR nhận tiền khách')).toBeInTheDocument();
    fireEvent.click(within(rejectModal).getByRole('button', { name: /Từ chối yêu cầu/i }));
    fireEvent.change(
      within(rejectModal).getByPlaceholderText(/Nhập lý do từ chối yêu cầu hoàn tiền/i),
      { target: { value: 'Món đã giao đúng số lượng và có ảnh bàn giao' } }
    );
    fireEvent.click(within(rejectModal).getByRole('button', { name: /Xác nhận từ chối/i }));
    expect(await within(rejectModal).findByText(/Cửa hàng từ chối hoàn tiền/i)).toBeInTheDocument();
    sellerRejectView.unmount();

    // 3. Khách gửi lại yêu cầu lần 2 sau khi bị từ chối -> Seller chấp nhận & gửi biên lai
    loginAs(CUSTOMER_AN);
    const custRetryView = renderAt('/orders/17');
    const retryBtn = await screen.findByRole('button', { name: /Yêu cầu hoàn tiền/i });
    fireEvent.click(retryBtn);

    const modal2 = await screen.findByRole('dialog', { name: /Yêu cầu hoàn tiền/i });
    fireEvent.change(within(modal2).getByLabelText(/Tên ngân hàng/i), { target: { value: 'ACB' } });
    fireEvent.change(within(modal2).getByLabelText(/Số tài khoản/i), { target: { value: '123456789' } });
    fireEvent.change(within(modal2).getByLabelText(/Tên chủ tài khoản/i), {
      target: { value: 'NGUYEN VAN AN' },
    });
    fireEvent.click(within(modal2).getByRole('button', { name: /Gửi yêu cầu hoàn tiền/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Yêu cầu hoàn tiền/i })).not.toBeInTheDocument();
    });
    custRetryView.unmount();

    loginAs(SELLER_HUNG);
    const sellerProcessView = renderAt('/seller/refunds');
    const detailBtns = await screen.findAllByRole('button', { name: /Xử lý \/ Chi tiết/i });
    fireEvent.click(detailBtns[0]);
    const sm2 = await screen.findByRole('dialog');
    fireEvent.click(within(sm2).getByRole('button', { name: /Chấp nhận yêu cầu hoàn tiền/i }));
    expect(await within(sm2).findByText(/Xác nhận đã chuyển khoản cho khách/i)).toBeInTheDocument();

    fireEvent.change(within(sm2).getByPlaceholderText(/Ví dụ: MBBank/i), { target: { value: 'ACB' } });
    fireEvent.change(within(sm2).getByPlaceholderText(/FT2612/i), { target: { value: 'FT112233' } });
    fireEvent.change(sm2.querySelector('input[type="file"]'), {
      target: { files: [new File(['png'], 'r1.png', { type: 'image/png' })] },
    });
    await within(sm2).findByAltText('Biên lai');
    fireEvent.click(within(sm2).getByRole('button', { name: /Gửi xác nhận chuyển tiền cho Admin/i }));
    expect(await within(sm2).findByText(/Thông tin chuyển khoản đã gửi Admin/i)).toBeInTheDocument();
    sellerProcessView.unmount();

    // 4. Admin yêu cầu bổ sung bằng chứng -> Seller gửi lại -> Admin từ chối xác minh (không lên REFUNDED)
    loginAs(ADMIN_USER);
    const adminEvView = renderAt('/admin/refunds');
    const adminBtns = await screen.findAllByRole('button', { name: /Kiểm tra/i });
    fireEvent.click(adminBtns[0]);
    const am2 = await screen.findByRole('dialog');
    fireEvent.click(within(am2).getByRole('button', { name: /Yêu cầu bổ sung bằng chứng/i }));
    fireEvent.change(
      within(am2).getByPlaceholderText(/Nhập nội dung bằng chứng cửa hàng cần bổ sung/i),
      { target: { value: 'Ảnh biên lai bị mờ số tiền, vui lòng chụp rõ nét hơn' } }
    );
    fireEvent.click(within(am2).getByRole('button', { name: /Gửi yêu cầu bổ sung/i }));
    expect(await within(am2).findByText(/Admin yêu cầu bổ sung bằng chứng/i)).toBeInTheDocument();
    adminEvView.unmount();

    // Seller bổ sung lại
    loginAs(SELLER_HUNG);
    const sellerFixView = renderAt('/seller/refunds');
    const fixBtns = await screen.findAllByRole('button', { name: /Xử lý \/ Chi tiết/i });
    fireEvent.click(fixBtns[0]);
    const sm3 = await screen.findByRole('dialog');
    expect(await within(sm3).findByText(/Admin yêu cầu bổ sung:/i)).toBeInTheDocument();
    fireEvent.change(within(sm3).getByPlaceholderText(/FT2612/i), { target: { value: 'FT112233-CLEAR' } });
    fireEvent.click(within(sm3).getByRole('button', { name: /Gửi xác nhận chuyển tiền cho Admin/i }));
    expect(await within(sm3).findByText('FT112233-CLEAR')).toBeInTheDocument();
    sellerFixView.unmount();

    // Admin từ chối xác minh -> trạng thái ADMIN_REJECTED (không REFUNDED)
    loginAs(ADMIN_USER);
    const adminRejectView = renderAt('/admin/refunds');
    const rejBtns = await screen.findAllByRole('button', { name: /Kiểm tra/i });
    fireEvent.click(rejBtns[0]);
    const am3 = await screen.findByRole('dialog');
    fireEvent.click(within(am3).getByRole('button', { name: /Từ chối xác minh/i }));
    fireEvent.change(
      within(am3).getByPlaceholderText(/Nhập lý do từ chối xác minh giao dịch/i),
      { target: { value: 'Mã giao dịch không khớp sao kê ngân hàng' } }
    );
    fireEvent.click(within(am3).getByRole('button', { name: /Xác nhận từ chối/i }));
    expect(await within(am3).findByText(/Admin từ chối xác minh/i)).toBeInTheDocument();
    adminRejectView.unmount();

    const storeAfter = getMockAdminStore();
    expect(storeAfter.payments.find((p) => p.orderId === 17)?.status).toBe('PAID');
  });

  it('Hoàn tiền một phần được Admin xác minh -> tự động trừ thống kê ở cả Cửa hàng (/seller/revenue) và Admin (/admin/statistics)', async () => {
    const store = getMockAdminStore();
    const order17 = store.orders.find((o) => o.id === 17);
    order17.createdAt = new Date().toISOString();

    // 1. Customer yêu cầu hoàn một phần 50.000đ trên đơn #17 (120.000đ)
    loginAs(CUSTOMER_AN);
    const custView = renderAt('/orders/17');
    fireEvent.click(await screen.findByRole('button', { name: /Yêu cầu hoàn tiền/i }));

    const reqModal = await screen.findByRole('dialog', { name: /Yêu cầu hoàn tiền/i });
    fireEvent.click(within(reqModal).getByRole('button', { name: /Hoàn một phần/i }));
    fireEvent.change(within(reqModal).getByLabelText(/Số tiền muốn yêu cầu hoàn/i), {
      target: { value: '50000' },
    });
    fireEvent.change(within(reqModal).getByLabelText(/Tên ngân hàng/i), { target: { value: 'MBBank' } });
    fireEvent.change(within(reqModal).getByLabelText(/Số tài khoản/i), { target: { value: '0966517360' } });
    fireEvent.change(within(reqModal).getByLabelText(/Tên chủ tài khoản/i), {
      target: { value: 'NGUYEN VAN AN' },
    });
    fireEvent.click(within(reqModal).getByRole('button', { name: /Gửi yêu cầu hoàn tiền/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Yêu cầu hoàn tiền/i })).not.toBeInTheDocument();
    });
    custView.unmount();

    // 2. Seller chấp nhận & gửi biên lai 48.500đ (97% của 50.000đ)
    loginAs(SELLER_HUNG);
    const sellerView = renderAt('/seller/refunds');
    fireEvent.click(await screen.findByRole('button', { name: /Xử lý \/ Chi tiết/i }));
    const sm = await screen.findByRole('dialog');
    fireEvent.click(within(sm).getByRole('button', { name: /Chấp nhận yêu cầu hoàn tiền/i }));
    expect(await within(sm).findByText(/Xác nhận đã chuyển khoản cho khách/i)).toBeInTheDocument();
    fireEvent.change(within(sm).getByPlaceholderText(/Ví dụ: MBBank/i), { target: { value: 'VCB' } });
    fireEvent.change(within(sm).getByPlaceholderText(/FT2612/i), { target: { value: 'FT50000' } });
    fireEvent.change(sm.querySelector('input[type="file"]'), {
      target: { files: [new File(['png'], 'p50.png', { type: 'image/png' })] },
    });
    await within(sm).findByAltText('Biên lai');
    fireEvent.click(within(sm).getByRole('button', { name: /Gửi xác nhận chuyển tiền cho Admin/i }));
    await within(sm).findByText(/Thông tin chuyển khoản đã gửi Admin/i);
    sellerView.unmount();

    // 3. Admin xác minh hoàn tiền một phần thành công
    loginAs(ADMIN_USER);
    const adminRefundView = renderAt('/admin/refunds');
    fireEvent.click(await screen.findByRole('button', { name: /Kiểm tra/i }));
    const am = await screen.findByRole('dialog');
    fireEvent.click(within(am).getByRole('button', { name: /Xác nhận hoàn tiền thành công/i }));
    await waitFor(() => {
      expect(within(am).queryByRole('button', { name: /Xác nhận hoàn tiền thành công/i })).not.toBeInTheDocument();
    });
    adminRefundView.unmount();

    // 4. Kiểm tra thống kê Cửa hàng (/seller/revenue): hiển thị Đã hoàn trả khách -50.000 đ & doanh thu món ăn đã trừ
    loginAs(SELLER_HUNG);
    const sellerRevView = renderAt('/seller/revenue');
    expect(await screen.findByText(/Đã hoàn trả khách:/i)).toBeInTheDocument();
    expect(screen.getByText(/-50\.000/)).toBeInTheDocument();
    sellerRevView.unmount();

    // 5. Kiểm tra thống kê Admin (/admin/statistics): hiển thị Hoàn 1 phần -50.000 đ trên bảng đối soát đơn
    loginAs(ADMIN_USER);
    const adminStatView = renderAt('/admin/statistics');
    expect(await screen.findByText(/Hoàn 1 phần: -50\.000/i)).toBeInTheDocument();
    adminStatView.unmount();
  });
});
