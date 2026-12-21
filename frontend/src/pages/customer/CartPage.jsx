import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  UtensilsCrossed,
  ReceiptText,
  AlertCircle,
  ChevronDown,
  Ticket,
  X,
} from 'lucide-react';
import { menuApi } from '../../api/menuApi';
import {
  getSelectedVouchers,
  promotionApi,
  setSelectedVouchers,
} from '../../api/promotionApi';
import { formatMoney } from '../../utils/formatMoney';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';

const syncHeaderCart = (items, pulse = false) => {
  const totalQty = (items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: totalQty, pulse } }));
};

function DishThumb({ src, name }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-sky-50 border border-sky-100 overflow-hidden flex items-center justify-center shrink-0">
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="w-6 h-6 text-[#0284C7]" strokeWidth={1.6} />
      )}
    </div>
  );
}

export default function CartPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [reorderNotice, setReorderNotice] = useState(() => location.state?.reorderNotice || null);
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  // Khu vực Mã giảm giá / Voucher (hỗ trợ 1 Voucher sàn + 1 Voucher cửa hàng)
  const [voucherInput, setVoucherInput] = useState('');
  const [platformVoucher, setPlatformVoucher] = useState(null);
  const [storeVoucher, setStoreVoucher] = useState(null);
  const [platformDiscount, setPlatformDiscount] = useState(0);
  const [storeDiscount, setStoreDiscount] = useState(0);
  const [voucherError, setVoucherError] = useState('');
  const [applyingVoucher, setApplyingVoucher] = useState(false);
  const [savedVouchers, setSavedVouchers] = useState([]);
  const [showVoucherList, setShowVoucherList] = useState(false);

  const debounceTimersRef = useRef({});
  const pendingQtyRef = useRef({});
  const cartItemsRef = useRef([]);

  useEffect(() => {
    cartItemsRef.current = cart?.items || [];
  }, [cart]);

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

  useRealtimeRefresh(['cart', 'orders', 'dishes'], () => fetchCart({ silent: true }));

  useEffect(() => {
    fetchCart();
    promotionApi
      .getMyVouchers({ status: 'UNUSED' })
      .then((res) => {
        if (Array.isArray(res?.data)) setSavedVouchers(res.data);
      })
      .catch(() => {});
    return () => {
      Object.values(debounceTimersRef.current).forEach((timerId) => clearTimeout(timerId));
    };
  }, [fetchCart]);

  const validateAndSetVoucherCodes = useCallback(async (platformCode, storeCode) => {
    const cleanP = String(platformCode || '').trim().toUpperCase();
    const cleanS = String(storeCode || '').trim().toUpperCase();
    if (!cleanP && !cleanS) {
      setPlatformVoucher(null);
      setStoreVoucher(null);
      setPlatformDiscount(0);
      setStoreDiscount(0);
      setSelectedVouchers({ platformCode: '', storeCode: '' });
      return;
    }
    setApplyingVoucher(true);
    setVoucherError('');
    try {
      const res = await promotionApi.applyVouchers({
        platformVoucherCode: cleanP || undefined,
        storeVoucherCode: cleanS || undefined,
        shippingFee: 0,
      });
      const data = res?.data || {};
      setPlatformVoucher(data.platformVoucher || null);
      setStoreVoucher(data.storeVoucher || null);
      setPlatformDiscount(Number(data.platformDiscountAmount || 0));
      setStoreDiscount(Number(data.storeDiscountAmount || 0));
      setSelectedVouchers({
        platformCode: data.platformVoucher?.code || '',
        storeCode: data.storeVoucher?.code || '',
      });
      setVoucherInput('');
    } catch (err) {
      setVoucherError(err?.message || 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện.');
    } finally {
      setApplyingVoucher(false);
    }
  }, []);

  useEffect(() => {
    if ((cart?.items || []).length === 0) return;
    const saved = getSelectedVouchers();
    if (saved.platformCode || saved.storeCode) {
      validateAndSetVoucherCodes(saved.platformCode, saved.storeCode);
    }
  }, [cart?.items?.length, validateAndSetVoucherCodes]);

  const handleApplyCartVoucher = async (rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean || applyingVoucher) return;
    setApplyingVoucher(true);
    setVoucherError('');
    try {
      // Kiểm tra đơn lẻ để nhận biết voucher thuộc Sàn hay Cửa hàng, rồi ghép vào đúng slot
      const singleRes = await promotionApi.applyVouchers({ code: clean, shippingFee: 0 });
      const target = singleRes?.data?.voucher;
      const isStore = target?.fundingSource === 'STORE';
      const nextPlatform = isStore ? platformVoucher?.code || '' : clean;
      const nextStore = isStore ? clean : storeVoucher?.code || '';
      await validateAndSetVoucherCodes(nextPlatform, nextStore);
      setShowVoucherList(false);
    } catch (err) {
      setVoucherError(err?.message || 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện.');
      setApplyingVoucher(false);
    }
  };

  const handleRemoveCartVoucher = async (fundingSource) => {
    const nextPlatform = fundingSource === 'PLATFORM' ? '' : platformVoucher?.code || '';
    const nextStore = fundingSource === 'STORE' ? '' : storeVoucher?.code || '';
    await validateAndSetVoucherCodes(nextPlatform, nextStore);
  };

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
  const totalDiscount = Number(platformDiscount || 0) + Number(storeDiscount || 0);
  const finalPayable = Math.max(0, totalAmount - totalDiscount);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Giỏ hàng của bạn
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Kiểm tra và điều chỉnh các món đã chọn trước khi đặt hàng
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-sky-50 border border-sky-200 text-xs sm:text-sm font-semibold text-[#0B74E5] transition-colors shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Thêm món khác</span>
        </Link>
      </div>

      {reorderNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-[#EAF6FF] border border-sky-200 text-slate-700 text-xs sm:text-sm"
        >
          <div className="space-y-1.5">
            <p className="font-semibold text-[#0878DF]">
              {reorderNotice.warnings?.length
                ? `Đã thêm ${reorderNotice.addedItems?.length || 0} món hợp lệ từ đơn #${reorderNotice.orderId} vào giỏ hàng`
                : `Mua lại thành công đơn hàng #${reorderNotice.orderId}`}
            </p>
            {reorderNotice.skippedItems?.length > 0 && (
              <p className="text-rose-700">
                Món bị bỏ qua:{' '}
                {reorderNotice.skippedItems.map((it) => `${it.dishName} (${it.message})`).join(', ')}
              </p>
            )}
            {reorderNotice.adjustedItems?.length > 0 && (
              <p className="text-amber-700">
                Điều chỉnh số lượng theo tồn kho:{' '}
                {reorderNotice.adjustedItems
                  .map((it) => `${it.dishName}: thêm ${it.addedQty}/${it.requestedQty}`)
                  .join(', ')}
              </p>
            )}
            {reorderNotice.priceChangedItems?.length > 0 && (
              <p className="text-amber-700">
                Giá món ăn đã thay đổi:{' '}
                {reorderNotice.priceChangedItems
                  .map((it) => `${it.dishName} (${formatMoney(it.oldPrice)} → ${formatMoney(it.currentPrice)})`)
                  .join(', ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setReorderNotice(null)}
            aria-label="Đóng thông báo mua lại"
            className="p-1 rounded-full hover:bg-sky-200/60 text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-white border border-sky-100 rounded-2xl p-5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-16 h-16 rounded-xl bg-sky-50 shrink-0" />
                  <div className="space-y-2 flex-1 max-w-xs">
                    <div className="h-4 bg-sky-50 rounded-lg w-3/4" />
                    <div className="h-3 bg-sky-50 rounded-lg w-1/2" />
                  </div>
                </div>
                <div className="h-9 w-28 rounded-full bg-sky-50" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-4 bg-white border border-sky-100 rounded-2xl p-6 space-y-4">
            <div className="h-5 bg-sky-50 rounded-lg w-1/2" />
            <div className="h-20 bg-sky-50 rounded-xl w-full" />
            <div className="h-11 bg-sky-100 rounded-full w-full" />
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="max-w-xl mx-auto bg-white border border-sky-100 rounded-3xl p-8 sm:p-12 text-center shadow-[0_8px_24px_rgba(14,165,233,0.08)] space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ShoppingBag className="w-8 h-8" strokeWidth={1.75} />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Giỏ hàng của bạn đang trống
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
            Khám phá thực đơn món ngon và thêm vào giỏ để bắt đầu đặt đơn.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white font-semibold text-sm shadow-sm transition-colors"
            >
              <span>Khám phá thực đơn</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => {
              const dishName = item.dish?.name || item.name || 'Món ăn';
              const dishDesc = item.note || item.dish?.description || '';
              const price = Number(item.dish?.price || item.price || 0);
              const qty = Number(item.quantity) || 1;
              const subtotal = price * qty;
              const imageSrc = item.dish?.image || item.image || '';

              return (
                <article
                  key={item.id}
                  className="bg-white border border-sky-100 hover:border-sky-200 rounded-2xl p-4 sm:p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] transition-colors"
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                      <DishThumb src={imageSrc} name={dishName} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="font-semibold text-slate-900 text-sm sm:text-base leading-snug break-words">
                          {dishName}
                        </h3>
                        {dishDesc && (
                          <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                            {dishDesc}
                          </p>
                        )}
                        <div className="text-xs font-medium text-[#0284C7] tabular-nums">
                          {formatMoney(price)} <span className="text-slate-400">× {qty}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-3 sm:gap-5 w-full sm:w-auto pt-3 sm:pt-0 border-t border-sky-50 sm:border-t-0">
                      <div
                        className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 p-1"
                        role="group"
                        aria-label={`Số lượng ${dishName}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleQuantityChange(item.id, -1)}
                          aria-label={qty <= 1 ? `Xóa ${dishName}` : `Giảm số lượng ${dishName}`}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-slate-700 hover:bg-white hover:text-[#0B74E5] transition-colors cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={2.25} />
                        </button>

                        <span className="min-w-[2rem] text-center text-sm font-bold text-slate-900 tabular-nums select-none">
                          {qty}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleQuantityChange(item.id, 1)}
                          aria-label={`Tăng số lượng ${dishName}`}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-[#0B74E5] hover:bg-[#0284C7] text-white transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={2.25} />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="font-bold text-slate-900 text-sm sm:text-base tabular-nums text-right min-w-[88px]">
                          {formatMoney(subtotal)}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Xóa món"
                          aria-label={`Xóa ${dishName}`}
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.85} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="bg-white border border-sky-100 rounded-2xl p-5 sm:p-6 shadow-[0_8px_24px_rgba(14,165,233,0.08)] space-y-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-sky-100">
                <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5] shrink-0">
                  <ReceiptText className="w-4 h-4" />
                </div>
                <h2 className="font-bold text-slate-900 text-base">Tổng quan đơn hàng</h2>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Số lượng món</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{totalQuantity} món</span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <span>Tạm tính</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(totalAmount)}
                  </span>
                </div>

                {platformVoucher && (
                  <div className="flex items-center justify-between text-[#0878DF] text-xs">
                    <span>
                      Voucher sàn {platformVoucher.code}{' '}
                      <span className="text-slate-400">(Sàn tài trợ)</span>
                    </span>
                    <span className="font-bold tabular-nums">-{formatMoney(platformDiscount)}</span>
                  </div>
                )}

                {storeVoucher && (
                  <div className="flex items-center justify-between text-amber-700 text-xs">
                    <span>
                      Voucher cửa hàng {storeVoucher.code}{' '}
                      <span className="text-slate-400">(Quán tài trợ)</span>
                    </span>
                    <span className="font-bold tabular-nums">-{formatMoney(storeDiscount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-slate-600">
                  <span>Phí giao hàng</span>
                  <span className="font-semibold text-emerald-600">Miễn phí</span>
                </div>
              </div>

              {/* Khu vực Mã giảm giá / Voucher */}
              <div className="pt-3 border-t border-sky-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-[#0878DF]" />
                    Mã giảm giá / Voucher
                  </span>
                  {savedVouchers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVoucherList((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0878DF] hover:underline cursor-pointer"
                    >
                      <span>Đã lưu ({savedVouchers.length})</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                    aria-label="Nhập mã voucher tại giỏ hàng"
                    placeholder="Nhập mã sàn hoặc cửa hàng..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-sky-200 text-xs font-mono uppercase text-slate-900 placeholder-slate-400 outline-none focus:border-[#0878DF]"
                  />
                  <button
                    type="button"
                    disabled={!voucherInput.trim() || applyingVoucher}
                    onClick={() => handleApplyCartVoucher(voucherInput)}
                    className="shrink-0 px-3 py-2 rounded-xl bg-[#0878DF] hover:bg-[#0868C5] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {applyingVoucher ? 'Đang kiểm...' : 'Áp dụng'}
                  </button>
                </div>

                {(platformVoucher || storeVoucher) && (
                  <div className="space-y-1.5">
                    {platformVoucher && (
                      <div className="rounded-xl bg-[#EAF6FF] border border-sky-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[#0868C5]">{platformVoucher.code}</span>
                          <span className="ml-1.5 text-[10px] font-semibold text-[#0878DF]">Voucher sàn</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartVoucher('PLATFORM')}
                          aria-label={`Gỡ voucher sàn ${platformVoucher.code}`}
                          className="text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {storeVoucher && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-amber-800">{storeVoucher.code}</span>
                          <span className="ml-1.5 text-[10px] font-semibold text-amber-700">Voucher cửa hàng</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartVoucher('STORE')}
                          aria-label={`Gỡ voucher cửa hàng ${storeVoucher.code}`}
                          className="text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showVoucherList && savedVouchers.length > 0 && (
                  <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-2 space-y-1.5 max-h-40 overflow-y-auto">
                    {savedVouchers.map((sv) => (
                      <button
                        key={sv.id}
                        type="button"
                        onClick={() => handleApplyCartVoucher(sv.code)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white border border-[#E4EFF8] hover:border-[#0878DF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#0878DF]">{sv.code}</span>
                            <span className="text-[10px] text-slate-500">
                              {sv.fundingSource === 'STORE' ? 'Cửa hàng' : 'Sàn'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{sv.name}</div>
                        </div>
                        <span className="text-[11px] font-semibold text-[#0868C5] shrink-0">Áp dụng</span>
                      </button>
                    ))}
                  </div>
                )}

                {voucherError && (
                  <div role="alert" className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                    {voucherError}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-sky-100 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">Tổng thanh toán</span>
                <span className="text-xl font-extrabold text-[#0B74E5] tabular-nums">
                  {formatMoney(finalPayable)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCheckout}
                disabled={checkingOut}
                className="w-full py-3.5 px-5 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                <span>{checkingOut ? 'Đang chuyển thanh toán...' : 'Tiến hành thanh toán'}</span>
                {!checkingOut && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
