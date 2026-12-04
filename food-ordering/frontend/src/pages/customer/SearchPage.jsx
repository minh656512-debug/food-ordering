import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import DishBrowser from '../../components/customer/DishBrowser';

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get('keyword') || '';
  const shopId = params.get('shopId') || '';
  const [inputVal, setInputVal] = useState(keyword);

  useEffect(() => {
    setInputVal(keyword);
  }, [keyword]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(params);
    if (inputVal.trim()) {
      next.set('keyword', inputVal.trim());
    } else {
      next.delete('keyword');
    }
    setParams(next);
  };

  return (
    <div className="space-y-6 pt-2 pb-6">
      {/* Header & Thanh tìm kiếm 3D kính mờ viền vàng kim đồng bộ với Trang chủ */}
      <div className="rounded-3xl bg-[#241914]/65 backdrop-blur-md border border-amber-300/30 p-6 sm:p-7 shadow-[0_18px_42px_rgba(0,0,0,0.45)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {keyword ? <>Kết quả cho “{keyword}”</> : shopId ? 'Món ăn của cửa hàng' : 'Tìm kiếm món ăn'}
          </h1>
          <p className="text-xs text-amber-100/75">
            Khám phá thực đơn trưng bày trong tủ kính 3D theo danh mục hoặc từ khóa.
          </p>
          {shopId && (
            <Link
              to="/search"
              className="inline-block pt-1 text-xs text-amber-300 hover:text-amber-200 font-semibold"
            >
              Bỏ lọc cửa hàng
            </Link>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="w-full md:max-w-md">
          <div className="relative flex items-center rounded-full backdrop-blur-md bg-white/15 border-2 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.5)] focus-within:bg-white/25 focus-within:border-amber-200 focus-within:shadow-[0_0_30px_rgba(251,191,36,0.85)] transition-all duration-300">
            <Search
              className="w-5 h-5 text-amber-300 ml-4 shrink-0 drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]"
              strokeWidth={2}
            />
            <input
              type="text"
              placeholder="Tìm kiếm món ăn yêu thích..."
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              className="w-full bg-transparent px-3.5 py-2.5 text-white placeholder-amber-50/80 text-sm focus:outline-none"
            />
            <button
              type="submit"
              className="mr-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Tìm
            </button>
          </div>
        </form>
      </div>

      <DishBrowser key={`${keyword}|${shopId}`} keyword={keyword} shopId={shopId} />
    </div>
  );
}
