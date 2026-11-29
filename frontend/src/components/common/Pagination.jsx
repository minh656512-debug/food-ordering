import React from 'react';

export default function Pagination({ page, totalPages, onPageChange, classicTheme = false }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 py-4">
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
        <button
          type="button"
          key={p}
          onClick={() => onPageChange(p)}
          className={`w-9 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            classicTheme
              ? page === p
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.5)]'
                : 'bg-black/45 backdrop-blur-sm border border-amber-200/35 text-amber-50 hover:border-amber-300'
              : page === p
                ? 'bg-orange-600 text-white'
                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
