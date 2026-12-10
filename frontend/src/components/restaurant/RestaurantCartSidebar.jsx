import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronUp,
  ChevronDown,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';
import { getDishImageFallback } from '../../api/menuApi';
import { getDishPreference } from '../../utils/cartPreferences';

export default function RestaurantCartSidebar({
  restaurantId,
  user,
  cartItems = [],
  busyItemId,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onCheckout,
}) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const totalQty = cartItems.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  const totalAmount = cartItems.reduce((sum, it) => {
    const price = Number(it.dish?.price || it.price || 0);
    return sum + price * (Number(it.quantity) || 1);
  }, 0);

  const cartShop = cartItems[0]?.dish?.shop;
  const cartShopId = cartItems[0]?.dish?.shopId || cartShop?.id;
  const isDifferentShop = Boolean(cartShopId && Number(cartShopId) !== Number(restaurantId));

  const renderCartBody = () => {
    if (!user) {
      return (
        <div className="py-8 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <p className="text-xs text-slate-500 max-w-[230px] mx-auto leading-relaxed">
            Đăng nhập tài khoản khách hàng để thêm món ăn và thanh toán đơn hàng.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors"
          >
            Đăng nhập ngay
          </Link>
        </div>
      );
    }

    if (user.role !== 'CUSTOMER') {
      return (
        <div className="py-8 text-center text-xs text-slate-500">
          Chức năng giỏ hàng chỉ áp dụng cho tài khoản Khách hàng.
        </div>
      );
    }

    if (cartItems.length === 0) {
      return (
        <div className="py-8 text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <p className="text-sm font-semibold text-slate-800">Giỏ hàng đang trống</p>
          <p className="text-xs text-slate-400">
            Chọn món ăn bên trái để bắt đầu đặt đơn tại nhà hàng này.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {isDifferentShop && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Giỏ hàng hiện đang có món từ{' '}
                <strong>{cartShop?.name || `Nhà hàng #${cartShopId}`}</strong>. Mỗi đơn chỉ đặt từ 1 nhà hàng.
              </span>
            </div>
            <div className="flex items-center gap-2 pl-6">
              <Link
                to={`/restaurants/${cartShopId}`}
                className="text-[11px] font-semibold text-[#0B74E5] hover:underline"
              >
                Về quán đang chọn
              </Link>
              <span className="text-amber-300">·</span>
              <button
                type="button"
                onClick={onClearCart}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Xóa giỏ cũ
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
          {cartItems.map((item) => {
            const dishId = item.dishId || item.dish?.id;
            const name = item.dish?.name || item.name || 'Món ăn';
            const price = Number(item.dish?.price || item.price || 0);
            const qty = Number(item.quantity) || 1;
            const img = getDishImageFallback(dishId, item.dish?.image || item.image);
            const pref = getDishPreference(dishId);
            const busy = busyItemId === item.id;

            return (
              <div
                key={item.id}
                className="flex items-start gap-3 pb-3 border-b border-sky-50 last:border-b-0 last:pb-0"
              >
                <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 overflow-hidden shrink-0 flex items-center justify-center">
                  {img ? (
                    <img src={img} alt={name} className="w-full h-full object-cover" />
                  ) : (
                    <UtensilsCrossed className="w-4 h-4 text-[#0284C7]" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-semibold text-slate-900 truncate" title={name}>
                    {name}
                  </div>
                  {(pref?.options?.length > 0 || pref?.note) && (
                    <div className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                      {[...(pref.options || []), pref.note].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400 tabular-nums">{formatMoney(price)}</span>
                    <span className="font-bold text-[#0B74E5] tabular-nums">
                      {formatMoney(price * qty)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="inline-flex items-center rounded-full border border-sky-100 bg-sky-50/70 p-0.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty?.(item, -1)}
                        aria-label={`Giảm ${name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:text-[#0B74E5] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" strokeWidth={2.2} />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-semibold text-slate-900 tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateQty?.(item, 1)}
                        aria-label={`Tăng ${name}`}
                        className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:text-[#0B74E5] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" strokeWidth={2.2} />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemoveItem?.(item)}
                      aria-label={`Xóa ${name}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-sky-100 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-slate-700">Tổng đơn hàng</span>
            <span className="text-lg font-extrabold text-[#0B74E5] tabular-nums">
              {formatMoney(totalAmount)}
            </span>
          </div>

          <button
            type="button"
            onClick={onCheckout}
            className="w-full py-3 px-5 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <span>Tiếp tục đặt hàng</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block lg:col-span-4 bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-6 space-y-4 sticky top-24">
        <div className="flex items-center justify-between pb-3 border-b border-sky-100">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-[#0B74E5]" strokeWidth={2} />
            <h2 className="text-base font-bold text-slate-900 tabular-nums">
              Giỏ hàng ({totalQty})
            </h2>
          </div>
          <Link
            to="/cart"
            className="text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7] hover:underline"
          >
            Chi tiết giỏ
          </Link>
        </div>

        {renderCartBody()}
      </aside>

      {/* Mobile Fixed Bottom Bar + Expandable Drawer */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 px-3 pb-3 pointer-events-none">
        <div className="max-w-xl mx-auto bg-white rounded-2xl border border-sky-200 shadow-[0_-8px_30px_rgba(14,165,233,0.16)] pointer-events-auto overflow-hidden">
          {mobileExpanded && (
            <div className="p-4 border-b border-sky-100 max-h-[65vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-sky-100">
                <span className="text-sm font-bold text-slate-900">
                  Giỏ hàng ({totalQty} món)
                </span>
                <Link to="/cart" className="text-xs font-semibold text-[#0B74E5]">
                  Xem giỏ đầy đủ
                </Link>
              </div>
              {renderCartBody()}
            </div>
          )}

          <div className="p-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileExpanded((v) => !v)}
              className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
            >
              <span className="relative w-10 h-10 rounded-full bg-sky-50 border border-sky-200 text-[#0B74E5] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
                {totalQty > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F97316] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {totalQty}
                  </span>
                )}
              </span>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <span>Giỏ hàng</span>
                  {mobileExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </div>
                <div className="text-sm font-extrabold text-[#0B74E5] tabular-nums">
                  {formatMoney(totalAmount)}
                </div>
              </div>
            </button>

            {user?.role === 'CUSTOMER' && totalQty > 0 ? (
              <button
                type="button"
                onClick={onCheckout}
                className="shrink-0 px-4 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <span>Tiếp tục đặt hàng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : !user ? (
              <Link
                to="/login"
                className="shrink-0 px-4 py-2.5 rounded-full bg-[#0B74E5] text-white text-xs font-semibold"
              >
                Đăng nhập
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setMobileExpanded((v) => !v)}
                className="shrink-0 px-4 py-2 rounded-full bg-sky-50 text-[#0284C7] text-xs font-semibold"
              >
                {mobileExpanded ? 'Thu gọn' : 'Xem giỏ'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
