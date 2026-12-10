import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Star, Store } from 'lucide-react';
import { mergeShopWithMedia } from '../../utils/shopMediaStorage';
import { formatPromoDiscountBadge, formatShortDate } from './VoucherCard';

export default function RestaurantPromoSection({ promotions = [] }) {
  if (promotions.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#EAF6FF] border border-[#E4EFF8] text-[#0878DF] flex items-center justify-center">
            <Store className="w-4 h-4" strokeWidth={2} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#111827]">Ưu đãi nhà hàng</h2>
            <p className="text-xs text-[#64748B]">
              Các cửa hàng đang tung chương trình khuyến mãi hấp dẫn dành cho bạn.
            </p>
          </div>
        </div>

        <Link
          to="/restaurants"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0878DF] hover:text-[#0868C5]"
        >
          <span>Tất cả nhà hàng</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {promotions.map((item) => {
          const shop = mergeShopWithMedia(item.shop);
          if (!shop) return null;
          const img = shop.cover || shop.coverImage || shop.avatar || shop.logoImage || null;
          const rating = (4.6 + ((Number(shop.id) || 1) % 4) * 0.1).toFixed(1);

          return (
            <article
              key={`shop-promo-${shop.id}-${item.id}`}
              className="bg-white rounded-2xl border border-[#E4EFF8] shadow-[0_8px_24px_rgba(8,120,223,0.06)] hover:border-[#16A6D8]/60 hover:shadow-[0_14px_30px_rgba(8,120,223,0.12)] transition-[border-color,box-shadow] overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="relative h-32 bg-gradient-to-br from-[#0878DF] to-[#16A6D8] overflow-hidden">
                  {img ? (
                    <img
                      src={img}
                      alt={shop.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-30">
                      <Store className="w-14 h-14 text-white" strokeWidth={1.4} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#0878DF] text-[11px] font-bold shadow-xs">
                    {formatPromoDiscountBadge(item)}
                  </span>
                  <span className="absolute bottom-2.5 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 text-[#111827] text-[11px] font-semibold">
                    <Star className="w-3 h-3 text-[#0878DF] fill-[#0878DF]" />
                    <span>{rating}</span>
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  <h3 className="text-base font-bold text-[#111827] line-clamp-1">{shop.name}</h3>
                  <p className="text-xs font-semibold text-[#0878DF] line-clamp-1">{item.name}</p>
                  <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                    {item.description || item.terms}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 bg-[#F4FAFF] border-t border-[#E4EFF8] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#16A6D8]" />
                  HSD: {formatShortDate(item.endDate)}
                </span>
                <Link
                  to={`/restaurants/${shop.id}`}
                  state={{ shop }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#0878DF] hover:bg-[#0868C5] text-white text-xs font-semibold transition-colors"
                >
                  <span>Xem nhà hàng</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
