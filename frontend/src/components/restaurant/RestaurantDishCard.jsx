import React, { useState } from 'react';
import { Flame, Heart, ShoppingCart, Sparkles, Star, UtensilsCrossed } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { getDishImageFallback } from '../../api/menuApi';
import { useFavorites } from '../../hooks/useFavorites';

export default function RestaurantDishCard({
  dish,
  restaurantOpen = true,
  onSelectDish,
  onQuickAdd,
}) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const [imgError, setImgError] = useState(false);
  const liked = isFavorite(dish.id);

  const unavailable = dish.status !== 'AVAILABLE';
  const disabledAdd = unavailable || !restaurantOpen;
  const imgSrc = !imgError ? getDishImageFallback(dish.id, dish.image) : null;

  const toggleLike = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(dish);
  };

  return (
    <article
      onClick={() => onSelectDish?.(dish)}
      className={`group relative h-full flex flex-col bg-white rounded-2xl border hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 overflow-hidden p-3 cursor-pointer ${
        liked
          ? 'border-orange-200 shadow-[0_8px_24px_rgba(249,115,22,0.09)] hover:border-orange-300 hover:shadow-[0_16px_36px_rgba(249,115,22,0.16)]'
          : 'border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] hover:border-sky-300 hover:shadow-[0_16px_36px_rgba(14,165,233,0.14)]'
      } ${unavailable ? 'opacity-80' : ''}`}
    >
      {/* Ảnh món */}
      <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-sky-50">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={dish.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-sky-400">
            <UtensilsCrossed className="w-7 h-7" strokeWidth={1.6} />
            <span className="text-xs text-slate-400 px-3 text-center line-clamp-1">{dish.name}</span>
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
          {liked && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-semibold shadow-xs">
              <Heart className="w-3 h-3 fill-current" />
              Yêu thích
            </span>
          )}
          {dish.isPopular && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F97316] text-white text-[11px] font-semibold shadow-xs">
              <Flame className="w-3 h-3" />
              Bán chạy
            </span>
          )}
          {!dish.isPopular && dish.isNew && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0B74E5] text-white text-[11px] font-semibold shadow-xs">
              <Sparkles className="w-3 h-3" />
              Món mới
            </span>
          )}
        </div>

        {/* Favorite */}
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          aria-label={liked ? `Bỏ thích ${dish.name}` : `Yêu thích ${dish.name}`}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer ${
            liked
              ? 'bg-white text-[#F97316] shadow-sm'
              : 'bg-slate-900/35 text-white hover:bg-white hover:text-[#F97316]'
          }`}
        >
          <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} strokeWidth={2} />
        </button>

        {unavailable && (
          <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center">
            <span className="px-3 py-1 rounded-full bg-white text-slate-800 text-xs font-semibold shadow-sm">
              Tạm hết hàng
            </span>
          </div>
        )}
      </div>

      {/* Nội dung */}
      <div className="pt-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            {dish.category?.name && (
              <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7] font-medium">
                {dish.category.name}
              </span>
            )}
            <span
              className={`font-medium ${
                unavailable ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {unavailable ? 'Hết hàng' : 'Còn hàng'}
            </span>
          </div>

          <h3 className="font-semibold text-slate-900 group-hover:text-[#0B74E5] text-sm sm:text-base leading-snug line-clamp-1 transition-colors">
            {dish.name}
          </h3>

          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed min-h-[2rem]">
            {dish.description || 'Món ăn chế biến tươi ngon tại quán.'}
          </p>

          <div className="flex items-center gap-2 text-xs text-slate-500 pt-0.5">
            {dish.ratingAvg ? (
              <span className="inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316]" />
                <span className="font-semibold text-slate-700 tabular-nums">{dish.ratingAvg}</span>
                <span className="text-slate-400 tabular-nums">({dish.reviewCount})</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">Chưa có đánh giá</span>
            )}
            {dish.soldCount > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                · Đã bán {dish.soldCount}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-sky-50">
          <span className="font-bold text-[#0B74E5] text-base tabular-nums">
            {formatMoney(dish.price)}
          </span>

          <button
            type="button"
            disabled={disabledAdd}
            onClick={(e) => {
              e.stopPropagation();
              onQuickAdd?.(dish, e);
            }}
            aria-label={`Thêm ${dish.name} vào giỏ hàng`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] group-hover:shadow-[0_4px_14px_rgba(11,116,229,0.28)] active:scale-[0.97] text-white text-xs font-semibold transition-[background-color,box-shadow,transform] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" strokeWidth={2} />
            <span>+ Thêm</span>
          </button>
        </div>
      </div>
    </article>
  );
}
