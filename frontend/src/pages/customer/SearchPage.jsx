import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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

  // Enter / chọn gợi ý / chọn lịch sử -> cập nhật từ khóa trên URL (API tìm kiếm giữ nguyên)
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
    <div className="space-y-6 pt-2 pb-6">
      {/* Header & Thanh tìm kiếm thông minh kính mờ viền vàng kim đồng bộ với Trang chủ */}
      <div className="relative z-30 rounded-3xl bg-[#241914]/65 backdrop-blur-md border border-amber-300/30 p-6 sm:p-7 shadow-[0_18px_42px_rgba(0,0,0,0.45)] flex flex-col md:flex-row md:items-center justify-between gap-4">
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

        <div className="w-full md:max-w-md">
          <SmartSearchBar
            value={inputVal}
            onChange={setInputVal}
            onSearch={handleSmartSearch}
            showSubmitButton
            size="md"
          />
        </div>
      </div>

      <DishBrowser key={`${keyword}|${shopId}`} keyword={keyword} shopId={shopId} />
    </div>
  );
}
