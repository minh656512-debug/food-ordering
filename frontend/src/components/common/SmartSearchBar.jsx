import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Search, X, Clock, UtensilsCrossed, SearchX, CornerDownLeft, Loader2 } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { useDishIndex } from '../../hooks/useDishIndex';
import {
  rankDishSuggestions,
  splitHighlight,
  getSearchHistory,
  addSearchHistory,
  removeSearchHistory,
  clearSearchHistory,
  SEARCH_HISTORY_KEY,
} from '../../utils/searchUtils';

const MAX_SUGGESTIONS = 8;

function SuggestionThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-sky-50 border border-sky-100 flex items-center justify-center">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="w-5 h-5 text-[#0284C7]" strokeWidth={1.75} />
      )}
    </span>
  );
}

function HighlightedName({ text, query }) {
  return (
    <>
      {splitHighlight(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="bg-sky-50 text-[#0B74E5] font-semibold rounded-xs px-0.5">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </>
  );
}

export default function SmartSearchBar({
  value,
  onChange,
  onSearch,
  dishes: pageDishes,
  placeholder = 'Tìm kiếm món ăn, nhà hàng...',
  showSubmitButton = true,
  submitLabel = 'Tìm kiếm',
  size = 'lg',
  className = '',
}) {
  const reduceMotion = useReducedMotion();
  const listboxId = useId();
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [history, setHistory] = useState(() => getSearchHistory());

  const { dishes, loading } = useDishIndex(pageDishes);

  const query = value || '';
  const hasQuery = query.trim().length >= 1;

  const suggestions = useMemo(
    () => (hasQuery ? rankDishSuggestions(dishes, query, MAX_SUGGESTIONS) : []),
    [dishes, query, hasQuery]
  );

  const mode = hasQuery ? 'suggest' : 'history';
  const navItems = mode === 'suggest' ? suggestions : history;
  const showDropdown = open && (hasQuery || history.length > 0);

  useEffect(() => {
    const sync = (e) => {
      if (!e || e.type === 'search-history-change' || e.key === SEARCH_HISTORY_KEY) {
        setHistory(getSearchHistory());
      }
    };
    window.addEventListener('storage', sync);
    window.addEventListener('search-history-change', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('search-history-change', sync);
    };
  }, []);

  const commitHistory = useCallback((next) => {
    setHistory(next);
    window.dispatchEvent(new Event('search-history-change'));
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, mode]);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const closeDropdown = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const runSearch = (term, dish) => {
    const clean = String(term || '').trim();
    if (clean) commitHistory(addSearchHistory(clean));
    onChange?.(clean);
    onSearch?.(clean, dish);
    closeDropdown();
    inputRef.current?.blur();
  };

  const selectSuggestion = (dish) => runSearch(dish?.name || dish?.TenMonAn || '', dish);
  const selectHistory = (term) => runSearch(term);

  const handleRemoveHistory = (term, e) => {
    e.preventDefault();
    e.stopPropagation();
    commitHistory(removeSearchHistory(term));
    inputRef.current?.focus();
  };

  const handleClearHistory = (e) => {
    e.preventDefault();
    e.stopPropagation();
    commitHistory(clearSearchHistory());
    inputRef.current?.focus();
  };

  const handleClearInput = () => {
    onChange?.('');
    setOpen(true);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        closeDropdown();
      } else if (query) {
        onChange?.('');
      }
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!showDropdown) {
        setOpen(true);
        return;
      }
      if (!navItems.length) return;
      e.preventDefault();
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((prev) => {
        if (prev === -1) return dir === 1 ? 0 : navItems.length - 1;
        return (prev + dir + navItems.length) % navItems.length;
      });
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (showDropdown && activeIndex >= 0 && navItems[activeIndex]) {
        if (mode === 'suggest') selectSuggestion(navItems[activeIndex]);
        else selectHistory(navItems[activeIndex]);
        return;
      }
      runSearch(query);
    }
  };

  const isLarge = size === 'lg';
  const optionId = (i) => `${listboxId}-opt-${i}`;

  const dropdownMotion = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: -6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
      };

  return (
    <div
      ref={containerRef}
      onBlur={() => {
        setTimeout(() => {
          if (containerRef.current && !containerRef.current.contains(document.activeElement)) {
            closeDropdown();
          }
        }, 150);
      }}
      className={`relative w-full ${open ? 'z-50' : 'z-10'} ${className}`}
    >
      <div className="relative flex items-center rounded-full bg-white border border-sky-200 shadow-[0_8px_24px_rgba(14,165,233,0.12)] focus-within:border-[#0B74E5] focus-within:ring-2 focus-within:ring-sky-200/80 transition-[border-color,box-shadow] duration-200 p-1">
        <Search
          className="w-5 h-5 text-slate-400 ml-3.5 shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showDropdown && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            onChange?.(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className={`w-full min-w-0 bg-transparent pl-3 pr-2 ${
            isLarge ? 'py-2.5' : 'py-2'
          } text-slate-900 placeholder-slate-400 text-sm focus:outline-none`}
        />

        {query && (
          <button
            type="button"
            onClick={handleClearInput}
            aria-label="Xóa nội dung tìm kiếm"
            title="Xóa"
            className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-sky-50 transition-colors cursor-pointer ${
              showSubmitButton ? 'mr-1' : 'mr-2'
            }`}
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        )}

        {showSubmitButton && (
          <button
            type="button"
            onClick={() => runSearch(query)}
            className={`shrink-0 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold cursor-pointer transition-colors shadow-sm ${
              isLarge ? 'px-5 py-2.5 text-sm' : 'px-4 py-2 text-xs'
            }`}
          >
            {submitLabel}
          </button>
        )}
      </div>

      <AnimatePresence>
        {showDropdown && (
          <motion.div
            key="search-dropdown"
            {...dropdownMotion}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-sky-100 bg-white shadow-[0_18px_40px_rgba(14,165,233,0.16)] text-slate-800 overflow-hidden"
          >
            {mode === 'history' ? (
              <>
                <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-sky-50">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-[#0284C7]" />
                    Tìm kiếm gần đây
                  </span>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    Xóa tất cả
                  </button>
                </div>
                <ul
                  id={listboxId}
                  ref={listRef}
                  role="listbox"
                  aria-label="Lịch sử tìm kiếm"
                  className="max-h-72 overflow-y-auto overscroll-contain py-1"
                >
                  {history.map((term, i) => {
                    const active = i === activeIndex;
                    return (
                      <li
                        key={term}
                        id={optionId(i)}
                        data-index={i}
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(i)}
                        onClick={() => selectHistory(term)}
                        className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                          active ? 'bg-sky-50 text-[#0B74E5]' : 'hover:bg-sky-50/60'
                        }`}
                      >
                        <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="flex-1 min-w-0 truncate text-sm">{term}</span>
                        <button
                          type="button"
                          onClick={(e) => handleRemoveHistory(term, e)}
                          aria-label={`Xóa "${term}" khỏi lịch sử`}
                          className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={2} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <>
                {suggestions.length > 0 ? (
                  <ul
                    id={listboxId}
                    ref={listRef}
                    role="listbox"
                    aria-label="Gợi ý món ăn"
                    className="max-h-80 overflow-y-auto overscroll-contain py-1"
                  >
                    {suggestions.map((dish, i) => {
                      const name = dish.name || dish.TenMonAn || '';
                      const price = Number(dish.price ?? dish.GiaBan ?? 0);
                      const image = dish.image || dish.HinhAnh || '';
                      const sub = dish.category?.name || dish.shop?.name || '';
                      const active = i === activeIndex;
                      return (
                        <li
                          key={dish.id ?? dish.MaMonAn ?? name}
                          id={optionId(i)}
                          data-index={i}
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={() => selectSuggestion(dish)}
                          className={`flex items-center gap-3 px-3.5 py-2 cursor-pointer transition-colors ${
                            active ? 'bg-sky-50' : 'hover:bg-sky-50/60'
                          }`}
                        >
                          <SuggestionThumb src={image} alt={name} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium text-slate-900 truncate">
                              <HighlightedName text={name} query={query} />
                            </span>
                            {sub && (
                              <span className="block text-xs text-slate-500 truncate">{sub}</span>
                            )}
                          </span>
                          <span className="shrink-0 text-sm font-semibold text-[#0B74E5] tabular-nums">
                            {formatMoney(price)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div
                    id={listboxId}
                    role="listbox"
                    aria-label="Gợi ý món ăn"
                    className="flex items-center gap-3 px-4 py-4 text-sm text-slate-500"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#0B74E5]" />
                        Đang tải gợi ý món ăn...
                      </>
                    ) : (
                      <>
                        <SearchX className="w-4 h-4 text-slate-400 shrink-0" />
                        Không tìm thấy món ăn phù hợp
                      </>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-sky-50 bg-[#F8FBFF] text-xs text-slate-500">
                  <span className="truncate">
                    {suggestions.length > 0 ? `${suggestions.length} gợi ý phù hợp` : 'Thử từ khóa khác'}
                  </span>
                  <span className="hidden sm:flex items-center gap-1 shrink-0">
                    <CornerDownLeft className="w-3 h-3" /> Enter để tìm “{query.trim()}”
                  </span>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
