import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';

export default function CustomerLayout() {
  const location = useLocation();
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  if (isAuthPage) {
    return (
      <div className="min-h-screen flex flex-col bg-white text-slate-900">
        <Header floating />
        <main className="flex-1 w-full flex flex-col">
          <Outlet />
        </main>
        <Footer noTopMargin />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EBF5FF] via-[#F7FAFF] to-[#FFFFFF] text-slate-900">
      <Header />
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-12">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
