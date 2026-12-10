import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Receipt, Search } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  PAYMENT_STATUS_META,
  formatDateTime,
} from '../../../utils/orderMeta';

const ORDER_FILTERS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'PREPARING', label: 'Đang chuẩn bị' },
  { value: 'DELIVERING', label: 'Đang giao' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'REJECTED', label: 'Bị từ chối' },
];

export default function RecentOrdersTable({
  orders = [],
  pagination = { page: 1, totalPages: 1, total: 0 },
  loading = false,
  search = '',
  onSearchChange,
  status = '',
  onStatusChange,
  onPageChange,
  onInspectOrder,
}) {
  return (
    <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4EFF8] pb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
            <Receipt className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Đơn hàng gần đây</h2>
            <p className="text-xs text-slate-500">
              Tổng cộng {(pagination?.total ?? orders.length).toLocaleString('vi-VN')} đơn trong khoảng thời gian
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm mã đơn, khách, quán..."
              aria-label="Tìm đơn hàng gần đây"
              className="w-48 rounded-xl border border-[#E4EFF8] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0878DF] focus:outline-none"
            />
          </div>

          <select
            aria-label="Lọc trạng thái đơn hàng"
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            className="rounded-xl border border-[#E4EFF8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#0878DF] focus:outline-none cursor-pointer"
          >
            {ORDER_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Link
            to="/admin/transactions"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0878DF] hover:underline ml-1"
          >
            Giám sát tất cả <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="overflow-x-auto">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            Không có đơn hàng nào phù hợp trong khoảng thời gian này.
          </p>
        ) : (
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-[#E4EFF8] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="py-2.5 pr-3">Mã đơn hàng</th>
                <th className="py-2.5 pr-3">Khách hàng</th>
                <th className="py-2.5 pr-3">Nhà hàng</th>
                <th className="py-2.5 pr-3 text-right">Tổng tiền</th>
                <th className="py-2.5 pr-3">Phương thức thanh toán</th>
                <th className="py-2.5 pr-3">Trạng thái thanh toán</th>
                <th className="py-2.5 pr-3">Trạng thái đơn hàng</th>
                <th className="py-2.5 text-right">Thời gian đặt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EFF8]">
              {orders.map((ord) => {
                const ordMeta = ORDER_STATUS_META[ord.status] || {
                  label: ord.status,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const payMeta = PAYMENT_STATUS_META[ord.paymentStatus] || {
                  label: ord.paymentStatus || 'Đang chờ',
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const methodLabel =
                  PAYMENT_METHOD_META[ord.paymentMethod]?.label || ord.paymentMethod || '—';

                return (
                  <tr
                    key={ord.id}
                    onClick={() => onInspectOrder?.(ord)}
                    className={`hover:bg-[#EAF6FF]/50 ${onInspectOrder ? 'cursor-pointer' : ''}`}
                  >
                    <td className="py-3 pr-3 font-bold tabular-nums">
                      <Link
                        to={`/admin/transactions?orderId=${ord.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#0878DF] hover:underline"
                      >
                        #{ord.id}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 font-medium text-slate-800">
                      {ord.customerName || ord.receiverName || '—'}
                    </td>
                    <td className="py-3 pr-3 text-slate-600">{ord.shop?.name || '—'}</td>
                    <td className="py-3 pr-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatMoney(ord.totalAmount)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-700">{methodLabel}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${payMeta.badge}`}
                      >
                        {payMeta.label}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ordMeta.badge}`}
                      >
                        {ordMeta.label}
                      </span>
                    </td>
                    <td className="py-3 text-right text-xs text-slate-500 tabular-nums">
                      {formatDateTime(ord.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[#E4EFF8] pt-3 text-xs text-slate-500">
          <span>
            Trang {pagination.page} / {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => onPageChange(pagination.page - 1)}
              className="rounded-lg border border-[#E4EFF8] px-3 py-1 font-semibold text-slate-700 hover:bg-[#EAF6FF] disabled:opacity-50 cursor-pointer"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => onPageChange(pagination.page + 1)}
              className="rounded-lg border border-[#E4EFF8] px-3 py-1 font-semibold text-slate-700 hover:bg-[#EAF6FF] disabled:opacity-50 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
