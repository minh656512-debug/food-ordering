import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookmarkCheck, LogIn, Ticket } from 'lucide-react';
import VoucherCard from './VoucherCard';

const MY_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'UNUSED', label: 'Chưa sử dụng' },
  { key: 'USED', label: 'Đã sử dụng' },
  { key: 'EXPIRED', label: 'Hết hạn' },
];

export default function MyVouchersSection({
  user,
  myVouchers = [],
  loading = false,
  copiedCode,
  onSelectDetail,
  onCopy,
  onUseNow,
  onRemoveSaved,
}) {
  const [subTab, setSubTab] = useState('ALL');

  const counts = useMemo(
    () => ({
      ALL: myVouchers.length,
      UNUSED: myVouchers.filter(
        (v) => v.userVoucherStatus === 'SAVED' && v.effectiveStatus !== 'EXPIRED' && v.effectiveStatus !== 'USED'
      ).length,
      USED: myVouchers.filter((v) => v.effectiveStatus === 'USED').length,
      EXPIRED: myVouchers.filter((v) => v.effectiveStatus === 'EXPIRED').length,
    }),
    [myVouchers]
  );

  const visible = useMemo(() => {
    if (subTab === 'UNUSED') {
      return myVouchers.filter(
        (v) => v.userVoucherStatus === 'SAVED' && v.effectiveStatus !== 'EXPIRED' && v.effectiveStatus !== 'USED'
      );
    }
    if (subTab === 'USED') {
      return myVouchers.filter((v) => v.effectiveStatus === 'USED');
    }
    if (subTab === 'EXPIRED') {
      return myVouchers.filter((v) => v.effectiveStatus === 'EXPIRED');
    }
    return myVouchers;
  }, [myVouchers, subTab]);

  return (
    <section className="bg-white rounded-3xl border border-[#E4EFF8] shadow-[0_8px_24px_rgba(8,120,223,0.06)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#EAF6FF] border border-[#E4EFF8] text-[#0878DF] flex items-center justify-center">
            <BookmarkCheck className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#111827]">Voucher của tôi</h2>
            <p className="text-xs text-[#64748B]">
              Quản lý các mã khuyến mãi đã lưu và theo dõi trạng thái sử dụng.
            </p>
          </div>
        </div>

        {user && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Trạng thái voucher của tôi">
            {MY_TABS.map((t) => {
              const active = subTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(t.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0878DF] border-[#0878DF] text-white'
                      : 'bg-[#F4FAFF] border-[#E4EFF8] text-[#64748B] hover:text-[#0878DF]'
                  }`}
                >
                  {t.label} ({counts[t.key]})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!user ? (
        <div className="py-10 text-center space-y-3 rounded-2xl border border-dashed border-[#E4EFF8] bg-[#F4FAFF]">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EAF6FF] text-[#0878DF] flex items-center justify-center">
            <LogIn className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#111827]">
            Đăng nhập để xem và lưu trữ voucher của riêng bạn
          </p>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Voucher đã lưu sẽ được đồng bộ trực tiếp với tài khoản của bạn trên mọi thiết bị.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0878DF] hover:bg-[#0868C5] text-white text-xs font-semibold transition-colors"
          >
            Đăng nhập ngay
          </Link>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl border border-[#E4EFF8] bg-[#F4FAFF] animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="py-10 text-center space-y-2 rounded-2xl border border-dashed border-[#E4EFF8] bg-[#F4FAFF]">
          <Ticket className="w-8 h-8 mx-auto text-[#16A6D8]" strokeWidth={1.6} />
          <p className="text-sm font-semibold text-[#111827]">
            Chưa có voucher nào trong mục này
          </p>
          <p className="text-xs text-[#64748B]">
            Nhấn &quot;Lưu mã&quot; trên các ưu đãi bên trên để thêm vào ví voucher của bạn.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((v) => (
            <VoucherCard
              key={`my-${v.id}`}
              voucher={v}
              copiedCode={copiedCode}
              onSelectDetail={onSelectDetail}
              onCopy={onCopy}
              onUseNow={onUseNow}
              onRemoveSaved={onRemoveSaved}
            />
          ))}
        </div>
      )}
    </section>
  );
}
