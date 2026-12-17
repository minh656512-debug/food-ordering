import React from 'react';
import { Outlet } from 'react-router-dom';
import {
  ClipboardList,
  UtensilsCrossed,
  Clock,
  TrendingUp,
  Store,
  FilePlus2,
  MessageSquare,
  Ticket,
  Undo2,
} from 'lucide-react';
import Sidebar from '../components/layout/Sidebar';

const sellerLinks = [
  { to: '/seller/orders', label: 'Quản lý đơn hàng', Icon: ClipboardList },
  { to: '/seller/refunds', label: 'Quản lý hoàn tiền', Icon: Undo2 },
  { to: '/seller/menu', label: 'Quản lý thực đơn', Icon: UtensilsCrossed },
  { to: '/seller/promotions', label: 'Khuyến mãi cửa hàng', Icon: Ticket },
  { to: '/seller/reviews', label: 'Quản lý đánh giá', Icon: MessageSquare },
  { to: '/seller/orders/history', label: 'Lịch sử đơn hàng', Icon: Clock },
  { to: '/seller/revenue', label: 'Thống kê doanh thu', Icon: TrendingUp },
  { to: '/seller/shop-info', label: 'Thông tin cửa hàng', Icon: Store },
  { to: '/seller/register-shop', label: 'Đăng ký cửa hàng', Icon: FilePlus2 },
];

export default function SellerLayout() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EBF5FF] via-[#F4F8FC] to-[#FFFFFF] text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row gap-6">
        <Sidebar title="Kênh Người Bán (SELLER)" links={sellerLinks} />
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
