import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ClipboardList, MapPin, Plus, Store, Calendar } from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { formatMoney } from '../../utils/formatMoney';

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
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchOrders = async () => {
      setLoading(true);
      try {
        const res = await orderApi.getMyOrders();
        setOrders(res.data?.items || res.data || []);
      } catch (err) {
        setError(err?.message || 'Không thể tải lịch sử đơn hàng.');
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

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
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-xs font-semibold text-white shadow-xs transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Đặt món mới</span>
        </Link>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-sm">
          {error}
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
          {orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="group block bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] hover:shadow-[0_12px_28px_rgba(14,165,233,0.12)] transition-[border-color,box-shadow] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-bold text-slate-900 text-sm sm:text-base tabular-nums">
                    Đơn hàng #{order.id}
                  </span>
                  <StatusBadge status={order.status} />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[#0B74E5] text-base sm:text-lg tabular-nums">
                    {formatMoney(order.totalAmount)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B74E5] group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>

              <div className="text-xs text-slate-500 flex flex-wrap gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#0284C7]" />
                  <strong className="text-slate-800 font-medium">{order.shop?.name || 'Quán ăn'}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{order.deliveryAddress}</span>
                </span>
                {order.createdAt && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{new Date(order.createdAt).toLocaleDateString('vi-VN')}</span>
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
