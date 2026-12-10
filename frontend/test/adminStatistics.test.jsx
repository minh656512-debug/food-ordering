import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';
import { adminApi, resolveAdminDateRange } from '../src/api/adminApi';

const renderAdminApp = (route = '/admin/statistics') =>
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

describe('Trang Thống kê hệ thống Admin (/admin/statistics)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    localStorage.clear();
    loginAdmin();
    window.URL.createObjectURL = vi.fn(() => 'blob:http://localhost/admin-excel');
    window.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hiển thị đầy đủ 6 thẻ hoa hồng 3%, 6 thẻ vận hành, 5 biểu đồ, bảng hoa hồng & chi tiết đơn, bộ lọc thời gian + nút Xuất Excel', async () => {
    renderAdminApp('/admin/statistics');

    // 6 thẻ Hoa hồng & Doanh thu món ăn
    expect(await screen.findByText('Tổng doanh thu món ăn')).toBeInTheDocument();
    expect(screen.getByText('Hoa hồng sàn (3%)')).toBeInTheDocument();
    expect(screen.getAllByText('Doanh thu cửa hàng được hưởng').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tổng đơn hàng hợp lệ')).toBeInTheDocument();
    expect(screen.getByText('Tổng tiền hoàn trả')).toBeInTheDocument();
    expect(screen.getAllByText('Tỷ lệ hoa hồng').length).toBeGreaterThanOrEqual(1);

    // 6 thẻ KPI vận hành hệ thống giữ nguyên
    expect(screen.getByText('Tổng doanh thu hệ thống')).toBeInTheDocument();
    expect(screen.getAllByText('Tổng đơn hàng').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Cửa hàng')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản người dùng')).toBeInTheDocument();
    expect(screen.getAllByText('Giao dịch thanh toán').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Tỷ lệ tăng trưởng')).toBeInTheDocument();

    // 5 biểu đồ
    expect(screen.getByRole('heading', { name: 'Biểu đồ doanh thu & đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Biểu đồ trạng thái đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Biểu đồ phương thức thanh toán' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Biểu đồ tăng trưởng cửa hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Biểu đồ người dùng' })).toBeInTheDocument();

    // Bảng Hoa hồng cửa hàng + Chi tiết đơn hàng + 3 bảng vận hành
    expect(screen.getByRole('heading', { name: 'Thống kê hoa hồng các cửa hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chi tiết hoa hồng từng đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cửa hàng có doanh thu cao nhất' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Đơn hàng gần đây' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Giao dịch thanh toán' })).toBeInTheDocument();

    // Nút chuyển Theo ngày / Theo tuần / Theo tháng
    expect(screen.getByRole('button', { name: 'Theo ngày' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Theo tuần' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Theo tháng' })).toBeInTheDocument();

    // Bộ lọc thời gian (3 mốc + Chọn ngày trên lịch) + nút Xuất Excel
    expect(screen.getByRole('button', { name: 'Hôm nay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '7 ngày qua' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tháng này' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hôm qua' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '30 ngày qua' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Năm nay' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Chọn ngày trên lịch/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Xuất báo cáo thống kê hệ thống Excel/i })
    ).toBeInTheDocument();
  });

  it('cập nhật dữ liệu đồng bộ theo bộ lọc thời gian (Hôm nay, Tháng này, Tùy chỉnh) và cho phép tìm kiếm/lọc trên bảng hoa hồng', async () => {
    const statSpy = vi.spyOn(adminApi, 'getSystemStatistics');
    const storeCommSpy = vi.spyOn(adminApi, 'getAdminStoreCommissions');
    const orderCommSpy = vi.spyOn(adminApi, 'getAdminOrderCommissions');

    renderAdminApp('/admin/statistics');
    await screen.findByText('Tổng doanh thu món ăn');

    // Chọn Hôm nay -> đồng bộ cả tổng quan, bảng cửa hàng, bảng chi tiết đơn hoa hồng
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }));
    const todayRange = resolveAdminDateRange('today');
    await waitFor(() =>
      expect(statSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: todayRange.startDate,
          endDate: todayRange.endDate,
          preset: 'today',
        })
      )
    );
    await waitFor(() =>
      expect(storeCommSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: todayRange.startDate,
          endDate: todayRange.endDate,
        })
      )
    );
    await waitFor(() =>
      expect(orderCommSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: todayRange.startDate,
          endDate: todayRange.endDate,
        })
      )
    );

    // Chọn ngày trên lịch và nhấn Áp dụng
    fireEvent.click(screen.getByRole('button', { name: /Chọn ngày trên lịch/i }));
    const applyBtn = screen.getByRole('button', { name: 'Áp dụng' });
    await waitFor(() => expect(applyBtn).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-05' } });
    fireEvent.click(applyBtn);

    await waitFor(() =>
      expect(statSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          startDate: '2026-12-01',
          endDate: '2026-12-05',
          preset: 'custom',
        })
      )
    );

    // Tìm kiếm cửa hàng trong bảng Thống kê hoa hồng các cửa hàng
    fireEvent.change(screen.getByLabelText('Tìm cửa hàng thống kê hoa hồng'), {
      target: { value: 'Cơm Tấm' },
    });
    await waitFor(() =>
      expect(storeCommSpy).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Cơm Tấm' })
      )
    );

    // Đổi sắp xếp theo doanh thu / hoa hồng
    fireEvent.change(screen.getByLabelText('Sắp xếp hoa hồng cửa hàng'), {
      target: { value: 'revenue_desc' },
    });
    await waitFor(() =>
      expect(storeCommSpy).toHaveBeenCalledWith(
        expect.objectContaining({ sort: 'revenue_desc' })
      )
    );
  }, 15000);

  it('nhấn Xuất Excel tải file báo cáo hệ thống 6 sheet và xử lý lỗi tải/xuất mượt mà', async () => {
    const exportSpy = vi
      .spyOn(adminApi, 'exportSystemStatisticsExcel')
      .mockResolvedValueOnce({
        blob: new Blob(['excel-6-sheets']),
        fileName: 'BaoCaoThongKeHeThong_FoodOrderVN_2026-12-09.xlsx',
      })
      .mockRejectedValueOnce(new Error('Không thể tạo file Excel'));

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    renderAdminApp('/admin/statistics');
    await screen.findByText('Tổng doanh thu hệ thống');

    const exportBtn = screen.getByRole('button', {
      name: /Xuất báo cáo thống kê hệ thống Excel/i,
    });
    await waitFor(() => expect(exportBtn).not.toBeDisabled());

    fireEvent.click(exportBtn);
    expect(await screen.findByText('Xuất báo cáo Excel thành công')).toBeInTheDocument();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(exportSpy).toHaveBeenCalledWith(expect.objectContaining({ preset: '7days' }));

    // Kiểm tra thông báo khi xuất Excel lỗi
    fireEvent.click(exportBtn);
    expect(await screen.findByText('Không thể tạo file Excel')).toBeInTheDocument();
  });
});
