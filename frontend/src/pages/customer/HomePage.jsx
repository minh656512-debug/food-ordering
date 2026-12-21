import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CakeSlice,
  Coffee,
  Cookie,
  Flame,
  Gift,
  Headphones,
  Heart,
  LayoutGrid,
  Minus,
  Percent,
  Pizza,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Soup,
  Store,
  Trash2,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { USE_MOCK } from '../../api/axiosClient';
import { menuApi } from '../../api/menuApi';
import { getMockAdminStore } from '../../mocks/mockSessionStore';
import { mergeShopWithMedia, subscribeShopUpdates } from '../../utils/shopMediaStorage';
import { triggerChibiFlyToCart } from '../../utils/chibiCartAnimation';
import { useAuth } from '../../hooks/useAuth';
import { useFavorites } from '../../hooks/useFavorites';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import GlassDishShowcaseCard from '../../components/common/GlassDishShowcaseCard';
import ShopCard from '../../components/common/ShopCard';
import SmartSearchBar from '../../components/common/SmartSearchBar';
import { formatMoney } from '../../utils/formatMoney';
import { matchesQuery } from '../../utils/searchUtils';

const syncHeaderCart = (items, pulse = false) => {
  const totalQty = (items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: totalQty, pulse } }));
};

function getCategoryIcon(cat) {
  const key = (cat?.icon || '').toLowerCase();
  const name = (cat?.name || cat?.TenDanhMuc || '').toLowerCase();
  if (key === 'soup' || name.includes('phở') || name.includes('bún') || name.includes('mì') || name.includes('lẩu')) {
    return Soup;
  }
  if (key === 'coffee' || name.includes('uống') || name.includes('trà') || name.includes('cà phê')) {
    return Coffee;
  }
  if (key === 'cake' || name.includes('tráng miệng') || name.includes('chè') || name.includes('bánh')) {
    return CakeSlice;
  }
  if (key === 'cookie' || name.includes('ăn vặt') || name.includes('nhanh')) {
    return Cookie;
  }
  if (key === 'pizza' || name.includes('pizza') || name.includes('burger')) {
    return Pizza;
  }
  return UtensilsCrossed;
}

export default function HomePage() {
  const { user } = useAuth();
  const { favoriteSet, favoriteCount, isCustomer, sortDishes } = useFavorites();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [shops, setShops] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [cartNotice, setCartNotice] = useState('');

  // Inline Cart Panel state (synced with real API)
  const [cartItems, setCartItems] = useState([]);
  const [cartBusyId, setCartBusyId] = useState(null);

  const resultsRef = useRef(null);
  const prevAccountIdRef = useRef(user?.accountId ?? null);

  useEffect(() => {
    if (!isCustomer && selectedCategory === 'FAVORITES') {
      setSelectedCategory(null);
    }
  }, [isCustomer, selectedCategory]);

  const fetchCart = useCallback(async () => {
    if (!user || user.role !== 'CUSTOMER') {
      setCartItems([]);
      return;
    }
    try {
      const res = await menuApi.getCart();
      const items = res.data?.items || [];
      setCartItems(items);
      syncHeaderCart(items, false);
    } catch {
      // Keep current cart state on transient error
    }
  }, [user]);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const store = USE_MOCK ? getMockAdminStore() : null;
    const formatShop = (s) => (USE_MOCK ? mergeShopWithMedia(s) : s);
    try {
      const [catRes, dishRes, shopRes] = await Promise.allSettled([
        menuApi.getCategories(),
        menuApi.getDishes({ limit: 50 }),
        menuApi.getShops
          ? menuApi.getShops({ limit: 50 })
          : Promise.resolve({ data: store ? store.shops : [] }),
      ]);

      if (catRes.status === 'fulfilled' && catRes.value?.data) {
        setCategories(catRes.value.data);
      } else if (USE_MOCK && store) {
        setCategories(store.categories);
      } else if (!silent) {
        setCategories([]);
      }

      if (dishRes.status === 'fulfilled' && dishRes.value?.data) {
        const rawDishes = dishRes.value.data;
        const list = Array.isArray(rawDishes) ? rawDishes : rawDishes.items || [];
        setDishes(list.filter((d) => !d.status || d.status === 'AVAILABLE'));
      } else if (USE_MOCK && store) {
        setDishes(store.dishes.filter((d) => d.status === 'AVAILABLE'));
      } else if (!silent) {
        setDishes([]);
      }

      if (shopRes.status === 'fulfilled' && shopRes.value?.data) {
        const rawShops = Array.isArray(shopRes.value.data)
          ? shopRes.value.data
          : shopRes.value.data.items || [];
        setShops(rawShops.filter((s) => s.status === 'OPEN').map(formatShop));
      } else if (USE_MOCK && store) {
        setShops(store.shops.filter((s) => s.status === 'OPEN').map(formatShop));
      } else if (!silent) {
        setShops([]);
      }
    } catch {
      if (USE_MOCK && store) {
        setCategories(store.categories);
        setDishes(store.dishes.filter((d) => d.status === 'AVAILABLE'));
        setShops(store.shops.filter((s) => s.status === 'OPEN').map(formatShop));
      } else if (!silent) {
        setCategories([]);
        setDishes([]);
        setShops([]);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(false);
    return subscribeShopUpdates(() => fetchData(true));
  }, [fetchData]);

  useRealtimeRefresh(
    ['dishes', 'categories', 'shops', 'restaurants', 'promotions', 'reviews'],
    () => fetchData(true)
  );
  useRealtimeRefresh(['cart', 'orders'], () => fetchCart());

  useEffect(() => {
    const currentAccountId = user?.accountId ?? null;
    if (prevAccountIdRef.current !== currentAccountId) {
      prevAccountIdRef.current = currentAccountId;
      fetchData(true);
    }
  }, [user?.accountId, fetchData]);

  useEffect(() => {
    fetchCart();
    const onCartUpdated = () => fetchCart();
    window.addEventListener('cart-updated', onCartUpdated);
    return () => window.removeEventListener('cart-updated', onCartUpdated);
  }, [fetchCart]);

  const handleAddToCart = async (dish, e) => {
    if (!user) {
      navigate('/login');
      return;
    }
    const catId = dish.category?.id ?? dish.categoryId ?? dish.DANH_MUCMaDanhMuc;
    const catObj = categories.find((c) => (c.id || c.MaDanhMuc) === catId);
    const categoryName = dish.category?.name || catObj?.name || catObj?.TenDanhMuc || '';
    triggerChibiFlyToCart(e, { ...dish, categoryName });

    try {
      await menuApi.addToCart({ dishId: dish.id, quantity: 1 });
      await fetchCart();
      setCartNotice(`Đã thêm "${dish.name}" vào giỏ hàng`);
      setTimeout(() => setCartNotice(''), 3000);
    } catch (err) {
      setCartNotice(err?.message || 'Không thể thêm vào giỏ. Lưu ý: Giỏ hàng chỉ chứa món từ 1 quán.');
      setTimeout(() => setCartNotice(''), 4000);
    }
  };

  const handleOrderNow = async (dish) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await menuApi.addToCart({ dishId: dish.id, quantity: 1 });
      await fetchCart();
      navigate('/checkout');
    } catch (err) {
      setCartNotice(err?.message || 'Không thể đặt hàng. Lưu ý: Giỏ hàng chỉ chứa món từ 1 quán.');
      setTimeout(() => setCartNotice(''), 4000);
    }
  };

  const handleUpdateQty = async (item, delta) => {
    if (cartBusyId) return;
    const nextQty = (Number(item.quantity) || 1) + delta;
    setCartBusyId(item.id);
    try {
      if (nextQty <= 0) {
        await menuApi.removeFromCart(item.id);
      } else {
        await menuApi.updateCartItem(item.id, nextQty);
      }
      await fetchCart();
    } catch (err) {
      setCartNotice(err?.message || 'Không thể cập nhật giỏ hàng');
      setTimeout(() => setCartNotice(''), 3500);
    } finally {
      setCartBusyId(null);
    }
  };

  const handleRemoveCartItem = async (itemId) => {
    if (cartBusyId) return;
    setCartBusyId(itemId);
    try {
      await menuApi.removeFromCart(itemId);
      await fetchCart();
    } catch (err) {
      setCartNotice(err?.message || 'Không thể xóa món khỏi giỏ');
      setTimeout(() => setCartNotice(''), 3500);
    } finally {
      setCartBusyId(null);
    }
  };

  const selectedCategorySet = useMemo(() => {
    if (!selectedCategory || selectedCategory === 'FAVORITES') return null;
    const ids = new Set([Number(selectedCategory)]);
    const walk = (nodes) => {
      (nodes || []).forEach((node) => {
        if (ids.has(Number(node.id)) || ids.has(Number(node.parentId))) {
          ids.add(Number(node.id));
        }
        if (Array.isArray(node.children) && node.children.length > 0) {
          if (ids.has(Number(node.id))) {
            const addAll = (kids) =>
              kids.forEach((k) => {
                ids.add(Number(k.id));
                if (k.children?.length) addAll(k.children);
              });
            addAll(node.children);
          } else {
            walk(node.children);
          }
        }
      });
    };
    walk(categories);
    return ids;
  }, [categories, selectedCategory]);

  const filteredDishes = useMemo(() => {
    const matched = dishes.filter((d) => {
      const dishId = Number(d.id ?? d.MaMonAn);
      const catId = Number(d.category?.id ?? d.categoryId ?? d.DANH_MUCMaDanhMuc);
      const matchCat =
        selectedCategory === 'FAVORITES'
          ? favoriteSet.has(dishId)
          : !selectedCategorySet || selectedCategorySet.has(catId);
      const matchSearch = !searchTerm.trim() || matchesQuery(d.name || d.TenMonAn || '', searchTerm);
      return matchCat && matchSearch;
    });
    return sortDishes(matched);
  }, [dishes, selectedCategory, selectedCategorySet, searchTerm, favoriteSet, sortDishes]);

  const handleSmartSearch = (term, dish) => {
    setSearchTerm(term);
    if (dish) setSelectedCategory(null);
    if (!term) return;
    requestAnimationFrame(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultsRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  };

  const cartTotalQty = cartItems.reduce((s, it) => s + (Number(it.quantity) || 1), 0);
  const cartTotalAmount = cartItems.reduce((s, it) => {
    const price = Number(it.dish?.price || it.price || 0);
    return s + price * (Number(it.quantity) || 1);
  }, 0);

  const activeCategoryName =
    selectedCategory === 'FAVORITES'
      ? 'Món ăn yêu thích'
      : selectedCategory
        ? categories.find((c) => (c.id || c.MaDanhMuc) === selectedCategory)?.name
        : null;

  return (
    <div className="space-y-7">
      {/* 1. Hero Banner trên nền xanh trời – mây nhẹ – món ăn & shipper áo xanh */}
      <section className="relative z-30 rounded-3xl border border-sky-100 shadow-[0_12px_36px_rgba(14,165,233,0.12)] bg-gradient-to-r from-[#EBF5FF] via-[#F2F9FF] to-[#E0F2FE]">
        <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
          <img
            src="/images/hero-sky-food.jpg"
            alt=""
            className="w-full h-full object-cover object-right"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F0F9FF] via-[#F0F9FF]/90 sm:via-[#F0F9FF]/75 to-transparent" />
        </div>

        <div className="relative z-10 px-6 sm:px-10 py-10 sm:py-14 max-w-2xl space-y-4">
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.15] text-slate-900">
            Đặt món <span className="text-[#0B74E5]">ngon</span>
            <br />
            Giao <span className="text-[#0B74E5]">tận nơi</span>
          </h1>
          <p className="text-sm sm:text-base font-medium text-slate-600">
            Nhanh chóng · Tiện lợi · Đậm vị
          </p>

          <div className="pt-2 max-w-lg">
            <SmartSearchBar
              value={searchTerm}
              onChange={setSearchTerm}
              onSearch={handleSmartSearch}
              dishes={dishes}
              placeholder="Tìm kiếm món ăn, nhà hàng..."
              showSubmitButton
              submitLabel="Tìm kiếm"
              size="lg"
            />
          </div>
        </div>
      </section>

      {cartNotice && (
        <div className="px-4 py-3 rounded-2xl bg-white border border-sky-200 shadow-[0_8px_24px_rgba(14,165,233,0.1)] text-slate-800 text-sm flex items-center justify-between gap-3">
          <span className="font-medium">{cartNotice}</span>
          <Link
            to="/cart"
            className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors"
          >
            Xem giỏ hàng
          </Link>
        </div>
      )}

      {/* 2. Thanh danh mục ngang dạng thẻ/icon bo tròn */}
      <section className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-4 sm:p-5">
        <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className="group flex flex-col items-center gap-2 shrink-0 min-w-[76px] cursor-pointer focus:outline-none"
          >
            <span
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors border ${
                selectedCategory === null
                  ? 'bg-[#0B74E5] border-[#0B74E5] text-white shadow-sm'
                  : 'bg-sky-50 border-sky-100 text-[#0284C7] group-hover:bg-sky-100'
              }`}
            >
              <LayoutGrid className="w-6 h-6" strokeWidth={1.8} />
            </span>
            <span
              className={`px-3 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === null
                  ? 'bg-[#0B74E5] text-white'
                  : 'text-slate-600 group-hover:text-[#0B74E5]'
              }`}
            >
              Tất cả
            </span>
          </button>

          {isCustomer && (
            <button
              type="button"
              onClick={() => setSelectedCategory('FAVORITES')}
              className="group flex flex-col items-center gap-2 shrink-0 min-w-[82px] cursor-pointer focus:outline-none"
            >
              <span
                className={`relative w-14 h-14 rounded-full flex items-center justify-center transition-colors border ${
                  selectedCategory === 'FAVORITES'
                    ? 'bg-[#F97316] border-[#F97316] text-white shadow-sm'
                    : 'bg-orange-50 border-orange-100 text-[#F97316] group-hover:bg-orange-100'
                }`}
              >
                <Heart
                  className="w-6 h-6"
                  fill={selectedCategory === 'FAVORITES' || favoriteCount > 0 ? 'currentColor' : 'none'}
                  strokeWidth={1.8}
                />
                {favoriteCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#0B74E5] text-white text-[10px] font-bold tabular-nums flex items-center justify-center shadow-xs">
                    {favoriteCount}
                  </span>
                )}
              </span>
              <span
                className={`px-3 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCategory === 'FAVORITES'
                    ? 'bg-[#F97316] text-white'
                    : 'text-slate-600 group-hover:text-[#F97316]'
                }`}
              >
                Yêu thích
              </span>
            </button>
          )}

          {categories.map((c) => {
            const catId = c.id || c.MaDanhMuc;
            const catName = c.name || c.TenDanhMuc;
            const active = selectedCategory === catId;
            const Icon = getCategoryIcon(c);
            return (
              <button
                type="button"
                key={catId}
                onClick={() => setSelectedCategory(catId)}
                className="group flex flex-col items-center gap-2 shrink-0 min-w-[82px] cursor-pointer focus:outline-none"
              >
                <span
                  className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors border ${
                    active
                      ? 'bg-[#0B74E5] border-[#0B74E5] text-white shadow-sm'
                      : 'bg-sky-50 border-sky-100 text-[#0284C7] group-hover:bg-sky-100'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={1.8} />
                </span>
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0B74E5] text-white'
                      : 'text-slate-600 group-hover:text-[#0B74E5]'
                  }`}
                >
                  {catName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Khu vực chính: Món ăn phổ biến (trái) + Panel Giỏ hàng (phải) */}
      <section ref={resultsRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-24">
        {/* Cột trái: Món ăn phổ biến */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center">
                {selectedCategory === 'FAVORITES' ? (
                  <Heart className="w-4 h-4 fill-current" strokeWidth={2} />
                ) : (
                  <Flame className="w-4 h-4" strokeWidth={2} />
                )}
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                {activeCategoryName || 'Món ăn phổ biến'}{' '}
                <span className="text-sm font-medium text-slate-400 tabular-nums">
                  ({filteredDishes.length})
                </span>
              </h2>
            </div>

            <Link
              to="/search"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7] transition-colors"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="rounded-2xl border border-sky-100 p-3 space-y-3">
                  <div className="aspect-[4/3] rounded-xl bg-sky-50" />
                  <div className="h-4 w-3/4 rounded bg-sky-50" />
                  <div className="h-4 w-1/2 rounded bg-sky-50" />
                </div>
              ))}
            </div>
          ) : filteredDishes.length === 0 ? (
            <div className="py-14 text-center rounded-2xl border border-dashed border-sky-200 bg-[#F8FBFF] space-y-2">
              <p className="text-sm font-medium text-slate-600">
                {selectedCategory === 'FAVORITES' && !searchTerm.trim()
                  ? 'Bạn chưa yêu thích món ăn nào. Hãy thả tim món ngon để đưa lên đầu danh sách!'
                  : 'Không tìm thấy món ăn phù hợp.'}
              </p>
              {(selectedCategory || searchTerm) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setSearchTerm('');
                  }}
                  className="text-xs font-semibold text-[#0B74E5] hover:underline cursor-pointer"
                >
                  Xem toàn bộ thực đơn
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDishes.map((dish) => (
                <GlassDishShowcaseCard
                  key={dish.id || dish.MaMonAn}
                  dish={dish}
                  onAddToCart={handleAddToCart}
                  onOrderNow={handleOrderNow}
                />
              ))}
            </div>
          )}
        </div>

        {/* Cột phải: Panel Giỏ hàng trực tiếp */}
        <aside className="lg:col-span-4 bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between pb-3 border-b border-sky-100">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#0B74E5]" strokeWidth={2} />
              <h2 className="text-base font-bold text-slate-900 tabular-nums">
                Giỏ hàng ({cartTotalQty})
              </h2>
            </div>
            <Link
              to="/cart"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7] transition-colors"
            >
              <span>Xem giỏ hàng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {!user ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0284C7] flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-[220px] mx-auto">
                Đăng nhập tài khoản khách hàng để thêm món và đặt giao tận nơi.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors"
              >
                Đăng nhập ngay
              </Link>
            </div>
          ) : user.role !== 'CUSTOMER' ? (
            <div className="py-8 text-center space-y-2 text-xs text-slate-500">
              <p>Giỏ hàng chỉ áp dụng cho tài khoản Khách hàng.</p>
            </div>
          ) : cartItems.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0284C7] flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <p className="text-sm font-medium text-slate-700">Giỏ hàng đang trống</p>
              <p className="text-xs text-slate-400">
                Chọn nút + Thêm ở bất kỳ món ngon nào bên cạnh để bắt đầu.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {cartItems.map((item) => {
                  const name = item.dish?.name || item.name || 'Món ăn';
                  const price = Number(item.dish?.price || item.price || 0);
                  const qty = Number(item.quantity) || 1;
                  const img = item.dish?.image || item.image || '';
                  const busy = cartBusyId === item.id;

                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 pb-3 border-b border-sky-50 last:border-b-0 last:pb-0"
                    >
                      <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {img ? (
                          <img src={img} alt={name} className="w-full h-full object-cover" />
                        ) : (
                          <UtensilsCrossed className="w-4 h-4 text-[#0284C7]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate" title={name}>
                          {name}
                        </div>
                        <div className="text-xs font-bold text-[#0B74E5] tabular-nums mt-0.5">
                          {formatMoney(price)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-full border border-sky-100 bg-sky-50/70 p-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateQty(item, -1)}
                            aria-label={`Giảm ${name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:text-[#0B74E5] disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <Minus className="w-3 h-3" strokeWidth={2.2} />
                          </button>
                          <span className="min-w-[20px] text-center text-xs font-semibold text-slate-900 tabular-nums">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUpdateQty(item, 1)}
                            aria-label={`Tăng ${name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-600 hover:bg-white hover:text-[#0B74E5] disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <Plus className="w-3 h-3" strokeWidth={2.2} />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemoveCartItem(item.id)}
                          aria-label={`Xóa ${name}`}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-sky-100 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-slate-700">Tổng cộng:</span>
                  <span className="text-lg font-extrabold text-[#0B74E5] tabular-nums">
                    {formatMoney(cartTotalAmount)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/checkout')}
                  className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Đặt hàng ngay</span>
                </button>
              </div>
            </>
          )}
        </aside>
      </section>

      {/* 4. Nhà hàng nổi bật đang mở cửa */}
      {shops.length > 0 && (
        <section id="restaurants" className="space-y-4 scroll-mt-24">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
                <Store className="w-4 h-4" strokeWidth={2} />
              </span>
              <h2 className="text-lg font-bold text-slate-900">Nhà hàng đang mở cửa</h2>
            </div>
            <Link
              to="/restaurants"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B74E5] hover:text-[#0284C7]"
            >
              <span>Khám phá thêm</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shops.map((shop) => (
              <ShopCard key={shop.id} shop={shop} />
            ))}
          </div>
        </section>
      )}

      {/* 5. Thanh cam kết dịch vụ & Banner khuyến mãi ngang màu xanh dương đậm */}
      <section id="promo" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch scroll-mt-24">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0B74E5] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" strokeWidth={2} />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Giao hàng nhanh</div>
              <div className="text-[11px] text-slate-500">Trong 30 phút</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0B74E5] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={2} />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Thanh toán an toàn</div>
              <div className="text-[11px] text-slate-500">VietQR & COD</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0B74E5] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" strokeWidth={2} />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Hỗ trợ 24/7</div>
              <div className="text-[11px] text-slate-500">Luôn bên bạn</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-sky-50 text-[#0B74E5] flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" strokeWidth={2} />
            </span>
            <div>
              <div className="text-xs font-bold text-slate-900">Nhiều ưu đãi</div>
              <div className="text-[11px] text-slate-500">Giá tốt mỗi ngày</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-r from-[#0B74E5] via-[#0284C7] to-[#2563EB] p-5 text-white shadow-[0_10px_28px_rgba(11,116,229,0.25)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-[#F97316] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Percent className="w-6 h-6" strokeWidth={2.25} />
            </span>
            <div>
              <div className="text-base sm:text-lg font-extrabold leading-tight">
                Miễn phí giao hàng
              </div>
              <div className="text-xs text-sky-100 mt-0.5">
                Áp dụng cho mọi đơn đặt món hôm nay
              </div>
            </div>
          </div>

          <Link
            to="/promotions"
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-[#0B74E5] hover:bg-sky-50 text-xs font-bold transition-colors shadow-xs"
          >
            <span>Săn ngay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
