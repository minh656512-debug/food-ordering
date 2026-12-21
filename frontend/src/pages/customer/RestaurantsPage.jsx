import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Store, X } from 'lucide-react';
import ShopCard from '../../components/common/ShopCard';
import { USE_MOCK } from '../../api/axiosClient';
import { menuApi } from '../../api/menuApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { getMockAdminStore } from '../../mocks/mockSessionStore';
import { mergeShopWithMedia, subscribeShopUpdates } from '../../utils/shopMediaStorage';
import { matchesQuery } from '../../utils/searchUtils';

function RestaurantListSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-sky-100 p-5 space-y-3 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-sky-50" />
            <div className="h-6 w-24 rounded-full bg-sky-50" />
          </div>
          <div className="h-5 w-2/3 rounded bg-sky-50" />
          <div className="h-3.5 w-full rounded bg-sky-50" />
          <div className="h-3.5 w-1/2 rounded bg-sky-50" />
        </div>
      ))}
    </div>
  );
}

export default function RestaurantsPage() {
  const [params, setParams] = useSearchParams();
  const urlKeyword = params.get('keyword') || '';

  const [inputVal, setInputVal] = useState(urlKeyword);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setInputVal(urlKeyword);
  }, [urlKeyword]);

  const loadShops = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const formatShop = (s) => (USE_MOCK ? mergeShopWithMedia(s) : s);
    try {
      const res = await menuApi.getShops({ limit: 50 });
      const rows = Array.isArray(res?.data) ? res.data : res?.data?.items || [];
      setShops(rows.filter((s) => s.status === 'OPEN').map(formatShop));
    } catch {
      if (USE_MOCK) {
        setShops(
          getMockAdminStore()
            .shops.filter((s) => s.status === 'OPEN')
            .map(formatShop)
        );
      } else if (!silent) {
        setShops([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShops(false);
    return subscribeShopUpdates(() => loadShops(true));
  }, [loadShops]);

  useRealtimeRefresh(['shops', 'restaurants', 'dishes', 'reviews'], () => loadShops(true));

  const filteredShops = useMemo(() => {
    const q = inputVal.trim();
    if (!q) return shops;
    return shops.filter(
      (s) =>
        matchesQuery(s.name, q) ||
        matchesQuery(s.description, q) ||
        matchesQuery(s.address, q)
    );
  }, [shops, inputVal]);

  const applyKeywordToUrl = (term) => {
    const next = new URLSearchParams(params);
    if (term.trim()) next.set('keyword', term.trim());
    else next.delete('keyword');
    setParams(next);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    applyKeywordToUrl(inputVal);
  };

  const handleClear = () => {
    setInputVal('');
    applyKeywordToUrl('');
  };

  return (
    <div className="space-y-6">
      <div className="relative z-30 rounded-3xl bg-white border border-sky-100 p-6 sm:p-7 shadow-[0_8px_24px_rgba(14,165,233,0.08)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Nhà hàng đang mở cửa
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Chọn nhà hàng yêu thích để khám phá thực đơn, đánh giá và đặt món giao tận nơi.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="w-full md:max-w-md flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Tìm nhà hàng theo tên hoặc địa chỉ..."
              aria-label="Tìm nhà hàng"
              className="w-full pl-10 pr-9 py-2.5 rounded-full border border-sky-200 bg-white text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
            />
            {inputVal && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Xóa từ khóa tìm nhà hàng"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="shrink-0 px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
          >
            Tìm kiếm
          </button>
        </form>
      </div>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
              <Store className="w-4 h-4" strokeWidth={2} />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              {inputVal.trim() ? 'Nhà hàng phù hợp' : 'Danh sách nhà hàng'}{' '}
              <span className="text-sm font-medium text-slate-400 tabular-nums">
                ({filteredShops.length})
              </span>
            </h2>
          </div>

          <Link
            to="/search"
            className="text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7] transition-colors"
          >
            Khám phá thực đơn →
          </Link>
        </div>

        {loading ? (
          <RestaurantListSkeleton />
        ) : filteredShops.length === 0 ? (
          <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] py-14 px-6 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
              <Store className="w-7 h-7" strokeWidth={1.75} />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {inputVal.trim()
                ? 'Không tìm thấy nhà hàng phù hợp'
                : 'Hiện chưa có nhà hàng nào đang mở cửa'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
              {inputVal.trim()
                ? 'Hãy thử từ khóa khác hoặc xóa bộ lọc tìm kiếm để xem toàn bộ nhà hàng.'
                : 'Các cửa hàng đang tạm nghỉ hoặc chờ cập nhật lịch mở cửa.'}
            </p>
            {inputVal.trim() && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center px-5 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Xem tất cả nhà hàng
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredShops.map((shop) => (
              <ShopCard key={shop.id} shop={shop} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
