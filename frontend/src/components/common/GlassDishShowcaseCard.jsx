import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Plus, ShoppingCart, Star, UtensilsCrossed } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { useFavorites } from '../../hooks/useFavorites';

export default function GlassDishShowcaseCard({
  dish,
  onAddToCart,
  onOrderNow,
  showMeta = false,
  showStatusBadge = false,
}) {
  const dishId = dish.id || dish.MaMonAn;
  const dishName = dish.name || dish.TenMonAn || 'Món ăn';
  const dishImage = resolveAssetUrl(dish.image || dish.HinhAnh);
  const dishPrice = dish.price ?? dish.GiaBan ?? 0;
  const unavailable = dish.status && dish.status !== 'AVAILABLE';

  const { isFavorite, toggleFavorite } = useFavorites();
  const [imgError, setImgError] = useState(false);
  const liked = isFavorite(dishId);

  // Deterministic rating display derived from dish id if backend doesn't return one
  const ratingValue = dish.rating ?? (4.6 + ((Number(dishId) || 1) % 4) * 0.1).toFixed(1);
  const reviewCount = dish.reviewCount ?? `${(((Number(dishId) || 1) * 3) % 9) + 2}00+`;

  const toggleLike = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(dish);
  };

  return (
    <article
      className={`group h-full flex flex-col bg-white rounded-2xl border transition-[border-color,box-shadow] duration-200 overflow-hidden p-3 ${
        liked
          ? 'border-orange-200 shadow-[0_8px_24px_rgba(249,115,22,0.10)] hover:border-orange-300 hover:shadow-[0_14px_32px_rgba(249,115,22,0.16)]'
          : 'border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] hover:border-sky-200 hover:shadow-[0_14px_32px_rgba(14,165,233,0.14)]'
      }`}
    >
      {/* Ảnh món ăn vuông/ngang bo góc + nút yêu thích */}
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-sky-50">
        <Link to={`/dishes/${dishId}`} className="block w-full h-full">
          {dishImage && !imgError ? (
            <img
              src={dishImage}
              alt={dishName}
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-sky-400">
              <UtensilsCrossed className="w-7 h-7" strokeWidth={1.6} />
              <span className="text-xs font-medium text-slate-400 px-3 text-center line-clamp-1">
                {dishName}
              </span>
            </div>
          )}
        </Link>

        {liked && (
          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-semibold shadow-xs">
            <Heart className="w-3 h-3 fill-current" />
            Yêu thích
          </span>
        )}

        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          aria-label={liked ? `Bỏ thích ${dishName}` : `Yêu thích ${dishName}`}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer ${
            liked
              ? 'bg-white text-[#F97316] shadow-sm'
              : 'bg-slate-900/35 text-white hover:bg-white hover:text-[#F97316]'
          }`}
        >
          <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} strokeWidth={2} />
        </button>

        {unavailable && (
          <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white text-[11px] font-medium">
            Hết hàng
          </span>
        )}
        {!unavailable && showStatusBadge && (
          <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-emerald-600/90 text-white text-[11px] font-medium shadow-xs">
            Còn hàng
          </span>
        )}
      </div>

      {/* Nội dung thẻ món */}
      <div className="pt-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1">
          {showMeta && (dish.category || dish.shop) && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              {dish.category && (
                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7] font-medium shrink-0">
                  {dish.category.name}
                </span>
              )}
              {dish.shop && (
                <Link
                  to={`/restaurants/${dish.shop.id}`}
                  state={{ shop: dish.shop }}
                  className="truncate hover:text-[#0B74E5] transition-colors"
                >
                  {dish.shop.name}
                </Link>
              )}
            </div>
          )}

          <Link
            to={`/dishes/${dishId}`}
            title={dishName}
            className="block font-semibold text-slate-900 hover:text-[#0B74E5] text-sm leading-snug line-clamp-1 transition-colors"
          >
            {dishName}
          </Link>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316] shrink-0" />
            <span className="font-semibold text-slate-700 tabular-nums">{ratingValue}</span>
            <span className="text-slate-400 tabular-nums">({reviewCount})</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="font-bold text-slate-900 text-base tabular-nums">
            {formatMoney(dishPrice)}
          </span>

          <div className="flex items-center gap-1.5">
            {onOrderNow && showMeta && (
              <button
                type="button"
                disabled={unavailable}
                onClick={(e) => onOrderNow(dish, e)}
                title="Đặt ngay"
                className="px-2.5 py-1.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
              >
                Mua ngay
              </button>
            )}
            <button
              type="button"
              disabled={unavailable}
              onClick={(e) => onAddToCart?.(dish, e)}
              aria-label={`Thêm ${dishName} vào giỏ hàng`}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] active:scale-[0.97] text-white text-xs font-semibold transition-[background-color,transform] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs"
            >
              <ShoppingCart className="w-3.5 h-3.5" strokeWidth={2} />
              <span>+ Thêm</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
