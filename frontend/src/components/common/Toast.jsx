import React from 'react';
import { X } from 'lucide-react';

const STYLES = {
  success: 'bg-emerald-600 text-white',
  error: 'bg-rose-600 text-white',
  info: 'bg-[#0B74E5] text-white',
};

export default function Toast({ toasts, onClose }) {
  return (
    <div className="fixed top-4 right-4 z-[60] space-y-2 w-[calc(100%-2rem)] max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`${STYLES[t.type] || STYLES.info} text-sm rounded-xl shadow-lg px-4 py-3 flex items-start justify-between gap-3`}
        >
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => onClose(t.id)}
            className="opacity-80 hover:opacity-100 cursor-pointer shrink-0 mt-0.5"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
