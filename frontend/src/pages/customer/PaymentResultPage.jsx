import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { formatMoney } from '../../utils/formatMoney';

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const orderId = searchParams.get('orderId');
  const rawStatus = searchParams.get('status') || searchParams.get('resultCode');

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const isSuccess = rawStatus === 'success' || rawStatus === '0' || rawStatus === 'PAID';

  const fetchOrderDetail = useCallback(
    async ({ silent = false } = {}) => {
      if (!orderId) {
        if (!silent) setLoading(false);
        return;
      }
      try {
        const res = await orderApi.getOrderDetail(orderId);
        setOrder(res.data);
      } catch (err) {
        if (!silent) console.error('Không thể lấy chi tiết đơn hàng:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    fetchOrderDetail({ silent: false });
  }, [fetchOrderDetail]);

  useRealtimeRefresh(['payments', 'orders'], () => fetchOrderDetail({ silent: true }), {
    enabled: Boolean(orderId),
  });

  if (loading) {
    return (
      <div className="text-center py-20 text-slate-500 text-sm">
        Đang đối soát kết quả giao dịch...
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto my-8 bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-8 text-center space-y-6">
      {isSuccess ? (
        <div className="space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Giao dịch thành công
            </span>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Thanh toán hoàn tất
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Quán ăn đã nhận được thông tin và đang chuẩn bị đơn hàng cho bạn.
            </p>
          </div>

          <div className="bg-[#F4F8FC] rounded-2xl p-4 text-xs space-y-2.5 border border-sky-100 text-left">
            <div className="flex justify-between">
              <span className="text-slate-500">Mã đơn hàng</span>
              <span className="font-semibold text-slate-900 tabular-nums">#{orderId || order?.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Cổng thanh toán</span>
              <span className="font-semibold text-[#0B74E5]">SePay VietQR / MoMo</span>
            </div>
            {order?.totalAmount && (
              <div className="flex justify-between">
                <span className="text-slate-500">Số tiền đã trả</span>
                <span className="font-bold text-emerald-600 text-sm tabular-nums">
                  {formatMoney(order.totalAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Trạng thái</span>
              <span className="font-semibold text-emerald-700">Đã thanh toán (PAID)</span>
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => navigate(`/orders/${orderId || order?.id}`)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <span>Theo dõi đơn hàng</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 py-3 px-4 rounded-full border border-sky-200 bg-white text-slate-700 font-semibold text-sm hover:bg-sky-50 transition-colors cursor-pointer"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <XCircle className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
              Giao dịch chưa hoàn tất
            </span>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Thanh toán không thành công
            </h1>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Giao dịch đã bị hủy hoặc chưa hoàn tất. Bạn có thể thử thanh toán lại bất kỳ lúc nào.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            {orderId && (
              <button
                type="button"
                onClick={() => navigate(`/orders/${orderId}?pay=1`)}
                className="flex-1 py-3 px-4 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Thử thanh toán lại
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 py-3 px-4 rounded-full border border-sky-200 bg-white text-slate-700 font-semibold text-sm hover:bg-sky-50 transition-colors cursor-pointer"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
