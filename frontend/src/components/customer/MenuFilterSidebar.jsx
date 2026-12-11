import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  RotateCcw,
  Search,
  Store,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import CategoryTreeFilter from './CategoryTreeFilter';

export const PRICE_PRESETS = [
  { id: 'under-30', label: 'Dưới 30.000đ', minPrice: '', maxPrice: '30000' },
  { id: '30-50', label: '30.000đ – 50.000đ', minPrice: '30000', maxPrice: '50000' },
  { id: '50-100', label: '50.000đ – 100.000đ', minPrice: '50000', maxPrice: '100000' },
  { id: '100-200', label: '100.000đ – 200.000đ', minPrice: '100000', maxPrice: '200000' },
  { id: 'over-200', label: 'Trên 200.000đ', minPrice: '200000', maxPrice: '' },
];

export const STATUS_OPTIONS = [
  { value: 'AVAILABLE', label: 'Còn hàng' },
  { value: 'UNAVAILABLE', label: 'Hết hàng' },
];

function CollapsibleFilterSection({ icon: Icon, title, open, onToggle, children }) {
  return (
    <div className="border-t border-sky-100 pt-3.5 first:border-t-0 first:pt-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer group"
      >
        <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 group-hover:text-[#0878DF] transition-colors">
          <Icon className="w-4 h-4 text-[#0878DF]" />
          <span>{title}</span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-[#0878DF]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-[#0878DF]" />
        )}
      </button>

      {open && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

function FilterGroups({
  state,
  categories,
  shops,
  isCustomer,
  favoriteCount,
  minInput,
  maxInput,
  priceError,
  onMinInputChange,
  onMaxInputChange,
  onChangeCategoryIds,
  onSelectFavorites,
  onSelectPricePreset,
  onSelectStore,
  onSelectStatus,
  idPrefix = 'desktop',
}) {
  const [openSections, setOpenSections] = useState({
    category: true,
    price: true,
    store: true,
    status: true,
  });
  const [shopSearch, setShopSearch] = useState('');

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const visibleShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    if (!q) return shops;
    return shops.filter((s) => (s.name || '').toLowerCase().includes(q));
  }, [shops, shopSearch]);

  return (
    <div className="space-y-4">
      {/* 1. Danh mục nhiều cấp */}
      <CollapsibleFilterSection
        icon={Tag}
        title="Danh mục"
        open={openSections.category}
        onToggle={() => toggleSection('category')}
      >
        <CategoryTreeFilter
          categories={categories}
          selectedIds={state.categoryIds || []}
          favoritesOnly={Boolean(state.favoritesOnly)}
          isCustomer={isCustomer}
          favoriteCount={favoriteCount}
          onChange={onChangeCategoryIds}
          onSelectFavorites={onSelectFavorites}
        />
      </CollapsibleFilterSection>

      {/* 2. Khoảng giá */}
      <CollapsibleFilterSection
        icon={Wallet}
        title="Khoảng giá"
        open={openSections.price}
        onToggle={() => toggleSection('price')}
      >
        <div className="space-y-1.5 mb-3">
          {PRICE_PRESETS.map((preset) => {
            const active =
              String(state.minPrice || '') === preset.minPrice &&
              String(state.maxPrice || '') === preset.maxPrice;
            return (
              <button
                type="button"
                key={preset.id}
                onClick={() => onSelectPricePreset(preset)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EAF6FF] text-[#0878DF] font-semibold'
                    : 'text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    active ? 'border-[#0878DF]' : 'border-sky-300'
                  }`}
                >
                  {active && <span className="w-2 h-2 rounded-full bg-[#0878DF]" />}
                </span>
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2 rounded-2xl bg-[#F7FBFF] border border-sky-100 p-3">
          <p className="text-[11px] font-medium text-slate-500">Hoặc nhập khoảng giá:</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor={`${idPrefix}-min-price`}
                className="sr-only"
              >
                Giá tối thiểu
              </label>
              <input
                id={`${idPrefix}-min-price`}
                aria-label="Giá tối thiểu"
                type="number"
                min="0"
                step="1000"
                inputMode="numeric"
                placeholder="Từ (đ)"
                value={minInput}
                onChange={(e) => onMinInputChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-sky-200 text-xs text-slate-800 focus:outline-none focus:border-[#0878DF]"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-max-price`}
                className="sr-only"
              >
                Giá tối đa
              </label>
              <input
                id={`${idPrefix}-max-price`}
                aria-label="Giá tối đa"
                type="number"
                min="0"
                step="1000"
                inputMode="numeric"
                placeholder="Đến (đ)"
                value={maxInput}
                onChange={(e) => onMaxInputChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-sky-200 text-xs text-slate-800 focus:outline-none focus:border-[#0878DF]"
              />
            </div>
          </div>
          {priceError && <p className="text-[11px] text-rose-600 font-medium">{priceError}</p>}
        </div>
      </CollapsibleFilterSection>

      {/* 3. Cửa hàng */}
      <CollapsibleFilterSection
        icon={Store}
        title="Cửa hàng"
        open={openSections.store}
        onToggle={() => toggleSection('store')}
      >
        <div className="space-y-2">
          {shops.length > 3 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Tìm cửa hàng..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[#F7FBFF] border border-sky-100 text-xs text-slate-700 focus:outline-none focus:border-[#0878DF]"
              />
            </div>
          )}

          <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => onSelectStore('')}
              className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                String(state.storeId || '') === ''
                  ? 'bg-[#0878DF] text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
              }`}
            >
              <span>Tất cả cửa hàng</span>
            </button>

            {visibleShops.map((shop) => {
              const active = String(state.storeId || '') === String(shop.id);
              return (
                <button
                  type="button"
                  key={shop.id}
                  onClick={() => onSelectStore(String(shop.id))}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0878DF] text-white font-semibold shadow-xs'
                      : 'text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{shop.name}</span>
                </button>
              );
            })}

            {visibleShops.length === 0 && (
              <p className="text-xs text-slate-400 px-3 py-2">Không tìm thấy cửa hàng</p>
            )}
          </div>
        </div>
      </CollapsibleFilterSection>

      {/* 4. Tình trạng */}
      <CollapsibleFilterSection
        icon={CheckCircle2}
        title="Tình trạng"
        open={openSections.status}
        onToggle={() => toggleSection('status')}
      >
        <div className="space-y-1.5">
          {STATUS_OPTIONS.map((opt) => {
            const active = (state.status || 'AVAILABLE') === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => onSelectStatus(opt.value)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EAF6FF] text-[#0878DF] font-semibold'
                    : 'text-slate-600 hover:bg-sky-50/70 hover:text-slate-900'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    active ? 'border-[#0878DF]' : 'border-sky-300'
                  }`}
                >
                  {active && <span className="w-2 h-2 rounded-full bg-[#0878DF]" />}
                </span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </CollapsibleFilterSection>
    </div>
  );
}

export default function MenuFilterSidebar({
  filters,
  categories = [],
  shops = [],
  isCustomer = false,
  favoriteCount = 0,
  onUpdateFilters,
  onResetFilters,
  mobileOpen = false,
  onCloseMobile,
}) {
  const [minInput, setMinInput] = useState(filters.minPrice || '');
  const [maxInput, setMaxInput] = useState(filters.maxPrice || '');
  const [desktopPriceError, setDesktopPriceError] = useState('');

  const [draft, setDraft] = useState(filters);
  const [mobileMinInput, setMobileMinInput] = useState(filters.minPrice || '');
  const [mobileMaxInput, setMobileMaxInput] = useState(filters.maxPrice || '');
  const [mobilePriceError, setMobilePriceError] = useState('');

  useEffect(() => {
    setMinInput(filters.minPrice || '');
    setMaxInput(filters.maxPrice || '');
    setDesktopPriceError('');
  }, [filters.minPrice, filters.maxPrice]);

  useEffect(() => {
    if (mobileOpen) {
      setDraft(filters);
      setMobileMinInput(filters.minPrice || '');
      setMobileMaxInput(filters.maxPrice || '');
      setMobilePriceError('');
    }
  }, [mobileOpen, filters]);

  const validatePricePair = (minStr, maxStr) => {
    const cleanMin = String(minStr ?? '').trim();
    const cleanMax = String(maxStr ?? '').trim();
    if (cleanMin !== '' && Number(cleanMin) < 0) {
      return { valid: false, error: 'Giá tối thiểu không được âm' };
    }
    if (cleanMax !== '' && Number(cleanMax) < 0) {
      return { valid: false, error: 'Giá tối đa không được âm' };
    }
    if (cleanMin !== '' && cleanMax !== '' && Number(cleanMin) > Number(cleanMax)) {
      return { valid: false, error: 'Giá tối thiểu không được lớn hơn giá tối đa' };
    }
    return { valid: true, minPrice: cleanMin, maxPrice: cleanMax };
  };

  const handleDesktopPreset = (preset) => {
    const isSame =
      String(filters.minPrice || '') === preset.minPrice &&
      String(filters.maxPrice || '') === preset.maxPrice;
    setDesktopPriceError('');
    onUpdateFilters(
      isSame
        ? { minPrice: '', maxPrice: '' }
        : { minPrice: preset.minPrice, maxPrice: preset.maxPrice }
    );
  };

  const handleApplyDesktop = () => {
    const check = validatePricePair(minInput, maxInput);
    if (!check.valid) {
      setDesktopPriceError(check.error);
      return;
    }
    setDesktopPriceError('');
    onUpdateFilters({ minPrice: check.minPrice, maxPrice: check.maxPrice });
  };

  const handleMobilePreset = (preset) => {
    const isSame =
      String(draft.minPrice || '') === preset.minPrice &&
      String(draft.maxPrice || '') === preset.maxPrice;
    const nextMin = isSame ? '' : preset.minPrice;
    const nextMax = isSame ? '' : preset.maxPrice;
    setDraft((prev) => ({ ...prev, minPrice: nextMin, maxPrice: nextMax }));
    setMobileMinInput(nextMin);
    setMobileMaxInput(nextMax);
    setMobilePriceError('');
  };

  const handleApplyMobile = () => {
    const check = validatePricePair(mobileMinInput, mobileMaxInput);
    if (!check.valid) {
      setMobilePriceError(check.error);
      return;
    }
    setMobilePriceError('');
    onUpdateFilters({
      ...draft,
      minPrice: check.minPrice,
      maxPrice: check.maxPrice,
    });
    onCloseMobile?.();
  };

  const handleResetMobile = () => {
    onResetFilters?.();
    onCloseMobile?.();
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Bộ lọc món ăn"
        className="hidden lg:block w-72 shrink-0 sticky top-24 rounded-3xl bg-white border border-sky-100 p-5 shadow-[0_8px_24px_rgba(8,120,223,0.08)]"
      >
        <div className="flex items-center gap-2 pb-3.5 mb-3.5 border-b border-sky-100">
          <span className="w-8 h-8 rounded-xl bg-[#EAF6FF] text-[#0878DF] flex items-center justify-center shrink-0">
            <Filter className="w-4 h-4" />
          </span>
          <h2 className="text-base font-bold text-slate-900">Bộ lọc món ăn</h2>
        </div>

        <FilterGroups
          idPrefix="desktop"
          state={filters}
          categories={categories}
          shops={shops}
          isCustomer={isCustomer}
          favoriteCount={favoriteCount}
          minInput={minInput}
          maxInput={maxInput}
          priceError={desktopPriceError}
          onMinInputChange={(val) => {
            setMinInput(val);
            if (desktopPriceError) setDesktopPriceError('');
          }}
          onMaxInputChange={(val) => {
            setMaxInput(val);
            if (desktopPriceError) setDesktopPriceError('');
          }}
          onChangeCategoryIds={(ids) => onUpdateFilters({ categoryIds: ids, favoritesOnly: false })}
          onSelectFavorites={() => onUpdateFilters({ favoritesOnly: true, categoryIds: [] })}
          onSelectPricePreset={handleDesktopPreset}
          onSelectStore={(val) => onUpdateFilters({ storeId: val })}
          onSelectStatus={(val) => onUpdateFilters({ status: val })}
        />

        <div className="pt-4 mt-4 border-t border-sky-100 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleApplyDesktop}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Áp dụng</span>
          </button>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl border border-sky-200 bg-white hover:bg-sky-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Sheet / Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Bộ lọc món ăn"
        >
          <div className="w-full sm:max-w-md max-h-[88vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-sky-100 bg-[#EAF6FF]/70">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#0878DF]" />
                <h2 className="text-base font-bold text-slate-900">Bộ lọc món ăn</h2>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Đóng bộ lọc"
                className="w-8 h-8 rounded-full bg-white border border-sky-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <FilterGroups
                idPrefix="mobile"
                state={draft}
                categories={categories}
                shops={shops}
                isCustomer={isCustomer}
                favoriteCount={favoriteCount}
                minInput={mobileMinInput}
                maxInput={mobileMaxInput}
                priceError={mobilePriceError}
                onMinInputChange={(val) => {
                  setMobileMinInput(val);
                  if (mobilePriceError) setMobilePriceError('');
                }}
                onMaxInputChange={(val) => {
                  setMobileMaxInput(val);
                  if (mobilePriceError) setMobilePriceError('');
                }}
                onChangeCategoryIds={(ids) =>
                  setDraft((prev) => ({ ...prev, categoryIds: ids, favoritesOnly: false }))
                }
                onSelectFavorites={() =>
                  setDraft((prev) => ({ ...prev, favoritesOnly: true, categoryIds: [] }))
                }
                onSelectPricePreset={handleMobilePreset}
                onSelectStore={(val) => setDraft((prev) => ({ ...prev, storeId: val }))}
                onSelectStatus={(val) => setDraft((prev) => ({ ...prev, status: val }))}
              />
            </div>

            <div className="p-4 border-t border-sky-100 bg-white grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleResetMobile}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl border border-sky-200 bg-white hover:bg-sky-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Đặt lại</span>
              </button>
              <button
                type="button"
                onClick={handleApplyMobile}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#0878DF] hover:bg-[#0668C2] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Filter className="w-4 h-4" />
                <span>Áp dụng</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
