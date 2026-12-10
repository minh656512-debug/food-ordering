import React from 'react';
import { Flame, Heart, LayoutGrid, UtensilsCrossed } from 'lucide-react';

export default function RestaurantCategoryNav({
  categories = [],
  totalCount = 0,
  popularCount = 0,
  favoriteCount = 0,
  showFavoritesTab = false,
  activeCategory,
  onSelectCategory,
}) {
  const pillClass = (active) =>
    `inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer shrink-0 ${
      active
        ? 'bg-[#0B74E5] border-[#0B74E5] text-white shadow-sm'
        : 'bg-white border-sky-100 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-[#0B74E5]'
    }`;

  return (
    <div className="sticky top-[76px] z-30 bg-white/95 backdrop-blur-md rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] px-3.5 py-2.5">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => onSelectCategory('ALL')}
          className={pillClass(activeCategory === 'ALL')}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Tất cả món ăn</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
              activeCategory === 'ALL' ? 'bg-white/20 text-white' : 'bg-sky-50 text-[#0284C7]'
            }`}
          >
            {totalCount}
          </span>
        </button>

        {showFavoritesTab && (
          <button
            type="button"
            onClick={() => onSelectCategory('FAVORITES')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer shrink-0 ${
              activeCategory === 'FAVORITES'
                ? 'bg-[#F97316] border-[#F97316] text-white shadow-sm'
                : 'bg-white border-rose-100 text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                activeCategory === 'FAVORITES' ? 'text-white fill-current' : 'text-rose-500 fill-current'
              }`}
            />
            <span>Yêu thích</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeCategory === 'FAVORITES' ? 'bg-white/25 text-white' : 'bg-rose-50 text-rose-600'
              }`}
            >
              {favoriteCount}
            </span>
          </button>
        )}

        {popularCount > 0 && (
          <button
            type="button"
            onClick={() => onSelectCategory('POPULAR')}
            className={pillClass(activeCategory === 'POPULAR')}
          >
            <Flame className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Món bán chạy</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                activeCategory === 'POPULAR' ? 'bg-white/20 text-white' : 'bg-orange-50 text-[#F97316]'
              }`}
            >
              {popularCount}
            </span>
          </button>
        )}

        {categories.map((cat) => {
          const active = String(activeCategory) === String(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(String(cat.id))}
              className={pillClass(active)}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>{cat.name}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-sky-50 text-[#0284C7]'
                }`}
              >
                {cat.dishCount}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
