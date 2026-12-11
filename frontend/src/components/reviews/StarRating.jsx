import React from 'react';
import { Star } from 'lucide-react';

export default function StarRating({
  value = 0,
  onChange,
  size = 'md',
  readonly = false,
  label = 'Đánh giá sao',
}) {
  const numeric = Number(value) || 0;
  const iconClass =
    size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';

  return (
    <div className="inline-flex items-center gap-0.5" role={readonly ? undefined : 'radiogroup'} aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(numeric);
        if (readonly || !onChange) {
          return (
            <Star
              key={star}
              className={`${iconClass} ${filled ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-slate-200 fill-slate-100'}`}
            />
          );
        }
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === numeric}
            aria-label={`${star} sao`}
            onClick={() => onChange(star)}
            className="p-0.5 rounded-md hover:scale-110 transition-transform cursor-pointer focus:outline-none"
          >
            <Star
              className={`${iconClass} ${
                star <= numeric ? 'text-[#F59E0B] fill-[#F59E0B]' : 'text-slate-300 hover:text-amber-300'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
