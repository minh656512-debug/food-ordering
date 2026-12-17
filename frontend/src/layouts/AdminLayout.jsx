import React from 'react';
import { Outlet } from 'react-router-dom';
import {
  BarChart3,
  Store,
  Users,
  Layers,
  ReceiptText,
  MessageSquare,
  Ticket,
  Undo2,
} from 'lucide-react';
import Sidebar from '../components/layout/Sidebar';

const adminLinks = [
  { to: '/admin/statistics', label: 'Thống kê hệ thống', Icon: BarChart3 },
  { to: '/admin/sellers', label: 'Duyệt người bán', Icon: Store },
  { to: '/admin/accounts', label: 'Quản lý tài khoản', Icon: Users },
  { to: '/admin/categories', label: 'Quản lý danh mục', Icon: Layers },
  { to: '/admin/promotions', label: 'Quản lý khuyến mãi', Icon: Ticket },
  { to: '/admin/reviews', label: 'Quản lý đánh giá', Icon: MessageSquare },
  { to: '/admin/refunds', label: 'Quản lý hoàn tiền', Icon: Undo2 },
  { to: '/admin/transactions', label: 'Giám sát đơn & giao dịch', Icon: ReceiptText },
];

export default function AdminLayout() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EBF5FF] via-[#F4F8FC] to-[#FFFFFF] text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row gap-6">
        <Sidebar title="Quản Trị Viên (ADMIN)" links={adminLinks} />
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
