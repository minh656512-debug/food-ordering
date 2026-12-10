import React from 'react';
import { Loader2 } from 'lucide-react';

export default function Loading({ text = 'Đang tải dữ liệu...' }) {
  return (
    <div className="p-8 flex flex-col items-center justify-center gap-2.5 text-sm text-slate-500">
      <Loader2 className="w-5 h-5 animate-spin text-[#0B74E5]" />
      <span>{text}</span>
    </div>
  );
}
