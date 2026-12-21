import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ChefHat, LogOut, Home } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useRealtime } from '../../hooks/useRealtimeRefresh';
import { USE_MOCK } from '../../api/axiosClient';
import { resetScrollToTop } from '../common/ScrollToTop';

export default function Sidebar({ title, links }) {
  const { user, logout } = useAuth();
  const { connected } = useRealtime();
  return (
    <aside className="w-full md:w-64 shrink-0 bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-4 flex flex-col gap-3 h-fit md:sticky md:top-6">
      <div className="pb-3 border-b border-sky-100 space-y-2">
        <Link to="/" onClick={resetScrollToTop} className="inline-flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ChefHat className="w-4 h-4" strokeWidth={2} />
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900">
            foodOrder <span className="text-[#0EA5E9]">VN</span>
          </span>
        </Link>
        <div>
          <div className="font-semibold text-sm text-slate-900">{title}</div>
          {user && (
            <div className="text-xs text-slate-500 mt-0.5 truncate">
              {user.fullName || user.username}
            </div>
          )}
          {!USE_MOCK && (
            <div
              className={`mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                connected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={
                connected
                  ? 'Đang tự động cập nhật trực tiếp'
                  : 'Đang kết nối lại máy chủ realtime...'
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span>{connected ? 'Trực tiếp' : 'Đang kết nối...'}</span>
            </div>
          )}
        </div>
      </div>

      <nav className="flex flex-row flex-wrap md:flex-col gap-1">
        {links.map((item) => {
          const Icon = item.Icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end
              onClick={resetScrollToTop}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0B74E5] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-sky-50 hover:text-[#0B74E5]'
                }`
              }
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />}
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="pt-3 border-t border-sky-100 flex flex-row md:flex-col gap-1">
        <Link
          to="/"
          onClick={resetScrollToTop}
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-sky-50 hover:text-[#0B74E5] transition-colors"
        >
          <Home className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Về trang khách hàng</span>
        </Link>
        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}
