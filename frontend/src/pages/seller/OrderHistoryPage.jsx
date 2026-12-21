import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Eye,
  Inbox,
  Loader2,
  MapPin,
  Phone,
  ReceiptText,
  Search,
  User,
} from 'lucide-react';
import { sellerApi } from '../../api/sellerApi';
import { orderApi } from '../../api/orderApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { formatMoney } from '../../utils/formatMoney';
import { matchesQuery } from '../../utils/searchUtils';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  PAYMENT_STATUS_META,
  formatDateTime,
} from '../../utils/orderMeta';
import {
  AdminErrorBanner,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const HISTORY_FILTERS = [
  { key: 'ALL', label: 'Tất cả', test: () => true },
  { key: 'COMPLETED', label: 'Hoàn thành', test: (o) => o.status === 'COMPLETED' },
  { key: 'CANCELLED', label: 'Đã hủy', test: (o) => o.status === 'CANCELLED' || o.status === 'REJECTED' },
];

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [query, setQuery] = useState('');

  const [selected, setSelected] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await sellerApi.getOrderHistory({
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      setOrders(res?.data?.items || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải lịch sử đơn hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['orders', 'payments', 'refunds'], () => load({ silent: true }));

  const counts = useMemo(
    () => Object.fromEntries(HISTORY_FILTERS.map((f) => [f.key, orders.filter(f.test).length])),
    [orders]
  );

  const filtered = useMemo(() => {
    const f = HISTORY_FILTERS.find((x) => x.key === statusFilter) || HISTORY_FILTERS[0];
    const cleanQ = query.trim().replace(/^#/, '');
    return orders.filter((o) => {
      if (!f.test(o)) return false;
      if (!cleanQ) return true;
      return (
        String(o.id).includes(cleanQ) ||
        matchesQuery(o.receiverName || o.customer?.fullName, cleanQ)
      );
    });
  }, [orders, statusFilter, query]);

  const openInvoice = async (ord) => {
    setSelected(ord);
    if ((!ord.items || ord.items.length === 0) && orderApi.getOrderDetail) {
      setLoadingDetail(true);
      try {
        const res = await orderApi.getOrderDetail(ord.id);
        if (res?.data && res.data.id === ord.id) {
          setSelected((prev) => (prev?.id === ord.id ? { ...prev, ...res.data } : prev));
          setOrders((list) => list.map((x) => (x.id === ord.id ? { ...x, ...res.data } : x)));
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có nếu không tải thêm được chi tiết
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Lịch sử đơn hàng"
        subtitle="Tra cứu hóa đơn các đơn hàng đã hoàn thành, đã hủy hoặc bị từ chối của cửa hàng."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* Thanh công cụ lọc theo ngày, trạng thái và từ khóa */}
      <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã đơn (#id) hoặc tên khách"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:bg-white focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              <Calendar className="h-3.5 w-3.5 text-[#0B74E5]" />
              Từ
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0B74E5]"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              Đến
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0B74E5]"
              />
            </label>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Xóa ngày
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2">
          {HISTORY_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-sky-50 text-[#0B74E5]'
                  }`}
                >
                  {counts[f.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng lịch sử đơn hàng */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Mã đơn</th>
                <th className="px-4 py-3.5">Ngày đặt</th>
                <th className="px-4 py-3.5">Khách hàng</th>
                <th className="px-4 py-3.5 text-center">Số món</th>
                <th className="px-4 py-3.5 text-right">Tổng tiền</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-4 rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!loading &&
                filtered.map((ord) => {
                  const st = ORDER_STATUS_META[ord.status] || {
                    label: ord.status,
                    badge: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const itemQty =
                    ord.itemCount ??
                    (ord.items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);

                  return (
                    <tr key={ord.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-slate-900 tabular-nums">
                        #{ord.id}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                        {formatDateTime(ord.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {ord.receiverName || ord.customer?.fullName || 'Khách hàng'}
                      </td>
                      <td className="px-4 py-3.5 text-center text-slate-700 tabular-nums">
                        {itemQty || 1} món
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#0B74E5] tabular-nums">
                        {formatMoney(ord.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${st.badge}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openInvoice(ord)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length === 0 && !error && (
          <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
            <Inbox className="h-9 w-9 text-sky-300" />
            <p className="text-sm font-medium text-slate-600">Không có đơn hàng trong lịch sử</p>
          </div>
        )}
      </div>

      {/* Modal Hóa đơn chi tiết */}
      <AdminModal
        open={!!selected}
        title={selected ? `Hóa đơn đơn hàng #${selected.id}` : ''}
        subtitle={selected ? `Đặt lúc ${formatDateTime(selected.createdAt)}` : ''}
        onClose={() => setSelected(null)}
        maxWidth="max-w-2xl"
        footer={
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
        }
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-2">
                <ReceiptText className="h-5 w-5 text-[#0B74E5]" />
                <span className="font-semibold text-slate-900">Trạng thái hóa đơn</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.payment?.method && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${PAYMENT_METHOD_META[selected.payment.method]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                    {PAYMENT_METHOD_META[selected.payment.method]?.label || selected.payment.method}
                  </span>
                )}
                {selected.payment?.status && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${PAYMENT_STATUS_META[selected.payment.status]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                    {PAYMENT_STATUS_META[selected.payment.status]?.label || selected.payment.status}
                  </span>
                )}
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${ORDER_STATUS_META[selected.status]?.badge || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                  {ORDER_STATUS_META[selected.status]?.label || selected.status}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-slate-700">
              <p className="flex items-center gap-2 font-semibold text-slate-900">
                <User className="h-4 w-4 text-[#0B74E5]" />
                {selected.receiverName || selected.customer?.fullName || 'Khách hàng'}
              </p>
              <p className="flex items-center gap-2 tabular-nums">
                <Phone className="h-4 w-4 text-[#0B74E5]" />
                {selected.receiverPhone || '—'}
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B74E5]" />
                <span>{selected.deliveryAddress || '—'}</span>
              </p>
              {selected.note && (
                <p className="pt-1 text-xs text-slate-500">Ghi chú: {selected.note}</p>
              )}
              {selected.reason && (
                <p className="pt-1 text-xs font-medium text-rose-600">Lý do hủy/từ chối: {selected.reason}</p>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">Chi tiết món ăn</h3>
                {loadingDetail && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B74E5]" />
                    Đang tải hóa đơn...
                  </span>
                )}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2.5">Món</th>
                      <th className="px-3.5 py-2.5 text-right">SL</th>
                      <th className="px-3.5 py-2.5 text-right">Đơn giá</th>
                      <th className="px-3.5 py-2.5 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(!selected.items || selected.items.length === 0) && (
                      <tr>
                        <td colSpan={4} className="px-3.5 py-4 text-center text-slate-400">
                          {selected.itemNames?.length
                            ? selected.itemNames.join(', ')
                            : 'Không có chi tiết món'}
                        </td>
                      </tr>
                    )}
                    {(selected.items || []).map((it, idx) => (
                      <tr key={it.id ?? idx}>
                        <td className="px-3.5 py-2.5 font-medium text-slate-800">{it.dishName}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">{it.quantity}</td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums">
                          {formatMoney(it.price)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(it.subtotal ?? it.price * it.quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-slate-200 pt-3 text-xs">
              {Number(selected.storeDiscountAmount) > 0 && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>Tổng tiền món ăn</span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(selected.foodSubtotal ?? selected.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-700">
                    <span>Chi phí voucher cửa hàng tài trợ</span>
                    <span className="font-bold tabular-nums">
                      -{formatMoney(selected.storeDiscountAmount)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="font-semibold text-slate-700 text-sm">Thực nhận cửa hàng</span>
                <span className="text-xl font-bold text-[#0B74E5] tabular-nums">
                  {formatMoney(selected.storeNetRevenue ?? selected.totalAmount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}
