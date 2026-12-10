import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';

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

describe('Trang Nhà hàng (/restaurants) & Thực đơn (/search)', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
  });

  it('nhấn vào mục Nhà hàng trên Header mở trang /restaurants với danh sách Nhà hàng đang mở cửa và mở chi tiết quán khi bấm vào thẻ', async () => {
    renderApp('/');

    const mainNav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const restaurantLink = within(mainNav).getByRole('link', { name: 'Nhà hàng' });
    expect(restaurantLink).toHaveAttribute('href', '/restaurants');

    fireEvent.click(restaurantLink);

    expect(
      await screen.findByRole('heading', { name: 'Nhà hàng đang mở cửa' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Cơm Tấm Cô Ba')).toBeInTheDocument();
    expect(screen.getByText('Phở Gia Truyền & Trà Sữa')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Cơm Tấm Cô Ba'));
    expect(await screen.findByText(/25 Tạ Quang Bửu/)).toBeInTheDocument();
    expect((await screen.findAllByText('Cơm tấm sườn nướng')).length).toBeGreaterThan(0);
  });

  it('tìm kiếm nhà hàng trên /restaurants lọc đúng theo tên hoặc địa chỉ và nút xóa bộ lọc khôi phục danh sách', async () => {
    renderApp('/restaurants');

    expect(await screen.findByText('Cơm Tấm Cô Ba')).toBeInTheDocument();
    expect(screen.getByText('Phở Gia Truyền & Trà Sữa')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Tìm nhà hàng');
    fireEvent.change(searchInput, { target: { value: 'Xuân Thủy' } });

    expect(screen.getByText('Phở Gia Truyền & Trà Sữa')).toBeInTheDocument();
    expect(screen.queryByText('Cơm Tấm Cô Ba')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'Không tồn tại xyz' } });
    expect(screen.getByText('Không tìm thấy nhà hàng phù hợp')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả nhà hàng' }));
    expect(screen.getByText('Cơm Tấm Cô Ba')).toBeInTheDocument();
    expect(screen.getByText('Phở Gia Truyền & Trà Sữa')).toBeInTheDocument();
  });

  it('trang Thực đơn (/search) không còn hiển thị phần Nhà hàng đang mở cửa nhưng vẫn hiển thị thực đơn món ăn', async () => {
    renderApp('/search');

    expect(await screen.findByRole('heading', { name: 'Khám phá thực đơn' })).toBeInTheDocument();
    expect((await screen.findAllByText('Cơm tấm sườn nướng')).length).toBeGreaterThan(0);

    expect(screen.queryByText(/Nhà hàng đang mở cửa/)).toBeNull();
    expect(screen.queryByText('Xem thực đơn nhà hàng')).toBeNull();
  });
});
