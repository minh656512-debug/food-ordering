import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Heart, Minus, Plus, ShoppingCart, Star, UtensilsCrossed, X } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { getDishImageFallback } from '../../api/menuApi';
import { getDishPreference } from '../../utils/cartPreferences';
import { useFavorites } from '../../hooks/useFavorites';

const DRINK_SUGAR_OPTIONS = ['100% đường', '70% đường', '50% đường', 'Không đường'];
const DRINK_ICE_OPTIONS = ['Đá bình thường', 'Ít đá', 'Không đá'];

const FOOD_PORTION_OPTIONS = ['Khẩu phần tiêu chuẩn', 'Ít cơm / ít bún'];
const FOOD_SPICE_OPTIONS = ['Không cay', 'Ít cay', 'Cay vừa'];
const FOOD_EXTRA_NOTES = ['Không hành', 'Nước chấm riêng', 'Ít dầu mỡ'];

const isDrinkCategory = (dish) => {
  const catName = (dish?.category?.name || '').toLowerCase();
  const dishName = (dish?.name || '').toLowerCase();
  return (
    catName.includes('đồ uống') ||
    catName.includes('nước') ||
    dishName.includes('trà') ||
    dishName.includes('cà phê') ||
    dishName.includes('nước') ||
    dishName.includes('sinh tố')
  );
};

export default function DishDetailModal({
  dish,
  open,
  restaurantOpen = true,
  shopDishes = [],
  onClose,
  onConfirmAdd,
}) {
  const reduceMotion = useReducedMotion();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [imgError, setImgError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [primaryOption, setPrimaryOption] = useState('');
  const [secondaryOption, setSecondaryOption] = useState('');
  const [extraTags, setExtraTags] = useState([]);
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isDrink = useMemo(() => isDrinkCategory(dish), [dish]);

  // Các món ăn kèm / đồ uống có thật trong thực đơn của cùng nhà hàng
  const addonDishes = useMemo(() => {
    if (!dish) return [];
    return shopDishes
      .filter((d) => d.id !== dish.id && d.status === 'AVAILABLE')
      .filter((d) => {
        const cat = (d.category?.name || '').toLowerCase();
        return (
          cat.includes('đồ uống') ||
          cat.includes('ăn vặt') ||
          cat.includes('tráng miệng') ||
          d.price <= 40000
        );
      })
      .slice(0, 6);
  }, [dish, shopDishes]);

  useEffect(() => {
    if (!open || !dish) return undefined;
    setImgError(false);
    setQuantity(1);
    setSelectedAddonIds([]);
    const saved = getDishPreference(dish.id);
    if (isDrinkCategory(dish)) {
      setPrimaryOption(DRINK_SUGAR_OPTIONS[0]);
      setSecondaryOption(DRINK_ICE_OPTIONS[0]);
      setExtraTags([]);
    } else {
      setPrimaryOption(FOOD_PORTION_OPTIONS[0]);
      setSecondaryOption(FOOD_SPICE_OPTIONS[1]);
      setExtraTags([]);
    }
    setNote(saved?.note || '');

    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dish, onClose]);

  const toggleExtraTag = (tag) => {
    setExtraTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleAddon = (id) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedAddons = addonDishes.filter((d) => selectedAddonIds.includes(d.id));
  const mainPrice = Number(dish?.price || 0);
  const addonsTotal = selectedAddons.reduce((s, d) => s + Number(d.price || 0), 0);
  const estimatedTotal = mainPrice * quantity + addonsTotal;

  const unavailable = dish?.status !== 'AVAILABLE';
  const disabledSubmit = unavailable || !restaurantOpen || submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!dish || disabledSubmit) return;
    setSubmitting(true);
    try {
      const options = [primaryOption, secondaryOption, ...extraTags].filter(Boolean);
      await onConfirmAdd?.({
        dish,
        quantity,
        options,
        note: note.trim(),
        addons: selectedAddons,
        triggerEl: e.currentTarget,
      });
      onClose?.();
    } finally {
      setSubmitting(false);
    }
  };

  const imgSrc = dish && !imgError ? getDishImageFallback(dish.id, dish.image) : null;
  const liked = dish ? isFavorite(dish.id) : false;

  return (
    <AnimatePresence>
      {open && dish && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dish-modal-title"
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] bg-white rounded-3xl border border-sky-100 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header ảnh lớn */}
            <div className="relative h-52 sm:h-64 bg-sky-50 shrink-0 overflow-hidden">
              {imgSrc ? (
                <img
                  src={imgSrc}
                  alt={dish.name}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sky-300">
                  <UtensilsCrossed className="w-12 h-12" />
                </div>
              )}
              <button
                type="button"
                onClick={() => toggleFavorite(dish)}
                aria-pressed={liked}
                aria-label={liked ? `Bỏ thích ${dish.name}` : `Yêu thích ${dish.name}`}
                className={`absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full shadow-md text-xs font-semibold transition-colors cursor-pointer ${
                  liked
                    ? 'bg-white text-[#F97316]'
                    : 'bg-slate-900/45 text-white hover:bg-white hover:text-[#F97316]'
                }`}
              >
                <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} strokeWidth={2} />
                <span>{liked ? 'Đã thích' : 'Yêu thích'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng chi tiết món ăn"
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-700 hover:text-slate-950 shadow-md flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Nội dung cuộn */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {dish.category?.name && (
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-100 text-xs font-semibold text-[#0284C7]">
                        {dish.category.name}
                      </span>
                    )}
                    {dish.ratingAvg && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                        <Star className="w-3.5 h-3.5 text-[#F97316] fill-[#F97316]" />
                        <strong className="tabular-nums">{dish.ratingAvg}</strong>
                        <span className="text-slate-400 tabular-nums">({dish.reviewCount})</span>
                      </span>
                    )}
                  </div>
                  <span className="text-lg font-extrabold text-[#0B74E5] tabular-nums">
                    {formatMoney(mainPrice)}
                  </span>
                </div>

                <h2 id="dish-modal-title" className="text-xl font-bold text-slate-900">
                  {dish.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {dish.description || 'Món ăn được chế biến tươi ngon ngay khi khách đặt.'}
                </p>
              </div>

              {/* Tùy chọn chế biến (0đ) */}
              <div className="space-y-3 pt-3 border-t border-sky-100">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-800">
                      {isDrink ? 'Mức đường' : 'Khẩu phần'}
                    </span>
                    <span className="text-[11px] text-slate-400">Miễn phí</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(isDrink ? DRINK_SUGAR_OPTIONS : FOOD_PORTION_OPTIONS).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPrimaryOption(opt)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          primaryOption === opt
                            ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5] font-semibold'
                            : 'border-sky-100 bg-white text-slate-600 hover:bg-sky-50/60'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-800">
                      {isDrink ? 'Mức đá' : 'Mức độ cay'}
                    </span>
                    <span className="text-[11px] text-slate-400">Miễn phí</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(isDrink ? DRINK_ICE_OPTIONS : FOOD_SPICE_OPTIONS).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSecondaryOption(opt)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          secondaryOption === opt
                            ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5] font-semibold'
                            : 'border-sky-100 bg-white text-slate-600 hover:bg-sky-50/60'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                {!isDrink && (
                  <div>
                    <div className="text-xs font-bold text-slate-800 mb-2">Lưu ý chế biến</div>
                    <div className="flex flex-wrap gap-2">
                      {FOOD_EXTRA_NOTES.map((tag) => {
                        const checked = extraTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleExtraTag(tag)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                              checked
                                ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5] font-semibold'
                                : 'border-sky-100 bg-white text-slate-600 hover:bg-sky-50/60'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Topping / Món gọi thêm thật từ thực đơn nhà hàng */}
              {addonDishes.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-sky-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Gọi thêm món ăn kèm / đồ uống
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Thêm trực tiếp vào giỏ hàng
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {addonDishes.map((addon) => {
                      const picked = selectedAddonIds.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          onClick={() => toggleAddon(addon.id)}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            picked
                              ? 'border-[#0B74E5] bg-sky-50/70'
                              : 'border-sky-100 bg-white hover:border-sky-200 hover:bg-sky-50/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                picked
                                  ? 'bg-[#0B74E5] border-[#0B74E5] text-white'
                                  : 'border-sky-300 bg-white'
                              }`}
                            >
                              {picked && <Check className="w-3 h-3" />}
                            </span>
                            <span className="text-xs font-medium text-slate-800 truncate">
                              {addon.name}
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-[#0B74E5] tabular-nums shrink-0">
                            +{formatMoney(addon.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Ghi chú riêng cho nhà hàng */}
              <div className="pt-3 border-t border-sky-100">
                <label
                  htmlFor="dish-modal-note"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Ghi chú cho nhà hàng
                </label>
                <input
                  id="dish-modal-note"
                  type="text"
                  maxLength={150}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Để riêng nước sốt, giao kèm đũa thìa..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-[#F8FBFF] focus:bg-white text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
                />
              </div>

              {/* Footer thanh tăng giảm số lượng & thêm vào giỏ */}
              <div className="pt-4 border-t border-sky-100 flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50/70 p-1"
                  role="group"
                  aria-label="Số lượng món"
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Giảm số lượng"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 hover:bg-white hover:text-[#0B74E5] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="min-w-[2.25rem] text-center text-sm font-bold text-slate-900 tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                    aria-label="Tăng số lượng"
                    className="w-8 h-8 rounded-full flex items-center justify-center bg-[#0B74E5] hover:bg-[#0284C7] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={disabledSubmit}
                  className="flex-1 min-w-[210px] py-3 px-5 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>
                    {!restaurantOpen
                      ? 'Nhà hàng đang đóng cửa'
                      : unavailable
                        ? 'Món tạm hết hàng'
                        : submitting
                          ? 'Đang thêm...'
                          : `Thêm vào giỏ · ${formatMoney(estimatedTotal)}`}
                  </span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
