import React from 'react';
import { Clock, Ticket } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { formatPromoDiscountBadge, formatShortDate } from './VoucherCard';

const formatTimeLeft = (endIso) => {
  if (!endIso) return '';
  const diffMs = new Date(endIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Sắp hết hạn';
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours < 24) return `Còn ${Math.max(1, hours)} giờ`;
  const days = Math.ceil(hours / 24);
  return `Còn ${days} ngày`;
};

export default function ExpiringSoonSection({ vouchers = [], onUseNow, onSelectDetail }) {
  if (vouchers.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-[#EAF6FF] border border-[#E4EFF8] text-[#0878DF] flex items-center justify-center">
          <Clock className="w-4 h-4" strokeWidth={2} />
        </span>
        <div>
          <h2 className="text-lg font-bold text-[#111827]">Ưu đãi sắp kết thúc</h2>
          <p className="text-xs text-[#64748B]">
            Nhanh tay lưu và sử dụng trước khi hết thời gian khuyến mãi.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {vouchers.map((v) => (
          <article
            key={`exp-${v.id}`}
            onClick={() => onSelectDetail?.(v)}
            className="rounded-2xl bg-white border border-[#E4EFF8] shadow-[0_8px_24px_rgba(8,120,223,0.06)] hover:border-[#0878DF]/50 p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF6FF] text-[#0878DF] text-[11px] font-bold">
                  <Ticket className="w-3 h-3" />
                  {formatPromoDiscountBadge(v)}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 border border-[#E4EFF8] text-[#0868C5] text-[11px] font-semibold tabular-nums">
                  <Clock className="w-3 h-3" />
                  {formatTimeLeft(v.endDate)}
                </span>
              </div>

              <h3 className="text-sm font-bold text-[#111827] line-clamp-1">{v.name}</h3>
              <p className="text-xs text-[#64748B] line-clamp-1">
                Đơn tối thiểu {v.minOrderValue > 0 ? formatMoney(v.minOrderValue) : '0đ'} · HSD:{' '}
                {formatShortDate(v.endDate)}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E4EFF8]">
              <span className="font-mono text-xs font-bold text-[#0868C5]">{v.code}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUseNow?.(v);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#0878DF] hover:bg-[#0868C5] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Sử dụng ngay
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
