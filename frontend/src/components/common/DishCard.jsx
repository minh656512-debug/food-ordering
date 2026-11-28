import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../utils/formatMoney';

export default function DishCard({ dish, onAddToCart }) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-md transition">
      <div>
        <Link to={`/dishes/${dish.id}`} className="block h-40 bg-orange-50 overflow-hidden">
          {dish.image && !imgError ? (
            <img
              src={dish.image}
              alt={dish.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-4xl">🍱</div>
          )}
        </Link>
        <div className="p-4">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
            {dish.category && <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 font-semibold">{dish.category.name}</span>}
            {dish.shop && <span className="truncate">🏪 {dish.shop.name}</span>}
          </div>
          <Link to={`/dishes/${dish.id}`} className="font-bold text-slate-900 hover:text-orange-600 text-base">
            {dish.name}
          </Link>
          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{dish.description}</p>
        </div>
      </div>
      <div className="px-4 pb-4 pt-3 border-t border-slate-100 flex items-center justify-between">
        <span className="font-extrabold text-orange-600">{formatMoney(dish.price)}</span>
        <button onClick={(e) => onAddToCart?.(dish, e)} className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer transition-colors">
          + Thêm giỏ
        </button>
      </div>
    </div>
  );
}
