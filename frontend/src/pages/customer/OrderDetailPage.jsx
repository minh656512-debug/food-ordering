import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, CreditCard, MapPin, Phone, Star, User } from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { reviewApi } from '../../api/reviewApi';
import OrderReviewModal from '../../components/reviews/OrderReviewModal';
import { formatMoney } from '../../utils/formatMoney';

export default function OrderDetailPage() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [reviewStatus, setReviewStatus] = useState(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const fetchOrder = async () => {
    setLoading(true);
    try {
      const res = await orderApi.getOrderDetail(id);
      setOrder(res.data);
      if (res.data?.status === 'COMPLETED') {
        reviewApi.getOrderReviewStatus(id).then((r) => setReviewStatus(r.data)).catch(() => {});
      }
    } catch (err) {
      setError(err?.message || 'Không thể tải chi tiết đơn hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [id]);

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

  const isPaid = order.payment?.status === 'PAID';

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
          <span className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </span>
          <div>
            <div className="text-xs text-slate-500 font-medium">Phương thức thanh toán</div>
            <div className="font-semibold text-slate-900 text-sm">
              {order.payment?.method === 'MOMO'
                ? 'MoMo / VietQR Napas 247'
                : order.payment?.method === 'SEPAY'
                  ? 'Chuyển khoản SePay VietQR'
                  : order.payment?.method || 'Tiền mặt (COD)'}
            </div>
          </div>
        </div>
        <div>
          {isPaid ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Đã thanh toán
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold border border-amber-200">
              <Clock className="w-3.5 h-3.5" />
              Chưa thanh toán
            </span>
          )}
        </div>
      </div>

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

      {order.status === 'PENDING' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleCancel}
            disabled={cancelling}
            className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {cancelling ? 'Đang hủy...' : 'Hủy đơn hàng này'}
          </button>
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
    </div>
  );
}
