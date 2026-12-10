import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import ScrollToTop, { resetScrollToTop } from '../src/components/common/ScrollToTop';

describe('ScrollToTop', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    document.documentElement.scrollTop = 250;
    document.body.scrollTop = 250;
  });

  it('resetScrollToTop resets scroll immediately with instant behavior', () => {
    resetScrollToTop();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(document.documentElement.scrollTop).toBe(0);
    expect(document.body.scrollTop).toBe(0);
  });

  it('scrolls to top on route navigation and re-clicking same menu link', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollToTop />
        <nav>
          <Link to="/" onClick={resetScrollToTop}>Trang chủ</Link>
          <Link to="/search" onClick={resetScrollToTop}>Thực đơn</Link>
          <Link to="/#promo">Ưu đãi</Link>
        </nav>
        <Routes>
          <Route path="/" element={<div id="promo">Home</div>} />
          <Route path="/search" element={<div>Search</div>} />
        </Routes>
      </MemoryRouter>
    );

    window.scrollTo.mockClear();
    fireEvent.click(screen.getByText('Thực đơn'));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });

    window.scrollTo.mockClear();
    document.documentElement.scrollTop = 400;
    fireEvent.click(screen.getByText('Trang chủ'));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    expect(document.documentElement.scrollTop).toBe(0);

    const promoEl = document.getElementById('promo');
    promoEl.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByText('Ưu đãi'));
    expect(promoEl.scrollIntoView).toHaveBeenCalled();
  });
});
