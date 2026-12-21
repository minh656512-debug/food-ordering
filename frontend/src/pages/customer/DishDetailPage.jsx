import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, MapPin, ShoppingCart, Store, UtensilsCrossed } from 'lucide-react';
import { menuApi } from '../../api/menuApi';
import Loading from '../../components/common/Loading';
import DishReviewsSection from '../../components/reviews/DishReviewsSection';
import { useAddToCart, useOrderNow } from '../../hooks/useAddToCart';
import { useFavorites } from '../../hooks/useFavorites';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { formatMoney } from '../../utils/formatMoney';

export default function DishDetailPage() {
  const { id } = useParams();
  const addToCart = useAddToCart();
  const orderNow = useOrderNow();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [dish, setDish] = useState(null);
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);

  const loadDish = React.useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setDish(null);
        setError('');
        setImgError(false);
      }
      try {
        const res = await menuApi.getDishById(id);
        setDish(res.data);
        if (!silent) setError('');
      } catch (err) {
        if (!silent) setError(err?.message || 'Không tải được món ăn');
      }
    },
    [id]
  );

  useEffect(() => {
    loadDish({ silent: false });
  }, [loadDish]);

  useRealtimeRefresh(['dishes', 'shops', 'restaurants'], () => loadDish({ silent: true }));

  if (error) {
    return (
      <div className="max-w-xl mx-auto space-y-4">
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#0B74E5] hover:text-[#0284C7] font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về trang chủ</span>
        </Link>
      </div>
    );
  }
  if (!dish) return <Loading />;

  const unavailable = dish.status !== 'AVAILABLE';
  const dishId = dish.id || dish.MaMonAn;
  const liked = isFavorite(dishId);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại thực đơn</span>
      </Link>

      <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[340px] bg-sky-50 flex items-center justify-center overflow-hidden">
          {dish.image && !imgError ? (
            <img
              src={resolveAssetUrl(dish.image)}
              alt={dish.name}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <UtensilsCrossed className="w-12 h-12 text-sky-300" strokeWidth={1.5} />
          )}

          <button
            type="button"
            onClick={() => toggleFavorite(dish)}
            aria-pressed={liked}
            aria-label={liked ? `Bỏ thích ${dish.name}` : `Yêu thích ${dish.name}`}
            className={`absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full backdrop-blur-sm text-xs font-semibold transition-colors cursor-pointer shadow-sm ${
              liked
                ? 'bg-white text-[#F97316]'
                : 'bg-slate-900/40 text-white hover:bg-white hover:text-[#F97316]'
            }`}
          >
            <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} strokeWidth={2} />
            <span>{liked ? 'Đã thích' : 'Yêu thích'}</span>
          </button>
        </div>

        <div className="p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              {dish.category && (
                <span className="px-3 py-1 rounded-full bg-sky-50 border border-sky-100 text-[#0284C7] font-semibold">
                  {dish.category.name}
                </span>
              )}
              {unavailable && (
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-semibold">
                  Tạm hết món
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{dish.name}</h1>

            <p className="text-sm text-slate-600 leading-relaxed">
              {dish.description || 'Món ăn được chế biến tươi ngon mỗi ngày.'}
            </p>

            {dish.shop && (
              <div className="rounded-2xl bg-[#F4F8FC] border border-sky-100 p-3.5 space-y-1 text-xs">
                <Link
                  to={`/restaurants/${dish.shop.id}`}
                  state={{ shop: dish.shop }}
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-[#0B74E5] transition-colors"
                >
                  <Store className="w-4 h-4 text-[#0B74E5]" />
                  <span>{dish.shop.name}</span>
                </Link>
                {dish.shop.address && (
                  <p className="flex items-start gap-1.5 text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{dish.shop.address}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-sky-100 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-500">Giá bán</span>
              <span className="text-2xl font-extrabold text-[#0B74E5] tabular-nums">
                {formatMoney(dish.price)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={unavailable}
                onClick={(e) => addToCart(dish, e)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>+ Thêm giỏ</span>
              </button>
              <button
                type="button"
                disabled={unavailable}
                onClick={() => orderNow(dish)}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#0B74E5] hover:bg-[#0284C7] text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-xs"
              >
                Đặt hàng ngay
              </button>
            </div>
          </div>
        </div>
      </div>

      <DishReviewsSection dishId={dishId} />
    </div>
  );
}
