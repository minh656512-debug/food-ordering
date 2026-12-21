import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Phone,
  QrCode,
  Star,
  Undo2,
  User,
} from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { reviewApi } from '../../api/reviewApi';
import OrderRefundSection from '../../components/customer/OrderRefundSection';
import RefundRequestModal from '../../components/customer/RefundRequestModal';
import SepayPaymentModal from '../../components/customer/SepayPaymentModal';
import OrderReviewModal from '../../components/reviews/OrderReviewModal';
import { useToast } from '../../hooks/useToast';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { formatMoney } from '../../utils/formatMoney';
import {
  buildActivePaymentSession,
  canPayOrder,
  getOrderPaymentMethod,
  getOrderPaymentStatus,
  getPaymentMethodLabel,
  getPaymentStatusMeta,
} from '../../utils/paymentHelper';

export default function OrderDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reviewStatus, setReviewStatus] = useState(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [activePayment, setActivePayment] = useState(null);
  const [openingPayment, setOpeningPayment] = useState(false);
  const [paymentError, setPaymentError] = useState(() => location.state?.qrExpiredNotice || '');
  const autoPayTriggeredRef = useRef(false);
  const prevOrderIdRef = useRef(id);
  const expiredNoticeRef = useRef(location.state?.qrExpiredNotice || '');
  expiredNoticeRef.current = location.state?.qrExpiredNotice || '';

  const fetchOrder = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await orderApi.getOrderDetail(id);
      setOrder(res.data);
      setError('');
      if (res.data?.status === 'COMPLETED') {
        reviewApi.getOrderReviewStatus(id).then((r) => setReviewStatus(r.data)).catch(() => {});
      }
    } catch (err) {
      if (!silent) {
        setError(err?.message || 'Không thể tải chi tiết đơn hàng.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const orderIdChanged = prevOrderIdRef.current !== id;
    prevOrderIdRef.current = id;
    autoPayTriggeredRef.current = false;
    setActivePayment(null);
    if (orderIdChanged && !expiredNoticeRef.current) {
      setPaymentError('');
    }
    fetchOrder();
  }, [id, fetchOrder]);

  useRealtimeRefresh(['orders', 'payments', 'refunds', 'reviews'], () =>
    fetchOrder({ silent: true })
  );

  useEffect(() => {
    if (location.state?.qrExpiredNotice) {
      setPaymentError(location.state.qrExpiredNotice);
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.state, location.pathname, location.search, navigate]);

  const handlePayNow = useCallback(async (targetOrder) => {
    const target = targetOrder || order;
    if (!target || !canPayOrder(target) || openingPayment) return;
    const method = getOrderPaymentMethod(target) || 'SEPAY';
    if (method === 'COD') return;

    setOpeningPayment(true);
    setPaymentError('');
    try {
      const payRes = await orderApi.createPayment({
        orderId: Number(target.id),
        method,
      });
      const payData = payRes?.data;
      if (method === 'VNPAY' && payData?.paymentUrl) {
        window.location.href = payData.paymentUrl;
        return;
      }
      setActivePayment(
        buildActivePaymentSession({
          order: target,
          paymentResponse: payData,
        })
      );
    } catch (err) {
      if (err?.errorCode === 'ALREADY_PAID') {
        toast.success('Đơn hàng này đã được thanh toán.');
        await fetchOrder({ silent: true });
      } else if (err?.errorCode === 'ORDER_NOT_PAYABLE') {
        const msg = err?.message || 'Đơn hàng hiện không thể thanh toán.';
        setPaymentError(msg);
        toast.error(msg);
        await fetchOrder({ silent: true });
      } else {
        const msg = err?.message || 'Không thể khởi tạo thanh toán. Vui lòng thử lại.';
        setPaymentError(msg);
        toast.error(msg);
      }
    } finally {
      setOpeningPayment(false);
    }
  }, [order, openingPayment, toast, fetchOrder]);

  const handlePaymentExpired = useCallback(() => {
    setActivePayment(null);
    const expiredMsg =
      'Mã QR thanh toán đã hết hạn sau 5 phút. Vui lòng bấm "Thanh toán ngay" để tạo mã QR mới.';
    setPaymentError(expiredMsg);
    toast?.error(expiredMsg);
    fetchOrder({ silent: true });
  }, [toast, fetchOrder]);

  const paymentMethod = getOrderPaymentMethod(order);
  const paymentStatus = getOrderPaymentStatus(order);
  const paymentBadge = getPaymentStatusMeta(paymentStatus);
  const canPay = canPayOrder(order);
  const canRequestRefund = order?.refundSummary
    ? Boolean(order.refundSummary.canRequestRefund)
    : paymentStatus === 'PAID' && Number(order?.totalAmount || 0) > 0;

  useEffect(() => {
    if (
      searchParams.get('pay') === '1' &&
      order &&
      canPayOrder(order) &&
      !autoPayTriggeredRef.current
    ) {
      autoPayTriggeredRef.current = true;
      setSearchParams({}, { replace: true });
      handlePayNow(order);
    }
  }, [order?.id, order?.status, paymentStatus, paymentMethod, searchParams, setSearchParams, handlePayNow, order]);

  const handleCancel = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn hủy đơn hàng này không?')) return;
    setCancelling(true);
    try {
      await orderApi.cancelOrder(id, 'Khách hàng yêu cầu hủy đơn');
      alert('Đã hủy đơn hàng thành công');
      fetchOrder();
    } catch (err) {
      alert(err?.message || 'Hủy đơn thất bại');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-16 text-slate-500 text-sm">
        Đang tải chi tiết đơn hàng #{id}...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-16 space-y-3">
        <div className="text-rose-600 font-semibold">{error || 'Không tìm thấy đơn hàng.'}</div>
        <Link to="/orders" className="inline-flex items-center gap-1 text-xs text-[#0B74E5] hover:underline font-semibold">
          <ArrowLeft className="w-3.5 h-3.5" />
          Quay lại danh sách đơn hàng
        </Link>
      </div>
    );
  }

  const statusLabel = {
    PENDING: { text: 'Chờ xác nhận', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    CONFIRMED: { text: 'Đã xác nhận', color: 'bg-sky-50 text-sky-700 border-sky-200' },
    PREPARING: { text: 'Đang nấu món', color: 'bg-orange-50 text-orange-700 border-orange-200' },
    DELIVERING: { text: 'Đang giao hàng', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    COMPLETED: { text: 'Giao thành công', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    CANCELLED: { text: 'Đã hủy', color: 'bg-rose-50 text-rose-700 border-rose-200' },
    REJECTED: { text: 'Quán từ chối', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  }[order.status] || { text: order.status, color: 'bg-slate-100 text-slate-700 border-slate-200' };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
              Đơn hàng #{order.id}
            </h1>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${statusLabel.color}`}>
              {statusLabel.text}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Đặt lúc: {order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : 'Mới đây'}
          </p>
        </div>
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B74E5] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Tất cả đơn hàng
        </Link>
      </div>

      {/* Tình trạng thanh toán */}
      <div className="bg-white rounded-2xl border border-sky-100 p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </span>
          <div>
            <div className="text-xs text-slate-500 font-medium">Phương thức thanh toán</div>
            <div className="font-semibold text-slate-900 text-sm">
              {getPaymentMethodLabel(paymentMethod)}
            </div>
            {canPay && (
              <p className="text-xs text-amber-700 mt-0.5">
                Đơn hàng đang chờ bạn hoàn tất thanh toán để quán xác nhận.
              </p>
            )}
          </div>
        </div>
        <div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${paymentBadge.className}`}>
            {paymentBadge.key === 'PAID' || paymentBadge.key === 'REFUNDED' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : paymentBadge.key === 'FAILED' ? (
              <AlertCircle className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>{paymentBadge.text}</span>
          </span>
        </div>
      </div>

      {paymentError && (
        <div
          role="alert"
          className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{paymentError}</span>
        </div>
      )}

      {/* Thông tin giao nhận */}
      <div className="bg-white rounded-2xl border border-sky-100 p-6 space-y-3 shadow-[0_8px_24px_rgba(14,165,233,0.06)]">
        <h2 className="font-bold text-slate-900 text-sm">Thông tin nhận hàng</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#0284C7]" />
            <span>
              Người nhận: <strong className="text-slate-900">{order.receiverName}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            <Phone className="w-4 h-4 text-[#0284C7]" />
            <span>
              Số điện thoại: <strong className="text-slate-900">{order.receiverPhone}</strong>
            </span>
          </div>
          <div className="sm:col-span-2 flex items-start gap-2">
            <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
            <span>
              Địa chỉ: <strong className="text-slate-900">{order.deliveryAddress}</strong>
            </span>
          </div>
          {order.note && (
            <div className="sm:col-span-2 rounded-xl bg-[#F4F8FC] px-3 py-2 text-slate-600">
              Ghi chú: <span className="font-medium text-slate-800">{order.note}</span>
            </div>
          )}
        </div>
      </div>

      {/* Chi tiết món ăn */}
      <div className="bg-white rounded-2xl border border-sky-100 p-6 space-y-4 shadow-[0_8px_24px_rgba(14,165,233,0.06)]">
        <h2 className="font-bold text-slate-900 text-sm">Danh sách món ăn</h2>
        <div className="divide-y divide-sky-50">
          {(order.items || []).map((item) => (
            <div key={item.id} className="py-3 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-900 text-sm">{item.dishName || 'Món ăn'}</div>
                <div className="text-slate-500 tabular-nums mt-0.5">
                  {formatMoney(item.price)} × {item.quantity}
                </div>
              </div>
              <div className="font-bold text-slate-900 text-sm tabular-nums">
                {formatMoney(item.subtotal)}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-sky-100 space-y-1.5 text-xs">
          {(Number(order.discountAmount) > 0 ||
            Number(order.platformDiscountAmount) > 0 ||
            Number(order.storeDiscountAmount) > 0) && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính món ăn</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatMoney(
                    order.foodSubtotal ||
                      order.subtotal ||
                      Number(order.totalAmount) + Number(order.discountAmount || 0)
                  )}
                </span>
              </div>

              {Number(order.platformDiscountAmount) > 0 && (
                <div className="flex justify-between text-[#0878DF]">
                  <span>
                    Voucher sàn{order.platformVoucher?.voucherCode ? ` (${order.platformVoucher.voucherCode})` : ''}{' '}
                    <span className="text-[11px] text-slate-500">· Sàn FoodOrder VN tài trợ</span>
                  </span>
                  <span className="font-bold tabular-nums">
                    -{formatMoney(order.platformDiscountAmount)}
                  </span>
                </div>
              )}

              {Number(order.storeDiscountAmount) > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>
                    Voucher cửa hàng{order.storeVoucher?.voucherCode ? ` (${order.storeVoucher.voucherCode})` : ''}{' '}
                    <span className="text-[11px] text-slate-500">· Cửa hàng tài trợ</span>
                  </span>
                  <span className="font-bold tabular-nums">
                    -{formatMoney(order.storeDiscountAmount)}
                  </span>
                </div>
              )}

              {Number(order.platformDiscountAmount || 0) === 0 &&
                Number(order.storeDiscountAmount || 0) === 0 &&
                Number(order.discountAmount) > 0 && (
                  <div className="flex justify-between text-[#0878DF]">
                    <span>
                      Giảm giá voucher{order.voucherCode ? ` (${order.voucherCode})` : ''}
                    </span>
                    <span className="font-bold tabular-nums">
                      -{formatMoney(order.discountAmount)}
                    </span>
                  </div>
                )}
            </>
          )}
          <div className="flex justify-between items-center pt-1">
            <span className="font-semibold text-slate-900 text-sm">Tổng cộng đơn hàng</span>
            <span className="font-extrabold text-[#0B74E5] text-lg tabular-nums">
              {formatMoney(order.totalAmount)}
            </span>
          </div>
        </div>
      </div>

      <OrderRefundSection
        refunds={order.refunds || (order.refund ? [order.refund] : [])}
        onChanged={() => fetchOrder({ silent: true })}
      />

      {(order.status === 'PENDING' || canRequestRefund) && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {order.status === 'PENDING' && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={cancelling || openingPayment}
              className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {cancelling ? 'Đang hủy...' : 'Hủy đơn hàng này'}
            </button>
          )}

          {order.status === 'PENDING' && canPay && (
            <button
              type="button"
              onClick={() => handlePayNow(order)}
              disabled={openingPayment || cancelling}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white text-xs font-semibold shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {openingPayment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <QrCode className="w-4 h-4" />
              )}
              <span>{openingPayment ? 'Đang tạo mã QR...' : 'Thanh toán ngay'}</span>
            </button>
          )}

          {canRequestRefund && (
            <button
              type="button"
              onClick={() => setRefundModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
              <span>Yêu cầu hoàn tiền</span>
            </button>
          )}
        </div>
      )}

      {order.status === 'COMPLETED' && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {reviewStatus?.isFullyReviewed ? (
            <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Đã đánh giá</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setReviewModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Star className="w-4 h-4" />
              <span>Đánh giá đơn hàng</span>
            </button>
          )}
        </div>
      )}

      <OrderReviewModal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        order={order}
        reviewStatus={reviewStatus}
        onCompleted={fetchOrder}
      />

      <RefundRequestModal
        open={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        orderId={order.id}
        initialOrder={order}
        onSubmitted={() => fetchOrder({ silent: true })}
      />

      <SepayPaymentModal
        payment={activePayment}
        closeButtonLabel="Đóng (thanh toán sau)"
        successButtonLabel="Quay lại chi tiết đơn hàng"
        autoAdvanceMessage="Tự động đóng cửa sổ sau 2 giây..."
        onPaid={() => {
          toast.success(`Thanh toán thành công đơn hàng #${order.id}`);
          fetchOrder({ silent: true });
        }}
        onClose={() => {
          setActivePayment(null);
          fetchOrder({ silent: true });
        }}
        onExpired={handlePaymentExpired}
        onViewOrder={() => {
          setActivePayment(null);
          fetchOrder({ silent: true });
        }}
      />
    </div>
  );
}
