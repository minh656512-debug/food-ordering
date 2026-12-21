import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Inbox,
  Loader2,
  Receipt,
  Search,
  Undo2,
  Wallet,
} from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import { matchesQuery } from '../../utils/searchUtils';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
  PAYMENT_STATUS_META,
  formatDateTime,
  orderRefundState,
} from '../../utils/orderMeta';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const metaOf = (map, key, fallback) => {
  const m = (map && map[key]) || {};
  return {
    label: m.label || fallback || key || '—',
    cls: m.badge || m.className || 'bg-slate-100 text-slate-700 border-slate-200',
  };
};

const isRefundReq = (o) => {
  try {
    return orderRefundState(o) === 'REQUESTED';
  } catch {
    return false;
  }
};
const isRefunded = (o) => o.payment?.status === 'REFUNDED' || !!o.refund?.refundedAt;
const isRefundGroup = (o) => isRefunded(o) || isRefundReq(o);
const isPaid = (o) => o.payment?.status === 'PAID' && !isRefunded(o);
const isPending = (o) => !o.payment || o.payment.status === 'UNPAID';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả', test: () => true },
  { key: 'PAID', label: 'Đã thanh toán', test: isPaid },
  { key: 'PENDING', label: 'Chờ thanh toán', test: isPending },
  { key: 'REFUND', label: 'Hoàn tiền', test: isRefundGroup },
];

function Badge({ meta }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

function Timeline({ order }) {
  const p = order.payment;
  const methodLabel = p
    ? metaOf(PAYMENT_METHOD_META, p.method, p.method === 'COD' ? 'Tiền mặt (COD)' : 'SePay VietQR').label
    : '—';
  const steps = [
    {
      done: true,
      title: 'Khởi tạo đơn hàng & giao dịch',
      desc: `${methodLabel} • ${formatMoney(p?.amount ?? order.totalAmount)}`,
      time: order.createdAt,
    },
  ];
  if (!p) {
    steps.push({ done: false, title: 'Chưa có giao dịch thanh toán', desc: '' });
  } else if (p.status === 'FAILED') {
    steps.push({
      done: true,
      title: 'Thanh toán thất bại',
      desc: p.transactionId ? `Mã GD: ${p.transactionId}` : '',
      time: p.paidAt,
      bad: true,
    });
  } else {
    const paid = p.status === 'PAID' || p.status === 'REFUNDED' || !!p.paidAt;
    steps.push({
      done: paid,
      title: paid ? 'Đã thanh toán' : p.method === 'COD' ? 'Chờ thu tiền khi giao hàng' : 'Chờ khách quét VietQR',
      desc: paid && p.transactionId ? `Mã GD: ${p.transactionId}` : '',
      time: p.paidAt,
    });
  }
  if (isRefundReq(order)) {
    steps.push({
      done: false,
      title: 'Yêu cầu hoàn tiền chờ duyệt',
      desc: order.refund?.reason || order.reason || 'Đơn đã thanh toán nhưng bị hủy / từ chối',
      warn: true,
    });
  }
  if (isRefunded(order)) {
    steps.push({
      done: true,
      title: 'Đã hoàn tiền',
      desc: `${formatMoney(order.refund?.amount ?? p?.amount ?? order.totalAmount)}${
        order.refund?.reason ? ` • ${order.refund.reason}` : ''
      }`,
      time: order.refund?.refundedAt,
    });
  }

  return (
    <ol className="space-y-4">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3">
          <div className="flex flex-col items-center">
            <span
              className={`mt-1 h-3 w-3 rounded-full border-2 ${
                s.bad
                  ? 'border-rose-500 bg-rose-500'
                  : s.warn
                    ? 'border-amber-500 bg-white'
                    : s.done
                      ? 'border-[#0B74E5] bg-[#0B74E5]'
                      : 'border-slate-300 bg-white'
              }`}
            />
            {i < steps.length - 1 && <span className="mt-1 w-px flex-1 bg-slate-200" />}
          </div>
          <div className="pb-1">
            <p className="text-sm font-semibold text-slate-800">{s.title}</p>
            {s.desc && <p className="text-xs text-slate-500">{s.desc}</p>}
            {s.time && <p className="text-xs text-slate-400 tabular-nums">{formatDateTime(s.time)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function TransactionMonitorPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialOrderId = searchParams.get('orderId');
  const autoOpenedRef = useRef(false);

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [query, setQuery] = useState(initialOrderId ? String(initialOrderId) : '');
  const [filter, setFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [approving, setApproving] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async (pg = 1, { silent = false } = {}) => {
    if (!silent) {
      if (pg === 1) setLoading(true);
      else setLoadingMore(true);
      setError('');
    }
    try {
      const fn = orderApi.getAdminTransactions || orderApi.getAdminOrders;
      const res = await fn.call(orderApi, { page: pg, limit: 50 });
      const items = res?.data?.items || (Array.isArray(res?.data) ? res.data : []);
      setOrders((prev) => (pg === 1 ? items : [...prev, ...items]));
      setPagination(res?.data?.pagination || null);
      setFromMock(!!res?.fromMock);
      setPage(pg);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải dữ liệu giao dịch');
    } finally {
      if (!silent) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    load(1);
  }, [load]);

  useRealtimeRefresh(['orders', 'payments', 'refunds'], () => load(1, { silent: true }));

  useEffect(() => {
    if (!initialOrderId || autoOpenedRef.current || loading || orders.length === 0) return;
    const match = orders.find((o) => String(o.id) === String(initialOrderId));
    autoOpenedRef.current = true;
    if (match) {
      setSelectedId(match.id);
    }
  }, [initialOrderId, loading, orders]);

  const stats = useMemo(
    () => ({
      total: pagination?.total ?? orders.length,
      revenue: orders
        .filter(isPaid)
        .reduce((s, o) => s + Number(o.payment?.amount ?? o.totalAmount ?? 0), 0),
      success: orders.filter(isPaid).length,
      refundReq: orders.filter(isRefundReq).length,
    }),
    [orders, pagination]
  );

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.key, orders.filter(f.test).length])),
    [orders]
  );

  const filtered = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter) || FILTERS[0];
    const q = query.trim().replace(/^#/, '');
    return orders.filter((o) => {
      if (!f.test(o)) return false;
      if (!q) return true;
      return (
        String(o.id).includes(q) ||
        matchesQuery(o.customer?.fullName || o.receiverName, q) ||
        matchesQuery(o.shop?.name, q)
      );
    });
  }, [orders, filter, query]);

  const selected = orders.find((o) => o.id === selectedId) || null;
  const hasMore = pagination
    ? page < (pagination.totalPages ?? Math.ceil((pagination.total || 0) / 50))
    : false;

  const openDetail = async (o) => {
    setModalError('');
    setSelectedId(o.id);

    // Khi nối backend thật, /admin/transactions chỉ trả bản tóm tắt nên cần gọi thêm chi tiết món
    if ((!o.items || o.items.length === 0) && orderApi.getOrderDetail) {
      setLoadingDetail(true);
      try {
        const res = await orderApi.getOrderDetail(o.id);
        const detail = res?.data;
        if (detail && detail.id === o.id) {
          setOrders((prev) =>
            prev.map((row) =>
              row.id === o.id
                ? {
                    ...row,
                    ...detail,
                    payment: row.payment || detail.payment,
                    refund: row.refund || detail.refund,
                  }
                : row
            )
          );
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có nếu không lấy được chi tiết bổ sung
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  const approveRefund = async (order) => {
    setApproving(true);
    setModalError('');
    try {
      const res = await orderApi.approveRefund(
        order.id,
        order.payment?.amount ?? order.totalAmount,
        order.reason
      );
      if (res && res.success === false) throw new Error(res.message || 'Duyệt hoàn tiền thất bại');
      const now = new Date().toISOString();
      const srv = res?.data && typeof res.data === 'object' && res.data.id === order.id ? res.data : null;

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                ...(srv || {}),
                payment: srv?.payment || (o.payment ? { ...o.payment, status: 'REFUNDED' } : o.payment),
                refund:
                  srv?.refund || {
                    ...(o.refund || {}),
                    amount: o.refund?.amount ?? o.payment?.amount ?? o.totalAmount,
                    refundedAt: now,
                  },
              }
            : o
        )
      );
      toast?.success?.(`Đã duyệt hoàn tiền cho đơn #${order.id}`);
    } catch (e) {
      const msg = e?.message || 'Duyệt hoàn tiền thất bại';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Giám sát đơn hàng & giao dịch"
        subtitle="Theo dõi đơn hàng toàn hệ thống, trạng thái SePay VietQR / COD và duyệt yêu cầu hoàn tiền."
        fromMock={fromMock}
        loading={loading}
        onRefresh={() => load(1)}
      />

      <AdminErrorBanner error={error} onRetry={() => load(1)} />

      {/* 4 thẻ KPI nhanh */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          icon={Receipt}
          label="Tổng đơn hàng"
          value={stats.total.toLocaleString('vi-VN')}
          hint="Tất cả đơn đang giám sát"
          accent="sky"
          delay={0}
        />
        <AdminKpiCard
          icon={Wallet}
          label="Tổng doanh thu"
          value={formatMoney(stats.revenue)}
          hint="Giao dịch đã thanh toán, chưa hoàn"
          accent="orange"
          delay={0.04}
        />
        <AdminKpiCard
          icon={CheckCircle2}
          label="Đã thanh toán"
          value={stats.success.toLocaleString('vi-VN')}
          hint="Giao dịch thành công"
          accent="emerald"
          delay={0.08}
        />
        <AdminKpiCard
          icon={Undo2}
          label="Yêu cầu hoàn tiền"
          value={stats.refundReq.toLocaleString('vi-VN')}
          hint="Đang chờ quản trị duyệt"
          accent="amber"
          delay={0.12}
        />
      </div>

      {/* Thanh công cụ tìm kiếm & lọc */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã đơn (#id), khách hàng hoặc quán..."
            aria-label="Tìm kiếm đơn hàng"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                aria-pressed={active}
                className={`rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50'
                }`}
              >
                {f.label}{' '}
                <span className="tabular-nums opacity-85">({counts[f.key] ?? 0})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng đơn hàng & giao dịch */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Mã đơn</th>
                <th className="px-4 py-3.5">Khách hàng</th>
                <th className="px-4 py-3.5">Cửa hàng</th>
                <th className="px-4 py-3.5 text-right">Tổng tiền</th>
                <th className="px-4 py-3.5">Phương thức</th>
                <th className="px-4 py-3.5">Trạng thái đơn</th>
                <th className="px-4 py-3.5">Trạng thái giao dịch</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!loading &&
                filtered.map((o) => {
                  const pStatus = isRefunded(o) ? 'REFUNDED' : o.payment?.status || 'UNPAID';
                  return (
                    <tr key={o.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-slate-900 tabular-nums">#{o.id}</td>
                      <td className="px-4 py-3.5 text-slate-700">
                        <div className="font-medium text-slate-800">
                          {o.customer?.fullName || o.receiverName || '—'}
                        </div>
                        <div className="text-xs text-slate-400 tabular-nums">
                          {formatDateTime(o.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{o.shop?.name || '—'}</td>
                      <td className="px-4 py-3.5 text-right font-bold text-[#0B74E5] tabular-nums">
                        {formatMoney(o.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {o.payment ? metaOf(PAYMENT_METHOD_META, o.payment.method).label : '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge meta={metaOf(ORDER_STATUS_META, o.status)} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            meta={metaOf(
                              PAYMENT_STATUS_META,
                              pStatus,
                              pStatus === 'UNPAID' ? 'Chờ thanh toán' : undefined
                            )}
                          />
                          {isRefundReq(o) && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                              Yêu cầu hoàn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(o)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Chi tiết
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
            <p className="text-sm font-medium text-slate-600">Không có đơn hàng phù hợp</p>
          </div>
        )}

        {hasMore && !loading && (
          <div className="border-t border-slate-100 p-3 text-center">
            <button
              type="button"
              onClick={() => load(page + 1)}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-sky-50 disabled:opacity-60 cursor-pointer"
            >
              {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
              Xem thêm đơn hàng
            </button>
          </div>
        )}
      </div>

      {/* Modal Chi tiết đơn hàng & giao dịch */}
      <AdminModal
        open={!!selected}
        title={selected ? `Đơn hàng #${selected.id}` : ''}
        subtitle={selected ? formatDateTime(selected.createdAt) : ''}
        onClose={() => setSelectedId(null)}
        maxWidth="max-w-3xl"
        footer={
          selected && (
            <>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              {isRefundReq(selected) && (
                <button
                  type="button"
                  onClick={() => approveRefund(selected)}
                  disabled={approving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0284C7] disabled:opacity-60 cursor-pointer"
                >
                  {approving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Undo2 className="h-4 w-4" />
                  )}
                  Duyệt hoàn tiền
                </button>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-2.5 text-sm font-bold text-slate-800">Thông tin đơn hàng</h3>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Khách hàng</dt>
                    <dd className="font-medium text-slate-800">
                      {selected.customer?.fullName || selected.receiverName || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Cửa hàng</dt>
                    <dd className="font-medium text-slate-800">{selected.shop?.name || '—'}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Trạng thái đơn</dt>
                    <dd>
                      <Badge meta={metaOf(ORDER_STATUS_META, selected.status)} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Thanh toán</dt>
                    <dd>
                      <Badge
                        meta={metaOf(
                          PAYMENT_STATUS_META,
                          isRefunded(selected) ? 'REFUNDED' : selected.payment?.status || 'UNPAID',
                          'Chờ thanh toán'
                        )}
                      />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Tổng tiền</dt>
                    <dd className="font-extrabold text-[#0B74E5] tabular-nums">
                      {formatMoney(selected.totalAmount)}
                    </dd>
                  </div>
                  {selected.note && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Ghi chú</dt>
                      <dd className="text-right text-slate-800">{selected.note}</dd>
                    </div>
                  )}
                  {selected.reason && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Lý do</dt>
                      <dd className="text-right text-rose-700 font-medium">{selected.reason}</dd>
                    </div>
                  )}
                </dl>
              </section>

              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-2.5 text-sm font-bold text-slate-800">Thông tin người nhận</h3>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Họ tên</dt>
                    <dd className="font-medium text-slate-800">{selected.receiverName || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Điện thoại</dt>
                    <dd className="font-medium text-slate-800 tabular-nums">
                      {selected.receiverPhone || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">Địa chỉ</dt>
                    <dd className="text-right text-slate-800">{selected.deliveryAddress || '—'}</dd>
                  </div>
                </dl>
              </section>
            </div>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">Danh sách món trong đơn</h3>
                {loadingDetail && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B74E5]" />
                    Đang tải chi tiết món...
                  </span>
                )}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2.5">Món ăn</th>
                      <th className="px-3.5 py-2.5 text-right">SL</th>
                      <th className="px-3.5 py-2.5 text-right">Đơn giá</th>
                      <th className="px-3.5 py-2.5 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(!selected.items || selected.items.length === 0) && (
                      <tr>
                        <td colSpan={4} className="px-3.5 py-4 text-center text-slate-400">
                          {loadingDetail
                            ? 'Đang tải danh sách món...'
                            : selected.itemNames?.length
                              ? selected.itemNames.join(', ')
                              : 'Không có thông tin món'}
                        </td>
                      </tr>
                    )}
                    {(selected.items || []).map((it, i) => (
                      <tr key={it.id ?? i}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-slate-800">{it.dishName}</p>
                          {it.note && <p className="text-xs text-slate-400">Ghi chú: {it.note}</p>}
                        </td>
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
            </section>

            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-800">Lịch sử giao dịch SePay / COD</h3>
              <Timeline order={selected} />
            </section>

            {modalError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {modalError}
              </div>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}
