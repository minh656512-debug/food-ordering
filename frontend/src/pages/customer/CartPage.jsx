import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  X,
  ShoppingBag,
  UtensilsCrossed,
  ReceiptText,
  AlertCircle
} from 'lucide-react';
import { menuApi } from '../../api/menuApi';
import { formatMoney } from '../../utils/formatMoney';
import GoldenLeavesCanvas from '../../components/customer/GoldenLeavesCanvas';

const syncHeaderCart = (items, pulse = false) => {
  const totalQty = (items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  window.dispatchEvent(
    new CustomEvent('cart-sync', { detail: { count: totalQty, pulse } })
  );
};

function DishThumb({ src, name }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-amber-50/90 border border-amber-200/80 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="w-6 h-6 text-amber-500/80" />
      )}
    </div>
  );
}

export default function CartPage() {
  const navigate = useNavigate();
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  const bgParallaxRef = useRef(null);
  const debounceTimersRef = useRef({});
  const pendingQtyRef = useRef({});
  const cartItemsRef = useRef([]);

  useEffect(() => {
    cartItemsRef.current = cart?.items || [];
  }, [cart]);

  // Parallax nhẹ ngược hướng chuột cho lớp nền tòa tháp vàng trắng
  useEffect(() => {
    const el = bgParallaxRef.current;
    if (!el) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    if (reducedMotion || isCoarsePointer) return undefined;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const handleMove = (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetX = -nx * 24;
      targetY = -ny * 16;
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const loop = () => {
      currentX += (targetX - currentX) * 0.065;
      currentY += (targetY - currentY) * 0.065;
      el.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
      rafId = requestAnimationFrame(loop);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseleave', handleLeave);
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseleave', handleLeave);
    };
  }, []);

  const fetchCart = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await menuApi.getCart();
      const data = res.data || { items: [], totalAmount: 0 };
      setCart(data);
      setError('');
      syncHeaderCart(data.items || [], false);
    } catch (err) {
      setError(err?.message || 'Không thể tải giỏ hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCart();
    return () => {
      Object.values(debounceTimersRef.current).forEach((timerId) => clearTimeout(timerId));
    };
  }, [fetchCart]);

  const flushPendingUpdates = async () => {
    const entries = Object.entries(pendingQtyRef.current);
    if (entries.length === 0) return;

    entries.forEach(([id]) => {
      if (debounceTimersRef.current[id]) {
        clearTimeout(debounceTimersRef.current[id]);
        delete debounceTimersRef.current[id];
      }
    });
    pendingQtyRef.current = {};

    await Promise.all(
      entries.map(([id, qty]) =>
        qty <= 0 ? menuApi.removeFromCart(id) : menuApi.updateCartItem(id, qty)
      )
    );
  };

  const handleRemove = async (itemId) => {
    if (debounceTimersRef.current[itemId]) {
      clearTimeout(debounceTimersRef.current[itemId]);
      delete debounceTimersRef.current[itemId];
    }
    delete pendingQtyRef.current[itemId];

    const previousItems = cartItemsRef.current;
    const nextItems = previousItems.filter((it) => it.id !== itemId);

    setError('');
    setCart((prev) => ({ ...(prev || {}), items: nextItems }));
    syncHeaderCart(nextItems, true);

    try {
      await menuApi.removeFromCart(itemId);
    } catch (err) {
      setCart((prev) => ({ ...(prev || {}), items: previousItems }));
      syncHeaderCart(previousItems, false);
      setError(err?.message || 'Xóa món thất bại, vui lòng thử lại.');
    }
  };

  const handleQuantityChange = (itemId, delta) => {
    const currentItems = cartItemsRef.current;
    const targetItem = currentItems.find((it) => it.id === itemId);
    if (!targetItem) return;

    const currentQty = Number(targetItem.quantity) || 1;
    const nextQty = currentQty + delta;

    if (nextQty <= 0) {
      handleRemove(itemId);
      return;
    }

    if (nextQty > 99) return;

    const nextItems = currentItems.map((it) =>
      it.id === itemId ? { ...it, quantity: nextQty } : it
    );

    setError('');
    setCart((prev) => ({ ...(prev || {}), items: nextItems }));
    syncHeaderCart(nextItems, true);

    pendingQtyRef.current[itemId] = nextQty;
    if (debounceTimersRef.current[itemId]) {
      clearTimeout(debounceTimersRef.current[itemId]);
    }

    debounceTimersRef.current[itemId] = setTimeout(async () => {
      const qtyToPersist = pendingQtyRef.current[itemId];
      delete debounceTimersRef.current[itemId];
      delete pendingQtyRef.current[itemId];

      if (qtyToPersist === undefined) return;
      try {
        await menuApi.updateCartItem(itemId, qtyToPersist);
      } catch (err) {
        setError(err?.message || 'Không thể cập nhật số lượng món.');
        await fetchCart({ silent: true });
      }
    }, 180);
  };

  const handleCheckout = async () => {
    if (checkingOut) return;
    setCheckingOut(true);
    try {
      await flushPendingUpdates();
      navigate('/checkout');
    } catch (err) {
      setError(err?.message || 'Không thể đồng bộ giỏ hàng trước khi thanh toán.');
      setCheckingOut(false);
    }
  };

  const items = cart?.items || [];
  const totalQuantity = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  const totalAmount = items.reduce((sum, item) => {
    const price = Number(item.dish?.price || item.price || 0);
    return sum + price * (Number(item.quantity) || 1);
  }, 0);

  return (
    <div className="relative flex-1 w-full">
      <style>{`
        @keyframes cartKenBurns {
          0%   { transform: scale(1); }
          100% { transform: scale(1.06); }
        }
        .cart-ken-burns {
          animation: cartKenBurns 20s ease-in-out infinite alternate;
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .cart-ken-burns {
            animation: none;
          }
        }
      `}</style>

      {/* Lớp nền cố định tách biệt (không bao giờ méo ảnh khi nội dung dài/ngắn) */}
      <div
        className="fixed inset-0 w-full h-full z-0 overflow-hidden pointer-events-none select-none"
        aria-hidden="true"
      >
        <div
          ref={bgParallaxRef}
          className="absolute -inset-6 will-change-transform"
        >
          <img
            src="/box1.png"
            alt=""
            className="w-full h-full object-cover cart-ken-burns"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-amber-950/25 to-black/50" />
      </div>

      {/* Lớp Canvas lá vàng ánh kim bay & tương tác chuột */}
      <GoldenLeavesCanvas />

      {/* Nội dung chính co dãn linh hoạt */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-6">
        {/* Tiêu đề & nút quay lại thêm món */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-amber-50 tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">
              Giỏ hàng của bạn
            </h1>
            <p className="text-xs sm:text-sm text-amber-100/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
              Xem và quản lý các món đã chọn trước khi thanh toán
            </p>
          </div>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black/30 hover:bg-black/45 backdrop-blur-md border border-amber-200/45 hover:border-amber-200/80 text-xs sm:text-sm font-semibold text-amber-50 hover:text-amber-200 shadow-[0_6px_18px_rgba(0,0,0,0.28)] transition-all duration-200"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Thêm món khác</span>
          </Link>
        </div>

        {/* Thông báo lỗi nếu có */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center gap-2.5 p-4 bg-rose-50/95 backdrop-blur-md border border-rose-200 text-rose-700 rounded-2xl text-sm shadow-lg"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Trạng thái đang tải */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 w-full space-y-4">
              {[1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="w-full bg-white/75 backdrop-blur-xl border border-amber-200/60 rounded-2xl p-4 sm:p-6 shadow-xl animate-pulse flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-amber-200/50 shrink-0" />
                    <div className="space-y-2.5 flex-1 max-w-xs">
                      <div className="h-4 bg-amber-200/60 rounded-lg w-3/4" />
                      <div className="h-3 bg-amber-100/80 rounded-lg w-1/2" />
                    </div>
                  </div>
                  <div className="h-9 w-28 rounded-full bg-amber-200/50" />
                </div>
              ))}
            </div>
            <div className="lg:col-span-4 w-full bg-white/75 backdrop-blur-xl border border-amber-200/60 rounded-2xl p-6 shadow-xl animate-pulse space-y-4">
              <div className="h-5 bg-amber-200/60 rounded-lg w-1/2" />
              <div className="space-y-2.5">
                <div className="h-3.5 bg-amber-100/80 rounded-lg w-full" />
                <div className="h-3.5 bg-amber-100/80 rounded-lg w-4/5" />
                <div className="h-3.5 bg-amber-100/80 rounded-lg w-2/3" />
              </div>
              <div className="h-11 bg-amber-300/60 rounded-xl w-full" />
            </div>
          </div>
        ) : items.length === 0 ? (
          /* Trạng thái giỏ hàng trống */
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-xl mx-auto bg-white/85 backdrop-blur-xl border border-amber-200/70 rounded-3xl p-8 sm:p-12 text-center shadow-[0_18px_46px_rgba(32,20,6,0.28)] space-y-4"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 border border-amber-300/60 flex items-center justify-center text-amber-600 shadow-inner">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Giỏ hàng của bạn đang trống
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
              Hãy khám phá các món ăn ngon và thêm vào giỏ để bắt đầu đặt đơn nhé!
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold text-sm shadow-[0_10px_24px_rgba(234,88,12,0.35)] hover:shadow-[0_12px_28px_rgba(245,158,11,0.5)] hover:-translate-y-0.5 transition-all duration-200"
              >
                <span>Khám phá thực đơn ngay</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        ) : (
          /* Bố cục 12 cột co dãn linh hoạt */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Cột danh sách món ăn: lg:col-span-8 */}
            <motion.div layout className="lg:col-span-8 w-full space-y-4">
              <AnimatePresence mode="popLayout" initial={false}>
                {items.map((item) => {
                  const dishName = item.dish?.name || item.name || 'Món ăn';
                  const dishDesc = item.note || item.dish?.description || '';
                  const price = Number(item.dish?.price || item.price || 0);
                  const qty = Number(item.quantity) || 1;
                  const subtotal = price * qty;
                  const imageSrc = item.dish?.image || item.image || '';

                  return (
                    <motion.article
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 16, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{
                        opacity: 0,
                        x: -36,
                        scale: 0.95,
                        transition: { duration: 0.26, ease: 'easeInOut' }
                      }}
                      transition={{
                        layout: { type: 'spring', stiffness: 360, damping: 32 },
                        duration: 0.3
                      }}
                      className="w-full h-auto min-h-fit bg-white/85 backdrop-blur-xl border border-amber-200/70 hover:border-amber-300/95 rounded-2xl p-4 sm:p-6 shadow-[0_14px_38px_rgba(32,20,6,0.22)] hover:shadow-[0_18px_44px_rgba(217,119,6,0.24)] transition-[border-color,box-shadow] duration-300"
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
                        {/* Ảnh + tên món + ghi chú (tự động co dãn theo độ dài nội dung) */}
                        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                          <DishThumb src={imageSrc} name={dishName} />
                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug break-words">
                              {dishName}
                            </h3>
                            {dishDesc && (
                              <p className="text-xs text-slate-500 leading-relaxed break-words line-clamp-2">
                                {dishDesc}
                              </p>
                            )}
                            <div className="text-xs font-medium text-amber-800/85 tabular-nums">
                              {formatMoney(price)} <span className="text-slate-400">× {qty}</span>
                            </div>
                          </div>
                        </div>

                        {/* Cụm nút tăng/giảm số lượng + Thành tiền + Xóa món */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-3 sm:gap-5 w-full sm:w-auto pt-3 sm:pt-0 border-t border-amber-200/50 sm:border-t-0">
                          {/* Stepper số lượng viền vàng kim */}
                          <div
                            className="inline-flex items-center rounded-full bg-amber-50/90 border border-amber-300/85 p-1 shadow-inner"
                            role="group"
                            aria-label={`Số lượng ${dishName}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleQuantityChange(item.id, -1)}
                              aria-label={qty <= 1 ? `Xóa ${dishName}` : `Giảm số lượng ${dishName}`}
                              title={qty <= 1 ? 'Xóa khỏi giỏ' : 'Giảm số lượng'}
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-amber-900 hover:bg-amber-200/75 active:scale-90 transition-all duration-150 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                            </button>

                            <motion.span
                              key={qty}
                              initial={{ scale: 1.35, color: '#d97706' }}
                              animate={{ scale: 1, color: '#0f172a' }}
                              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                              className="min-w-[2rem] sm:min-w-[2.25rem] text-center text-sm font-extrabold tabular-nums select-none"
                            >
                              {qty}
                            </motion.span>

                            <button
                              type="button"
                              onClick={() => handleQuantityChange(item.id, 1)}
                              aria-label={`Tăng số lượng ${dishName}`}
                              title="Tăng số lượng"
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-gradient-to-br from-amber-400 to-orange-500 hover:from-amber-500 hover:to-orange-600 text-white shadow-sm active:scale-90 transition-all duration-150 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                            </button>
                          </div>

                          {/* Thành tiền của món */}
                          <div className="flex items-center gap-3 sm:gap-4">
                            <motion.div
                              key={subtotal}
                              initial={{ scale: 1.12, color: '#ea580c' }}
                              animate={{ scale: 1, color: '#0f172a' }}
                              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                              className="font-extrabold text-sm sm:text-base tabular-nums text-right min-w-[84px] sm:min-w-[96px]"
                            >
                              {formatMoney(subtotal)}
                            </motion.div>

                            <button
                              type="button"
                              onClick={() => handleRemove(item.id)}
                              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:scale-90 transition-all duration-150 cursor-pointer"
                              title="Xóa món"
                              aria-label={`Xóa ${dishName}`}
                            >
                              <X className="w-4 h-4" strokeWidth={2.25} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </motion.div>

            {/* Cột Tổng quan đơn hàng: lg:col-span-4, co dãn tự động và sticky mượt khi cuộn */}
            <aside className="lg:col-span-4 w-full h-auto lg:sticky lg:top-24">
              <div className="w-full h-auto bg-white/85 backdrop-blur-xl border border-amber-200/70 rounded-2xl p-5 sm:p-6 shadow-[0_16px_42px_rgba(32,20,6,0.25)] space-y-5">
                <div className="flex items-center gap-2.5 pb-3 border-b border-amber-200/60">
                  <div className="w-8 h-8 rounded-xl bg-amber-100/90 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                    <ReceiptText className="w-4 h-4" />
                  </div>
                  <h2 className="font-extrabold text-slate-900 text-base tracking-tight">
                    Tổng quan đơn hàng
                  </h2>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Số lượng món:</span>
                    <motion.span
                      key={totalQuantity}
                      initial={{ scale: 1.22, color: '#d97706' }}
                      animate={{ scale: 1, color: '#0f172a' }}
                      transition={{ type: 'spring', stiffness: 450, damping: 22 }}
                      className="font-bold tabular-nums"
                    >
                      {totalQuantity} món
                    </motion.span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Tạm tính:</span>
                    <motion.span
                      key={totalAmount}
                      initial={{ scale: 1.12, color: '#ea580c' }}
                      animate={{ scale: 1, color: '#0f172a' }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="font-bold tabular-nums"
                    >
                      {formatMoney(totalAmount)}
                    </motion.span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Phí giao hàng:</span>
                    <span className="font-bold text-emerald-600">Miễn phí</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-amber-200/60 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">Tổng thanh toán:</span>
                  <motion.span
                    key={`total-${totalAmount}`}
                    initial={{ scale: 1.16 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                    className="text-xl font-black text-orange-600 tabular-nums"
                  >
                    {formatMoney(totalAmount)}
                  </motion.span>
                </div>

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={checkingOut}
                  className="group relative w-full overflow-hidden py-3.5 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold text-sm shadow-[0_10px_28px_rgba(234,88,12,0.36)] hover:shadow-[0_14px_34px_rgba(245,158,11,0.55)] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 cursor-pointer disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  <span
                    className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
                    aria-hidden="true"
                  />
                  <span className="relative">
                    {checkingOut ? 'Đang chuyển thanh toán...' : 'Tiến hành thanh toán'}
                  </span>
                  {!checkingOut && (
                    <ArrowRight className="relative w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  )}
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
