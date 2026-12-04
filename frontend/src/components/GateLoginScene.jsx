import React, { useEffect, useRef } from 'react';
import SpiritTunnelCanvas from './SpiritTunnelCanvas';

/**
 * Không gian 3D Cổng Tiên Cảnh cho màn hình Đăng nhập.
 * phase: "idle" | "activating" | "opening" | "tunnel" | "flash"
 */
export default function GateLoginScene({ phase = 'idle', children }) {
  const parallaxRef = useRef(null);

  const isIdle = phase === 'idle';
  const isActivating = phase === 'activating';
  const isOpeningOrBeyond = phase === 'opening' || phase === 'tunnel' || phase === 'flash';
  const isTunnel = phase === 'tunnel' || phase === 'flash';
  const isFlash = phase === 'flash';

  // Mouse Parallax mượt nhẹ khi đang ở pha idle
  useEffect(() => {
    const el = parallaxRef.current;
    if (!el) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;

    if (!isIdle || reduceMotion || isCoarse) {
      el.style.transform = 'translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg)';
      return undefined;
    }

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const handleMove = (e) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetX = nx;
      targetY = ny;
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.065;
      curY += (targetY - curY) * 0.065;
      const tx = (-curX * 18).toFixed(2);
      const ty = (-curY * 12).toFixed(2);
      const ry = (curX * 2.4).toFixed(2);
      const rx = (-curY * 1.8).toFixed(2);
      el.style.transform = `translate3d(${tx}px, ${ty}px, 0px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseleave', handleLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseleave', handleLeave);
    };
  }, [isIdle]);

  return (
    <div
      className="relative w-full flex-1 min-h-screen flex items-center justify-center overflow-hidden bg-[#120c08] select-none"
      style={{ perspective: '1400px' }}
    >
      {/* Container camera 3D: phóng to scale(3.4) trong 950ms ở pha tunnel để lao xuyên cổng */}
      <div
        className="absolute inset-0 z-0 pointer-events-none will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: isTunnel ? 'scale(3.4)' : 'scale(1)',
          transition: 'transform 950ms cubic-bezier(0.22, 1, 0.08, 1)',
        }}
        aria-hidden="true"
      >
        {/* Lớp parallax chuột khi idle */}
        <div
          ref={parallaxRef}
          className="absolute -inset-4 will-change-transform"
          style={{
            perspective: '1400px',
            transformStyle: 'preserve-3d',
          }}
        >
          {/* 1. Lớp nền sau: Cổng Tiên Cảnh đang mở */}
          <img
            src="/images/gate-open.png"
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* 2. Hào quang vàng bừng sáng tại khe giữa cổng (activating & opening) */}
          <div
            className="absolute inset-0 transition-opacity duration-500 ease-out"
            style={{
              opacity: isTunnel ? 0.92 : isOpeningOrBeyond ? 0.95 : isActivating ? 0.8 : 0.14,
              background:
                'radial-gradient(ellipse 36% 62% at 50% 52%, rgba(254, 240, 138, 0.95) 0%, rgba(253, 224, 71, 0.72) 28%, rgba(245, 158, 11, 0.3) 56%, transparent 78%)',
            }}
          />

          {/* Tia sáng dọc ngay đường ghép hai cánh cổng */}
          <div
            className="absolute top-[18%] bottom-[12%] left-1/2 -translate-x-1/2 rounded-full transition-all duration-500 ease-out"
            style={{
              width: isActivating ? '18px' : isOpeningOrBeyond ? '56px' : '2px',
              opacity: isTunnel ? 0 : isActivating || isOpeningOrBeyond ? 0.95 : 0.35,
              background:
                'linear-gradient(180deg, transparent 0%, #FEF08A 25%, #FFFFFF 50%, #FDE047 75%, transparent 100%)',
              filter: isActivating ? 'blur(5px)' : 'blur(12px)',
            }}
          />

          {/* 3a. Cánh cổng trái 3D */}
          <div
            className="absolute inset-0 will-change-transform"
            style={{
              clipPath: 'inset(0 50% 0 0)',
              transformOrigin: '26% 50%',
              transform: isOpeningOrBeyond ? 'rotateY(-100deg)' : 'rotateY(0deg)',
              opacity: isTunnel ? 0 : 1,
              transition:
                'transform 900ms cubic-bezier(0.22, 1, 0.36, 1), opacity 550ms ease-out',
            }}
          >
            <img
              src="/images/gate-closed.png"
              alt=""
              className="w-full h-full object-cover"
            />
          </div>

          {/* 3b. Cánh cổng phải 3D */}
          <div
            className="absolute inset-0 will-change-transform"
            style={{
              clipPath: 'inset(0 0 0 50%)',
              transformOrigin: '74% 50%',
              transform: isOpeningOrBeyond ? 'rotateY(100deg)' : 'rotateY(0deg)',
              opacity: isTunnel ? 0 : 1,
              transition:
                'transform 900ms cubic-bezier(0.22, 1, 0.36, 1), opacity 550ms ease-out',
            }}
          >
            <img
              src="/images/gate-closed.png"
              alt=""
              className="w-full h-full object-cover"
            />
          </div>

          {/* Lớp phủ tối nhẹ khi idle để bảo đảm tương phản cho card đăng nhập */}
          <div
            className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/35 to-black/60 transition-opacity duration-500"
            style={{ opacity: isIdle ? 1 : 0 }}
          />
        </div>
      </div>

      {/* 4. Lớp hạt linh khí & vòng tròn trận pháp 3D trên cổng */}
      <SpiritTunnelCanvas
        active={phase !== 'idle'}
        warpSpeed={isTunnel}
      />

      {/* 5. Form đăng nhập căn giữa (tự thu nhỏ & mờ khi kích hoạt mở cổng) */}
      <div
        className={`relative z-30 w-full max-w-[430px] px-4 pt-24 pb-12 transition-all duration-[350ms] ease-out ${
          isIdle
            ? 'opacity-100 scale-100'
            : 'opacity-0 scale-[0.85] pointer-events-none'
        }`}
      >
        {children}
      </div>

      {/* 6. Lớp phủ lóe sáng trắng vàng chuyển trang mượt ở pha flash */}
      <div
        className="fixed inset-0 z-50 pointer-events-none transition-opacity duration-300 ease-out"
        style={{
          opacity: isFlash ? 1 : 0,
          background:
            'radial-gradient(circle at center, #FFFFFF 0%, #FEF9C3 40%, #FDE047 75%, #F59E0B 100%)',
        }}
        aria-hidden="true"
      />
    </div>
  );
}
