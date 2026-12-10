import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { favoriteApi } from '../../api/favoriteApi';
import { menuApi } from '../../api/menuApi';
import DishCard from '../common/DishCard';
import Loading from '../common/Loading';
import Pagination from '../common/Pagination';
import { useAddToCart, useOrderNow } from '../../hooks/useAddToCart';
import { useAuth } from '../../hooks/useAuth';
import { useFavorites } from '../../hooks/useFavorites';
import { matchesQuery } from '../../utils/searchUtils';

const PAGE_SIZE = 8;

export default function DishBrowser({ keyword = '', shopId = '' }) {
  const { user } = useAuth();
  const {
    favoriteDishIds,
    favoriteSet,
    favoriteCount,
    isCustomer,
    syncVersion,
    lastSyncedAction,
    sortDishes,
  } = useFavorites();
  const addToCart = useAddToCart();
  const orderNow = useOrderNow();

  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [favoriteCatalog, setFavoriteCatalog] = useState(null);
  const [error, setError] = useState('');

  const prevSyncVersionRef = useRef(syncVersion);
  const accountKey = user?.accountId ?? user?.username ?? null;

  useEffect(() => {
    menuApi.getCategories().then((res) => setCategories(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isCustomer && categoryId === 'FAVORITES') {
      setCategoryId('');
      setPage(1);
    }
  }, [isCustomer, categoryId]);

  // Tải danh sách món bình thường (API đã sắp xếp ưu tiên món yêu thích lên đầu theo tài khoản)
  useEffect(() => {
    if (categoryId === 'FAVORITES') return undefined;

    let cancelled = false;
    setResult(null);
    setError('');
    menuApi
      .getDishes({ keyword, shopId, categoryId, page, limit: PAGE_SIZE })
      .then((res) => !cancelled && setResult(res.data))
      .catch((err) => !cancelled && setError(err?.message || 'Không tải được danh sách món ăn'));
    return () => {
      cancelled = true;
    };
  }, [keyword, shopId, categoryId, page, accountKey]);

  // Tải danh sách món cho tab Yêu thích
  useEffect(() => {
    if (categoryId !== 'FAVORITES') return undefined;
    let cancelled = false;
    setFavoriteCatalog(null);
    setError('');

    favoriteApi
      .getMyFavorites(user)
      .then(async (res) => {
        if (cancelled) return;
        let dishes = (res?.data?.items || []).map((it) => it.dish).filter(Boolean);
        if (dishes.length === 0 && favoriteDishIds.length > 0) {
          const fallbackRes = await menuApi.getDishes({ keyword, shopId, page: 1, limit: 50 });
          const raw = fallbackRes?.data;
          const allRows = Array.isArray(raw) ? raw : raw?.items || [];
          dishes = allRows.filter((d) => favoriteSet.has(Number(d.id ?? d.MaMonAn)));
        }
        if (!cancelled) {
          setFavoriteCatalog(dishes);
        }
      })
      .catch((err) => !cancelled && setError(err?.message || 'Không tải được danh sách món yêu thích'));

    return () => {
      cancelled = true;
    };
  }, [categoryId, accountKey, syncVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Khi người dùng thả tim / bỏ tim xong ở DB, âm thầm làm mới ranh giới phân trang (hoặc về trang 1)
  useEffect(() => {
    if (prevSyncVersionRef.current === syncVersion) return undefined;
    prevSyncVersionRef.current = syncVersion;

    if (categoryId === 'FAVORITES') return undefined;
    if (lastSyncedAction?.type === 'added' && page > 1) {
      setPage(1);
      return undefined;
    }

    let cancelled = false;
    menuApi
      .getDishes({ keyword, shopId, categoryId, page, limit: PAGE_SIZE })
      .then((res) => !cancelled && setResult(res.data))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [syncVersion, lastSyncedAction, keyword, shopId, categoryId, page]);

  const pickCategory = (id) => {
    setCategoryId(id);
    setPage(1);
  };

  const favoritePagedData = useMemo(() => {
    if (categoryId !== 'FAVORITES' || !favoriteCatalog) return null;
    const filtered = favoriteCatalog.filter((d) => {
      const dishId = Number(d.id ?? d.MaMonAn);
      if (!favoriteSet.has(dishId)) return false;
      const dishShopId = Number(d.shop?.id ?? d.shopId);
      if (shopId && dishShopId !== Number(shopId)) return false;
      if (
        keyword.trim() &&
        !matchesQuery(d.name || d.TenMonAn || '', keyword) &&
        !matchesQuery(d.description || '', keyword)
      ) {
        return false;
      }
      return true;
    });
    const sorted = sortDishes(filtered);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const items = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    return {
      items,
      pagination: { page: safePage, limit: PAGE_SIZE, total, totalPages },
    };
  }, [categoryId, favoriteCatalog, favoriteSet, shopId, keyword, sortDishes, page]);

  const activeData = categoryId === 'FAVORITES' ? favoritePagedData : result;

  const displayedItems = useMemo(() => {
    if (!activeData?.items) return [];
    if (categoryId === 'FAVORITES') return activeData.items;
    return sortDishes(activeData.items);
  }, [activeData, categoryId, sortDishes]);

  const chip = (active, isFav = false) =>
    `inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
      active
        ? isFav
          ? 'bg-[#F97316] border-[#F97316] text-white shadow-sm'
          : 'bg-[#0B74E5] border-[#0B74E5] text-white shadow-sm'
        : isFav
          ? 'bg-orange-50/70 border-orange-200 text-[#EA580C] hover:bg-orange-100/70'
          : 'bg-white border-sky-100 text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-[#0B74E5]'
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(categoryId === '')} onClick={() => pickCategory('')}>
          Tất cả
        </button>

        {isCustomer && (
          <button
            type="button"
            className={chip(categoryId === 'FAVORITES', true)}
            onClick={() => pickCategory('FAVORITES')}
          >
            <Heart
              className="w-3.5 h-3.5"
              fill={categoryId === 'FAVORITES' || favoriteCount > 0 ? 'currentColor' : 'none'}
            />
            <span>Yêu thích</span>
            {favoriteCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                  categoryId === 'FAVORITES' ? 'bg-white/25 text-white' : 'bg-white text-[#EA580C]'
                }`}
              >
                {favoriteCount}
              </span>
            )}
          </button>
        )}

        {categories.map((c) => (
          <button
            type="button"
            key={c.id}
            className={chip(categoryId === c.id)}
            onClick={() => pickCategory(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}
      {!error && !activeData && (
        <div className="py-12 rounded-2xl bg-white border border-sky-100">
          <Loading />
        </div>
      )}
      {activeData && displayedItems.length === 0 && (
        <div className="p-10 rounded-2xl bg-white border border-sky-100 text-center text-sm text-slate-500 space-y-2">
          <p>
            {categoryId === 'FAVORITES' && !keyword.trim()
              ? 'Bạn chưa yêu thích món ăn nào. Hãy thả tim món ngon để đưa lên đầu danh sách!'
              : 'Không tìm thấy món ăn phù hợp.'}
          </p>
          {categoryId === 'FAVORITES' && (
            <button
              type="button"
              onClick={() => pickCategory('')}
              className="text-xs font-semibold text-[#0B74E5] hover:underline cursor-pointer"
            >
              Xem tất cả món ăn
            </button>
          )}
        </div>
      )}
      {activeData && displayedItems.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {displayedItems.map((dish) => (
              <DishCard key={dish.id} dish={dish} onAddToCart={addToCart} onOrderNow={orderNow} />
            ))}
          </div>
          <Pagination
            page={activeData.pagination.page}
            totalPages={activeData.pagination.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
