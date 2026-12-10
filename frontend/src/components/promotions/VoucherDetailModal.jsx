import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  Copy,
  ShieldCheck,
  Store,
  Ticket,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { formatPromoDiscountBadge, formatShortDate } from './VoucherCard';

const AUDIENCE_LABEL = {
  NEW_USER: 'Khách hàng mới (đơn hàng đầu tiên)',
  COMBO_DISCOUNT: 'Khách hàng đặt combo món ăn',
  DISH_DISCOUNT: 'Khách hàng đặt đúng món ưu đãi',
};

export default function VoucherDetailModal({
  voucher,
  open,
  copiedCode,
  savingId,
  onClose,
  onSave,
  onCopy,
  onUseNow,
}) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const isCopied = voucher && copiedCode === voucher.code;
  const isSaving = voucher && savingId === voucher.id;
  const status = voucher?.effectiveStatus || 'AVAILABLE';
  const disabledUse = ['USED', 'EXPIRED', 'OUT_OF_STOCK', 'INACTIVE', 'NOT_STARTED'].includes(status);
  const isStoreVoucher = voucher?.fundingSource === 'STORE' || (voucher?.fundingSource !== 'PLATFORM' && voucher?.shopId != null);

  return (
    <AnimatePresence>
      {open && voucher && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-[#E4EFF8] bg-white shadow-2xl"
          >
            {/* Header gradient */}
            <div className="bg-gradient-to-r from-[#0878DF] to-[#16A6D8] px-6 py-5 text-white flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-semibold">
                    <Ticket className="w-3.5 h-3.5" />
                    {formatPromoDiscountBadge(voucher)}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white text-[#0868C5] text-[11px] font-bold">
                    {isStoreVoucher ? 'Voucher cửa hàng' : 'Voucher sàn'}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold leading-snug">{voucher.name}</h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng chi tiết voucher"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Code box */}
              <div className="rounded-2xl bg-[#EAF6FF] border border-[#E4EFF8] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-medium text-[#64748B]">Mã voucher</div>
                  <div className="text-lg font-extrabold font-mono text-[#0868C5] tracking-wide">
                    {voucher.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onCopy?.(voucher.code)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#E4EFF8] hover:border-[#0878DF] text-xs font-bold text-[#0878DF] transition-colors cursor-pointer shadow-xs"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Đã sao chép' : 'Sao chép mã'}</span>
                </button>
              </div>

              {voucher.description && (
                <p className="text-sm text-[#64748B] leading-relaxed">{voucher.description}</p>
              )}

              {/* Detail grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-3">
                  <div className="text-[#64748B]">Mức giảm tối đa</div>
                  <div className="font-bold text-[#111827] text-sm mt-0.5 tabular-nums">
                    {voucher.maxDiscount != null && voucher.maxDiscount > 0
                      ? formatMoney(voucher.maxDiscount)
                      : 'Không giới hạn'}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-3">
                  <div className="text-[#64748B]">Đơn hàng tối thiểu</div>
                  <div className="font-bold text-[#111827] text-sm mt-0.5 tabular-nums">
                    {voucher.minOrderValue > 0 ? formatMoney(voucher.minOrderValue) : 'Không yêu cầu'}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-3">
                  <div className="flex items-center gap-1 text-[#64748B]">
                    <Calendar className="w-3.5 h-3.5 text-[#0878DF]" />
                    <span>Thời gian áp dụng</span>
                  </div>
                  <div className="font-semibold text-[#111827] mt-0.5 tabular-nums">
                    {formatShortDate(voucher.startDate)} – {formatShortDate(voucher.endDate)}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-3">
                  <div className="flex items-center gap-1 text-[#64748B]">
                    <Users className="w-3.5 h-3.5 text-[#0878DF]" />
                    <span>Số lượt sử dụng</span>
                  </div>
                  <div className="font-semibold text-[#111827] mt-0.5 tabular-nums">
                    {voucher.usageLimit != null
                      ? `Đã dùng ${voucher.usedCount}/${voucher.usageLimit} (tối đa ${voucher.perUserLimit} lượt/khách)`
                      : `Tối đa ${voucher.perUserLimit} lượt/khách`}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-[#E4EFF8] bg-white p-4 text-xs">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0878DF] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#64748B]">Nguồn tài trợ: </span>
                    <strong className={isStoreVoucher ? 'text-amber-700' : 'text-[#0868C5]'}>
                      {isStoreVoucher
                        ? voucher.shop?.name
                          ? `Voucher cửa hàng (${voucher.shop.name} tài trợ)`
                          : 'Voucher cửa hàng (Cửa hàng tài trợ)'
                        : 'Voucher sàn (Sàn FoodOrder VN tài trợ)'}
                    </strong>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0878DF] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#64748B]">Đối tượng áp dụng: </span>
                    <strong className="text-[#111827]">
                      {AUDIENCE_LABEL[voucher.promotionType] || 'Tất cả khách hàng thành viên'}
                    </strong>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Store className="w-4 h-4 text-[#0878DF] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#64748B]">Nhà hàng áp dụng: </span>
                    <strong className="text-[#111827]">
                      {voucher.shop ? voucher.shop.name : 'Tất cả nhà hàng đang mở cửa'}
                    </strong>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[#0878DF] shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[#64748B]">Món ăn áp dụng: </span>
                    <strong className="text-[#111827]">
                      {voucher.dish ? voucher.dish.name : 'Toàn bộ thực đơn hợp lệ'}
                    </strong>
                  </div>
                </div>

                {voucher.terms && (
                  <div className="pt-2 border-t border-[#E4EFF8] text-[#64748B] leading-relaxed">
                    <strong className="text-[#111827]">Điều kiện & Điều khoản: </strong>
                    {voucher.terms}
                  </div>
                )}
              </div>
            </div>

            {/* Footer buttons */}
            <div className="px-6 py-4 bg-[#F4FAFF] border-t border-[#E4EFF8] flex flex-wrap items-center justify-end gap-2.5">
              {voucher.isSaved ? (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  <BookmarkCheck className="w-4 h-4" />
                  <span>Đã lưu trong ví voucher</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={status !== 'AVAILABLE' || isSaving}
                  onClick={() => onSave?.(voucher)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#0878DF] bg-white hover:bg-[#EAF6FF] text-[#0878DF] disabled:opacity-50 text-xs font-semibold cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Lưu voucher</span>
                </button>
              )}

              <button
                type="button"
                disabled={disabledUse}
                onClick={() => {
                  onClose?.();
                  onUseNow?.(voucher);
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#0878DF] to-[#16A6D8] hover:from-[#0868C5] hover:to-[#0878DF] disabled:opacity-50 text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <span>Sử dụng ngay</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
