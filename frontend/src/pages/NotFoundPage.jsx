import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home, MapPinOff } from 'lucide-react';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-3xl border border-sky-100 shadow-[0_10px_30px_rgba(14,165,233,0.1)] p-8 sm:p-10 text-center space-y-5">
      <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
        <MapPinOff className="w-8 h-8" strokeWidth={1.75} />
      </div>

      <div className="space-y-2">
        <p className="text-5xl font-extrabold tracking-tight text-[#0B74E5] tabular-nums">404</p>
        <h1 className="text-xl font-bold text-slate-900">Không tìm thấy trang</h1>
        <p className="text-sm text-slate-500 leading-relaxed">
          Đường dẫn bạn truy cập không tồn tại hoặc đã được thay đổi. Vui lòng quay lại trang chủ để tiếp tục đặt món.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-sm font-semibold shadow-xs transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>Trang chủ</span>
        </Link>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại</span>
        </button>
      </div>
    </div>
  );
}
