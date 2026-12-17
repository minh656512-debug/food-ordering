import React from 'react';
import { FileCheck2, Search, X } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatDateTime,
} from '../../../utils/orderMeta';

const ORDER_FILTERS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'PREPARING', label: 'Đang chuẩn bị' },
  { value: 'DELIVERING', label: 'Đang giao' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'REJECTED', label: 'Bị từ chối' },
];

export default function OrderCommissionDetailSection({
  orders = [],
  pagination = { page: 1, totalPages: 1, total: 0 },
  summary = null,
  loading = false,
  selectedShop = null,
  onClearShopFilter,
  search = '',
  onSearchChange,
  status = '',
  onStatusChange,
  onlyEligible = false,
  onToggleEligible,
  onPageChange,
  onInspectOrder,
}) {
  return (
    <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-[#E4EFF8] pb-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
            <FileCheck2 className="h-4.5 w-4.5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Chi tiết hoa hồng từng đơn hàng
              </h2>
              {selectedShop && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-[#EAF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#0878DF]">
                  Cửa hàng: {selectedShop.name}
                  <button
                    type="button"
                    onClick={onClearShopFilter}
                    aria-label="Xóa lọc cửa hàng"
                    className="rounded-full hover:bg-sky-200/60 p-0.5 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Đối chiếu từng đơn: Doanh thu tính hoa hồng = Giá trị món ăn - Giảm giá cửa hàng (không tính phí giao hàng) · Tổng hoa hồng:{' '}
              <strong className="text-[#0878DF] tabular-nums">
                {formatMoney(summary?.platformCommission ?? 0)}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4EFF8] bg-[#EAF6FF]/40 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyEligible}
              onChange={(e) => onToggleEligible?.(e.target.checked)}
              className="accent-[#0878DF]"
            />
            Chỉ đơn tính hoa hồng
          </label>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Tìm mã đơn, cửa hàng..."
              aria-label="Tìm chi tiết hoa hồng đơn hàng"
              className="w-44 sm:w-52 rounded-xl border border-[#E4EFF8] bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0878DF] focus:outline-none"
            />
          </div>

          <select
            aria-label="Lọc trạng thái đơn hoa hồng"
            value={status}
            onChange={(e) => onStatusChange?.(e.target.value)}
            className="rounded-xl border border-[#E4EFF8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#0878DF] focus:outline-none cursor-pointer"
          >
            {ORDER_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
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
            Không có đơn hàng nào phù hợp bộ lọc đối soát hoa hồng.
          </p>
        ) : (
          <table className="w-full min-w-[1160px] text-xs">
            <thead className="border-b border-[#E4EFF8] text-left font-semibold text-slate-500">
              <tr>
                <th className="py-2.5 pr-3">Mã đơn hàng</th>
                <th className="py-2.5 pr-3">Ngày đặt</th>
                <th className="py-2.5 pr-3">Tên cửa hàng</th>
                <th className="py-2.5 pr-3 text-right">Giá trị món ăn</th>
                <th className="py-2.5 pr-3 text-right">Khoản giảm do cửa hàng tài trợ</th>
                <th className="py-2.5 pr-3 text-right">Khoản giảm do sàn tài trợ</th>
                <th className="py-2.5 pr-3 text-right">Doanh thu tính hoa hồng</th>
                <th className="py-2.5 pr-3 text-center">Tỷ lệ hoa hồng</th>
                <th className="py-2.5 pr-3 text-right">Hoa hồng sàn</th>
                <th className="py-2.5 pr-3 text-right">Doanh thu cửa hàng được hưởng</th>
                <th className="py-2.5 pr-3">Trạng thái thanh toán</th>
                <th className="py-2.5">Trạng thái đơn hàng</th>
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

                return (
                  <tr
                    key={ord.id}
                    onClick={() => onInspectOrder?.(ord)}
                    className="hover:bg-[#EAF6FF]/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-bold text-[#0878DF] tabular-nums">#{ord.id}</td>
                    <td className="py-3 pr-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(ord.createdAt)}
                    </td>
                    <td className="py-3 pr-3 font-medium text-slate-800">{ord.shopName || '—'}</td>
                    <td className="py-3 pr-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatMoney(ord.foodSubtotal ?? 0)}
                    </td>
                    <td className="py-3 pr-3 text-right text-amber-700 font-medium tabular-nums">
                      {ord.storeDiscountAmount > 0 ? `-${formatMoney(ord.storeDiscountAmount)}` : '0 ₫'}
                    </td>
                    <td className="py-3 pr-3 text-right text-sky-700 font-medium tabular-nums">
                      {ord.platformDiscountAmount > 0
                        ? `-${formatMoney(ord.platformDiscountAmount)}`
                        : '0 ₫'}
                    </td>
                    <td className="py-3 pr-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatMoney(ord.commissionableRevenue ?? 0)}
                    </td>
                    <td className="py-3 pr-3 text-center tabular-nums">
                      <span className="inline-flex rounded-full bg-[#EAF6FF] px-2 py-0.5 font-bold text-[#0878DF]">
                        {Number(ord.commissionRate ?? 3)}%
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right font-bold text-[#0878DF] tabular-nums">
                      {formatMoney(ord.platformCommission ?? 0)}
                    </td>
                    <td className="py-3 pr-3 text-right font-bold text-emerald-700 tabular-nums">
                      {formatMoney(ord.storeNetEarnings ?? 0)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold ${payMeta.badge}`}
                      >
                        {payMeta.label}
                      </span>
                      {ord.paymentStatus === 'PAID' && Number(ord.refundedAmount || 0) > 0 && (
                        <div className="mt-1 text-[11px] font-semibold text-rose-600 tabular-nums">
                          Hoàn 1 phần: -{formatMoney(ord.refundedAmount)}
                        </div>
                      )}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold ${ordMeta.badge}`}
                      >
                        {ordMeta.label}
                      </span>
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
            Trang {pagination.page} / {pagination.totalPages} ({pagination.total} đơn)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => onPageChange?.(pagination.page - 1)}
              className="rounded-lg border border-[#E4EFF8] px-3 py-1 font-semibold text-slate-700 hover:bg-[#EAF6FF] disabled:opacity-50 cursor-pointer"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => onPageChange?.(pagination.page + 1)}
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
