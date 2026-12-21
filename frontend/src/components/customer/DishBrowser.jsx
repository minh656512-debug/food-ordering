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
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { matchesQuery } from '../../utils/searchUtils';

const PAGE_SIZE = 8;

export default function DishBrowser({
  keyword = '',
  shopId = '',
  storeId = '',
  categoryId: controlledCategoryId,
  categoryIds: controlledCategoryIds,
  favoritesOnly = false,
  minPrice = '',
  maxPrice = '',
  status = 'AVAILABLE',
  sort = 'default',
  page: controlledPage,
  onPageChange,
  onTotalChange,
  onResetFilters,
  hideCategoryBar = false,
}) {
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
  const [internalCategoryId, setInternalCategoryId] = useState('');
  const [internalPage, setInternalPage] = useState(1);
  const [result, setResult] = useState(null);
  const [favoriteCatalog, setFavoriteCatalog] = useState(null);
  const [error, setError] = useState('');
  const [realtimeTick, setRealtimeTick] = useState(0);
  const lastRealtimeTickRef = useRef(0);

  useRealtimeRefresh(['dishes', 'categories', 'shops', 'restaurants', 'favorites'], () => {
    setRealtimeTick((t) => {
      const next = t + 1;
      lastRealtimeTickRef.current = next;
      return next;
    });
  });

  const categoryId = controlledCategoryId !== undefined ? controlledCategoryId : internalCategoryId;
  const isFavoritesTab = Boolean(favoritesOnly) || categoryId === 'FAVORITES';
  const effectiveCategoryIds = useMemo(() => {
    if (Array.isArray(controlledCategoryIds) && controlledCategoryIds.length > 0) {
      return controlledCategoryIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    }
    if (categoryId && categoryId !== 'FAVORITES') {
      const n = Number(categoryId);
      return Number.isInteger(n) && n > 0 ? [n] : [];
    }
    return [];
  }, [controlledCategoryIds, categoryId]);

  const categoryIdsKey = effectiveCategoryIds.join(',');
  const page = controlledPage !== undefined ? controlledPage : internalPage;
  const effectiveShopId = storeId || shopId || '';

  const prevSyncVersionRef = useRef(syncVersion);
  const accountKey = user?.accountId ?? user?.username ?? null;

  const setPageValue = (nextPage) => {
    if (onPageChange) {
      onPageChange(nextPage);
    } else {
      setInternalPage(nextPage);
    }
  };

  useEffect(() => {
    if (hideCategoryBar) return;
    menuApi.getCategories().then((res) => setCategories(res.data || [])).catch(() => {});
  }, [hideCategoryBar, realtimeTick]);

  useEffect(() => {
    if (!isCustomer && isFavoritesTab && controlledCategoryId === undefined) {
      setInternalCategoryId('');
      setPageValue(1);
    }
  }, [isCustomer, isFavoritesTab, controlledCategoryId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tải danh sách món bình thường
  useEffect(() => {
    if (isFavoritesTab) return undefined;

    let cancelled = false;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    if (!isRealtime) {
      setResult(null);
      setError('');
    }
    menuApi
      .getDishes({
        keyword,
        storeId: effectiveShopId,
        categoryIds: categoryIdsKey || undefined,
        minPrice,
        maxPrice,
        status,
        sort: sort && sort !== 'default' ? sort : undefined,
        page,
        limit: PAGE_SIZE,
      })
      .then((res) => !cancelled && setResult(res.data))
      .catch((err) => {
        if (!cancelled && !isRealtime) {
          setError(err?.message || 'Không tải được danh sách món ăn');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [keyword, effectiveShopId, categoryIdsKey, isFavoritesTab, minPrice, maxPrice, status, sort, page, accountKey, realtimeTick]);

  // Tải danh sách món cho tab Yêu thích
  useEffect(() => {
    if (!isFavoritesTab) return undefined;
    let cancelled = false;
    const isRealtime = realtimeTick > 0 && lastRealtimeTickRef.current === realtimeTick;
    if (!isRealtime) {
      setFavoriteCatalog(null);
      setError('');
    }

    favoriteApi
      .getMyFavorites(user)
      .then(async (res) => {
        if (cancelled) return;
        let dishes = (res?.data?.items || []).map((it) => it.dish).filter(Boolean);
        if (dishes.length === 0 && favoriteDishIds.length > 0) {
          const fallbackRes = await menuApi.getDishes({
            keyword,
            storeId: effectiveShopId,
            minPrice,
            maxPrice,
            status,
            page: 1,
            limit: 50,
          });
          const raw = fallbackRes?.data;
          const allRows = Array.isArray(raw) ? raw : raw?.items || [];
          dishes = allRows.filter((d) => favoriteSet.has(Number(d.id ?? d.MaMonAn)));
        }
        if (!cancelled) {
          setFavoriteCatalog(dishes);
        }
      })
      .catch((err) => {
        if (!cancelled && !isRealtime) {
          setError(err?.message || 'Không tải được danh sách món yêu thích');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isFavoritesTab, accountKey, syncVersion, realtimeTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Khi thả tim / bỏ tim xong ở DB, âm thầm làm mới ranh giới phân trang
  useEffect(() => {
    if (prevSyncVersionRef.current === syncVersion) return undefined;
    prevSyncVersionRef.current = syncVersion;

    if (isFavoritesTab) return undefined;
    if (lastSyncedAction?.type === 'added' && page > 1) {
      setPageValue(1);
      return undefined;
    }

    let cancelled = false;
    menuApi
      .getDishes({
        keyword,
        storeId: effectiveShopId,
        categoryIds: categoryIdsKey || undefined,
        minPrice,
        maxPrice,
        status,
        sort: sort && sort !== 'default' ? sort : undefined,
        page,
        limit: PAGE_SIZE,
      })
      .then((res) => !cancelled && setResult(res.data))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [syncVersion, lastSyncedAction, keyword, effectiveShopId, categoryIdsKey, isFavoritesTab, minPrice, maxPrice, status, sort, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickCategory = (id) => {
    setInternalCategoryId(id);
    setPageValue(1);
  };

  const favoritePagedData = useMemo(() => {
    if (!isFavoritesTab || !favoriteCatalog) return null;
    const minP = minPrice !== '' && minPrice !== undefined ? Number(minPrice) : null;
    const maxP = maxPrice !== '' && maxPrice !== undefined ? Number(maxPrice) : null;
    const statusTarget = String(status || 'AVAILABLE').toUpperCase();

    const filtered = favoriteCatalog.filter((d) => {
      const dishId = Number(d.id ?? d.MaMonAn);
      if (!favoriteSet.has(dishId)) return false;
      const dishShopId = Number(d.shop?.id ?? d.shopId);
      if (effectiveShopId && dishShopId !== Number(effectiveShopId)) return false;
      const dishStatus = String(d.status || 'AVAILABLE').toUpperCase();
      if (statusTarget !== 'ALL' && dishStatus !== statusTarget) return false;
      const dishPrice = Number(d.price ?? d.GiaBan ?? 0);
      if (minP !== null && dishPrice < minP) return false;
      if (maxP !== null && dishPrice > maxP) return false;
      if (
        keyword.trim() &&
        !matchesQuery(d.name || d.TenMonAn || '', keyword) &&
        !matchesQuery(d.description || '', keyword)
      ) {
        return false;
      }
      return true;
    });

    let ordered = sortDishes(filtered);
    if (sort === 'price_asc') {
      ordered = [...filtered].sort((a, b) => Number(a.price ?? 0) - Number(b.price ?? 0));
    } else if (sort === 'price_desc') {
      ordered = [...filtered].sort((a, b) => Number(b.price ?? 0) - Number(a.price ?? 0));
    }

    const total = ordered.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const items = ordered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    return {
      items,
      pagination: { page: safePage, limit: PAGE_SIZE, total, totalPages },
    };
  }, [isFavoritesTab, favoriteCatalog, favoriteSet, effectiveShopId, minPrice, maxPrice, status, keyword, sort, sortDishes, page]);

  const activeData = isFavoritesTab ? favoritePagedData : result;

  useEffect(() => {
    if (!onTotalChange) return;
    if (!activeData) {
      onTotalChange(null);
      return;
    }
    onTotalChange(activeData.pagination?.total ?? activeData.items?.length ?? 0);
  }, [activeData, onTotalChange]);

  const displayedItems = useMemo(() => {
    if (!activeData?.items) return [];
    if (isFavoritesTab || (sort && sort !== 'default')) return activeData.items;
    return sortDishes(activeData.items);
  }, [activeData, isFavoritesTab, sort, sortDishes]);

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
      {!hideCategoryBar && (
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
      )}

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
        <div className="p-10 rounded-3xl bg-white border border-sky-100 text-center text-sm text-slate-500 space-y-3 shadow-[0_8px_24px_rgba(8,120,223,0.06)]">
          <p className="text-base font-semibold text-slate-800">Không tìm thấy món ăn phù hợp</p>
          <p className="text-xs sm:text-sm text-slate-500">
            {isFavoritesTab && !keyword.trim()
              ? 'Bạn chưa có món yêu thích nào khớp điều kiện lọc hiện tại.'
              : 'Thử thay đổi danh mục, khoảng giá, cửa hàng hoặc xóa bớt điều kiện lọc.'}
          </p>
          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center px-4 py-2 rounded-full bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      )}
      {activeData && displayedItems.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {displayedItems.map((dish) => (
              <DishCard key={dish.id} dish={dish} onAddToCart={addToCart} onOrderNow={orderNow} />
            ))}
          </div>
          <Pagination
            page={activeData.pagination.page}
            totalPages={activeData.pagination.totalPages}
            onPageChange={setPageValue}
          />
        </>
      )}
    </div>
  );
}
