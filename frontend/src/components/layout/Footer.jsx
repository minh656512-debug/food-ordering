import React from 'react';
import { Link } from 'react-router-dom';
import { ChefHat, MapPin, Phone, Mail, QrCode, Banknote } from 'lucide-react';

export default function Footer({ noTopMargin = false }) {
  return (
    <footer className={`bg-white border-t border-sky-100 text-slate-600 ${noTopMargin ? 'mt-0' : 'mt-12'}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
              <ChefHat className="w-4 h-4" strokeWidth={2} />
            </span>
            <span className="text-base font-bold tracking-tight text-slate-900">
              foodOrder <span className="text-[#0EA5E9]">VN</span>
            </span>
          </div>
          <p className="text-slate-500 leading-relaxed">
            Nền tảng đặt món ăn trực tuyến nhanh chóng, uy tín tại Hà Nội.
          </p>
          <div className="space-y-2 text-slate-600">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>Số 298 đường Cầu Diễn, quận Bắc Từ Liêm, Hà Nội (Đại học Công nghiệp Hà Nội)</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#0284C7] shrink-0" strokeWidth={1.75} />
              <span>
                Hotline CSKH: <strong className="text-slate-900">1900 6868</strong> (06:00 – 22:00)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0284C7] shrink-0" strokeWidth={1.75} />
              <span>
                Email: <strong className="text-slate-900">hotro@foodorder.vn</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Liên kết nhanh</h3>
          <div className="flex flex-col space-y-2 text-slate-600">
            <Link to="/" className="hover:text-[#0B74E5] transition-colors">
              Trang chủ
            </Link>
            <Link to="/search" className="hover:text-[#0B74E5] transition-colors">
              Thực đơn & Tìm kiếm
            </Link>
            <Link to="/restaurants" className="hover:text-[#0B74E5] transition-colors">
              Nhà hàng
            </Link>
            <Link to="/promotions" className="hover:text-[#0B74E5] transition-colors">
              Ưu đãi & Voucher
            </Link>
            <Link to="/cart" className="hover:text-[#0B74E5] transition-colors">
              Giỏ hàng (Quy tắc 1 cửa hàng)
            </Link>
            <Link to="/orders" className="hover:text-[#0B74E5] transition-colors">
              Tra cứu đơn hàng
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Phương thức thanh toán</h3>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-100 font-semibold text-[#0284C7]">
              <QrCode className="w-3.5 h-3.5" strokeWidth={1.8} />
              SePay VietQR
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-100 font-semibold text-emerald-700">
              <Banknote className="w-3.5 h-3.5" strokeWidth={1.8} />
              Tiền mặt (COD)
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-sky-100 bg-[#F8FBFF] py-4 text-center text-xs text-slate-500">
        © 2026 FoodOrder VN — Hệ thống Đặt Món Ăn Trực Tuyến
      </div>
    </footer>
  );
}
