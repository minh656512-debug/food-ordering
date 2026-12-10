import React from 'react';

export default function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 py-4">
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
        <button
          type="button"
          key={p}
          onClick={() => onPageChange(p)}
          className={`w-9 h-9 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
            page === p
              ? 'bg-[#0B74E5] text-white shadow-sm'
              : 'bg-white border border-sky-100 text-slate-700 hover:bg-sky-50 hover:border-sky-300 hover:text-[#0B74E5]'
          }`}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
