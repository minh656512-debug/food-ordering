import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AppRoutes from '../src/routes/AppRoutes';

const CUSTOMER_AN = {
  accountId: 2,
  username: 'kh_an',
  role: 'CUSTOMER',
  fullName: 'Nguyễn Văn An',
};

const CUSTOMER_BINH = {
  accountId: 3,
  username: 'kh_binh',
  role: 'CUSTOMER',
  fullName: 'Trần Thị Bình',
};

const SELLER_HUNG = {
  accountId: 5,
  username: 'nb_hung',
  role: 'SELLER',
  fullName: 'Phạm Quốc Hùng',
};

const loginAs = (user) => {
  if (!user) {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('currentUser');
    return;
  }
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

const getArticleTitles = (container) =>
  Array.from(container.querySelectorAll('article')).map((el) => {
    const heading = el.querySelector('h3');
    if (heading) return heading.textContent?.trim();
    const links = Array.from(el.querySelectorAll('a[title]'));
    return links[0]?.getAttribute('title') || '';
  });

describe('Tính năng thả tim món ăn & đưa lên đầu danh sách theo từng tài khoản khách hàng', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    localStorage.clear();
  });

  afterEach(() => {
    vi.doUnmock('../src/api/axiosClient');
    vi.resetModules();
    localStorage.clear();
  });

  it('HomePage: món được thả tim tự động nhảy lên đầu danh sách (món mới nhất lên số 1) và lọc được ở mục Yêu thích', async () => {
    loginAs(CUSTOMER_AN);
    const { container } = renderApp('/');

    expect(await screen.findByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    const initialTitles = getArticleTitles(container);
    expect(initialTitles[0]).toBe('Cơm tấm sườn nướng');
    expect(initialTitles.indexOf('Nước chanh')).toBeGreaterThan(0);

    // Thả tim Nước chanh -> nhảy ngay lên đầu danh sách
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Nước chanh' }));
    await waitFor(() => {
      expect(getArticleTitles(container)[0]).toBe('Nước chanh');
    });
    expect(screen.getByRole('button', { name: 'Bỏ thích Nước chanh' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Thả tim Nem rán -> Nem rán nhảy lên vị trí #1, Nước chanh xuống #2
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Nem rán' }));
    await waitFor(() => {
      const titles = getArticleTitles(container);
      expect(titles[0]).toBe('Nem rán');
      expect(titles[1]).toBe('Nước chanh');
    });

    // Bỏ thích Nem rán -> Nước chanh quay về #1, Nem rán trở lại vị trí bình thường
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ thích Nem rán' }));
    await waitFor(() => {
      const titles = getArticleTitles(container);
      expect(titles[0]).toBe('Nước chanh');
      expect(titles.indexOf('Nem rán')).toBeGreaterThan(1);
    });

    // Mở mục Yêu thích trên thanh danh mục -> chỉ hiển thị Nước chanh
    fireEvent.click(screen.getByRole('button', { name: /^(?:\d+\s*)?Yêu thích(?:\s*\d+)?$/i }));
    await waitFor(() => {
      expect(getArticleTitles(container)).toEqual(['Nước chanh']);
    });
  });

  it('cô lập hoàn toàn giữa các tài khoản khách hàng khi chuyển đổi đăng nhập', async () => {
    // Khách An thả tim Nước chanh
    loginAs(CUSTOMER_AN);
    const viewAn = renderApp('/');
    expect(await screen.findByText('Nước chanh')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Nước chanh' }));
    await waitFor(() => {
      expect(getArticleTitles(viewAn.container)[0]).toBe('Nước chanh');
    });
    viewAn.unmount();

    // Đổi sang khách Bình -> không dính tim của An, thả tim Trà đào cam sả
    loginAs(CUSTOMER_BINH);
    const viewBinh = renderApp('/');
    expect(await screen.findByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    expect(getArticleTitles(viewBinh.container)[0]).toBe('Cơm tấm sườn nướng');
    expect(screen.getByRole('button', { name: 'Yêu thích Nước chanh' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Trà đào cam sả' }));
    await waitFor(() => {
      expect(getArticleTitles(viewBinh.container)[0]).toBe('Trà đào cam sả');
    });
    viewBinh.unmount();

    // Quay lại khách An -> vẫn giữ nguyên Nước chanh ở đầu danh sách, không có Trà đào cam sả
    loginAs(CUSTOMER_AN);
    const viewAnAgain = renderApp('/');
    expect(await screen.findByText('Nước chanh')).toBeInTheDocument();
    await waitFor(() => {
      expect(getArticleTitles(viewAnAgain.container)[0]).toBe('Nước chanh');
    });
    expect(screen.getByRole('button', { name: 'Yêu thích Trà đào cam sả' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('khách chưa đăng nhập bấm tim sẽ chuyển hướng /login; tài khoản không phải khách hàng không lưu được yêu thích', async () => {
    loginAs(null);
    const guestView = renderApp('/');
    expect(await screen.findByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Yêu thích$/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Cơm tấm sườn nướng' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    guestView.unmount();

    loginAs(SELLER_HUNG);
    const sellerView = renderApp('/');
    expect(await screen.findByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Cơm tấm sườn nướng' }));
    expect(
      await screen.findByText('Tính năng yêu thích món ăn chỉ áp dụng cho tài khoản khách hàng')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yêu thích Cơm tấm sườn nướng' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('SearchPage (/search): thả tim trên trang 1 hoặc trang 2 đều nhảy lên đầu trang 1 và lọc được ở chip Yêu thích', async () => {
    loginAs(CUSTOMER_AN);
    const { container } = renderApp('/search');

    expect(await screen.findByText('Cơm tấm sườn nướng')).toBeInTheDocument();
    expect(getArticleTitles(container)[0]).toBe('Cơm tấm sườn nướng');

    // Thả tim món ở trang 1 (Bún bò Huế) -> nhảy ngay lên đầu trang 1
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Bún bò Huế' }));
    await waitFor(() => {
      expect(getArticleTitles(container)[0]).toBe('Bún bò Huế');
    });

    // Sang trang 2 thả tim Chè khúc bạch -> tự chuyển về trang 1 và đưa Chè khúc bạch lên #1
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(await screen.findByText('Chè khúc bạch')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Chè khúc bạch' }));

    await waitFor(() => {
      const titles = getArticleTitles(container);
      expect(titles[0]).toBe('Chè khúc bạch');
      expect(titles[1]).toBe('Bún bò Huế');
    });

    // Lọc chip Yêu thích
    fireEvent.click(screen.getByRole('button', { name: /^(?:\d+\s*)?Yêu thích(?:\s*\d+)?$/i }));
    await waitFor(() => {
      expect(getArticleTitles(container)).toEqual(['Chè khúc bạch', 'Bún bò Huế']);
    });
  });

  it('RestaurantDetailPage: món thả tim hiển thị ở mục Món yêu thích của bạn trên cùng, lên đầu danh mục và đồng bộ từ DishDetailModal', async () => {
    loginAs(CUSTOMER_AN);
    const view = renderApp('/restaurants/1');

    expect(await screen.findByRole('heading', { name: 'Cơm Tấm Cô Ba' })).toBeInTheDocument();
    expect((await screen.findAllByText('Nước chanh')).length).toBeGreaterThan(0);

    // Thả tim Nước chanh -> xuất hiện mục Món yêu thích của bạn (1) ở đầu thực đơn
    const heartLemonBtns = screen.getAllByRole('button', { name: 'Yêu thích Nước chanh' });
    fireEvent.click(heartLemonBtns[0]);

    expect(await screen.findByText('Món yêu thích của bạn')).toBeInTheDocument();
    const favSection = document.getElementById('cat-favorites');
    expect(favSection).toBeTruthy();
    expect(getArticleTitles(favSection)).toEqual(['Nước chanh']);

    // Mở DishDetailModal của Nem rán và thả tim ngay trong modal
    const nemTitle = screen.getAllByText('Nem rán')[0];
    fireEvent.click(nemTitle);
    const dialog = await screen.findByRole('dialog');
    const modalHeartBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.includes('Yêu thích Nem rán')
    );
    expect(modalHeartBtn).toBeTruthy();
    fireEvent.click(modalHeartBtn);

    await waitFor(() => {
      expect(getArticleTitles(document.getElementById('cat-favorites'))).toEqual([
        'Nem rán',
        'Nước chanh',
      ]);
    });

    // Đóng modal và kiểm tra sắp xếp giá vẫn giữ món yêu thích ở đầu
    fireEvent.click(screen.getByLabelText('Đóng chi tiết món ăn'));
    fireEvent.change(screen.getByLabelText('Sắp xếp món ăn'), { target: { value: 'price_asc' } });
    await waitFor(() => {
      const titles = getArticleTitles(view.container);
      expect(titles[0]).toBe('Nem rán');
      expect(titles[1]).toBe('Nước chanh');
    });
    view.unmount();

    // Sang tài khoản khách Bình -> không còn mục Món yêu thích của bạn
    loginAs(CUSTOMER_BINH);
    renderApp('/restaurants/1');
    expect(await screen.findByRole('heading', { name: 'Cơm Tấm Cô Ba' })).toBeInTheDocument();
    expect(screen.queryByText('Món yêu thích của bạn')).toBeNull();
  });

  it('DishDetailPage (/dishes/:id): thả tim ở trang chi tiết món đồng bộ đưa món lên đầu trên Trang chủ', async () => {
    loginAs(CUSTOMER_AN);
    const detailView = renderApp('/dishes/5');

    expect(await screen.findByRole('heading', { name: 'Bún chả Hà Nội' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích Bún chả Hà Nội' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Bỏ thích Bún chả Hà Nội' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
    detailView.unmount();

    const homeView = renderApp('/');
    expect(await screen.findByText('Bún chả Hà Nội')).toBeInTheDocument();
    await waitFor(() => {
      expect(getArticleTitles(homeView.container)[0]).toBe('Bún chả Hà Nội');
    });
  });

  it('chế độ API thật (USE_MOCK: false): gọi đúng GET /favorites/dishes và POST /favorites/dishes/:id/toggle theo từng khách hàng', async () => {
    vi.resetModules();

    let serverFavIds = [7];
    const mockGet = vi.fn(async (url) => {
      if (url === '/favorites/dishes') {
        return {
          success: true,
          data: {
            dishIds: [...serverFavIds],
            items: serverFavIds.map((id) => ({
              dishId: id,
              favoritedAt: '2026-12-10T10:00:00.000Z',
              dish: { id, name: `Món #${id}`, price: 25000, status: 'AVAILABLE' },
            })),
          },
        };
      }
      return { success: true, data: [] };
    });

    const mockPost = vi.fn(async (url) => {
      const match = url.match(/^\/favorites\/dishes\/(\d+)\/toggle$/);
      if (match) {
        const id = Number(match[1]);
        const exists = serverFavIds.includes(id);
        serverFavIds = exists
          ? serverFavIds.filter((x) => x !== id)
          : [id, ...serverFavIds];
        return {
          success: true,
          data: {
            dishId: id,
            isFavorite: !exists,
            dishIds: [...serverFavIds],
          },
        };
      }
      return { success: true, data: {} };
    });

    vi.doMock('../src/api/axiosClient', () => ({
      USE_MOCK: false,
      default: { get: mockGet, post: mockPost },
    }));

    const { favoriteApi, readLocalFavoriteIds } = await import('../src/api/favoriteApi');

    const loaded = await favoriteApi.getMyFavorites(CUSTOMER_AN);
    expect(mockGet).toHaveBeenCalledWith('/favorites/dishes');
    expect(loaded.data.dishIds).toEqual([7]);
    expect(readLocalFavoriteIds(CUSTOMER_AN)).toEqual([7]);
    expect(readLocalFavoriteIds(CUSTOMER_BINH)).toEqual([]);

    const toggled = await favoriteApi.toggleFavorite(10, CUSTOMER_AN);
    expect(mockPost).toHaveBeenCalledWith('/favorites/dishes/10/toggle');
    expect(toggled.data.isFavorite).toBe(true);
    expect(toggled.data.dishIds).toEqual([10, 7]);
    expect(readLocalFavoriteIds(CUSTOMER_AN)).toEqual([10, 7]);
    expect(readLocalFavoriteIds(CUSTOMER_BINH)).toEqual([]);
  });
});
