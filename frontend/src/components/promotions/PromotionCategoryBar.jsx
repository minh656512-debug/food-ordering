import React from 'react';
import {
  BookmarkCheck,
  LayoutGrid,
  Package,
  Percent,
  ShieldCheck,
  Store,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';

export const PROMOTION_CATEGORIES = [
  { key: 'ALL', label: 'Tất cả ưu đãi', Icon: LayoutGrid },
  { key: 'PLATFORM', label: 'Voucher sàn', Icon: ShieldCheck },
  { key: 'STORE', label: 'Voucher cửa hàng', Icon: Store },
  { key: 'VOUCHER', label: 'Voucher giảm giá', Icon: Percent },
  { key: 'FREE_SHIPPING', label: 'Miễn phí giao hàng', Icon: Truck },
  { key: 'COMBO', label: 'Combo tiết kiệm', Icon: Package },
  { key: 'DISH', label: 'Ưu đãi món ăn', Icon: UtensilsCrossed },
  { key: 'RESTAURANT', label: 'Ưu đãi nhà hàng', Icon: Store },
  { key: 'SAVED', label: 'Voucher của tôi', Icon: BookmarkCheck },
];

export default function PromotionCategoryBar({ activeCategory, onSelectCategory }) {
  return (
    <section
      aria-label="Danh mục ưu đãi"
      className="bg-white rounded-2xl border border-[#E4EFF8] shadow-[0_8px_24px_rgba(8,120,223,0.06)] p-4 sm:p-5"
    >
      <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto pb-1 scrollbar-none">
        {PROMOTION_CATEGORIES.map(({ key, label, Icon }) => {
          const active = activeCategory === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectCategory(key)}
              aria-pressed={active}
              className="group flex flex-col items-center gap-2 shrink-0 min-w-[92px] cursor-pointer focus:outline-none"
            >
              <span
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors border ${
                  active
                    ? 'bg-[#0878DF] border-[#0878DF] text-white shadow-[0_8px_20px_rgba(8,120,223,0.28)]'
                    : 'bg-[#EAF6FF] border-[#E4EFF8] text-[#0878DF] group-hover:bg-sky-100'
                }`}
              >
                <Icon className="w-6 h-6" strokeWidth={1.85} />
              </span>
              <span
                className={`px-3 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#0878DF] text-white'
                    : 'text-[#64748B] group-hover:text-[#0878DF]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
