import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import ClassicRestaurantBackdrop from '../components/customer/ClassicRestaurantBackdrop';

export default function CustomerLayout() {
  const location = useLocation();
  const path = location.pathname;

  const isAuthPage = path === '/login' || path === '/register';
  const isCheckoutPage = path === '/checkout';
  const isClassicTheme = path === '/' || path === '/search';
  const isFullBleed = isAuthPage || isCheckoutPage;

  // Chọn tông màu thanh điều hướng nổi khớp với nền của từng trang
  const headerTheme = isClassicTheme
    ? 'classic'
    : isCheckoutPage
      ? 'sakura'
      : isAuthPage
        ? 'auth'
        : 'light';

  const outerBg = isClassicTheme
    ? 'bg-[#18100c] text-amber-50'
    : isCheckoutPage
      ? 'bg-[#170f1d]'
      : 'bg-slate-50';

  return (
    <div className={`min-h-screen flex flex-col relative ${outerBg}`}>
      {isClassicTheme && <ClassicRestaurantBackdrop />}
      <Header theme={headerTheme} overlay={isFullBleed} />
      {isFullBleed ? (
        <main className="relative z-10 flex-1 w-full flex flex-col p-0 m-0">
          <Outlet />
        </main>
      ) : (
        <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 pt-6 pb-8">
          <Outlet />
        </main>
      )}
      <Footer noMarginTop={isFullBleed} />
    </div>
  );
}
