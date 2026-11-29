import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { ShoppingCart } from 'lucide-react';
import { formatMoney } from '../../utils/formatMoney';

// Listener dùng chung toàn trang cho hiệu ứng món ăn đung đưa theo chuột (tối ưu hiệu năng 1 listener duy nhất)
const globalSwaySubscribers = new Set();
let globalMouseAttached = false;
let idleResetTimer = null;

function ensureGlobalSwayListener() {
  if (globalMouseAttached || typeof window === 'undefined') return;
  globalMouseAttached = true;

  let lastX = window.innerWidth / 2;
  let lastY = window.innerHeight / 2;

  const onMove = (e) => {
    if (window.innerWidth < 768) return;
    const vx = Math.max(-45, Math.min(45, e.clientX - lastX));
    const vy = Math.max(-45, Math.min(45, e.clientY - lastY));
    lastX = e.clientX;
    lastY = e.clientY;

    const normX = (e.clientX / window.innerWidth - 0.5) * 2;
    const normY = (e.clientY / window.innerHeight - 0.5) * 2;

    globalSwaySubscribers.forEach((cb) => cb(normX, normY, vx, vy));

    if (idleResetTimer) clearTimeout(idleResetTimer);
    idleResetTimer = setTimeout(() => {
      // Khi chuột dừng di chuyển, đung đưa nhẹ rồi trở về trạng thái cân bằng
      globalSwaySubscribers.forEach((cb) => cb(0, 0, 0, 0));
    }, 180);
  };

  window.addEventListener('mousemove', onMove, { passive: true });
}

const SPRING_CARD = { stiffness: 190, damping: 16, mass: 0.75 };
const SPRING_DISH = { stiffness: 155, damping: 11, mass: 0.65 };

/**
 * Thẻ món ăn dạng Tủ Kính 3D Lấp Lánh (Sparkling 3D Glass Display Showcase)
 * - Khung kim loại vàng kim, đèn spotlight rọi từ 2 góc trên xuống đĩa thức ăn, bệ sáng & vệt shimmer khi hover.
 * - Hiệu ứng đung đưa đàn hồi 3D (Sway & Spring) khi di chuyển chuột trên trang hoặc rê trực tiếp vào tủ kính.
 * - Giữ nguyên toàn bộ logic điều hướng chi tiết món & thêm vào giỏ hàng (kèm hiệu ứng Chibi bay vào giỏ).
 */
export default function GlassDishShowcaseCard({
  dish,
  onAddToCart,
  onOrderNow,
  showMeta = false
}) {
  const [imgError, setImgError] = useState(false);
  const [hovered, setHovered] = useState(false);

  const dishId = dish.id || dish.MaMonAn;
  const dishName = dish.name || dish.TenMonAn;
  const dishImage = dish.image || dish.HinhAnh;
  const dishPrice = dish.price ?? dish.GiaBan ?? 0;

  // Motion values cho khung tủ kính 3D
  const rawCardRx = useMotionValue(0);
  const rawCardRy = useMotionValue(0);
  const rawCardRz = useMotionValue(0);
  const cardRx = useSpring(rawCardRx, SPRING_CARD);
  const cardRy = useSpring(rawCardRy, SPRING_CARD);
  const cardRz = useSpring(rawCardRz, SPRING_CARD);

  // Motion values riêng cho đĩa món ăn bên trong tủ (parallax nội bộ & đung đưa lò xo)
  const rawDishX = useMotionValue(0);
  const rawDishY = useMotionValue(0);
  const rawDishRz = useMotionValue(0);
  const dishX = useSpring(rawDishX, SPRING_DISH);
  const dishY = useSpring(rawDishY, SPRING_DISH);
  const dishRz = useSpring(rawDishRz, SPRING_DISH);

  // Đăng ký nhận chuyển động chuột toàn trang để đĩa món ăn đung đưa mềm mại ngay cả khi chưa hover trực tiếp
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    ensureGlobalSwayListener();
    const handler = (normX, normY, vx, vy) => {
      if (hovered) return;
      // Đung đưa nhẹ nhàng theo quán tính chuột
      rawDishX.set(normX * 4.5 + vx * 0.1);
      rawDishY.set(normY * 3.0 + vy * 0.08);
      rawDishRz.set(Math.max(-4.5, Math.min(4.5, vx * 0.14 + normX * 1.4)));
      rawCardRy.set(normX * 2.2);
      rawCardRx.set(-normY * 1.6);
      rawCardRz.set(Math.max(-1.2, Math.min(1.2, vx * 0.03)));
    };
    globalSwaySubscribers.add(handler);
    return () => {
      globalSwaySubscribers.delete(handler);
    };
  }, [hovered, rawCardRx, rawCardRy, rawCardRz, rawDishX, rawDishY, rawDishRz]);

  const handleMouseMove = useCallback(
    (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width - 0.5; // [-0.5, 0.5]
      const relY = (e.clientY - rect.top) / rect.height - 0.5;

      // Khung tủ kính nghiêng 3D theo góc nhìn chuột
      rawCardRy.set(relX * 15);
      rawCardRx.set(-relY * 13);
      rawCardRz.set(relX * 2.2);

      // Đĩa món ăn bên trong đung đưa mạnh hơn tạo chiều sâu parallax nội bộ
      rawDishX.set(relX * 14);
      rawDishY.set(relY * 10);
      rawDishRz.set(relX * 7.5);
    },
    [rawCardRx, rawCardRy, rawCardRz, rawDishX, rawDishY, rawDishRz]
  );

  const handleMouseEnter = useCallback(() => {
    setHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setHovered(false);
    // Đàn hồi lò xo mềm mại trở về vị trí cân bằng
    rawCardRx.set(0);
    rawCardRy.set(0);
    rawCardRz.set(0);
    rawDishX.set(0);
    rawDishY.set(0);
    rawDishRz.set(0);
  }, [rawCardRx, rawCardRy, rawCardRz, rawDishX, rawDishY, rawDishRz]);

  return (
    <div style={{ perspective: '1000px' }} className="h-full">
      <motion.div
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: cardRx,
          rotateY: cardRy,
          rotateZ: cardRz,
          transformStyle: 'preserve-3d'
        }}
        className="group relative h-full flex flex-col justify-between rounded-2xl border-[1.5px] border-amber-300/70 bg-gradient-to-b from-amber-100/20 via-[#2a1d15]/55 to-black/65 backdrop-blur-md shadow-[0_14px_34px_rgba(0,0,0,0.5)] hover:border-amber-200 hover:shadow-[0_18px_42px_rgba(245,158,11,0.28)] transition-[border-color,box-shadow] duration-300 overflow-hidden"
      >
        {/* Viền phát sáng mặt kính trong */}
        <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-amber-100/25 z-20" />

        {/* Vệt sáng lấp lánh quét qua mặt kính (Glass Shimmer) khi hover */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl">
          <div className="absolute -inset-y-8 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-amber-100/35 to-transparent opacity-0 group-hover:opacity-100 group-hover:translate-x-[360%] transition-all duration-700 ease-out" />
        </div>

        {/* PHẦN TRÊN: KHOANG TỦ KÍNH TRƯNG BÀY 3D */}
        <Link
          to={`/dishes/${dishId}`}
          className="relative block h-48 overflow-hidden bg-gradient-to-b from-amber-200/15 via-amber-950/20 to-[#1f1510]/60"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Khung sâu 3D giả lập mặt sau tủ kính (3D Vitrine Inner Frame) */}
          <div className="pointer-events-none absolute inset-2.5 border border-amber-200/20 rounded-xl" />
          <div className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-r border-b border-amber-200/30 origin-top-left rotate-45 translate-x-0.5 -translate-y-0.5 opacity-60" />
          <div className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-l border-b border-amber-200/30 origin-top-right -rotate-45 -translate-x-0.5 -translate-y-0.5 opacity-60" />

          {/* Đèn rọi Spotlight vàng ấm từ 2 góc trên chiếu xuống món ăn */}
          <div
            className={`pointer-events-none absolute -top-2 left-2 w-28 h-40 origin-top-left -rotate-[22deg] transition-opacity duration-300 ${
              hovered ? 'opacity-95' : 'opacity-65'
            }`}
            style={{
              background:
                'linear-gradient(180deg, rgba(254, 240, 138, 0.55) 0%, rgba(251, 191, 36, 0.16) 52%, transparent 100%)',
              clipPath: 'polygon(18% 0%, 42% 0%, 100% 100%, 0% 100%)'
            }}
          />
          <div
            className={`pointer-events-none absolute -top-2 right-2 w-28 h-40 origin-top-right rotate-[22deg] transition-opacity duration-300 ${
              hovered ? 'opacity-95' : 'opacity-65'
            }`}
            style={{
              background:
                'linear-gradient(180deg, rgba(254, 240, 138, 0.55) 0%, rgba(251, 191, 36, 0.16) 52%, transparent 100%)',
              clipPath: 'polygon(58% 0%, 82% 0%, 100% 100%, 0% 100%)'
            }}
          />

          {/* Bóng đèn LED rọi nhỏ gắn 2 góc tủ */}
          <span className="pointer-events-none absolute top-2 left-2.5 w-2.5 h-2.5 rounded-full bg-amber-100 shadow-[0_0_12px_4px_rgba(253,224,71,0.85)]" />
          <span className="pointer-events-none absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full bg-amber-100 shadow-[0_0_12px_4px_rgba(253,224,71,0.85)]" />

          {/* Tia sao lấp lánh nhỏ trên viền kính */}
          <svg
            className={`pointer-events-none absolute top-1.5 right-6 w-3.5 h-3.5 text-amber-100 transition-all duration-300 ${
              hovered ? 'opacity-100 scale-125' : 'opacity-50 scale-100'
            }`}
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5Z" />
          </svg>

          {/* Ánh sáng mặt kính phản chiếu chéo nhẹ */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.04) 36%, transparent 55%)'
            }}
          />

          {/* Đế đèn phát sáng trưng bày dưới đĩa thức ăn */}
          <div
            className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-36 h-6 rounded-full transition-all duration-300 ${
              hovered ? 'opacity-100 scale-105' : 'opacity-80 scale-100'
            }`}
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(254, 240, 138, 0.72) 0%, rgba(251, 191, 36, 0.28) 52%, transparent 78%)',
              boxShadow: '0 0 18px rgba(251, 191, 36, 0.35)'
            }}
          />

          {/* ĐĨA MÓN ĂN TRƯNG BÀY BÊN TRONG TỦ KÍNH (ĐUNG ĐƯA LÒ XO 3D) */}
          <div className="relative z-10 w-full h-full flex items-center justify-center p-4">
            <motion.div
              style={{
                x: dishX,
                y: dishY,
                rotateZ: dishRz,
                transform: 'translateZ(26px)'
              }}
              className="relative w-32 h-32 rounded-full p-1 bg-gradient-to-b from-amber-100/90 via-white/80 to-amber-300/70 shadow-[0_14px_26px_rgba(0,0,0,0.55)] ring-1 ring-amber-200/80"
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-amber-950/60 flex items-center justify-center">
                {dishImage && !imgError ? (
                  <img
                    src={dishImage}
                    alt={dishName}
                    loading="lazy"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <span className="text-xs font-medium text-amber-100/80 px-2 text-center">
                    {dishName}
                  </span>
                )}
              </div>
            </motion.div>
          </div>
        </Link>

        {/* PHẦN CHÂN TỦ: TÊN MÓN, GIÁ TIỀN, NÚT ĐẶT HÀNG & ICON GIỎ HÀNG */}
        <div className="relative z-10 flex-1 flex flex-col justify-between bg-gradient-to-b from-[#f8eedc]/95 to-[#ead5b2]/90 backdrop-blur-md border-t border-amber-300/80 p-3.5 space-y-3">
          <div className="space-y-1">
            {showMeta && (dish.category || dish.shop) && (
              <div className="flex items-center gap-1.5 text-[10px] text-amber-950/75">
                {dish.category && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-900/10 border border-amber-900/15 font-semibold text-amber-950">
                    {dish.category.name}
                  </span>
                )}
                {dish.shop && <span className="truncate">{dish.shop.name}</span>}
              </div>
            )}
            <Link
              to={`/dishes/${dishId}`}
              className="block font-bold text-slate-900 hover:text-orange-700 text-sm leading-snug line-clamp-1 transition-colors"
              title={dishName}
            >
              {dishName}
            </Link>
            <div className="font-mono font-extrabold text-orange-700 text-sm tabular-nums">
              {formatMoney(dishPrice)}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={(e) => (onOrderNow ? onOrderNow(dish, e) : onAddToCart?.(dish, e))}
              className="flex-1 py-2 px-3 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-semibold shadow-[0_4px_14px_rgba(234,88,12,0.38)] hover:shadow-[0_6px_18px_rgba(245,158,11,0.55)] transition-all duration-200 cursor-pointer"
            >
              Đặt hàng
            </button>
            <button
              type="button"
              onClick={(e) => onAddToCart?.(dish, e)}
              aria-label={`Thêm ${dishName} vào giỏ hàng`}
              title="Thêm vào giỏ hàng"
              className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-500 text-white shadow-[0_4px_12px_rgba(234,88,12,0.38)] hover:shadow-[0_0_16px_rgba(251,191,36,0.65)] flex items-center justify-center shrink-0 transition-all duration-200 cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
