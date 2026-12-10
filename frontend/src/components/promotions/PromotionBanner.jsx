import React from 'react';
import { ArrowDown, Package, Percent, Sparkles, Ticket, Truck } from 'lucide-react';

const HIGHLIGHTS = [
  { label: 'Giảm giá đến 50%', Icon: Percent },
  { label: 'Miễn phí giao hàng', Icon: Truck },
  { label: 'Combo tiết kiệm', Icon: Package },
  { label: 'Ưu đãi khách hàng mới', Icon: Sparkles },
];

export default function PromotionBanner({ onExplore, activeCount = 0 }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-[#E4EFF8] bg-gradient-to-br from-[#EAF6FF] via-[#F4FAFF] to-[#FFFFFF] shadow-[0_12px_36px_rgba(8,120,223,0.1)]">
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/images/hero-sky-food.jpg"
          alt=""
          className="w-full h-full object-cover object-right opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F4FAFF] via-[#F4FAFF]/92 to-[#EAF6FF]/65" />
      </div>

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center px-6 sm:px-10 py-8 sm:py-11">
        <div className="lg:col-span-8 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-[#E4EFF8] text-xs font-semibold text-[#0878DF] shadow-xs">
            <Ticket className="w-3.5 h-3.5" />
            <span>
              Trung tâm Ưu đãi FoodOrder VN{activeCount > 0 ? ` · ${activeCount} mã đang hiệu lực` : ''}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-[#111827] leading-[1.15]">
            Ưu đãi hấp dẫn <span className="text-[#0878DF]">mỗi ngày</span>
          </h1>

          <p className="text-sm sm:text-base text-[#64748B] max-w-2xl leading-relaxed">
            Khám phá hàng loạt mã giảm giá và chương trình khuyến mãi dành riêng cho bạn.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {HIGHLIGHTS.map(({ label, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-white/85 backdrop-blur-sm border border-[#E4EFF8] shadow-xs"
              >
                <span className="w-7 h-7 rounded-xl bg-[#EAF6FF] text-[#0878DF] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                </span>
                <span className="text-xs font-semibold text-[#111827] leading-tight">{label}</span>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onExplore}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#0878DF] to-[#16A6D8] hover:from-[#0868C5] hover:to-[#0878DF] text-white text-sm font-semibold shadow-[0_10px_24px_rgba(8,120,223,0.26)] transition-all cursor-pointer"
            >
              <span>Khám phá ngay</span>
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thẻ đồ họa voucher glassmorphism */}
        <div className="hidden lg:flex lg:col-span-4 flex-col gap-3 items-end">
          <div className="w-full max-w-xs rounded-2xl bg-white/80 backdrop-blur-md border border-[#E4EFF8] shadow-[0_14px_32px_rgba(8,120,223,0.12)] p-4 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0878DF] to-[#16A6D8] text-white flex flex-col items-center justify-center shrink-0">
              <span className="text-lg font-extrabold leading-none">50%</span>
              <span className="text-[10px] font-medium text-sky-100 mt-1">GIẢM TỐI ĐA</span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0878DF] font-mono">FOOD50</div>
              <div className="text-sm font-bold text-[#111827] truncate">Giảm đến 40.000đ</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">Đơn tối thiểu 60.000đ</div>
            </div>
          </div>

          <div className="w-full max-w-[280px] rounded-2xl bg-white/80 backdrop-blur-md border border-[#E4EFF8] shadow-[0_12px_28px_rgba(22,166,216,0.12)] p-4 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#EAF6FF] border border-[#E4EFF8] text-[#0878DF] flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#16A6D8] font-mono">FREESHIP20</div>
              <div className="text-sm font-bold text-[#111827] truncate">Miễn phí giao hàng</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">Hỗ trợ ship 20.000đ</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
