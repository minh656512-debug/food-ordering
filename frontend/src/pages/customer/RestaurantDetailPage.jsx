import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Check, Copy, Loader2, Store, Ticket } from 'lucide-react';
import { USE_MOCK } from '../../api/axiosClient';
import { restaurantApi } from '../../api/restaurantApi';
import { getDishImageFallback, menuApi } from '../../api/menuApi';
import { promotionApi, setSelectedVoucherCode } from '../../api/promotionApi';
import { useAuth } from '../../hooks/useAuth';
import { useFavorites } from '../../hooks/useFavorites';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { ROLES } from '../../utils/constants';
import { matchesQuery } from '../../utils/searchUtils';
import { triggerChibiFlyToCart } from '../../utils/chibiCartAnimation';
import { mergeShopWithMedia, subscribeShopUpdates } from '../../utils/shopMediaStorage';
import { copyTextToClipboard } from '../../utils/clipboard';
import {
  clearAllDishPreferences,
  removeDishPreference,
  setDishPreference,
} from '../../utils/cartPreferences';
import RestaurantHero from '../../components/restaurant/RestaurantHero';
import RestaurantInfo from '../../components/restaurant/RestaurantInfo';
import RestaurantCategoryNav from '../../components/restaurant/RestaurantCategoryNav';
import RestaurantSearchBar from '../../components/restaurant/RestaurantSearchBar';
import RestaurantDishGrid from '../../components/restaurant/RestaurantDishGrid';
import DishDetailModal from '../../components/restaurant/DishDetailModal';
import RestaurantCartSidebar from '../../components/restaurant/RestaurantCartSidebar';
import RestaurantReviewSection from '../../components/restaurant/RestaurantReviewSection';
import StoreReviewsSection from '../../components/reviews/StoreReviewsSection';

const FOLLOW_STORAGE_KEY = 'foodorder_followed_restaurants';

const readFollowed = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(FOLLOW_STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

const syncHeaderCart = (items, pulse = false) => {
  const totalQty = (items || []).reduce((sum, it) => sum + (Number(it.quantity) || 1), 0);
  window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: totalQty, pulse } }));
};

function RestaurantPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-64 sm:h-80 rounded-3xl bg-white border border-sky-100" />
      <div className="h-24 rounded-2xl bg-white border border-sky-100" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          <div className="h-14 rounded-2xl bg-white border border-sky-100" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-64 rounded-2xl bg-white border border-sky-100" />
            ))}
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-4 h-72 rounded-3xl bg-white border border-sky-100" />
      </div>
    </div>
  );
}

const deriveCategoriesFromDishes = (dishList = []) => {
  const map = new Map();
  dishList.forEach((d) => {
    const catId = d.category?.id ?? d.categoryId;
    const catName = d.category?.name;
    if (!catId || !catName) return;
    const prev = map.get(catId) || { id: catId, name: catName, description: null, dishCount: 0 };
    prev.dishCount += 1;
    map.set(catId, prev);
  });
  return Array.from(map.values()).sort((a, b) => Number(a.id) - Number(b.id));
};

const buildFallbackShop = (shopSummary, dishList = []) => {
  const firstImg =
    dishList.map((d) => getDishImageFallback(d.id, d.image)).find(Boolean) || null;
  const availableCount = dishList.filter((d) => !d.status || d.status === 'AVAILABLE').length;
  return {
    id: shopSummary.id,
    name: shopSummary.name,
    address: shopSummary.address || '',
    phone: shopSummary.phone || null,
    description: shopSummary.description || '',
    openingHours: shopSummary.openingHours || null,
    status: shopSummary.status || 'OPEN',
    coverImage: shopSummary.coverImage || firstImg,
    logoImage: shopSummary.logoImage || firstImg,
    prepTime: shopSummary.prepTime || '15 - 25 phút',
    deliveryFee: Number(shopSummary.deliveryFee || 0),
    averageRating: Number(shopSummary.averageRating || 0),
    reviewCount: Number(shopSummary.reviewCount || 0),
    ratingDistribution: shopSummary.ratingDistribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    totalDishes: dishList.length,
    availableDishes: availableCount,
  };
};

export default function RestaurantDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { favoriteSet, isCustomer, sortDishes } = useFavorites();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const initialShop = location.state?.shop;

  const [restaurant, setRestaurant] = useState(null);
  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [popularDishes, setPopularDishes] = useState([]);
  const [reviewsData, setReviewsData] = useState(null);

  const [loadingPage, setLoadingPage] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [pageError, setPageError] = useState('');

  // Bộ lọc & sắp xếp
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [popularOnly, setPopularOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);

  // Tương tác UI
  const [isFollowed, setIsFollowed] = useState(() =>
    USE_MOCK ? readFollowed().includes(Number(id)) : false
  );
  const [followBusy, setFollowBusy] = useState(false);
  const [selectedDish, setSelectedDish] = useState(null);

  // Giỏ hàng đồng bộ & Voucher cửa hàng
  const [cartItems, setCartItems] = useState([]);
  const [busyItemId, setBusyItemId] = useState(null);
  const [switchShopModal, setSwitchShopModal] = useState(null);
  const [clearingShopCart, setClearingShopCart] = useState(false);
  const [storeVouchers, setStoreVouchers] = useState([]);
  const [copiedVoucherCode, setCopiedVoucherCode] = useState('');

  useEffect(() => {
    if (USE_MOCK) {
      setIsFollowed(readFollowed().includes(Number(id)));
      return;
    }
    if (!user || user.role !== ROLES.CUSTOMER) {
      setIsFollowed(false);
      return;
    }
    restaurantApi
      .getFollowedRestaurants()
      .then((res) => {
        const ids = res?.data?.shopIds || [];
        setIsFollowed(ids.map(Number).includes(Number(id)));
      })
      .catch(() => {});
  }, [id, user?.accountId, user?.role]);

  const fetchCart = useCallback(
    async (pulse = false) => {
      if (!user || user.role !== ROLES.CUSTOMER) {
        setCartItems([]);
        return [];
      }
      try {
        const res = await menuApi.getCart();
        const items = res.data?.items || [];
        setCartItems(items);
        syncHeaderCart(items, pulse);
        return items;
      } catch {
        return [];
      }
    },
    [user]
  );

  const fetchReviews = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingReviews(true);
    try {
      const res = await restaurantApi.getRestaurantReviews(id);
      setReviewsData(res.data || null);
    } catch {
      if (!silent) setReviewsData(null);
    } finally {
      if (!silent) setLoadingReviews(false);
    }
  }, [id]);

  useRealtimeRefresh(
    ['shops', 'restaurants', 'dishes', 'categories', 'promotions'],
    () => fetchRestaurantData({ silent: true })
  );
  useRealtimeRefresh(['reviews'], () => fetchReviews({ silent: true }));
  useRealtimeRefresh(['cart', 'orders'], () => fetchCart(false));

  const fetchRestaurantData = useCallback(
    async ({ silent = false, resetFiltersOnStart = false } = {}) => {
      if (!silent) setLoadingPage(true);
      if (resetFiltersOnStart) {
        setPageError('');
        setActiveCategory('ALL');
        setKeyword('');
        setSortBy('popular');
        setPopularOnly(false);
        setInStockOnly(false);
      }

      const previewShop =
        initialShop && Number(initialShop.id) === Number(id) ? initialShop : null;
      if (!silent) {
        if (previewShop) {
          setRestaurant(buildFallbackShop(previewShop, []));
        } else {
          setRestaurant(null);
        }
      }

      try {
        const [shopSettled, catSettled, dishSettled, popSettled] = await Promise.allSettled([
          restaurantApi.getRestaurantById(id),
          restaurantApi.getRestaurantCategories(id),
          restaurantApi.getRestaurantDishes(id),
          restaurantApi.getRestaurantPopularDishes(id, { limit: 6 }),
        ]);

        const loadedDishes =
          dishSettled.status === 'fulfilled' && Array.isArray(dishSettled.value?.data)
            ? dishSettled.value.data
            : [];

        let loadedShop =
          shopSettled.status === 'fulfilled' ? shopSettled.value?.data || null : null;

        if (!loadedShop && previewShop) {
          loadedShop = buildFallbackShop(previewShop, loadedDishes);
        }

        if (!loadedShop) {
          if (!silent) {
            const reason = shopSettled.status === 'rejected' ? shopSettled.reason : null;
            setPageError(reason?.message || 'Không tìm thấy nhà hàng hoặc nhà hàng chưa hoạt động.');
          }
          return;
        }

        const rawCategories =
          catSettled.status === 'fulfilled' && Array.isArray(catSettled.value?.data)
            ? catSettled.value.data
            : [];
        const resolvedCategories =
          rawCategories.length > 0 ? rawCategories : deriveCategoriesFromDishes(loadedDishes);

        const rawPopular =
          popSettled.status === 'fulfilled' && Array.isArray(popSettled.value?.data)
            ? popSettled.value.data
            : [];
        const resolvedPopular =
          rawPopular.length > 0
            ? rawPopular
            : loadedDishes.filter((d) => !d.status || d.status === 'AVAILABLE').slice(0, 6);

        setPageError('');
        setRestaurant(loadedShop);
        if (!USE_MOCK && typeof loadedShop.isFollowed === 'boolean') {
          setIsFollowed(loadedShop.isFollowed);
        }
        setCategories(resolvedCategories);
        setDishes(loadedDishes);
        setPopularDishes(resolvedPopular);
      } catch (err) {
        if (!silent) {
          setPageError(err?.message || 'Không tìm thấy nhà hàng hoặc nhà hàng chưa hoạt động.');
        }
      } finally {
        if (!silent) setLoadingPage(false);
      }
    },
    [id, initialShop]
  );

  useEffect(() => {
    fetchRestaurantData({ silent: false, resetFiltersOnStart: true });
    fetchReviews();
    fetchCart(false);
    promotionApi
      .getPromotions({ shopId: id, fundingSource: 'STORE' })
      .then((res) => setStoreVouchers(res?.data?.storeVouchers || res?.data?.items || []))
      .catch(() => setStoreVouchers([]));

    return subscribeShopUpdates(() => {
      fetchRestaurantData({ silent: true, resetFiltersOnStart: false });
      fetchReviews();
    });
  }, [fetchRestaurantData, fetchReviews, fetchCart]);

  const effectiveRestaurant = useMemo(() => {
    if (!restaurant) return null;
    const withMedia = USE_MOCK ? mergeShopWithMedia(restaurant) : restaurant;
    const firstImg =
      dishes.map((d) => getDishImageFallback(d.id, d.image)).find(Boolean) || null;
    const availableCount =
      dishes.length > 0
        ? dishes.filter((d) => !d.status || d.status === 'AVAILABLE').length
        : withMedia.availableDishes ?? 0;
    const reviewSummary = reviewsData?.summary;
    const reviewCount =
      withMedia.reviewCount > 0
        ? withMedia.reviewCount
        : reviewSummary?.totalReviews ?? 0;
    const averageRating =
      withMedia.reviewCount > 0
        ? withMedia.averageRating
        : reviewSummary?.averageRating ?? 0;

    return {
      ...withMedia,
      coverImage: withMedia.cover || withMedia.coverImage || firstImg,
      logoImage: withMedia.avatar || withMedia.logoImage || withMedia.cover || firstImg,
      totalDishes: dishes.length > 0 ? dishes.length : withMedia.totalDishes ?? 0,
      availableDishes: availableCount,
      reviewCount,
      averageRating,
    };
  }, [restaurant, dishes, reviewsData]);

  useEffect(() => {
    const onCartUpdated = () => fetchCart(false);
    window.addEventListener('cart-updated', onCartUpdated);
    return () => window.removeEventListener('cart-updated', onCartUpdated);
  }, [fetchCart]);

  const filteredDishes = useMemo(() => {
    let rows = [...dishes];

    if (activeCategory === 'FAVORITES') {
      rows = rows.filter((d) => favoriteSet.has(Number(d.id)));
    } else if (activeCategory === 'POPULAR') {
      rows = rows.filter((d) => d.isPopular);
    } else if (activeCategory !== 'ALL') {
      rows = rows.filter((d) => String(d.categoryId || d.category?.id) === String(activeCategory));
    }

    if (popularOnly) {
      rows = rows.filter((d) => d.isPopular);
    }
    if (inStockOnly) {
      rows = rows.filter((d) => d.status === 'AVAILABLE');
    }
    if (keyword.trim()) {
      rows = rows.filter(
        (d) =>
          matchesQuery(d.name, keyword) ||
          matchesQuery(d.description, keyword) ||
          matchesQuery(d.category?.name, keyword)
      );
    }

    if (sortBy === 'price_asc') {
      rows.sort((a, b) => Number(a.price) - Number(b.price) || a.id - b.id);
    } else if (sortBy === 'price_desc') {
      rows.sort((a, b) => Number(b.price) - Number(a.price) || a.id - b.id);
    } else if (sortBy === 'newest') {
      rows.sort((a, b) => b.id - a.id);
    } else {
      rows.sort(
        (a, b) =>
          (b.soldCount || 0) - (a.soldCount || 0) ||
          (b.ratingAvg || 0) - (a.ratingAvg || 0) ||
          a.id - b.id
      );
    }

    return sortDishes(rows);
  }, [dishes, activeCategory, popularOnly, inStockOnly, keyword, sortBy, favoriteSet, sortDishes]);

  useEffect(() => {
    if (!isCustomer && activeCategory === 'FAVORITES') {
      setActiveCategory('ALL');
    }
  }, [isCustomer, activeCategory]);

  const favoriteShopDishes = useMemo(
    () => sortDishes(dishes.filter((d) => favoriteSet.has(Number(d.id)))),
    [dishes, favoriteSet, sortDishes]
  );

  const sortedPopularDishes = useMemo(
    () => sortDishes(popularDishes),
    [popularDishes, sortDishes]
  );

  const isFiltering =
    activeCategory !== 'ALL' ||
    Boolean(keyword.trim()) ||
    popularOnly ||
    inStockOnly ||
    sortBy !== 'popular';

  const handleSelectCategory = (catKey) => {
    setActiveCategory(catKey);
    if (catKey === 'ALL') {
      document.getElementById('restaurant-menu-top')?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
      return;
    }
    if (catKey === 'FAVORITES') {
      const el = document.getElementById('cat-favorites');
      if (el) {
        el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
      return;
    }
    if (catKey === 'POPULAR') {
      const el = document.getElementById('cat-popular');
      if (el) {
        el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
      return;
    }
    const targetEl = document.getElementById(`cat-${catKey}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const resetFilters = () => {
    setActiveCategory('ALL');
    setKeyword('');
    setSortBy('popular');
    setPopularOnly(false);
    setInStockOnly(false);
  };

  const handleToggleFollow = async () => {
    if (followBusy) return;
    if (!USE_MOCK) {
      if (!user) {
        toast?.info?.('Vui lòng đăng nhập để theo dõi nhà hàng');
        navigate('/login');
        return;
      }
      if (user.role !== ROLES.CUSTOMER) {
        toast?.error?.('Chỉ tài khoản khách hàng mới có thể theo dõi nhà hàng');
        return;
      }
    }
    setFollowBusy(true);
    try {
      const res = await restaurantApi.toggleFollowRestaurant(id);
      const nextFollowed =
        typeof res?.data?.isFollowed === 'boolean' ? res.data.isFollowed : !isFollowed;
      setIsFollowed(nextFollowed);
      setRestaurant((prev) =>
        prev
          ? {
              ...prev,
              isFollowed: nextFollowed,
              ...(typeof res?.data?.followerCount === 'number'
                ? { followerCount: res.data.followerCount }
                : {}),
            }
          : prev
      );
      toast?.success?.(
        nextFollowed
          ? `Đã theo dõi ${restaurant?.name || 'nhà hàng'}`
          : `Đã bỏ theo dõi ${restaurant?.name || 'nhà hàng'}`
      );
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể cập nhật trạng thái theo dõi');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: restaurant?.name || 'FoodOrder VN', url });
        return;
      }
    } catch {
      // Fallback sang sao chép liên kết
    }
    const ok = await copyTextToClipboard(url);
    if (ok) {
      toast?.success?.('Đã sao chép liên kết nhà hàng');
    } else {
      toast?.info?.('Hãy sao chép đường dẫn trên thanh trình duyệt để chia sẻ');
    }
  };

  const handleJumpToReviews = () => {
    document.getElementById('restaurant-reviews')?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const executeAddPayload = async ({ dish, quantity = 1, options = [], note = '', addons = [], triggerEl }) => {
    await menuApi.addToCart({ dishId: dish.id, quantity });
    if (options.length > 0 || note) {
      setDishPreference(dish.id, { options, note });
    }
    for (const addon of addons) {
      await menuApi.addToCart({ dishId: addon.id, quantity: 1 });
    }
    if (triggerEl) {
      triggerChibiFlyToCart(triggerEl, {
        ...dish,
        categoryName: dish.category?.name || '',
      });
    }
    await fetchCart(true);
    window.dispatchEvent(new Event('cart-updated'));
    toast?.success?.(
      addons.length > 0
        ? `Đã thêm "${dish.name}" và ${addons.length} món kèm vào giỏ`
        : `Đã thêm "${dish.name}" vào giỏ hàng`
    );
  };

  const attemptAddToCart = async (payload) => {
    if (!user) {
      toast?.info?.('Vui lòng đăng nhập để thêm món vào giỏ hàng');
      navigate('/login');
      return;
    }
    if (user.role !== ROLES.CUSTOMER) {
      toast?.error?.('Chỉ tài khoản khách hàng mới dùng được giỏ hàng');
      return;
    }
    if (restaurant?.status !== 'OPEN') {
      toast?.error?.('Nhà hàng hiện đang đóng cửa, chưa thể nhận đơn');
      return;
    }

    const existingShopId = cartItems[0]?.dish?.shopId || cartItems[0]?.dish?.shop?.id;
    const existingShopName =
      cartItems[0]?.dish?.shop?.name || `Nhà hàng #${existingShopId || ''}`;
    if (existingShopId && Number(existingShopId) !== Number(id)) {
      setSwitchShopModal({
        existingShopId,
        existingShopName,
        pendingPayload: payload,
      });
      return;
    }

    try {
      await executeAddPayload(payload);
    } catch (err) {
      if (err?.errorCode === 'INVALID_SHOP' || err?.status === 409) {
        if (err?.errorCode === 'INVALID_SHOP') {
          setSwitchShopModal({
            existingShopId: existingShopId || null,
            existingShopName,
            pendingPayload: payload,
          });
          return;
        }
      }
      toast?.error?.(err?.message || 'Không thể thêm món vào giỏ hàng');
    }
  };

  const handleConfirmSwitchShop = async () => {
    if (!switchShopModal || clearingShopCart) return;
    setClearingShopCart(true);
    try {
      await menuApi.clearCart();
      clearAllDishPreferences();
      const pending = switchShopModal.pendingPayload;
      setSwitchShopModal(null);
      await executeAddPayload(pending);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể đổi giỏ hàng sang nhà hàng mới');
    } finally {
      setClearingShopCart(false);
    }
  };

  const handleUpdateQty = async (item, delta) => {
    if (busyItemId) return;
    const nextQty = (Number(item.quantity) || 1) + delta;
    setBusyItemId(item.id);
    try {
      if (nextQty <= 0) {
        await menuApi.removeFromCart(item.id);
        removeDishPreference(item.dishId || item.dish?.id);
      } else {
        await menuApi.updateCartItem(item.id, nextQty);
      }
      await fetchCart(true);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể cập nhật số lượng món');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemoveItem = async (item) => {
    if (busyItemId) return;
    setBusyItemId(item.id);
    try {
      await menuApi.removeFromCart(item.id);
      removeDishPreference(item.dishId || item.dish?.id);
      await fetchCart(true);
    } catch (err) {
      toast?.error?.(err?.message || 'Xóa món thất bại');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleClearCart = async () => {
    try {
      await menuApi.clearCart();
      clearAllDishPreferences();
      await fetchCart(false);
      toast?.info?.('Đã làm trống giỏ hàng');
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể xóa giỏ hàng');
    }
  };

  const handleSubmitReview = async (payload) => {
    try {
      await restaurantApi.createRestaurantReview(id, payload);
      toast?.success?.('Cảm ơn bạn đã gửi đánh giá');
      const [shopRes] = await Promise.all([
        restaurantApi.getRestaurantById(id),
        fetchReviews(),
      ]);
      if (shopRes?.data) setRestaurant(shopRes.data);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể gửi đánh giá');
    }
  };

  if (loadingPage) {
    return <RestaurantPageSkeleton />;
  }

  if (pageError || !effectiveRestaurant) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
          <Store className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Không tìm thấy nhà hàng</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          {pageError || 'Nhà hàng không tồn tại hoặc hiện chưa được phê duyệt hoạt động.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Về trang chủ</span>
          </Link>
          <Link
            to="/restaurants"
            className="inline-flex items-center px-5 py-2.5 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            Khám phá nhà hàng khác
          </Link>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-6 pb-24 lg:pb-0"
    >
      <RestaurantHero
        restaurant={effectiveRestaurant}
        isFollowed={isFollowed}
        onToggleFollow={handleToggleFollow}
        onJumpToReviews={handleJumpToReviews}
        onShare={handleShare}
      />

      <RestaurantInfo restaurant={effectiveRestaurant} />

      {storeVouchers.length > 0 && (
        <section className="rounded-2xl border border-sky-100 bg-white p-4 sm:p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <Ticket className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Voucher của cửa hàng</h2>
                <p className="text-[11px] text-slate-500">
                  Ưu đãi do {effectiveRestaurant.name} tài trợ — có thể kết hợp thêm 1 voucher sàn khi thanh toán.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {storeVouchers.map((v) => {
              const isCopied = copiedVoucherCode === v.code;
              return (
                <div
                  key={v.id}
                  className="rounded-xl border border-amber-200/80 bg-[#FFFDF7] p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                        {v.code}
                      </span>
                      <span className="text-[10px] font-semibold text-amber-700">Voucher cửa hàng</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">{v.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Đơn tối thiểu {(v.minOrderValue || 0).toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        copyTextToClipboard(v.code);
                        setCopiedVoucherCode(v.code);
                        setSelectedVoucherCode(v.code, 'STORE');
                        toast?.success?.(`Đã sao chép & chọn mã ${v.code}`);
                        setTimeout(() => setCopiedVoucherCode(''), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0878DF] hover:bg-[#0868C5] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopied ? 'Đã chọn' : 'Dùng mã'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div id="restaurant-menu-top" className="scroll-mt-24 space-y-5">
        <RestaurantCategoryNav
          categories={categories}
          totalCount={dishes.length}
          popularCount={popularDishes.length}
          favoriteCount={favoriteShopDishes.length}
          showFavoritesTab={isCustomer}
          activeCategory={activeCategory}
          onSelectCategory={handleSelectCategory}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <RestaurantSearchBar
              keyword={keyword}
              onKeywordChange={setKeyword}
              sortBy={sortBy}
              onSortChange={setSortBy}
              popularOnly={popularOnly}
              onTogglePopular={() => setPopularOnly((v) => !v)}
              inStockOnly={inStockOnly}
              onToggleInStock={() => setInStockOnly((v) => !v)}
            />

            <RestaurantDishGrid
              dishes={filteredDishes}
              favoriteDishes={favoriteShopDishes}
              popularDishes={sortedPopularDishes}
              categories={categories}
              restaurantOpen={restaurant.status === 'OPEN'}
              isFiltering={isFiltering}
              activeCategory={activeCategory}
              onSelectDish={(dish) => setSelectedDish(dish)}
              onQuickAdd={(dish, e) =>
                attemptAddToCart({ dish, quantity: 1, triggerEl: e?.currentTarget })
              }
              onResetFilters={resetFilters}
            />
          </div>

          <RestaurantCartSidebar
            restaurantId={restaurant.id}
            user={user}
            cartItems={cartItems}
            busyItemId={busyItemId}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onClearCart={handleClearCart}
            onCheckout={() => navigate('/checkout')}
          />
        </div>
      </div>

      <RestaurantReviewSection
        reviewsData={reviewsData}
        loading={loadingReviews}
        user={user}
        onSubmitReview={handleSubmitReview}
      />

      <StoreReviewsSection shopId={id} />

      {/* Modal chi tiết món ăn */}
      <DishDetailModal
        dish={selectedDish}
        open={!!selectedDish}
        restaurantOpen={restaurant.status === 'OPEN'}
        shopDishes={dishes}
        onClose={() => setSelectedDish(null)}
        onConfirmAdd={attemptAddToCart}
      />

      {/* Modal xác nhận đổi nhà hàng trong giỏ */}
      {switchShopModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Tạo giỏ hàng mới tại {restaurant.name}?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Giỏ hàng hiện tại của bạn đang chứa món từ{' '}
                  <strong>{switchShopModal.existingShopName}</strong>. Mỗi đơn hàng chỉ hỗ trợ đặt từ một nhà hàng.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={clearingShopCart}
                onClick={() => setSwitchShopModal(null)}
                className="px-4 py-2 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Giữ giỏ hàng cũ
              </button>
              <button
                type="button"
                disabled={clearingShopCart}
                onClick={handleConfirmSwitchShop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {clearingShopCart && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Xóa giỏ cũ & thêm món mới</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
