import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ClipboardList,
  Clock,
  MapPin,
  PackageCheck,
  Phone,
  Truck,
  User,
  X,
} from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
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

const TABS = [
  { key: 'ALL', label: 'Tất cả', statuses: null },
  { key: 'PENDING', label: 'Chờ xác nhận', statuses: ['PENDING'] },
  { key: 'PREPARING', label: 'Đang chuẩn bị', statuses: ['CONFIRMED', 'PREPARING'] },
  { key: 'DELIVERING', label: 'Đang giao', statuses: ['DELIVERING'] },
  { key: 'COMPLETED', label: 'Hoàn thành', statuses: ['COMPLETED'] },
  { key: 'CANCELLED', label: 'Đã hủy', statuses: ['CANCELLED', 'REJECTED'] },
];

const FALLBACK_BADGE = 'bg-slate-100 text-slate-600 border-slate-200';
const badgeOf = (meta, key) => meta?.[key] || { label: key || '—', badge: FALLBACK_BADGE };

function Badge({ meta }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badge || FALLBACK_BADGE}`}>
      {meta.label}
    </span>
  );
}

function Skeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-4 w-1/3 rounded bg-slate-100" />
          <div className="h-3 w-2/3 rounded bg-slate-100" />
          <div className="h-16 rounded-xl bg-slate-50" />
          <div className="h-8 w-1/2 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function OrderManagePage() {
  const reduce = useReducedMotion();
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);
  const [tab, setTab] = useState('ALL');
  const [busy, setBusy] = useState({});
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await orderApi.getSellerOrders({ page: 1, limit: 50 });
      setOrders(res?.data?.items || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải danh sách đơn hàng');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['orders', 'payments', 'refunds'], () => load({ silent: true }));

  const counts = useMemo(() => {
    const c = {};
    TABS.forEach((t) => {
      c[t.key] = t.statuses ? orders.filter((o) => t.statuses.includes(o.status)).length : orders.length;
    });
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const t = TABS.find((x) => x.key === tab) || TABS[0];
    const list = t.statuses ? orders.filter((o) => t.statuses.includes(o.status)) : orders;
    return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orders, tab]);

  const runAction = async (order, optimistic, calls, okMsg) => {
    const id = order.id;
    if (busy[id]) return;
    const snapshot = order;
    setBusy((b) => ({ ...b, [id]: true }));
    setOrders((list) => list.map((o) => (o.id === id ? { ...o, ...optimistic } : o)));
    try {
      for (const fn of calls) {
        const res = await fn();
        if (res && res.success === false) throw new Error(res.message || 'Thao tác thất bại');
      }
      if (okMsg) toast?.success?.(okMsg);
    } catch (e) {
      setOrders((list) => list.map((o) => (o.id === id ? snapshot : o)));
      toast?.error?.(e?.message || 'Thao tác thất bại, vui lòng thử lại');
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  };

  const confirmOrder = (o) =>
    runAction(
      o,
      { status: 'PREPARING' },
      [() => orderApi.updateOrderStatus(o.id, 'confirm'), () => orderApi.updateOrderStatus(o.id, 'prepare')],
      `Đã xác nhận đơn #${o.id}`
    );

  const handover = (o) => {
    const calls = [];
    if (o.status === 'CONFIRMED') calls.push(() => orderApi.updateOrderStatus(o.id, 'prepare'));
    calls.push(() => orderApi.updateOrderStatus(o.id, 'deliver'));
    return runAction(o, { status: 'DELIVERING' }, calls, `Đơn #${o.id} đã bàn giao giao hàng`);
  };

  const complete = (o) =>
    runAction(
      o,
      {
        status: 'COMPLETED',
        payment: o.payment?.method === 'COD' ? { ...o.payment, status: 'PAID' } : o.payment,
      },
      [() => orderApi.updateOrderStatus(o.id, 'complete')],
      `Đơn #${o.id} đã hoàn tất`
    );

  const submitReject = async (e) => {
    e?.preventDefault();
    const o = rejecting;
    const text = reason.trim();
    if (!o || !text) return;
    setRejecting(null);
    setReason('');
    await runAction(
      o,
      {
        status: 'REJECTED',
        reason: text,
        payment: o.payment?.status === 'PAID' ? { ...o.payment, status: 'REFUNDED' } : o.payment,
      },
      [() => orderApi.rejectOrder(o.id, text)],
      `Đã từ chối đơn #${o.id}`
    );
  };

  const cardTransition = reduce ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Quản lý đơn hàng"
        subtitle="Theo dõi đơn mới, xác nhận chế biến và bàn giao vận chuyển."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50/80'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-sky-50 text-[#0B74E5]'
                }`}
              >
                {counts[t.key]}
              </span>
            </button>
          );
        })}
      </div>

      {loading && orders.length === 0 ? (
        <Skeleton />
      ) : visible.length === 0 && !error ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-slate-500">
          <ClipboardList className="h-9 w-9 text-sky-300" strokeWidth={1.6} />
          <p className="font-semibold text-slate-700">Chưa có đơn hàng</p>
          <p className="text-sm text-slate-400">
            Không có đơn nào trong mục “{TABS.find((t) => t.key === tab)?.label}”
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <AnimatePresence initial={false}>
            {visible.map((o) => {
              const pay = o.payment || null;
              const isBusy = !!busy[o.id];
              return (
                <motion.article
                  key={o.id}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={cardTransition}
                  className="flex flex-col justify-between rounded-2xl border border-sky-100 bg-white p-5 shadow-xs transition-[border-color,box-shadow] hover:border-sky-300 hover:shadow-md"
                >
                  <div>
                    <header className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900 tabular-nums">
                          Đơn #{o.id}
                        </h2>
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.6} />
                          {formatDateTime(o.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {pay && <Badge meta={badgeOf(PAYMENT_METHOD_META, pay.method)} />}
                        {pay && <Badge meta={badgeOf(PAYMENT_STATUS_META, pay.status)} />}
                        <Badge meta={badgeOf(ORDER_STATUS_META, o.status)} />
                      </div>
                    </header>

                    <div className="mt-4 space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-sm text-slate-700">
                      <p className="flex items-center gap-2 font-semibold text-slate-900">
                        <User className="h-4 w-4 text-[#0B74E5]" strokeWidth={1.6} />
                        {o.receiverName || o.customer?.fullName || 'Khách hàng'}
                      </p>
                      <p className="flex items-center gap-2 tabular-nums text-slate-600">
                        <Phone className="h-4 w-4 text-[#0B74E5]" strokeWidth={1.6} />
                        {o.receiverPhone || '—'}
                      </p>
                      <p className="flex items-start gap-2 text-slate-600">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B74E5]" strokeWidth={1.6} />
                        <span>{o.deliveryAddress || '—'}</span>
                      </p>
                    </div>

                    <ul className="mt-4 divide-y divide-slate-100 text-sm">
                      {o.items && o.items.length > 0 ? (
                        o.items.map((it, idx) => (
                          <li key={it.id ?? idx} className="py-2">
                            <div className="flex justify-between gap-3">
                              <span className="text-slate-800 font-medium">
                                {it.dishName}{' '}
                                <span className="text-slate-500 tabular-nums font-normal">
                                  × {it.quantity}
                                </span>
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-700">
                                {formatMoney(it.subtotal ?? it.price * it.quantity)}
                              </span>
                            </div>
                            {it.note && (
                              <p className="mt-0.5 text-xs text-slate-500">Ghi chú món: {it.note}</p>
                            )}
                          </li>
                        ))
                      ) : (
                        <li className="py-2 text-xs text-slate-500">
                          {o.itemNames?.length
                            ? o.itemNames.join(', ')
                            : `${o.itemCount || 1} món ăn trong đơn`}
                        </li>
                      )}
                    </ul>

                    {o.note && (
                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        Ghi chú khách: {o.note}
                      </p>
                    )}
                    {o.reason && (
                      <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        Lý do: {o.reason}
                      </p>
                    )}
                  </div>

                  <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">Tổng thanh toán</p>
                      <p className="text-xl font-semibold tabular-nums text-[#0B74E5]">
                        {formatMoney(o.totalAmount)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {o.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejecting(o);
                              setReason('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          >
                            <X className="h-4 w-4" strokeWidth={1.75} />
                            Từ chối
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => confirmOrder(o)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="h-4 w-4" strokeWidth={1.75} />
                            Xác nhận đơn
                          </button>
                        </>
                      )}

                      {(o.status === 'CONFIRMED' || o.status === 'PREPARING') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handover(o)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
                        >
                          <Truck className="h-4 w-4" strokeWidth={1.75} />
                          Bàn giao giao hàng
                        </button>
                      )}

                      {o.status === 'DELIVERING' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => complete(o)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
                        >
                          <PackageCheck className="h-4 w-4" strokeWidth={1.75} />
                          Hoàn tất
                        </button>
                      )}
                    </div>
                  </footer>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <AdminModal
        open={!!rejecting}
        title={rejecting ? `Từ chối đơn #${rejecting.id}` : ''}
        subtitle="Vui lòng nhập lý do để thông báo cho khách hàng."
        onClose={() => setRejecting(null)}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="seller-reject-form"
              disabled={!reason.trim()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              Xác nhận từ chối
            </button>
          </>
        }
      >
        <form id="seller-reject-form" onSubmit={submitReject}>
          <textarea
            autoFocus
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ví dụ: Quán tạm hết nguyên liệu cho món này"
            className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
        </form>
      </AdminModal>
    </div>
  );
}
