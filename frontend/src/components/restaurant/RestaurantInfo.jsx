import React from 'react';
import {
  AlertTriangle,
  Clock,
  MapPin,
  Phone,
  Star,
  Timer,
  Truck,
} from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';

export default function RestaurantInfo({ restaurant }) {
  if (!restaurant) return null;
  const isOpen = restaurant.status === 'OPEN';
  const feeText =
    Number(restaurant.deliveryFee) > 0 ? formatMoney(restaurant.deliveryFee) : 'Miễn phí';

  return (
    <section className="space-y-3">
      <div className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="flex items-start gap-2.5 lg:col-span-2">
          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-400">Địa chỉ nhà hàng</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
              {restaurant.address}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Giờ phục vụ</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800 tabular-nums">
              {restaurant.openingHours || '07:00 - 22:00'}
            </div>
            {restaurant.phone && (
              <a
                href={`tel:${restaurant.phone}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0284C7] hover:underline mt-0.5 tabular-nums"
              >
                <Phone className="w-3 h-3" />
                {restaurant.phone}
              </a>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Thời gian chuẩn bị</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800">
              {restaurant.prepTime || '15 - 25 phút'}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
              <Star className="w-3 h-3 text-[#F97316] fill-[#F97316]" />
              <span className="font-semibold text-slate-700 tabular-nums">
                {restaurant.reviewCount > 0 ? `${restaurant.averageRating}/5` : 'Chưa có'}
              </span>
              <span className="tabular-nums">({restaurant.reviewCount || 0})</span>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-[11px] font-medium text-slate-400">Phí giao hàng</div>
            <div className="text-xs sm:text-sm font-bold text-emerald-600">{feeText}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {restaurant.availableDishes ?? 0} món đang phục vụ
            </div>
          </div>
        </div>
      </div>

      {!isOpen && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-medium">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Nhà hàng hiện đang đóng cửa hoặc tạm ngừng nhận đơn. Bạn vẫn có thể xem thực đơn và đánh giá.
          </span>
        </div>
      )}
    </section>
  );
}
