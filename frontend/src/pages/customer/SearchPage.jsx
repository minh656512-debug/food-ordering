import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, X } from 'lucide-react';
import DishBrowser from '../../components/customer/DishBrowser';
import SmartSearchBar from '../../components/common/SmartSearchBar';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get('keyword') || '';
  const shopId = params.get('shopId') || '';
  const [inputVal, setInputVal] = useState(keyword);

  useEffect(() => {
    setInputVal(keyword);
  }, [keyword]);

  const handleSmartSearch = (term) => {
    const next = new URLSearchParams(params);
    if (term.trim()) {
      next.set('keyword', term.trim());
    } else {
      next.delete('keyword');
    }
    setParams(next);
  };

  return (
    <div className="space-y-6">
      <div className="relative z-30 rounded-3xl bg-white border border-sky-100 p-6 sm:p-7 shadow-[0_8px_24px_rgba(14,165,233,0.08)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {keyword ? <>Kết quả cho “{keyword}”</> : shopId ? 'Thực đơn cửa hàng' : 'Khám phá thực đơn'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Lọc nhanh theo danh mục món ăn hoặc tìm kiếm theo tên món bạn thích.
          </p>
          {shopId && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                to={`/restaurants/${shopId}`}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0B74E5] text-white text-xs font-semibold hover:bg-[#0284C7] transition-colors"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Xem trang nhà hàng</span>
              </Link>
              <Link
                to="/search"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-xs text-[#0B74E5] hover:bg-sky-100 font-semibold transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Bỏ lọc cửa hàng</span>
              </Link>
            </div>
          )}
        </div>

        <div className="w-full md:max-w-md">
          <SmartSearchBar
            value={inputVal}
            onChange={setInputVal}
            onSearch={handleSmartSearch}
            showSubmitButton
            submitLabel="Tìm kiếm"
            size="md"
          />
        </div>
      </div>

      <DishBrowser key={`${keyword}|${shopId}`} keyword={keyword} shopId={shopId} />
    </div>
  );
}
