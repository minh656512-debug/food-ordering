import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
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
  phone: '0901000001',
  address: '12 Ngõ 45 Trần Cung, Cầu Giấy, Hà Nội',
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

describe('Thanh toán lại đơn hàng chưa thanh toán (Checkout -> Orders -> OrderDetail)', () => {
  let snapshot;

  beforeEach(async () => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    const store = getMockAdminStore();
    snapshot = {
      orders: JSON.parse(JSON.stringify(store.orders)),
      payments: JSON.parse(JSON.stringify(store.payments)),
    };
    localStorage.clear();
    loginAsCustomer();
    await menuApi.clearCart();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    const store = getMockAdminStore();
    store.orders = snapshot.orders;
    store.payments = snapshot.payments;
    await menuApi.clearCart();
    localStorage.clear();
  });

  it('luồng đầy đủ: tạo đơn SEPAY -> đóng QR -> về /orders -> xem chi tiết -> bấm Thanh toán ngay mở lại đúng QR', async () => {
    await menuApi.addToCart({ dishId: 3, quantity: 1 }); // Cơm gà xối mỡ 50.000 đ

    const checkoutView = renderApp('/checkout');
    expect(await screen.findByRole('heading', { name: 'Thanh toán đơn hàng' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt hàng/i }));

    // Modal QR mở lên ngay sau khi đặt hàng SEPAY
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Quét mã VietQR để thanh toán')).toBeInTheDocument();

    const qrImg = within(dialog).getByRole('img');
    const orderIdMatch = qrImg.getAttribute('alt')?.match(/DH(\d+)/);
    expect(orderIdMatch).toBeTruthy();
    const newOrderId = Number(orderIdMatch[1]);
    expect(qrImg.getAttribute('src')).toContain(`des=DH${newOrderId}`);
    expect(qrImg.getAttribute('src')).toContain('amount=50000');

    // Thoát modal khi chưa thanh toán -> chuyển sang trang chi tiết đơn hàng
    fireEvent.click(within(dialog).getByRole('button', { name: /Đóng và xem chi tiết đơn hàng/i }));

    expect(await screen.findByRole('heading', { name: `Đơn hàng #${newOrderId}` })).toBeInTheDocument();
    expect(screen.getByText('Chưa thanh toán')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thanh toán ngay/i })).toBeInTheDocument();

    // Quay về trang danh sách đơn hàng -> thấy trạng thái Chưa thanh toán & nút Thanh toán ngay
    fireEvent.click(screen.getByRole('link', { name: /Tất cả đơn hàng/i }));
    expect(await screen.findByRole('heading', { name: 'Lịch sử đơn hàng' })).toBeInTheDocument();
    const orderCard = screen.getByText(`Đơn hàng #${newOrderId}`).closest('article');
    expect(within(orderCard).getByText('Chưa thanh toán')).toBeInTheDocument();
    expect(within(orderCard).getByRole('link', { name: /Thanh toán ngay/i })).toHaveAttribute(
      'href',
      `/orders/${newOrderId}?pay=1`
    );

    // Bấm Xem chi tiết -> vào lại chi tiết đơn và bấm Thanh toán ngay -> hiện lại QR đúng số tiền & nội dung
    fireEvent.click(within(orderCard).getByRole('link', { name: /Xem chi tiết/i }));
    expect(await screen.findByRole('heading', { name: `Đơn hàng #${newOrderId}` })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));
    const reopenedDialog = await screen.findByRole('dialog');
    expect(within(reopenedDialog).getByText('Quét mã VietQR để thanh toán')).toBeInTheDocument();
    expect(within(reopenedDialog).getByText(`DH${newOrderId}`)).toBeInTheDocument();
    expect(within(reopenedDialog).getByText('PHAN HOAI NAM')).toBeInTheDocument();
    expect(within(reopenedDialog).getByRole('img').getAttribute('src')).toContain(`des=DH${newOrderId}`);

    checkoutView.unmount();
  });

  it('thanh toán thành công từ trang chi tiết đơn hàng -> cập nhật Đã thanh toán và ẩn nút Thanh toán ngay', async () => {
    renderApp('/orders/1'); // Đơn #1: PENDING, SEPAY, UNPAID

    expect(await screen.findByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('DH1')).toBeInTheDocument();

    // Mô phỏng webhook / quét QR thành công
    await orderApi.confirmScanSuccess(1);
    fireEvent.click(within(dialog).getByRole('button', { name: /Kiểm tra ngay/i }));

    expect(await within(dialog).findByText('Xác nhận nhận tiền thành công')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Quay lại chi tiết đơn hàng/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Đã thanh toán')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
  });

  it('hiển thị đúng điều kiện nút Thanh toán ngay theo trạng thái đơn và phương thức thanh toán', async () => {
    // 1. PENDING + SEPAY + FAILED -> vẫn cho thanh toán lại
    const store = getMockAdminStore();
    const p1 = store.payments.find((p) => p.orderId === 1);
    p1.status = 'FAILED';

    const v1 = renderApp('/orders/1');
    expect(await screen.findByText('Thanh toán thất bại')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thanh toán ngay/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hủy đơn hàng này/i })).toBeInTheDocument();
    v1.unmount();

    // 2. PENDING + COD + UNPAID -> không có nút Thanh toán ngay
    const v2 = renderApp('/orders/2');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng #2' })).toBeInTheDocument();
    expect(screen.getByText('Chưa thanh toán')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
    v2.unmount();

    // 3. PREPARING + SEPAY + PAID -> đã thanh toán, không có nút Thanh toán ngay
    const v3 = renderApp('/orders/4');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng #4' })).toBeInTheDocument();
    expect(screen.getByText('Đã thanh toán')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
    v3.unmount();

    // 4. CANCELLED + SEPAY + UNPAID -> đơn đã hủy, không có nút Thanh toán ngay
    const v4 = renderApp('/orders/16');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng #16' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
    v4.unmount();

    // 5. CANCELLED + SEPAY + REFUNDED -> hiển thị Đã hoàn tiền, không có nút Thanh toán ngay
    const v5 = renderApp('/orders/10');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng #10' })).toBeInTheDocument();
    expect(screen.getByText('Đã hoàn tiền')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
    v5.unmount();
  });

  it('tự động mở modal QR khi truy cập ?pay=1 hoặc bấm Thử thanh toán lại từ PaymentResultPage và không mở lại sau khi đóng', async () => {
    const view = renderApp('/orders/1?pay=1');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Quét mã VietQR để thanh toán')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Đóng \(thanh toán sau\)/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Thanh toán ngay/i })).toBeInTheDocument();
    view.unmount();

    // Từ PaymentResultPage thất bại -> bấm Thử thanh toán lại -> mở đúng modal QR của đơn #1
    const resView = renderApp('/payment-result?orderId=1&status=failed');
    expect(await screen.findByText('Thanh toán không thành công')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử thanh toán lại/i }));

    expect(await screen.findByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();
    const reopened = await screen.findByRole('dialog');
    expect(within(reopened).getByText('DH1')).toBeInTheDocument();
    resView.unmount();
  });

  it('xử lý đồng bộ khi đơn đã được thanh toán ở nơi khác (ALREADY_PAID)', async () => {
    const store = getMockAdminStore();
    const p1 = store.payments.find((p) => p.orderId === 1);

    vi.spyOn(orderApi, 'createPayment').mockImplementationOnce(async () => {
      p1.status = 'PAID';
      p1.paidAt = new Date().toISOString();
      const err = new Error('Đơn hàng đã được thanh toán');
      err.errorCode = 'ALREADY_PAID';
      throw err;
    });

    renderApp('/orders/1');
    expect(await screen.findByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));

    expect(await screen.findByText('Đã thanh toán')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thanh toán ngay/i })).not.toBeInTheDocument();
  });

  it('đếm ngược 5 phút ở Checkout: hết hạn tự đóng QR, thông báo hết hạn và chuyển về chi tiết đơn hàng đó', async () => {
    await menuApi.addToCart({ dishId: 3, quantity: 1 });
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      renderApp('/checkout');
      expect(await screen.findByRole('heading', { name: 'Thanh toán đơn hàng' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Xác nhận đặt hàng/i }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByTestId('qr-countdown')).toHaveTextContent('05:00');
      const qrAlt = within(dialog).getByRole('img').getAttribute('alt') || '';
      const newOrderId = Number(qrAlt.match(/DH(\d+)/)[1]);

      // Sau 4 phút -> còn 01:00 (chuyển cảnh báo đỏ)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(240_000);
      });
      expect(within(dialog).getByTestId('qr-countdown')).toHaveTextContent('01:00');

      // Hết 1 phút cuối (tổng 5 phút) -> tự động đóng QR, thông báo hết hạn và nhảy về /orders/:id
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      expect(await screen.findByRole('heading', { name: `Đơn hàng #${newOrderId}` })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/Mã QR thanh toán đã hết hạn sau 5 phút/i);
      expect(screen.getByRole('button', { name: /Thanh toán ngay/i })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('đếm ngược 5 phút khi mở lại QR ở trang chi tiết đơn: hết hạn tự đóng, báo hết hạn và mở lại QR mới 05:00', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      renderApp('/orders/1');
      expect(await screen.findByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByTestId('qr-countdown')).toHaveTextContent('05:00');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300_000);
      });

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(screen.getByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/Mã QR thanh toán đã hết hạn sau 5 phút/i);

      // Bấm Thanh toán ngay lại -> ẩn thông báo hết hạn cũ và mở mã QR mới đếm lại 05:00
      fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));
      const newDialog = await screen.findByRole('dialog');
      expect(within(newDialog).getByTestId('qr-countdown')).toHaveTextContent('05:00');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('đóng modal QR thủ công trước khi hết 5 phút -> không hiện thông báo hết hạn', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      renderApp('/orders/1');
      expect(await screen.findByRole('heading', { name: 'Đơn hàng #1' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Thanh toán ngay/i }));
      const dialog = await screen.findByRole('dialog');

      fireEvent.click(within(dialog).getByRole('button', { name: /Đóng \(thanh toán sau\)/i }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300_000);
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByText(/Mã QR thanh toán đã hết hạn/i)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
