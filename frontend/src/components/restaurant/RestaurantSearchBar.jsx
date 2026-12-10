import React from 'react';
import { ArrowUpDown, Check, Flame, Search, X } from 'lucide-react';

export default function RestaurantSearchBar({
  keyword,
  onKeywordChange,
  sortBy,
  onSortChange,
  popularOnly,
  onTogglePopular,
  inStockOnly,
  onToggleInStock,
}) {
  return (
    <div className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
            placeholder="Tìm món ăn trong nhà hàng..."
            aria-label="Tìm món ăn trong nhà hàng"
            className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-sky-200 bg-[#F8FBFF] focus:bg-white text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
          />
          {keyword && (
            <button
              type="button"
              onClick={() => onKeywordChange('')}
              aria-label="Xóa từ khóa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-sky-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="relative sm:w-56">
          <ArrowUpDown className="w-4 h-4 text-[#0284C7] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            aria-label="Sắp xếp món ăn"
            className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-sky-200 bg-white text-sm font-medium text-slate-700 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 cursor-pointer"
          >
            <option value="popular">Bán chạy / Phổ biến</option>
            <option value="price_asc">Giá: Thấp đến cao</option>
            <option value="price_desc">Giá: Cao đến thấp</option>
            <option value="newest">Món mới nhất</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onTogglePopular}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
            popularOnly
              ? 'bg-[#F97316] border-[#F97316] text-white'
              : 'bg-orange-50/70 border-orange-200 text-[#EA580C] hover:bg-orange-100/70'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>Món bán chạy</span>
        </button>

        <button
          type="button"
          onClick={onToggleInStock}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
            inStockOnly
              ? 'bg-[#0B74E5] border-[#0B74E5] text-white'
              : 'bg-sky-50 border-sky-200 text-[#0284C7] hover:bg-sky-100'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>Chỉ hiện món còn hàng</span>
        </button>
      </div>
    </div>
  );
}
