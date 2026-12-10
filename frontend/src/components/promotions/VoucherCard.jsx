import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  Copy,
  Loader2,
  Store,
  Ticket,
  UtensilsCrossed,
} from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';

const STATUS_META = {
  AVAILABLE: {
    label: 'Có thể sử dụng',
    cls: 'bg-[#EAF6FF] text-[#0878DF] border-[#E4EFF8]',
  },
  SAVED: {
    label: 'Đã lưu',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  USED: {
    label: 'Đã sử dụng',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  EXPIRED: {
    label: 'Hết hạn',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  OUT_OF_STOCK: {
    label: 'Hết lượt sử dụng',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  INACTIVE: {
    label: 'Chưa đủ điều kiện',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  NOT_STARTED: {
    label: 'Chưa đủ điều kiện',
    cls: 'bg-sky-50 text-[#0868C5] border-[#E4EFF8]',
  },
};

export const formatPromoDiscountBadge = (v) => {
  if (!v) return '';
  if (v.discountMode === 'PERCENT') return `Giảm ${v.discountValue}%`;
  if (v.discountMode === 'SHIPPING') return `Freeship ${formatMoney(v.discountValue)}`;
  return `Giảm ${formatMoney(v.discountValue)}`;
};

export const formatShortDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

export default function VoucherCard({
  voucher,
  copiedCode,
  savingId,
  onSelectDetail,
  onSave,
  onCopy,
  onUseNow,
  onRemoveSaved = null,
}) {
  const reduce = useReducedMotion();
  const status = voucher.effectiveStatus || 'AVAILABLE';
  const meta = STATUS_META[status] || STATUS_META.AVAILABLE;
  const isCopied = copiedCode === voucher.code;
  const isSaving = savingId === voucher.id;
  const disabledUse = ['USED', 'EXPIRED', 'OUT_OF_STOCK', 'INACTIVE', 'NOT_STARTED'].includes(status);
  const canSave = status === 'AVAILABLE' && !voucher.isSaved;
  const isStoreVoucher = voucher.fundingSource === 'STORE' || (voucher.fundingSource !== 'PLATFORM' && voucher.shopId != null);
  const sourceBadgeLabel = isStoreVoucher ? 'Voucher cửa hàng' : 'Voucher sàn';
  const sponsorText =
    voucher.sponsorLabel ||
    (isStoreVoucher
      ? voucher.shop?.name
        ? `Cửa hàng ${voucher.shop.name} tài trợ`
        : 'Cửa hàng tài trợ'
      : 'Sàn FoodOrder VN tài trợ');

  return (
    <motion.article
      whileHover={reduce ? undefined : { y: -2 }}
      transition={{ duration: 0.16 }}
      onClick={() => onSelectDetail?.(voucher)}
      className="group bg-white rounded-2xl border border-[#E4EFF8] shadow-[0_8px_24px_rgba(8,120,223,0.06)] hover:border-[#16A6D8]/60 hover:shadow-[0_14px_32px_rgba(8,120,223,0.13)] transition-[border-color,box-shadow] overflow-hidden flex flex-col justify-between cursor-pointer"
    >
      <div className="p-4 sm:p-5 space-y-3.5">
        {/* Top strip: discount + source badge + status */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#0878DF] to-[#16A6D8] text-white shadow-xs">
              <Ticket className="w-4 h-4 shrink-0" strokeWidth={2} />
              <span className="text-xs sm:text-sm font-extrabold tabular-nums">
                {formatPromoDiscountBadge(voucher)}
              </span>
            </div>

            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                isStoreVoucher
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-sky-50 text-[#0868C5] border-sky-200'
              }`}
            >
              {sourceBadgeLabel}
            </span>
          </div>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${meta.cls}`}
          >
            {meta.label}
          </span>
        </div>

        <div className="text-[11px] font-medium text-[#64748B] -mt-1">{sponsorText}</div>

        {/* Title & Code */}
        <div className="space-y-1.5">
          <h3 className="text-sm sm:text-base font-bold text-[#111827] group-hover:text-[#0878DF] transition-colors line-clamp-2 leading-snug">
            {voucher.name}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF6FF] border border-[#E4EFF8] font-mono text-xs font-bold text-[#0868C5]">
              {voucher.code}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopy?.(voucher.code);
              }}
              aria-label={`Sao chép mã ${voucher.code}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E4EFF8] bg-[#F4FAFF] hover:bg-[#EAF6FF] text-[11px] font-semibold text-[#0878DF] transition-colors cursor-pointer"
            >
              {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{isCopied ? 'Đã sao chép' : 'Sao chép mã'}</span>
            </button>
          </div>
        </div>

        {/* Conditions summary */}
        <div className="rounded-xl bg-[#F4FAFF] border border-[#E4EFF8] p-3 space-y-1.5 text-xs text-[#64748B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Đơn tối thiểu:{' '}
              <strong className="text-[#111827] tabular-nums">
                {voucher.minOrderValue > 0 ? formatMoney(voucher.minOrderValue) : '0đ'}
              </strong>
            </span>
            {voucher.maxDiscount != null && voucher.maxDiscount > 0 && (
              <span>
                Giảm tối đa:{' '}
                <strong className="text-[#0878DF] tabular-nums">
                  {formatMoney(voucher.maxDiscount)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#16A6D8]" />
              {formatShortDate(voucher.startDate)} – {formatShortDate(voucher.endDate)}
            </span>
            {voucher.remainingUses != null && (
              <span className="font-semibold text-[#0868C5] tabular-nums">
                Còn {voucher.remainingUses} lượt
              </span>
            )}
          </div>

          {(voucher.shop || voucher.dish) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-[#0868C5] font-medium">
              {voucher.shop && (
                <span className="inline-flex items-center gap-1 truncate">
                  <Store className="w-3 h-3 shrink-0" />
                  <span className="truncate">{voucher.shop.name}</span>
                </span>
              )}
              {voucher.dish && (
                <span className="inline-flex items-center gap-1 truncate">
                  <UtensilsCrossed className="w-3 h-3 shrink-0" />
                  <span className="truncate">{voucher.dish.name}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {voucher.terms && (
          <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">{voucher.terms}</p>
        )}
      </div>

      {/* Footer actions */}
      <div className="px-4 sm:px-5 py-3 bg-[#F4FAFF]/70 border-t border-[#E4EFF8] flex items-center justify-between gap-2">
        {onRemoveSaved && voucher.isSaved ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveSaved(voucher);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E4EFF8] bg-white hover:bg-rose-50 hover:text-rose-600 text-xs font-semibold text-[#64748B] transition-colors cursor-pointer"
          >
            Bỏ lưu
          </button>
        ) : voucher.isSaved ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>Đã lưu</span>
          </span>
        ) : (
          <motion.button
            type="button"
            whileTap={reduce || !canSave ? undefined : { scale: 0.94 }}
            disabled={!canSave || isSaving}
            onClick={(e) => {
              e.stopPropagation();
              onSave?.(voucher);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0878DF] hover:bg-[#0868C5] disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Bookmark className="w-3.5 h-3.5" />
            )}
            <span>Lưu mã</span>
          </motion.button>
        )}

        <button
          type="button"
          disabled={disabledUse}
          onClick={(e) => {
            e.stopPropagation();
            onUseNow?.(voucher);
          }}
          className="inline-flex items-center justify-center px-4 py-2 rounded-full border border-[#0878DF] bg-white hover:bg-[#EAF6FF] text-[#0878DF] disabled:border-slate-200 disabled:text-slate-400 disabled:bg-slate-50 text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          Sử dụng ngay
        </button>
      </div>
    </motion.article>
  );
}
