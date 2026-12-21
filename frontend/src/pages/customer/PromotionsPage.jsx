import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, Sparkles, Ticket, X } from 'lucide-react';
import { promotionApi, setSelectedVoucherCode } from '../../api/promotionApi';
import { menuApi } from '../../api/menuApi';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { ROLES } from '../../utils/constants';
import { matchesQuery } from '../../utils/searchUtils';
import { copyTextToClipboard } from '../../utils/clipboard';
import PromotionBanner from '../../components/promotions/PromotionBanner';
import PromotionCategoryBar from '../../components/promotions/PromotionCategoryBar';
import VoucherCard from '../../components/promotions/VoucherCard';
import VoucherDetailModal from '../../components/promotions/VoucherDetailModal';
import RestaurantPromoSection from '../../components/promotions/RestaurantPromoSection';
import ExpiringSoonSection from '../../components/promotions/ExpiringSoonSection';
import MyVouchersSection from '../../components/promotions/MyVouchersSection';

const matchesPromoCategory = (item, category) => {
  if (!category || category === 'ALL') return true;
  if (category === 'PLATFORM') return item.fundingSource === 'PLATFORM';
  if (category === 'STORE') return item.fundingSource === 'STORE';
  if (category === 'VOUCHER') {
    return ['PERCENTAGE', 'FIXED_AMOUNT', 'NEW_USER'].includes(item.promotionType);
  }
  if (category === 'FREE_SHIPPING') return item.promotionType === 'FREE_SHIPPING';
  if (category === 'COMBO') return item.promotionType === 'COMBO_DISCOUNT';
  if (category === 'DISH') {
    return (
      item.promotionType === 'DISH_DISCOUNT' ||
      item.dishId !== null ||
      (item.applicableDishIds || []).length > 0
    );
  }
  if (category === 'RESTAURANT') return item.fundingSource === 'STORE' || item.shopId !== null;
  if (category === 'SAVED') return Boolean(item.isSaved);
  return true;
};

function VoucherSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="h-60 rounded-2xl border border-[#E4EFF8] bg-white p-5 space-y-3 animate-pulse"
        >
          <div className="flex justify-between">
            <div className="h-8 w-28 rounded-xl bg-[#EAF6FF]" />
            <div className="h-6 w-24 rounded-full bg-[#F4FAFF]" />
          </div>
          <div className="h-5 w-3/4 rounded bg-[#F4FAFF]" />
          <div className="h-20 rounded-xl bg-[#F4FAFF]" />
          <div className="flex justify-between pt-2">
            <div className="h-8 w-24 rounded-full bg-[#EAF6FF]" />
            <div className="h-8 w-24 rounded-full bg-[#F4FAFF]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PromotionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [promotionsData, setPromotionsData] = useState({
    items: [],
    expiringSoon: [],
    restaurantPromotions: [],
    totalActive: 0,
  });
  const [myVouchers, setMyVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMine, setLoadingMine] = useState(false);

  const [activeCategory, setActiveCategory] = useState('ALL');
  const [keyword, setKeyword] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [selectedVoucher, setSelectedVoucher] = useState(null);

  const loadPromotions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await promotionApi.getPromotions();
      setPromotionsData(
        res?.data || { items: [], expiringSoon: [], restaurantPromotions: [], totalActive: 0 }
      );
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể tải danh sách ưu đãi');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  const loadMyVouchers = useCallback(async () => {
    if (!user || user.role !== ROLES.CUSTOMER) {
      setMyVouchers([]);
      return;
    }
    setLoadingMine(true);
    try {
      const res = await promotionApi.getMyVouchers();
      setMyVouchers(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setMyVouchers([]);
    } finally {
      setLoadingMine(false);
    }
  }, [user]);

  useEffect(() => {
    loadPromotions(false);
  }, [loadPromotions]);

  useEffect(() => {
    loadMyVouchers();
  }, [loadMyVouchers]);

  useRealtimeRefresh(['promotions', 'vouchers'], () => {
    loadPromotions(true);
    loadMyVouchers();
  });

  const filteredVouchers = useMemo(() => {
    const base = promotionsData.items || [];
    return base.filter((item) => {
      if (!matchesPromoCategory(item, activeCategory)) return false;
      if (keyword.trim()) {
        return (
          matchesQuery(item.name, keyword) ||
          matchesQuery(item.code, keyword) ||
          matchesQuery(item.description, keyword) ||
          matchesQuery(item.shop?.name, keyword)
        );
      }
      return true;
    });
  }, [promotionsData.items, activeCategory, keyword]);

  const handleExplore = () => {
    document.getElementById('voucher-list')?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const handleCopy = async (code) => {
    await copyTextToClipboard(code);
    setCopiedCode(code);
    toast?.success?.(`Đã sao chép mã ${code}`);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? '' : prev)), 2000);
  };

  const handleSaveVoucher = async (voucher) => {
    if (!user) {
      toast?.info?.('Vui lòng đăng nhập để lưu voucher');
      navigate('/login');
      return;
    }
    if (user.role !== ROLES.CUSTOMER) {
      toast?.error?.('Chỉ tài khoản khách hàng mới có thể lưu voucher');
      return;
    }
    if (savingId) return;
    setSavingId(voucher.id);
    try {
      const res = await promotionApi.saveVoucher(voucher.id);
      const savedDto = res?.data;
      toast?.success?.(`Đã lưu mã ${voucher.code} vào ví voucher`);
      if (savedDto && selectedVoucher?.id === voucher.id) {
        setSelectedVoucher(savedDto);
      }
      await Promise.all([loadPromotions(true), loadMyVouchers()]);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể lưu voucher');
    } finally {
      setSavingId(null);
    }
  };

  const handleRemoveSaved = async (voucher) => {
    try {
      await promotionApi.deleteMyVoucher(voucher.userVoucherId || voucher.id);
      toast?.info?.(`Đã gỡ mã ${voucher.code} khỏi danh sách đã lưu`);
      await Promise.all([loadPromotions(true), loadMyVouchers()]);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể gỡ voucher');
    }
  };

  const handleUseNow = async (voucher) => {
    setSelectedVoucherCode(voucher.code, voucher.fundingSource);
    toast?.info?.(`Đã chọn mã ${voucher.code}. Đang chuyển tới bước đặt món...`);

    if (user?.role === ROLES.CUSTOMER) {
      try {
        const cartRes = await menuApi.getCart();
        const items = cartRes?.data?.items || [];
        if (items.length > 0) {
          const cartShopId = items[0]?.dish?.shopId || items[0]?.dish?.shop?.id;
          const shopMatch = !voucher.shopId || Number(cartShopId) === Number(voucher.shopId);
          const dishMatch =
            !voucher.dishId ||
            items.some((it) => Number(it.dishId || it.dish?.id) === Number(voucher.dishId));
          if (shopMatch && dishMatch) {
            navigate('/checkout');
            return;
          }
        }
      } catch {
        // Bỏ qua lỗi giỏ hàng và điều hướng theo ngữ cảnh voucher
      }
    }

    if (voucher.shopId) {
      navigate(`/restaurants/${voucher.shopId}`);
      return;
    }
    if (voucher.dishId) {
      navigate(`/dishes/${voucher.dishId}`);
      return;
    }
    navigate('/search');
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="space-y-7"
    >
      {/* 1. Banner khuyến mãi lớn */}
      <PromotionBanner
        onExplore={handleExplore}
        activeCount={promotionsData.totalActive || 0}
      />

      {/* 2. Thanh danh mục ưu đãi */}
      <PromotionCategoryBar
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
      />

      {/* 3. Khi chọn "Voucher của tôi" hiển thị nổi bật ngay đầu */}
      {activeCategory === 'SAVED' && (
        <MyVouchersSection
          user={user}
          myVouchers={myVouchers}
          loading={loadingMine}
          copiedCode={copiedCode}
          onSelectDetail={setSelectedVoucher}
          onCopy={handleCopy}
          onUseNow={handleUseNow}
          onRemoveSaved={handleRemoveSaved}
        />
      )}

      {/* 4. Khu vực Voucher dành cho bạn */}
      {activeCategory !== 'SAVED' && (
        <section id="voucher-list" className="scroll-mt-24 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#EAF6FF] border border-[#E4EFF8] text-[#0878DF] flex items-center justify-center">
                <Sparkles className="w-4 h-4" strokeWidth={2} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#111827]">
                  Voucher dành cho bạn{' '}
                  <span className="text-sm font-medium text-[#64748B] tabular-nums">
                    ({filteredVouchers.length})
                  </span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Lưu mã vào ví hoặc nhấn &quot;Sử dụng ngay&quot; để áp dụng khi thanh toán.
                </p>
              </div>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#64748B] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                aria-label="Tìm mã hoặc tên ưu đãi"
                placeholder="Tìm mã voucher hoặc tên ưu đãi..."
                className="w-full pl-10 pr-9 py-2.5 rounded-full border border-[#E4EFF8] bg-white text-sm text-[#111827] placeholder-[#64748B]/70 outline-none focus:border-[#0878DF] focus:ring-2 focus:ring-[#EAF6FF]"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  aria-label="Xóa tìm kiếm ưu đãi"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#111827] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <VoucherSkeletonGrid />
          ) : filteredVouchers.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E4EFF8] py-14 px-6 text-center space-y-3">
              <Ticket className="w-9 h-9 mx-auto text-[#16A6D8]" strokeWidth={1.6} />
              <h3 className="text-base font-bold text-[#111827]">
                Không tìm thấy ưu đãi phù hợp
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B] max-w-sm mx-auto">
                Hãy thử chọn danh mục khác hoặc xóa từ khóa tìm kiếm để xem toàn bộ ưu đãi đang mở.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('ALL');
                  setKeyword('');
                }}
                className="inline-flex items-center px-5 py-2 rounded-full bg-[#0878DF] hover:bg-[#0868C5] text-white text-xs font-semibold cursor-pointer"
              >
                Xem tất cả ưu đãi
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVouchers.map((voucher) => (
                <VoucherCard
                  key={voucher.id}
                  voucher={voucher}
                  copiedCode={copiedCode}
                  savingId={savingId}
                  onSelectDetail={setSelectedVoucher}
                  onSave={handleSaveVoucher}
                  onCopy={handleCopy}
                  onUseNow={handleUseNow}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. Khu vực Ưu đãi nhà hàng */}
      {(activeCategory === 'ALL' || activeCategory === 'RESTAURANT') && (
        <RestaurantPromoSection promotions={promotionsData.restaurantPromotions || []} />
      )}

      {/* 6. Khu vực Ưu đãi sắp kết thúc */}
      {activeCategory === 'ALL' && (
        <ExpiringSoonSection
          vouchers={promotionsData.expiringSoon || []}
          onUseNow={handleUseNow}
          onSelectDetail={setSelectedVoucher}
        />
      )}

      {/* 7. Khu vực Voucher của tôi (khi xem ở chế độ Tất cả) */}
      {activeCategory !== 'SAVED' && (
        <MyVouchersSection
          user={user}
          myVouchers={myVouchers}
          loading={loadingMine}
          copiedCode={copiedCode}
          onSelectDetail={setSelectedVoucher}
          onCopy={handleCopy}
          onUseNow={handleUseNow}
          onRemoveSaved={handleRemoveSaved}
        />
      )}

      {/* Modal chi tiết voucher */}
      <VoucherDetailModal
        voucher={selectedVoucher}
        open={Boolean(selectedVoucher)}
        copiedCode={copiedCode}
        savingId={savingId}
        onClose={() => setSelectedVoucher(null)}
        onSave={handleSaveVoucher}
        onCopy={handleCopy}
        onUseNow={handleUseNow}
      />
    </motion.div>
  );
}
