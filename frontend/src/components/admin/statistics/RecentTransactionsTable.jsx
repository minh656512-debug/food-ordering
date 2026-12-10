import React from 'react';
import { Link } from 'react-router-dom';
import { CreditCard } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import {
  PAYMENT_METHOD_META,
  PAYMENT_STATUS_META,
  formatDateTime,
} from '../../../utils/orderMeta';

const TX_FILTERS = [
  { key: '', label: 'Tất cả' },
  { key: 'PAID', label: 'Thành công' },
  { key: 'FAILED', label: 'Thất bại' },
  { key: 'UNPAID', label: 'Đang chờ' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
];

export default function RecentTransactionsTable({
  transactions = [],
  pagination = { page: 1, totalPages: 1, total: 0 },
  loading = false,
  status = '',
  onStatusChange,
  onPageChange,
}) {
  return (
    <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4EFF8] pb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
            <CreditCard className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-slate-900">Giao dịch thanh toán</h2>
            <p className="text-xs text-slate-500">
              Theo dõi mã giao dịch, phương thức và trạng thái thanh toán toàn hệ thống
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TX_FILTERS.map((f) => {
            const active = status === f.key;
            return (
              <button
                key={f.key || 'ALL'}
                type="button"
                onClick={() => onStatusChange(f.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0878DF] text-white'
                    : 'border border-[#E4EFF8] bg-[#EAF6FF]/40 text-slate-600 hover:bg-[#EAF6FF] hover:text-[#0868C5]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            Chưa có giao dịch nào phù hợp trong khoảng thời gian đã chọn.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-[#E4EFF8] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="py-2.5 pr-3">Mã giao dịch</th>
                <th className="py-2.5 pr-3">Mã đơn hàng</th>
                <th className="py-2.5 pr-3">Khách hàng</th>
                <th className="py-2.5 pr-3">Phương thức thanh toán</th>
                <th className="py-2.5 pr-3 text-right">Số tiền</th>
                <th className="py-2.5 pr-3">Thời gian</th>
                <th className="py-2.5 text-right">Trạng thái giao dịch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EFF8]">
              {transactions.map((tx) => {
                const st = PAYMENT_STATUS_META[tx.status] || {
                  label: tx.status,
                  badge: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                const methodLabel = PAYMENT_METHOD_META[tx.method]?.label || tx.method || '—';

                return (
                  <tr key={tx.id} className="hover:bg-[#EAF6FF]/50">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-700">
                      {tx.transactionCode || tx.transactionId || `GD-${tx.id}`}
                    </td>
                    <td className="py-3 pr-3 font-bold tabular-nums">
                      <Link
                        to={`/admin/transactions?orderId=${tx.orderId}`}
                        className="text-[#0878DF] hover:underline"
                      >
                        #{tx.orderId}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 font-medium text-slate-800">{tx.customerName || '—'}</td>
                    <td className="py-3 pr-3 text-xs text-slate-700">{methodLabel}</td>
                    <td className="py-3 pr-3 text-right font-bold text-[#0878DF] tabular-nums">
                      {formatMoney(tx.amount)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="py-3 text-right">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}
                      >
                        {st.label}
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
