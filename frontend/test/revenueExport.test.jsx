import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { resolveRevenueDateRange, sellerApi } from '../src/api/sellerApi';

const renderSellerApp = (route = '/seller/revenue') =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );

const loginSeller = () => {
  localStorage.setItem('accessToken', 'mock-seller-token');
  localStorage.setItem(
    'currentUser',
    JSON.stringify({
      accountId: 2,
      username: 'seller_comtam',
      role: 'SELLER',
      fullName: 'Chủ quán Cơm Tấm Cô Ba',
    })
  );
};

describe('Trang Thống kê doanh thu & Xuất báo cáo Excel (/seller/revenue)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    localStorage.clear();
    loginSeller();

    window.URL.createObjectURL = vi.fn(() => 'blob:http://localhost/excel-mock');
    window.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hiển thị nút Xuất Excel màu #0878DF đúng vị trí [Xuất Excel] [Làm mới] [Hôm nay] [7 ngày qua] [Tháng này]', async () => {
    renderSellerApp('/seller/revenue');

    const exportBtn = await screen.findByRole('button', {
      name: /Xuất báo cáo doanh thu Excel/i,
    });
    const refreshBtn = screen.getByRole('button', { name: /Làm mới/i });
    const todayBtn = screen.getByRole('button', { name: 'Hôm nay' });
    const weekBtn = screen.getByRole('button', { name: '7 ngày qua' });
    const monthBtn = screen.getByRole('button', { name: 'Tháng này' });

    expect(exportBtn).toHaveTextContent('Xuất Excel');
    expect(exportBtn).toHaveAttribute('title', 'Xuất báo cáo doanh thu Excel');
    expect(exportBtn.className).toContain('bg-[#0878DF]');
    expect(await screen.findByText(/Hoa hồng sàn \(3%\):/i)).toBeInTheDocument();

    // Kiểm tra thứ tự DOM từ trái sang phải
    expect(
      exportBtn.compareDocumentPosition(refreshBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      refreshBtn.compareDocumentPosition(todayBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      todayBtn.compareDocumentPosition(weekBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      weekBtn.compareDocumentPosition(monthBtn) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('gọi API xuất Excel theo đúng bộ lọc thời gian (Hôm nay / 7 ngày qua / Tháng này), khóa nút khi đang xử lý và tải file thành công', async () => {
    let resolveExport;
    const exportSpy = vi.spyOn(sellerApi, 'exportShopRevenueExcel').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveExport = resolve;
        })
    );
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderSellerApp('/seller/revenue');

    const exportBtn = await screen.findByRole('button', {
      name: /Xuất báo cáo doanh thu Excel/i,
    });
    await waitFor(() => expect(exportBtn).not.toBeDisabled());

    // 1. Mặc định: 7 ngày qua
    fireEvent.click(exportBtn);
    await waitFor(() => expect(exportBtn).toBeDisabled());
    expect(exportBtn).toHaveTextContent('Đang xuất...');

    const range7Days = resolveRevenueDateRange('7days');
    expect(exportSpy).toHaveBeenCalledWith({
      startDate: range7Days.from,
      endDate: range7Days.to,
      preset: '7days',
    });

    resolveExport({
      blob: new Blob(['excel-binary'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      fileName: `ThongKeDoanhThu_ComTamCoBa_${range7Days.to}.xlsx`,
    });

    expect(await screen.findByText('Xuất báo cáo Excel thành công')).toBeInTheDocument();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(exportBtn).not.toBeDisabled());

    // 2. Chuyển sang Hôm nay
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }));
    await waitFor(() => expect(exportBtn).not.toBeDisabled());
    exportSpy.mockResolvedValueOnce({
      blob: new Blob(['today-xlsx']),
      fileName: 'ThongKeDoanhThu_ComTamCoBa_today.xlsx',
    });
    fireEvent.click(exportBtn);
    const rangeToday = resolveRevenueDateRange('today');
    await waitFor(() =>
      expect(exportSpy).toHaveBeenLastCalledWith({
        startDate: rangeToday.from,
        endDate: rangeToday.to,
        preset: 'today',
      })
    );

    // 3. Chuyển sang Tháng này
    fireEvent.click(screen.getByRole('button', { name: 'Tháng này' }));
    await waitFor(() => expect(exportBtn).not.toBeDisabled());
    exportSpy.mockResolvedValueOnce({
      blob: new Blob(['month-xlsx']),
      fileName: 'ThongKeDoanhThu_ComTamCoBa_month.xlsx',
    });
    fireEvent.click(exportBtn);
    const rangeMonth = resolveRevenueDateRange('month');
    await waitFor(() =>
      expect(exportSpy).toHaveBeenLastCalledWith({
        startDate: rangeMonth.from,
        endDate: rangeMonth.to,
        preset: 'month',
      })
    );

    // 4. Chọn ngày trên lịch (khoảng thời gian dài hơn)
    fireEvent.click(screen.getByRole('button', { name: /Chọn ngày trên lịch/i }));
    const applyBtn = screen.getByRole('button', { name: 'Áp dụng' });
    await waitFor(() => expect(applyBtn).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-09' } });
    fireEvent.click(applyBtn);
    await waitFor(() => expect(exportBtn).not.toBeDisabled());

    exportSpy.mockResolvedValueOnce({
      blob: new Blob(['custom-xlsx']),
      fileName: 'ThongKeDoanhThu_ComTamCoBa_2026-10-01_2026-12-09.xlsx',
    });
    fireEvent.click(exportBtn);
    await waitFor(() =>
      expect(exportSpy).toHaveBeenLastCalledWith({
        startDate: '2026-10-01',
        endDate: '2026-12-09',
        preset: 'custom',
      })
    );
  });

  it('hiển thị thông báo rõ ràng khi khoảng thời gian không có dữ liệu hoặc khi có lỗi mà không làm sập trang', async () => {
    const noDataErr = new Error('Không có dữ liệu để xuất trong khoảng thời gian này');
    noDataErr.errorCode = 'NO_EXPORT_DATA';

    const exportSpy = vi
      .spyOn(sellerApi, 'exportShopRevenueExcel')
      .mockRejectedValueOnce(noDataErr)
      .mockRejectedValueOnce(new Error('Máy chủ bận, vui lòng thử lại'));

    renderSellerApp('/seller/revenue');

    const exportBtn = await screen.findByRole('button', {
      name: /Xuất báo cáo doanh thu Excel/i,
    });
    await waitFor(() => expect(exportBtn).not.toBeDisabled());

    // Trường hợp không có dữ liệu
    fireEvent.click(exportBtn);
    expect(
      await screen.findByText('Không có dữ liệu để xuất trong khoảng thời gian này')
    ).toBeInTheDocument();

    // Trường hợp lỗi server, trang vẫn giữ nguyên tiêu đề và dữ liệu
    fireEvent.click(exportBtn);
    expect(await screen.findByText('Máy chủ bận, vui lòng thử lại')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Thống kê doanh thu' })).toBeInTheDocument();
    expect(exportSpy).toHaveBeenCalledTimes(2);
  });
});
