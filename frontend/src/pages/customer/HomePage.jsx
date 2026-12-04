import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { menuApi } from '../../api/menuApi';
import { initialMockDb } from '../../mocks/mockDatabase';
import { triggerChibiFlyToCart } from '../../utils/chibiCartAnimation';
import { useAuth } from '../../hooks/useAuth';
import GlassDishShowcaseCard from '../../components/common/GlassDishShowcaseCard';
import SmartSearchBar from '../../components/common/SmartSearchBar';
import { matchesQuery } from '../../utils/searchUtils';

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [cartNotice, setCartNotice] = useState('');
  const resultsRef = useRef(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [catRes, dishRes] = await Promise.allSettled([
          menuApi.getCategories(),
          menuApi.getDishes({ limit: 50 })
        ]);

        if (catRes.status === 'fulfilled' && catRes.value?.data) {
          setCategories(catRes.value.data);
        } else {
          setCategories(initialMockDb.categories);
        }

        if (dishRes.status === 'fulfilled' && dishRes.value?.data) {
          const rawDishes = dishRes.value.data;
          setDishes(Array.isArray(rawDishes) ? rawDishes : (rawDishes.items || []));
        } else {
          setDishes(initialMockDb.dishes);
        }
      } catch {
        setCategories(initialMockDb.categories);
        setDishes(initialMockDb.dishes);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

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
      setCartNotice(`Đã thêm "${dish.name}" vào giỏ hàng`);
      setTimeout(() => setCartNotice(''), 3000);
    } catch (err) {
      setCartNotice(err?.message || 'Không thể thêm vào giỏ. Chú ý: Giỏ chỉ chứa món từ 1 quán ăn.');
      setTimeout(() => setCartNotice(''), 4000);
    }
  };

  // Đặt hàng ngay: thêm món vào giỏ và chuyển thẳng sang trang thanh toán (/checkout)
  const handleOrderNow = async (dish) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await menuApi.addToCart({ dishId: dish.id, quantity: 1 });
      navigate('/checkout');
    } catch (err) {
      setCartNotice(err?.message || 'Không thể đặt hàng. Chú ý: Giỏ chỉ chứa món từ 1 quán ăn.');
      setTimeout(() => setCartNotice(''), 4000);
    }
  };

  const filteredDishes = dishes.filter((d) => {
    const catId = d.category?.id ?? d.categoryId ?? d.DANH_MUCMaDanhMuc;
    const matchCat = !selectedCategory || catId === selectedCategory;
    // Lọc không phân biệt hoa thường & dấu tiếng Việt (đồng bộ với gợi ý Autocomplete)
    const matchSearch = !searchTerm.trim() || matchesQuery(d.name || d.TenMonAn || '', searchTerm);
    return matchCat && matchSearch;
  });

  // Chọn gợi ý / lịch sử / Enter: lọc lưới món theo từ khóa và cuộn mượt tới khu vực kết quả
  const handleSmartSearch = (term, dish) => {
    setSearchTerm(term);
    if (dish) setSelectedCategory(null);
    if (!term) return;
    requestAnimationFrame(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultsRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  };

  return (
    <div className="space-y-8 pt-2 pb-6">
      {/* 3. Hero Banner cam + Thanh tìm kiếm kính mờ 3D phát sáng ánh kim */}
      {/* Không dùng overflow-hidden ở khung ngoài để dropdown gợi ý tràn ra ngoài banner */}
      <div className="rounded-3xl p-7 sm:p-9 text-white relative z-30 border border-amber-200/40 shadow-[0_22px_55px_rgba(0,0,0,0.55)] bg-orange-600">
        <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
          <div
            className="absolute inset-0 bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: "url('/bartner.png')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#221208]/75 via-[#612708]/40 to-transparent" />
        </div>

        <div className="relative z-10 max-w-xl space-y-3.5">
          <span className="inline-block px-3.5 py-1 rounded-full bg-black/30 border border-amber-200/35 text-xs font-semibold text-amber-100 backdrop-blur-sm">
            Giao hàng nhanh 24/7
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-white drop-shadow-md">
            Món ngon chuẩn vị, giao tận cửa nhà bạn
          </h1>
          <p className="text-amber-50/90 text-sm drop-shadow-xs">
            Thưởng thức hàng trăm món cơm tấm, bún phở, trà sữa từ các quán ăn uy tín nhất.
          </p>

          {/* Thanh tìm kiếm thông minh kính mờ 3D viền vàng kim (gợi ý theo ký tự + lịch sử) */}
          <div className="pt-2">
            <div className="relative max-w-md p-[1px]">
              <SmartSearchBar
                value={searchTerm}
                onChange={setSearchTerm}
                onSearch={handleSmartSearch}
                dishes={dishes}
              />
            </div>
          </div>
        </div>
      </div>

      {cartNotice && (
        <div className="p-4 rounded-2xl bg-[#241914]/90 backdrop-blur-md border border-amber-300/40 text-amber-50 font-medium text-sm flex items-center justify-between shadow-xl">
          <span>{cartNotice}</span>
          <Link
            to="/cart"
            className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 rounded-full text-xs font-semibold text-white hover:from-amber-400 hover:to-orange-500 transition-colors"
          >
            Xem giỏ hàng
          </Link>
        </div>
      )}

      {/* 4. Danh mục món ăn (Pill kính mờ tối viền vàng kim) */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-white drop-shadow-sm">Danh mục món ăn</h2>
        <div className="flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className={`px-5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer ${
              selectedCategory === null
                ? 'bg-[#1a2234]/85 border-2 border-amber-300 text-white shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                : 'bg-black/40 backdrop-blur-sm border border-amber-200/35 text-amber-50/90 hover:bg-amber-950/55 hover:border-amber-300/75'
            }`}
          >
            Tất cả món
          </button>
          {categories.map((c) => {
            const catId = c.id || c.MaDanhMuc;
            const active = selectedCategory === catId;
            return (
              <button
                type="button"
                key={catId}
                onClick={() => setSelectedCategory(catId)}
                className={`px-5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                  active
                    ? 'bg-[#1a2234]/85 border-2 border-amber-300 text-white shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                    : 'bg-black/40 backdrop-blur-sm border border-amber-200/35 text-amber-50/90 hover:bg-amber-950/55 hover:border-amber-300/75'
                }`}
              >
                {c.name || c.TenDanhMuc}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Món ngon nổi bật (Lưới Tủ Kính 3D Lấp Lánh) */}
      <div ref={resultsRef} className="space-y-4 scroll-mt-24">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white drop-shadow-sm">
            {selectedCategory ? 'Món ăn theo danh mục' : 'Món ngon nổi bật'} ({filteredDishes.length})
          </h2>
        </div>

        {loading ? (
          <div className="text-center py-14 rounded-2xl bg-black/35 backdrop-blur-md border border-amber-200/20 text-amber-100/80 text-sm">
            Đang tải danh sách món ăn...
          </div>
        ) : filteredDishes.length === 0 ? (
          <div className="text-center py-14 rounded-2xl bg-black/35 backdrop-blur-md border border-amber-200/20 text-amber-100/80 text-sm">
            Không tìm thấy món ăn phù hợp.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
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
    </div>
  );
}
