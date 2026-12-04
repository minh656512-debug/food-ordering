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
  SEARCH_HISTORY_KEY
} from '../../utils/searchUtils';

const MAX_SUGGESTIONS = 8;

function SuggestionThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-amber-950/60 border border-amber-300/30 flex items-center justify-center">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="w-5 h-5 text-amber-300/80" />
      )}
    </span>
  );
}

function HighlightedName({ text, query }) {
  return (
    <>
      {splitHighlight(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="bg-transparent text-amber-300 font-extrabold">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </>
  );
}

/**
 * Thanh tìm kiếm thông minh: gợi ý món theo từng ký tự (không phân biệt hoa thường / dấu)
 * + lịch sử tìm kiếm gần đây lưu trong localStorage (key: foodorder_search_history).
 *
 * Props:
 *  - value / onChange(value): giá trị ô tìm kiếm do trang cha quản lý
 *  - onSearch(term, dish?): gọi khi bấm Enter, chọn gợi ý hoặc chọn mục lịch sử
 *  - dishes: danh sách món có sẵn của trang (dùng tạm trong lúc tải toàn bộ món)
 *  - showSubmitButton: hiển thị nút "Tìm" ở cuối ô
 *  - size: 'lg' | 'md'
 */
export default function SmartSearchBar({
  value,
  onChange,
  onSearch,
  dishes: pageDishes,
  placeholder = 'Tìm kiếm món ăn yêu thích...',
  showSubmitButton = false,
  size = 'lg',
  className = ''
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

  // Danh sách mục điều hướng bằng bàn phím của dropdown hiện tại
  const mode = hasQuery ? 'suggest' : 'history';
  const navItems = mode === 'suggest' ? suggestions : history;
  const showDropdown = open && (hasQuery || history.length > 0);

  // Đồng bộ lịch sử giữa nhiều thanh tìm kiếm / nhiều tab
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

  // Click ra ngoài -> đóng dropdown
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

  // Reset mục đang chọn khi nội dung danh sách thay đổi
  useEffect(() => {
    setActiveIndex(-1);
  }, [query, mode]);

  // Cuộn mục đang chọn (bàn phím) vào vùng nhìn thấy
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
        initial: { opacity: 0, y: -8, scale: 0.98, rotateX: -8 },
        animate: { opacity: 1, y: 0, scale: 1, rotateX: 0 },
        exit: { opacity: 0, y: -6, scale: 0.98, rotateX: -6 }
      };

  const itemMotion = (i) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, x: -8 },
          animate: { opacity: 1, x: 0, transition: { delay: Math.min(i, 7) * 0.025, duration: 0.18 } }
        };

  return (
    <div
      ref={containerRef}
      onBlur={() => {
        // Tab ra khỏi thanh tìm kiếm -> đóng dropdown (trễ nhẹ để click gợi ý trên mobile vẫn ăn)
        setTimeout(() => {
          if (containerRef.current && !containerRef.current.contains(document.activeElement)) {
            closeDropdown();
          }
        }, 150);
      }}
      className={`relative w-full ${open ? 'z-50' : 'z-10'} ${className}`}
      style={{ perspective: 900 }}
    >
      {/* Ô nhập kính mờ viền vàng kim phát sáng */}
      <div
        className={`relative flex items-center rounded-full backdrop-blur-md bg-white/15 border-2 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.55)] focus-within:bg-white/25 focus-within:border-amber-200 focus-within:shadow-[0_0_32px_rgba(251,191,36,0.88)] transition-all duration-300`}
      >
        <Search
          className="w-5 h-5 text-amber-300 ml-4 shrink-0 drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]"
          strokeWidth={2}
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
          className={`w-full min-w-0 bg-transparent pl-3.5 pr-2 ${
            isLarge ? 'py-3' : 'py-2.5'
          } text-white placeholder-amber-50/80 text-sm focus:outline-none`}
        />

        <AnimatePresence>
          {query && (
            <motion.button
              type="button"
              key="clear"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.15 }}
              onClick={handleClearInput}
              aria-label="Xóa nội dung tìm kiếm"
              title="Xóa"
              className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-amber-100/90 hover:text-white hover:bg-white/20 active:scale-90 transition-colors cursor-pointer ${
                showSubmitButton ? 'mr-1' : 'mr-3'
              }`}
            >
              <X className="w-4 h-4" strokeWidth={2.25} />
            </motion.button>
          )}
        </AnimatePresence>

        {showSubmitButton && (
          <button
            type="button"
            onClick={() => runSearch(query)}
            className="mr-1.5 shrink-0 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Tìm
          </button>
        )}
      </div>

      {/* Dropdown gợi ý / lịch sử */}
      <AnimatePresence>
        {showDropdown && (
          <motion.div
            key="search-dropdown"
            {...dropdownMotion}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            style={{ transformOrigin: 'top center' }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-amber-300/40 bg-[#1f1612]/90 backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.6)] text-amber-50 overflow-hidden"
          >
            {mode === 'history' ? (
              <>
                <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-amber-200/15">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-200/90">
                    <Clock className="w-3.5 h-3.5" />
                    Lịch sử tìm kiếm gần đây
                  </span>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="text-[11px] font-semibold text-amber-300 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    Xóa tất cả
                  </button>
                </div>
                <ul
                  id={listboxId}
                  ref={listRef}
                  role="listbox"
                  aria-label="Lịch sử tìm kiếm"
                  className="max-h-80 overflow-y-auto overscroll-contain py-1.5 scroll-smooth"
                >
                  <AnimatePresence initial={false}>
                    {history.map((term, i) => {
                      const active = i === activeIndex;
                      return (
                        <motion.li
                          key={term}
                          id={optionId(i)}
                          data-index={i}
                          role="option"
                          aria-selected={active}
                          layout={!reduceMotion}
                          {...itemMotion(i)}
                          exit={reduceMotion ? undefined : { opacity: 0, x: 12, transition: { duration: 0.15 } }}
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={() => selectHistory(term)}
                          className={`group flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                            active ? 'bg-amber-400/15' : 'hover:bg-white/5'
                          }`}
                        >
                          <Clock className="w-4 h-4 text-amber-300/80 shrink-0" />
                          <span className="flex-1 min-w-0 truncate text-sm">{term}</span>
                          <button
                            type="button"
                            onClick={(e) => handleRemoveHistory(term, e)}
                            aria-label={`Xóa "${term}" khỏi lịch sử`}
                            title="Xóa khỏi lịch sử"
                            className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-amber-100/60 hover:text-rose-300 hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" strokeWidth={2.25} />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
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
                    className="max-h-80 overflow-y-auto overscroll-contain py-1.5 scroll-smooth"
                  >
                    {suggestions.map((dish, i) => {
                      const name = dish.name || dish.TenMonAn || '';
                      const price = Number(dish.price ?? dish.GiaBan ?? 0);
                      const image = dish.image || dish.HinhAnh || '';
                      const sub = dish.category?.name || dish.shop?.name || '';
                      const active = i === activeIndex;
                      return (
                        <motion.li
                          key={dish.id ?? dish.MaMonAn ?? name}
                          id={optionId(i)}
                          data-index={i}
                          role="option"
                          aria-selected={active}
                          {...itemMotion(i)}
                          onMouseEnter={() => setActiveIndex(i)}
                          onClick={() => selectSuggestion(dish)}
                          className={`flex items-center gap-3 px-3.5 py-2 cursor-pointer transition-colors ${
                            active ? 'bg-amber-400/15' : 'hover:bg-white/5'
                          }`}
                        >
                          <SuggestionThumb src={image} alt={name} />
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm text-amber-50/95 truncate">
                              <HighlightedName text={name} query={query} />
                            </span>
                            {sub && (
                              <span className="block text-[11px] text-amber-100/55 truncate">{sub}</span>
                            )}
                          </span>
                          <span className="shrink-0 text-sm font-bold text-amber-300 tabular-nums">
                            {formatMoney(price)}
                          </span>
                        </motion.li>
                      );
                    })}
                  </ul>
                ) : (
                  <div
                    id={listboxId}
                    role="listbox"
                    aria-label="Gợi ý món ăn"
                    className="flex items-center gap-3 px-4 py-4 text-sm text-amber-100/80"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                        Đang tải gợi ý món ăn...
                      </>
                    ) : (
                      <>
                        <SearchX className="w-4 h-4 text-amber-300/80 shrink-0" />
                        Không tìm thấy món ăn phù hợp
                      </>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 px-4 py-2 border-t border-amber-200/15 text-[11px] text-amber-100/55">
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
