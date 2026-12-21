import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpDown, RotateCcw, SlidersHorizontal, Store, Tag, Trash2, Wallet, CheckCircle2, X } from 'lucide-react';
import { menuApi } from '../../api/menuApi';
import { flattenCategoryNodes } from '../../components/customer/CategoryTreeFilter';
import DishBrowser from '../../components/customer/DishBrowser';
import MenuFilterSidebar from '../../components/customer/MenuFilterSidebar';
import SmartSearchBar from '../../components/common/SmartSearchBar';
import { useFavorites } from '../../hooks/useFavorites';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { formatMoney } from '../../utils/formatMoney';

function formatPriceBadge(minPrice, maxPrice) {
  if (minPrice && maxPrice) return `${formatMoney(minPrice)} – ${formatMoney(maxPrice)}`;
  if (minPrice) return `Từ ${formatMoney(minPrice)}`;
  if (maxPrice) return `Dưới ${formatMoney(maxPrice)}`;
  return '';
}

function parseCategoryIdsParam(params) {
  const multi = params.get('categoryIds');
  const single = params.get('categoryId');
  const raw = multi || single || '';
  if (!raw || raw === 'FAVORITES') return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const { isCustomer, favoriteCount } = useFavorites();

  const keyword = params.get('keyword') || '';
  const favoritesOnly = params.get('favorites') === '1' || params.get('categoryId') === 'FAVORITES';
  const categoryIds = useMemo(() => parseCategoryIdsParam(params), [params]);
  const storeId = params.get('storeId') || params.get('shopId') || '';
  const minPrice = params.get('minPrice') || '';
  const maxPrice = params.get('maxPrice') || '';
  const status = (params.get('status') || 'AVAILABLE').toUpperCase();
  const sort = params.get('sort') || 'default';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [inputVal, setInputVal] = useState(keyword);
  const [categories, setCategories] = useState([]);
  const [shops, setShops] = useState([]);
  const [totalCount, setTotalCount] = useState(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  useEffect(() => {
    setInputVal(keyword);
  }, [keyword]);

  const loadMeta = useCallback(async () => {
    try {
      const [catRes, shopRes] = await Promise.all([
        menuApi.getCategories().catch(() => null),
        menuApi.getShops({ page: 1, limit: 50 }).catch(() => null),
      ]);
      if (catRes) {
        setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      }
      if (shopRes) {
        const items = Array.isArray(shopRes?.data?.items)
          ? shopRes.data.items
          : Array.isArray(shopRes?.data)
            ? shopRes.data
            : [];
        setShops(items);
      }
    } catch {
      // Giữ nguyên dữ liệu hiện có
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useRealtimeRefresh(['categories', 'shops', 'restaurants'], loadMeta);

  const categoryMap = useMemo(() => flattenCategoryNodes(categories), [categories]);

  const currentFilters = useMemo(
    () => ({
      keyword,
      categoryIds,
      favoritesOnly,
      storeId,
      minPrice,
      maxPrice,
      status,
      sort,
    }),
    [keyword, categoryIds, favoritesOnly, storeId, minPrice, maxPrice, status, sort]
  );

  const commitParams = useCallback(
    (patch, resetPage = true) => {
      const next = new URLSearchParams(params);
      next.delete('shopId');
      next.delete('categoryId');

      const merged = {
        keyword,
        categoryIds,
        favoritesOnly,
        storeId,
        minPrice,
        maxPrice,
        status,
        sort,
        ...patch,
      };

      const setOrDelete = (key, value) => {
        if (value !== '' && value !== null && value !== undefined) {
          next.set(key, String(value));
        } else {
          next.delete(key);
        }
      };

      setOrDelete('keyword', merged.keyword?.trim());

      if (merged.favoritesOnly) {
        next.set('favorites', '1');
        next.delete('categoryIds');
      } else {
        next.delete('favorites');
        if (Array.isArray(merged.categoryIds) && merged.categoryIds.length > 0) {
          next.set('categoryIds', merged.categoryIds.join(','));
        } else {
          next.delete('categoryIds');
        }
      }

      setOrDelete('storeId', merged.storeId);
      setOrDelete('minPrice', merged.minPrice);
      setOrDelete('maxPrice', merged.maxPrice);

      if (merged.status && merged.status !== 'AVAILABLE') {
        next.set('status', merged.status);
      } else {
        next.delete('status');
      }

      if (merged.sort && merged.sort !== 'default') {
        next.set('sort', merged.sort);
      } else {
        next.delete('sort');
      }

      if (resetPage) {
        next.delete('page');
      } else if (patch.page && Number(patch.page) > 1) {
        next.set('page', String(patch.page));
      } else if (patch.page === 1) {
        next.delete('page');
      }

      setParams(next);
    },
    [params, keyword, categoryIds, favoritesOnly, storeId, minPrice, maxPrice, status, sort, setParams]
  );

  const handleSmartSearch = (term) => {
    commitParams({ keyword: term.trim() }, true);
  };

  const handlePageChange = (nextPage) => {
    commitParams({ page: nextPage }, false);
  };

  const handleResetFilters = useCallback(() => {
    setInputVal('');
    setParams(new URLSearchParams());
  }, [setParams]);

  const activeShopName = useMemo(() => {
    if (!storeId) return '';
    const found = shops.find((s) => String(s.id) === String(storeId));
    return found?.name || `Cửa hàng #${storeId}`;
  }, [storeId, shops]);

  // Chỉ hiển thị nhãn cho những danh mục đại diện (tránh lặp các con nếu cha đã được chọn toàn bộ, nhưng nếu chỉ chọn con thì hiện tên con)
  const displayCategoryBadgeIds = useMemo(() => {
    const selectedSet = new Set(categoryIds);
    return categoryIds.filter((id) => {
      const node = categoryMap.get(id);
      if (!node?.parentId) return true;
      return !selectedSet.has(Number(node.parentId));
    });
  }, [categoryIds, categoryMap]);

  const removeCategoryBranch = useCallback(
    (rootId) => {
      const targetNode = categoryMap.get(Number(rootId));
      const toRemove = new Set([Number(rootId)]);
      const collect = (node) => {
        (node?.children || []).forEach((c) => {
          toRemove.add(Number(c.id));
          collect(c);
        });
      };
      if (targetNode) collect(targetNode);
      commitParams({ categoryIds: categoryIds.filter((id) => !toRemove.has(id)) }, true);
    },
    [categoryMap, categoryIds, commitParams]
  );

  const activeFilterTags = useMemo(() => {
    const tags = [];
    if (keyword.trim()) {
      tags.push({
        key: 'keyword',
        icon: Tag,
        label: `Từ khóa: "${keyword.trim()}"`,
        onRemove: () => {
          setInputVal('');
          commitParams({ keyword: '' }, true);
        },
      });
    }
    if (favoritesOnly) {
      tags.push({
        key: 'favorites',
        icon: Tag,
        label: 'Yêu thích',
        onRemove: () => commitParams({ favoritesOnly: false }, true),
      });
    }
    displayCategoryBadgeIds.forEach((id) => {
      const node = categoryMap.get(id);
      const label = node?.name || `Danh mục #${id}`;
      tags.push({
        key: `cat-${id}`,
        icon: Tag,
        label,
        onRemove: () => removeCategoryBranch(id),
      });
    });
    if (minPrice || maxPrice) {
      tags.push({
        key: 'price',
        icon: Wallet,
        label: formatPriceBadge(minPrice, maxPrice),
        onRemove: () => commitParams({ minPrice: '', maxPrice: '' }, true),
      });
    }
    if (storeId) {
      tags.push({
        key: 'storeId',
        icon: Store,
        label: activeShopName,
        onRemove: () => commitParams({ storeId: '' }, true),
      });
    }
    if (status && status !== 'AVAILABLE') {
      tags.push({
        key: 'status',
        icon: CheckCircle2,
        label: status === 'UNAVAILABLE' ? 'Hết hàng' : 'Tất cả trạng thái',
        onRemove: () => commitParams({ status: 'AVAILABLE' }, true),
      });
    }
    return tags;
  }, [
    keyword,
    favoritesOnly,
    displayCategoryBadgeIds,
    categoryMap,
    minPrice,
    maxPrice,
    storeId,
    activeShopName,
    status,
    commitParams,
    removeCategoryBranch,
  ]);

  const hasActiveFilters = activeFilterTags.length > 0 || (sort && sort !== 'default');

  return (
    <div className="space-y-6">
      {/* Banner tiêu đề Thực đơn */}
      <section className="rounded-3xl bg-gradient-to-r from-[#EAF6FF] via-white to-[#F2F9FF] border border-sky-100 px-6 py-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B3B6D] tracking-tight">
            Thực đơn
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Khám phá những món ăn ngon từ các cửa hàng tuyệt vời!
          </p>
        </div>

        {storeId && (
          <Link
            to={`/restaurants/${storeId}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0878DF] text-white text-xs font-semibold hover:bg-[#0668C2] transition-colors self-start sm:self-auto shrink-0"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Xem trang nhà hàng</span>
          </Link>
        )}
      </section>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Khu vực bên trái: Bộ lọc nhiều cấp (Desktop cố định) + Drawer cho Mobile */}
        <MenuFilterSidebar
          filters={currentFilters}
          categories={categories}
          shops={shops}
          isCustomer={isCustomer}
          favoriteCount={favoriteCount}
          onUpdateFilters={(patch) => commitParams(patch, true)}
          onResetFilters={handleResetFilters}
          mobileOpen={mobileFilterOpen}
          onCloseMobile={() => setMobileFilterOpen(false)}
        />

        {/* Khu vực bên phải: Thanh tìm kiếm, nhãn bộ lọc, tổng số món, sắp xếp và lưới món ăn */}
        <div className="flex-1 min-w-0 w-full space-y-4">
          <section className="relative z-30 rounded-3xl bg-white border border-sky-100 p-4 sm:p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-3.5">
            {/* Hàng 1: Tìm kiếm + Xóa bộ lọc + Nút lọc mobile */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <div className="flex-1 min-w-[200px]">
                <SmartSearchBar
                  value={inputVal}
                  onChange={setInputVal}
                  onSearch={handleSmartSearch}
                  showSubmitButton
                  submitLabel="Tìm kiếm"
                  size="md"
                />
              </div>

              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!hasActiveFilters}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-sky-200 bg-white hover:bg-sky-50 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#0878DF]" />
                <span>Xóa bộ lọc</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-sm shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Lọc món ăn</span>
                {activeFilterTags.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-white text-[10px] font-bold tabular-nums">
                    {activeFilterTags.length}
                  </span>
                )}
              </button>
            </div>

            {/* Hàng 2: Các nhãn điều kiện lọc đang áp dụng */}
            {activeFilterTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {activeFilterTags.map((tag) => {
                  const TagIcon = tag.icon;
                  return (
                    <span
                      key={tag.key}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF6FF] border border-sky-200 text-[#0878DF] text-xs font-semibold"
                    >
                      <TagIcon className="w-3 h-3 shrink-0" />
                      <span>{tag.label}</span>
                      <button
                        type="button"
                        onClick={tag.onRemove}
                        aria-label={`Bỏ ${tag.label}`}
                        className="w-4 h-4 rounded-full hover:bg-sky-200/70 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Hàng 3: Tổng số món tìm thấy & Sắp xếp */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-sky-100">
              <div className="text-sm text-slate-600">
                {totalCount !== null ? (
                  <>
                    Tìm thấy{' '}
                    <span className="font-bold text-[#0878DF] tabular-nums">{totalCount}</span> món ăn
                  </>
                ) : (
                  'Đang tải món ăn...'
                )}
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="menu-sort-select"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#0878DF]" />
                  <span>Sắp xếp:</span>
                </label>
                <select
                  id="menu-sort-select"
                  value={sort}
                  onChange={(e) => commitParams({ sort: e.target.value }, true)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0878DF] cursor-pointer"
                >
                  <option value="default">Mặc định</option>
                  <option value="price_asc">Giá: Thấp đến cao</option>
                  <option value="price_desc">Giá: Cao đến thấp</option>
                  <option value="newest">Mới nhất</option>
                </select>
              </div>
            </div>
          </section>

          <DishBrowser
            keyword={keyword}
            categoryIds={categoryIds}
            favoritesOnly={favoritesOnly}
            storeId={storeId}
            minPrice={minPrice}
            maxPrice={maxPrice}
            status={status}
            sort={sort}
            page={page}
            onPageChange={handlePageChange}
            onTotalChange={setTotalCount}
            onResetFilters={handleResetFilters}
            hideCategoryBar
          />
        </div>
      </div>
    </div>
  );
}
