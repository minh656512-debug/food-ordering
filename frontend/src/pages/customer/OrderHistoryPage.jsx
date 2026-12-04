import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { formatMoney } from '../../utils/formatMoney';
import OrdersSpiritCanvas from '../../components/customer/OrdersSpiritCanvas';

function JadeCornerOrnament({ className = '' }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={`pointer-events-none absolute w-6 h-6 text-amber-600/65 group-hover:text-amber-500 transition-colors duration-300 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M2 24V7.5C2 4.46 4.46 2 7.5 2H24"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M6.5 18.5V9.5C6.5 7.84 7.84 6.5 9.5 6.5H18.5"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <circle cx="9.5" cy="9.5" r="1.3" fill="currentColor" />
    </svg>
  );
}

const STATUS_MAP = {
  PENDING: {
    text: 'Chờ xác nhận',
    color:
      'bg-amber-500/15 text-amber-800 border border-amber-400/75 shadow-[0_0_12px_rgba(245,158,11,0.28)]'
  },
  CONFIRMED: {
    text: 'Đã xác nhận',
    color:
      'bg-sky-500/15 text-sky-800 border border-sky-400/75 shadow-[0_0_12px_rgba(14,165,233,0.28)]'
  },
  PREPARING: {
    text: 'Đang chuẩn bị',
    color:
      'bg-orange-500/15 text-orange-800 border border-orange-400/75 shadow-[0_0_12px_rgba(249,115,22,0.28)]'
  },
  DELIVERING: {
    text: 'Đang giao',
    color:
      'bg-indigo-500/15 text-indigo-800 border border-indigo-400/80 shadow-[0_0_14px_rgba(99,102,241,0.34)]',
    pulseDot: 'bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.95)]'
  },
  COMPLETED: {
    text: 'Đã hoàn tất',
    color:
      'bg-emerald-500/15 text-emerald-800 border border-emerald-400/80 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
  },
  CANCELLED: {
    text: 'Đã hủy',
    color:
      'bg-rose-500/15 text-rose-800 border border-rose-400/80 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
  },
  REJECTED: {
    text: 'Bị từ chối',
    color:
      'bg-slate-400/20 text-slate-700 border border-slate-400/75 shadow-[0_0_10px_rgba(148,163,184,0.28)]'
  }
};

function statusBadge(status) {
  const s = STATUS_MAP[status] || {
    text: status,
    color: 'bg-slate-400/15 text-slate-800 border border-slate-300/75'
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-xs ${s.color}`}
    >
      {s.pulseDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full animate-pulse motion-reduce:animate-none ${s.pulseDot}`}
          aria-hidden="true"
        />
      )}
      <span>{s.text}</span>
    </span>
  );
}

function JadeOrderCard({ order, index, reducedMotion }) {
  const cardRef = useRef(null);
  const glareRef = useRef(null);

  const canTilt =
    !reducedMotion &&
    typeof window !== 'undefined' &&
    !window.matchMedia('(pointer: coarse)').matches &&
    window.innerWidth >= 768;

  const handleMouseEnter = () => {
    if (!canTilt || !cardRef.current) return;
    cardRef.current.style.transitionDuration = '140ms';
  };

  const handleMouseMove = (e) => {
    if (!canTilt || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const rotateY = ((px - 0.5) * 10).toFixed(2);
    const rotateX = ((0.5 - py) * 10).toFixed(2);

    cardRef.current.style.transform = `translate3d(0, -4px, 0) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;

    if (glareRef.current) {
      glareRef.current.style.opacity = '1';
      glareRef.current.style.background = `radial-gradient(280px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255, 251, 235, 0.5), rgba(251, 191, 36, 0.14) 45%, transparent 72%)`;
    }
  };

  const handleMouseLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transitionDuration = '420ms';
      cardRef.current.style.transform = 'translate3d(0, 0px, 0) rotateX(0deg) rotateY(0deg)';
    }
    if (glareRef.current) {
      glareRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      className={reducedMotion ? '' : 'orders-stagger-item'}
      style={{
        perspective: '1100px',
        animationDelay: reducedMotion ? undefined : `${Math.min(index * 80, 640)}ms`
      }}
    >
      <Link
        ref={cardRef}
        to={`/orders/${order.id}`}
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="jade-card group relative w-full h-auto block overflow-hidden bg-[#fffaf0]/85 backdrop-blur-xl border border-amber-300/70 hover:border-amber-400 rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.22)] hover:shadow-[0_18px_42px_rgba(0,0,0,0.32),0_0_26px_rgba(251,191,36,0.38)] p-5 sm:p-6 transition-[border-color,box-shadow,transform] ease-out will-change-transform space-y-3"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Viền chỉ đôi cổ trang mờ bên trong ngọc giản */}
        <span
          className="pointer-events-none absolute inset-[5px] rounded-xl border border-amber-400/25 group-hover:border-amber-400/50 transition-colors duration-300"
          aria-hidden="true"
        />

        {/* Họa tiết 4 góc cổ trang màu vàng kim */}
        <JadeCornerOrnament className="top-2 left-2" />
        <JadeCornerOrnament className="top-2 right-2 -scale-x-100" />
        <JadeCornerOrnament className="bottom-2 left-2 -scale-y-100" />
        <JadeCornerOrnament className="bottom-2 right-2 -scale-100" />

        {/* Ánh sáng phản chiếu theo con trỏ chuột */}
        <span
          ref={glareRef}
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
          aria-hidden="true"
        />

        {/* Vệt shimmer lướt ngang mặt thẻ khi hover */}
        {!reducedMotion && (
          <span className="jade-shimmer pointer-events-none" aria-hidden="true" />
        )}

        <div className="relative flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-black text-stone-900 text-sm sm:text-base tracking-tight">
              Đơn hàng #{order.id}
            </span>
            {statusBadge(order.status)}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-black text-[#c2410c] text-base sm:text-lg drop-shadow-[0_1px_2px_rgba(251,191,36,0.25)]">
              {formatMoney(order.totalAmount)}
            </span>
            <ChevronRight
              className="w-4 h-4 text-amber-600/70 group-hover:text-amber-700 group-hover:translate-x-0.5 transition-all"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="relative text-xs sm:text-[13px] text-stone-600 flex flex-wrap gap-x-5 gap-y-1.5 leading-relaxed">
          <span>
            Quán: <strong className="text-stone-900 font-semibold">{order.shop?.name || 'Quán ăn'}</strong>
          </span>
          <span className="break-words">Giao đến: {order.deliveryAddress}</span>
          <span>
            Ngày đặt: {order.createdAt ? new Date(order.createdAt).toLocaleDateString('vi-VN') : ''}
          </span>
        </div>
      </Link>
    </div>
  );
}

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const bgParallaxRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Mouse Parallax mượt cho nền tiên cảnh /images/orders-bg.png
  useEffect(() => {
    const el = bgParallaxRef.current;
    if (!el) return undefined;

    const isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    if (reducedMotion || isCoarsePointer) {
      el.style.transform = '';
      return undefined;
    }

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const handleMove = (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetX = -nx * 30;
      targetY = -ny * 20;
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.07;
      currentY += (targetY - currentY) * 0.07;
      el.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseleave', handleLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseleave', handleLeave);
      el.style.transform = '';
    };
  }, [reducedMotion]);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await orderApi.getMyOrders();
      setOrders(res.data?.items || res.data || []);
    } catch (err) {
      setError(err?.message || 'Không thể tải lịch sử đơn hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  return (
    <div className="relative flex-1 w-full pt-20">
      <style>{`
        @keyframes ordersKenBurns {
          0%   { transform: scale(1); }
          100% { transform: scale(1.07); }
        }
        @keyframes ordersCardEnter {
          0% {
            opacity: 0;
            transform: translate3d(0, 22px, 0);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .orders-ken-burns {
          animation: ordersKenBurns 24s ease-in-out infinite alternate;
          will-change: transform;
        }
        .orders-stagger-item {
          opacity: 0;
          animation: ordersCardEnter 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
          will-change: transform, opacity;
        }
        .jade-shimmer {
          position: absolute;
          top: -20%;
          bottom: -20%;
          left: -55%;
          width: 45%;
          transform: skewX(-18deg) translateX(0);
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.55) 45%,
            rgba(254, 243, 199, 0.72) 55%,
            transparent 100%
          );
          opacity: 0;
        }
        .jade-card:hover .jade-shimmer {
          opacity: 1;
          transform: skewX(-18deg) translateX(420%);
          transition: transform 820ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
        }
        @media (prefers-reduced-motion: reduce) {
          .orders-ken-burns,
          .orders-stagger-item {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
          .jade-card:hover .jade-shimmer {
            display: none;
          }
        }
      `}</style>

      {/* Lớp nền tiên cảnh 3D (Ken Burns 24s + Mouse Parallax mượt mà) */}
      <div
        className="fixed inset-0 w-full h-full -z-20 overflow-hidden pointer-events-none select-none"
        aria-hidden="true"
      >
        <div ref={bgParallaxRef} className="absolute -inset-6 will-change-transform">
          <img
            src="/images/orders-bg.png"
            alt=""
            className="w-full h-full object-cover orders-ken-burns pointer-events-none select-none"
          />
        </div>
      </div>

      {/* Lớp phủ gradient ấm mỏng giúp chữ trắng ngọc & vàng kim luôn sắc nét */}
      <div
        className="fixed inset-0 -z-10 pointer-events-none bg-gradient-to-b from-black/35 via-amber-950/20 to-black/45"
        aria-hidden="true"
      />

      {/* Lớp Canvas linh khí vàng, cánh lá thu & đèn trời bay chậm */}
      <OrdersSpiritCanvas />

      {/* Nội dung chính co dãn linh hoạt */}
      <div className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-amber-50 tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
              Lịch sử đơn hàng
            </h1>
            <p className="text-xs sm:text-sm text-amber-100/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)]">
              Xem và theo dõi tất cả các đơn bạn đã đặt
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center px-4 py-2 rounded-full bg-amber-950/45 hover:bg-amber-900/55 backdrop-blur-md border border-amber-300/60 hover:border-amber-200 text-xs font-bold text-amber-100 hover:text-white shadow-[0_4px_18px_rgba(245,158,11,0.2)] hover:shadow-[0_0_24px_rgba(253,224,71,0.55)] hover:-translate-y-0.5 transition-all duration-300"
          >
            + Đặt món mới
          </Link>
        </div>

        {error && (
          <div className="p-4 bg-rose-50/90 backdrop-blur-md border border-rose-300 text-rose-700 rounded-2xl text-sm shadow-lg">
            {error}
          </div>
        )}

        {loading ? (
          <div className="w-full h-auto bg-[#fffaf0]/85 backdrop-blur-xl border border-amber-300/70 rounded-2xl p-12 text-center text-stone-600 font-medium shadow-[0_8px_30px_rgba(0,0,0,0.22)]">
            Đang tải danh sách đơn hàng...
          </div>
        ) : orders.length === 0 ? (
          <div className="relative group w-full h-auto bg-[#fffaf0]/85 backdrop-blur-xl border border-amber-300/70 rounded-3xl p-12 text-center space-y-3 shadow-[0_8px_30px_rgba(0,0,0,0.22)] overflow-hidden">
            <span
              className="pointer-events-none absolute inset-[6px] rounded-[20px] border border-amber-400/25"
              aria-hidden="true"
            />
            <JadeCornerOrnament className="top-3 left-3" />
            <JadeCornerOrnament className="top-3 right-3 -scale-x-100" />
            <JadeCornerOrnament className="bottom-3 left-3 -scale-y-100" />
            <JadeCornerOrnament className="bottom-3 right-3 -scale-100" />

            <div className="relative text-4xl">📦</div>
            <h2 className="relative text-base font-bold text-stone-900">
              Bạn chưa có đơn hàng nào
            </h2>
            <p className="relative text-xs text-stone-600">
              Hãy đặt ngay món ngon đầu tiên để thưởng thức nhé!
            </p>
            <Link
              to="/"
              className="relative inline-block mt-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white rounded-xl text-xs font-bold shadow-[0_6px_18px_rgba(234,88,12,0.35)] hover:shadow-[0_8px_24px_rgba(245,158,11,0.5)] hover:-translate-y-0.5 transition-all duration-200"
            >
              Xem thực đơn ngay
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((o, idx) => (
              <JadeOrderCard
                key={o.id}
                order={o}
                index={idx}
                reducedMotion={reducedMotion}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
