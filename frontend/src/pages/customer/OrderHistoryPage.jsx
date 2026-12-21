import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  MapPin,
  Plus,
  QrCode,
  RotateCcw,
  Star,
  Store,
  Undo2,
} from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { reviewApi } from '../../api/reviewApi';
import RefundRequestModal from '../../components/customer/RefundRequestModal';
import OrderReviewModal from '../../components/reviews/OrderReviewModal';
import { useToast } from '../../hooks/useToast';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { formatMoney } from '../../utils/formatMoney';
import { REFUND_STATUS_META } from '../../utils/orderMeta';
import { canPayOrder } from '../../utils/paymentHelper';

const STATUS_MAP = {
  PENDING: { text: 'Chờ xác nhận', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  CONFIRMED: { text: 'Đã xác nhận', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  PREPARING: { text: 'Đang chuẩn bị', color: 'bg-orange-50 text-orange-700 border-orange-200' },
  DELIVERING: { text: 'Đang giao', color: 'bg-blue-50 text-blue-700 border-blue-200', live: true },
  COMPLETED: { text: 'Đã hoàn tất', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CANCELLED: { text: 'Đã hủy', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  REJECTED: { text: 'Bị từ chối', color: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function StatusBadge({ status }) {
  const s = STATUS_MAP[status] || {
    text: status,
    color: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${s.color}`}>
      {s.live && <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" aria-hidden="true" />}
      <span>{s.text}</span>
    </span>
  );
}

export default function OrderHistoryPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reorderingId, setReorderingId] = useState(null);
  const [reviewStatusMap, setReviewStatusMap] = useState({});
  const [reviewModalOrder, setReviewModalOrder] = useState(null);
  const [loadingReviewOrderId, setLoadingReviewOrderId] = useState(null);
  const [refundModalOrder, setRefundModalOrder] = useState(null);

  const loadReviewStatuses = async (orderList) => {
    const completed = (orderList || []).filter((o) => o.status === 'COMPLETED');
    if (completed.length === 0) return;
    const entries = await Promise.all(
      completed.map(async (o) => {
        try {
          const r = await reviewApi.getOrderReviewStatus(o.id);
          return [o.id, r?.data || null];
        } catch {
          return [o.id, null];
        }
      })
    );
    setReviewStatusMap((prev) => {
      const next = { ...prev };
      entries.forEach(([id, st]) => {
        if (st) next[id] = st;
      });
      return next;
    });
  };

  const fetchOrders = React.useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await orderApi.getMyOrders();
      const list = res.data?.items || res.data || [];
      setOrders(list);
      loadReviewStatuses(list);
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(err?.message || 'Không thể tải lịch sử đơn hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useRealtimeRefresh(['orders', 'payments', 'refunds', 'reviews'], () =>
    fetchOrders({ silent: true })
  );

  const handleOpenReviewModal = async (order) => {
    setLoadingReviewOrderId(order.id);
    try {
      let targetOrder = order;
      if (!Array.isArray(order.items) || order.items.length === 0) {
        const detailRes = await orderApi.getOrderDetail(order.id);
        targetOrder = detailRes?.data || order;
      }
      if (!reviewStatusMap[order.id]) {
        const stRes = await reviewApi.getOrderReviewStatus(order.id);
        if (stRes?.data) {
          setReviewStatusMap((prev) => ({ ...prev, [order.id]: stRes.data }));
        }
      }
      setReviewModalOrder(targetOrder);
    } catch (err) {
      toast.error(err?.message || 'Không thể mở form đánh giá đơn hàng.');
    } finally {
      setLoadingReviewOrderId(null);
    }
  };

  const handleReviewCompleted = async () => {
    if (!reviewModalOrder?.id) return;
    try {
      const stRes = await reviewApi.getOrderReviewStatus(reviewModalOrder.id);
      if (stRes?.data) {
        setReviewStatusMap((prev) => ({ ...prev, [reviewModalOrder.id]: stRes.data }));
      }
    } catch {
      // Bỏ qua lỗi tải lại trạng thái
    }
  };

  const handleReorder = async (order) => {
    if (reorderingId) return;
    setError('');
    setReorderingId(order.id);
    try {
      const res = await orderApi.reorderOrder(order.id);
      const data = res?.data || {};
      const totalQty = data?.cart?.totalQuantity;
      if (typeof totalQty === 'number') {
        window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: totalQty, pulse: true } }));
      }
      const hasWarnings = Array.isArray(data?.warnings) && data.warnings.length > 0;
      const summaryMessage = hasWarnings ? data.warnings.join('. ') : 'Mua lại thành công';
      if (hasWarnings) {
        toast.info(summaryMessage);
      } else {
        toast.success('Mua lại thành công');
      }
      navigate('/cart', { state: { reorderNotice: data } });
    } catch (err) {
      const msg = err?.message || 'Không thể mua lại đơn hàng này.';
      setError(msg);
      toast.error(msg);
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Lịch sử đơn hàng
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Theo dõi trạng thái và xem lại các đơn hàng bạn đã đặt
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/my-reviews"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-[#0878DF] shadow-xs transition-colors"
          >
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span>Đánh giá của tôi</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-xs font-semibold text-white shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Đặt món mới</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-sky-100 rounded-2xl p-12 text-center text-slate-500 text-sm shadow-[0_8px_24px_rgba(14,165,233,0.06)]">
          Đang tải danh sách đơn hàng...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-sky-100 rounded-3xl p-12 text-center space-y-3 shadow-[0_8px_24px_rgba(14,165,233,0.08)]">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <ClipboardList className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <h2 className="text-base font-bold text-slate-900">Bạn chưa có đơn hàng nào</h2>
          <p className="text-xs text-slate-500">
            Khám phá thực đơn và đặt món đầu tiên để thưởng thức.
          </p>
          <Link
            to="/"
            className="inline-block mt-2 px-5 py-2.5 bg-[#0B74E5] hover:bg-[#0284C7] text-white rounded-full text-xs font-semibold transition-colors"
          >
            Xem thực đơn ngay
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {orders.map((order) => {
            const canReorder = order.status === 'COMPLETED';
            const canPay = canPayOrder(order);
            const isBusy = reorderingId === order.id;
            const isPaid = order.paymentStatus === 'PAID' || order.payment?.status === 'PAID';
            const canRequestRefund = order.refundSummary
              ? Boolean(order.refundSummary.canRequestRefund)
              : isPaid && Number(order.totalAmount) > 0;
            const refundBadgeMeta = order.refundSummary?.latestRefundStatus
              ? REFUND_STATUS_META[order.refundSummary.latestRefundStatus]
              : null;

            return (
              <article
                key={order.id}
                className="bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] hover:shadow-[0_12px_28px_rgba(14,165,233,0.12)] transition-[border-color,box-shadow] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/orders/${order.id}`}
                      className="font-bold text-slate-900 hover:text-[#0878DF] text-sm sm:text-base tabular-nums transition-colors"
                    >
                      Đơn hàng #{order.id}
                    </Link>
                    <StatusBadge status={order.status} />
                    {refundBadgeMeta && (
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${refundBadgeMeta.badge}`}>
                        {refundBadgeMeta.label}
                      </span>
                    )}
                    {canPay && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-amber-50 text-amber-700 border-amber-200">
                        <Clock className="w-3 h-3" />
                        <span>Chưa thanh toán</span>
                      </span>
                    )}
                  </div>

                  <span className="font-bold text-[#0B74E5] text-base sm:text-lg tabular-nums">
                    {formatMoney(order.totalAmount)}
                  </span>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap gap-x-5 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#0284C7]" />
                    <strong className="text-slate-800 font-medium">{order.shop?.name || 'Quán ăn'}</strong>
                  </span>
                  {order.deliveryAddress && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{order.deliveryAddress}</span>
                    </span>
                  )}
                  {order.createdAt && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{new Date(order.createdAt).toLocaleDateString('vi-VN')}</span>
                    </span>
                  )}
                </div>

                <div className="pt-3 border-t border-sky-50 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 truncate max-w-md">
                    {Array.isArray(order.itemNames) && order.itemNames.length > 0
                      ? order.itemNames.join(', ')
                      : Array.isArray(order.items) && order.items.length > 0
                        ? order.items.map((it) => it.dishName).filter(Boolean).join(', ')
                        : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <Link
                      to={`/orders/${order.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-[#0878DF] text-xs font-semibold transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem chi tiết</span>
                    </Link>

                    {canPay && (
                      <Link
                        to={`/orders/${order.id}?pay=1`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold shadow-xs transition-colors"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Thanh toán ngay</span>
                      </Link>
                    )}

                    {canRequestRefund && (
                      <button
                        type="button"
                        onClick={() => setRefundModalOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>Yêu cầu hoàn tiền</span>
                      </button>
                    )}

                    {canReorder &&
                      (reviewStatusMap[order.id]?.isFullyReviewed ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đã đánh giá</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={loadingReviewOrderId === order.id}
                          onClick={() => handleOpenReviewModal(order)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>
                            {loadingReviewOrderId === order.id ? 'Đang mở...' : 'Đánh giá đơn hàng'}
                          </span>
                        </button>
                      ))}

                    {canReorder && (
                      <button
                        type="button"
                        disabled={Boolean(reorderingId)}
                        onClick={() => handleReorder(order)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                        <span>{isBusy ? 'Đang thêm...' : 'Mua lại'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <OrderReviewModal
        open={Boolean(reviewModalOrder)}
        onClose={() => setReviewModalOrder(null)}
        order={reviewModalOrder}
        reviewStatus={reviewModalOrder ? reviewStatusMap[reviewModalOrder.id] : null}
        onCompleted={handleReviewCompleted}
      />

      <RefundRequestModal
        open={Boolean(refundModalOrder)}
        onClose={() => setRefundModalOrder(null)}
        orderId={refundModalOrder?.id}
        initialOrder={refundModalOrder}
        onSubmitted={fetchOrders}
      />
    </div>
  );
}
