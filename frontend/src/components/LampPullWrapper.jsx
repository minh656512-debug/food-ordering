import React, { useCallback, useEffect, useRef, useState } from 'react';

let sharedAudioCtx = null;

/**
 * Tạo âm thanh công tắc dây kéo "tách" cơ học bằng Web Audio API (không dùng file audio ngoài).
 */
export function playSwitchSound(turningOn) {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    osc.type = 'triangle';
    const startFreq = turningOn ? 900 : 650;
    const endFreq = turningOn ? 220 : 160;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.04);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Bỏ qua lỗi giải phóng node âm thanh
      }
    };

    osc.start(now);
    osc.stop(now + 0.045);
  } catch {
    // Bỏ qua an toàn nếu trình duyệt chặn autoplay hoặc không hỗ trợ Web Audio API
  }
}

const MAX_PULL_Y = 90;
const PULL_THRESHOLD_Y = 45;

export default function LampPullWrapper({
  children,
  defaultLit = false,
  hintText = 'Kéo dây đèn để thắp sáng'
}) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const [isLit, setIsLit] = useState(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return Boolean(defaultLit) || reduced;
  });

  const [pullY, setPullY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [bloomSeq, setBloomSeq] = useState(0);

  const contentRef = useRef(null);
  const tugTimerRef = useRef(null);
  const isLitRef = useRef(isLit);
  isLitRef.current = isLit;
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startY: 0,
    currentPullY: 0,
    maxPullY: 0
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        isLitRef.current = true;
        setIsLit(true);
        setPullY(0);
        setIsDragging(false);
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
      if (tugTimerRef.current) clearTimeout(tugTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (defaultLit) {
      isLitRef.current = true;
      setIsLit(true);
    }
  }, [defaultLit]);

  // Chặn toàn bộ tương tác bàn phím/chuột lên nội dung bên dưới khi đèn đang tắt mà không gây warning thuộc tính React 18
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.inert = !isLit;
    }
  }, [isLit]);

  const toggleLamp = useCallback(
    (withTugFeedback = false) => {
      const next = !isLitRef.current;
      isLitRef.current = next;
      setIsLit(next);
      playSwitchSound(next);
      if (next && !prefersReducedMotion) {
        setBloomSeq((n) => n + 1);
      }

      if (tugTimerRef.current) clearTimeout(tugTimerRef.current);
      if (withTugFeedback && !prefersReducedMotion) {
        setPullY(34);
        tugTimerRef.current = setTimeout(() => {
          setPullY(0);
          tugTimerRef.current = null;
        }, 85);
      } else {
        setPullY(0);
      }
    },
    [prefersReducedMotion]
  );

  // Theo dõi kéo chuột/ngón tay trên window để không bao giờ bị kẹt pointer khi kéo ra ngoài cửa sổ
  useEffect(() => {
    if (!isDragging) return undefined;

    const handleMove = (e) => {
      if (!dragRef.current.active || e.pointerId !== dragRef.current.pointerId) return;
      const deltaY = e.clientY - dragRef.current.startY;
      const nextPull = Math.max(0, Math.min(MAX_PULL_Y, deltaY));
      dragRef.current.currentPullY = nextPull;
      dragRef.current.maxPullY = Math.max(dragRef.current.maxPullY, nextPull);
      setPullY(nextPull);
    };

    const finishDrag = (e, cancelled = false) => {
      if (!dragRef.current.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== dragRef.current.pointerId) return;

      const { startY, currentPullY, maxPullY } = dragRef.current;
      const finalPull =
        e && typeof e.clientY === 'number'
          ? Math.max(0, Math.min(MAX_PULL_Y, e.clientY - startY))
          : currentPullY;

      dragRef.current.active = false;
      dragRef.current.pointerId = null;
      setIsDragging(false);

      if (cancelled) {
        setPullY(0);
        return;
      }

      if (finalPull >= PULL_THRESHOLD_Y) {
        toggleLamp(false);
      } else if (maxPullY < 8) {
        // Click nhanh không kéo: giật nhẹ dây và đổi trạng thái đèn ngay
        toggleLamp(true);
      } else {
        // Kéo chưa tới ngưỡng: dây bật nảy về 0 không đổi trạng thái
        setPullY(0);
      }
    };

    const onPointerUp = (e) => finishDrag(e, false);
    const onPointerCancel = (e) => finishDrag(e, true);
    const onWindowBlur = () => finishDrag(null, true);

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [isDragging, toggleLamp]);

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();

    if (tugTimerRef.current) {
      clearTimeout(tugTimerRef.current);
      tugTimerRef.current = null;
    }

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Bỏ qua nếu thiết bị không hỗ trợ pointer capture
    }

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      currentPullY: 0,
      maxPullY: 0
    };
    setIsDragging(true);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleLamp(true);
    }
  };

  const reachedThreshold = pullY >= PULL_THRESHOLD_Y;
  const cordHeight = 58 + pullY;

  return (
    <>
      <style>{`
        @keyframes lampCordSway {
          0%   { transform: rotate(-2.2deg); }
          50%  { transform: rotate(2.2deg); }
          100% { transform: rotate(-2.2deg); }
        }
        @keyframes lampBloomExpand {
          0% {
            opacity: 0.96;
            transform: translate3d(-50%, -50%, 0) scale(0.08);
          }
          42% {
            opacity: 0.88;
            transform: translate3d(-50%, -50%, 0) scale(1.8);
          }
          100% {
            opacity: 0;
            transform: translate3d(-50%, -50%, 0) scale(3.6);
          }
        }
        @keyframes lampCoreBreathe {
          0%, 100% { opacity: 0.88; }
          50%      { opacity: 1; }
        }
        .lamp-cord-sway {
          transform-origin: top center;
          animation: lampCordSway 4.2s ease-in-out infinite;
        }
        .lamp-bloom-burst {
          animation: lampBloomExpand 720ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .lamp-core-breathe {
          animation: lampCoreBreathe 2.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .lamp-cord-sway,
          .lamp-bloom-burst,
          .lamp-core-breathe {
            animation: none !important;
          }
        }
      `}</style>

      {/* Nội dung trang bên dưới (giữ nguyên layout flex-1, không tạo stacking context thừa) */}
      <div
        ref={contentRef}
        className={`flex-1 w-full flex flex-col ${
          !isLit ? 'pointer-events-none select-none' : ''
        }`}
        aria-hidden={!isLit || undefined}
      >
        {children}
      </div>

      {/* Lớp màn tối che trang khi chưa bật đèn + ánh sáng vàng ấm bùng nở khi bật */}
      <div
        className={`fixed inset-0 z-[48] bg-[#0a0705] transition-all duration-700 ease-out ${
          isLit ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
        aria-hidden="true"
      >
        {/* Quầng sáng ấm nhẹ quanh vị trí lồng đèn trong bóng tối */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 88px, rgba(245, 158, 11, 0.22) 0%, rgba(180, 83, 9, 0.09) 18%, rgba(10, 7, 5, 0) 48%)'
          }}
        />
      </div>

      {/* Vòng sáng vàng ấm bùng nở từ tâm bóng đèn lan ra toàn màn hình khi bật */}
      {bloomSeq > 0 && !prefersReducedMotion && (
        <div
          key={bloomSeq}
          className="lamp-bloom-burst fixed left-1/2 top-[88px] w-[72vmax] h-[72vmax] rounded-full z-[48] pointer-events-none will-change-transform"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255,251,235,0.95) 0%, rgba(253,224,71,0.78) 28%, rgba(251,146,60,0.42) 56%, rgba(245,158,11,0) 78%)'
          }}
          aria-hidden="true"
        />
      )}

      {/* Cụm Chao Đèn Lồng Cổ Trang & Dây Kéo Vàng Kim */}
      <div
        className={`fixed top-0 z-[49] flex flex-col items-center pointer-events-none ${
          prefersReducedMotion
            ? ''
            : 'transition-[left,transform] duration-700 ease-out'
        }`}
        style={{
          left: isLit ? 'calc(100% - 2rem)' : '50%',
          transform: isLit
            ? 'translate3d(-100%, 0, 0) scale(0.75)'
            : 'translate3d(-50%, 0, 0) scale(1)',
          transformOrigin: 'top right'
        }}
      >
        {/* Dây treo từ mép trên + Chao đèn cổ trang */}
        <div className="flex flex-col items-center pointer-events-none select-none">
          <div
            className={`w-[2px] ${
              isLit ? 'h-3' : 'h-6 sm:h-8'
            } bg-gradient-to-b from-amber-900 via-amber-400 to-amber-200 transition-[height] duration-500`}
          />

          <div
            className={`relative flex items-center justify-center transition-all duration-500 ${
              isLit
                ? 'drop-shadow-[0_0_26px_rgba(251,191,36,0.92)]'
                : 'drop-shadow-[0_0_16px_rgba(245,158,11,0.38)]'
            }`}
          >
            {/* Hào quang ngoài của lồng đèn khi sáng */}
            {isLit && (
              <span
                className="lamp-core-breathe absolute -inset-4 rounded-full bg-amber-400/35 blur-xl pointer-events-none"
                aria-hidden="true"
              />
            )}

            <svg
              viewBox="0 0 112 108"
              className="w-24 h-24 sm:w-28 sm:h-28 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="lampGoldMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#78350F" />
                  <stop offset="30%" stopColor="#F59E0B" />
                  <stop offset="52%" stopColor="#FEF3C7" />
                  <stop offset="76%" stopColor="#D97706" />
                  <stop offset="100%" stopColor="#78350F" />
                </linearGradient>
                <radialGradient id="lampLanternLit" cx="50%" cy="54%" r="54%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="28%" stopColor="#FEF9C3" />
                  <stop offset="62%" stopColor="#FBBF24" />
                  <stop offset="90%" stopColor="#EA580C" />
                  <stop offset="100%" stopColor="#9A3412" />
                </radialGradient>
                <radialGradient id="lampLanternDim" cx="50%" cy="55%" r="55%">
                  <stop offset="0%" stopColor="#92400E" stopOpacity="0.82" />
                  <stop offset="50%" stopColor="#451A03" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#1C120B" stopOpacity="0.98" />
                </radialGradient>
              </defs>

              {/* Vòng khuyên đồng phía trên */}
              <circle
                cx="56"
                cy="9"
                r="5"
                fill="none"
                stroke="url(#lampGoldMetal)"
                strokeWidth="2.4"
              />

              {/* Tán đỉnh chạm khắc vàng kim */}
              <path
                d="M34 22 C40 13, 72 13, 78 22 Z"
                fill="url(#lampGoldMetal)"
                stroke="#FDE68A"
                strokeWidth="0.9"
              />
              <rect
                x="30"
                y="21"
                width="52"
                height="5.5"
                rx="2.75"
                fill="url(#lampGoldMetal)"
                stroke="#FDE68A"
                strokeWidth="0.8"
              />

              {/* Thân lồng đèn lục giác / chao đèn cổ trang */}
              <path
                d="M32 26.5 C16 40, 16 70, 34 84 L78 84 C96 70, 96 40, 80 26.5 Z"
                fill={isLit ? 'url(#lampLanternLit)' : 'url(#lampLanternDim)'}
                stroke="#F59E0B"
                strokeWidth={isLit ? '1.6' : '1.15'}
                strokeOpacity={isLit ? '0.95' : '0.65'}
              />

              {/* Nan dọc tạo khối 3D cổ điển */}
              <path
                d="M56 26.5 L56 84 M43 26.5 C34 45, 34 65, 44 84 M69 26.5 C78 45, 78 65, 68 84"
                fill="none"
                stroke={isLit ? 'rgba(180, 83, 9, 0.45)' : 'rgba(245, 158, 11, 0.3)'}
                strokeWidth="1.2"
              />

              {/* Họa tiết viền mây cổ trang ngang thân đèn */}
              <path
                d="M27 55 Q41.5 49 56 55 T85 55"
                fill="none"
                stroke={isLit ? 'rgba(255, 251, 235, 0.65)' : 'rgba(251, 191, 36, 0.28)'}
                strokeWidth="1.1"
              />

              {/* Đáy chao đèn mạ vàng */}
              <rect
                x="32"
                y="83"
                width="48"
                height="5.5"
                rx="2.5"
                fill="url(#lampGoldMetal)"
                stroke="#FDE68A"
                strokeWidth="0.8"
              />
              <path
                d="M42 88.5 C46 95, 66 95, 70 88.5 Z"
                fill="url(#lampGoldMetal)"
              />

              {/* Bầu ngọn lửa nhỏ ấm áp dưới đáy đèn */}
              <circle
                cx="56"
                cy="95"
                r={isLit ? '4.5' : '3'}
                fill={isLit ? '#FFFBEB' : '#92400E'}
              />
            </svg>
          </div>
        </div>

        {/* Sợi dây kéo vàng kim + hạt ngọc & tua rua (Tương tác kéo hoặc click hoặc Enter/Space) */}
        <div
          className={`flex flex-col items-center -mt-2 pointer-events-auto ${
            !isDragging && !prefersReducedMotion ? 'lamp-cord-sway' : ''
          }`}
        >
          <button
            type="button"
            role="switch"
            aria-checked={isLit}
            aria-label={isLit ? 'Kéo hoặc nhấn để tắt đèn' : hintText}
            title={isLit ? 'Kéo hoặc nhấn để tắt/bật đèn' : hintText}
            onPointerDown={handlePointerDown}
            onKeyDown={handleKeyDown}
            style={{ touchAction: 'none' }}
            className={`group flex flex-col items-center px-5 pb-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/90 rounded-b-full select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {/* Dây xoắn vàng kim co giãn đàn hồi theo pullY */}
            <span
              className="block w-[2.5px] rounded-full shadow-[0_0_8px_rgba(251,191,36,0.55)]"
              style={{
                height: `${cordHeight}px`,
                background:
                  'repeating-linear-gradient(180deg, #FEF3C7 0px, #F59E0B 4px, #B45309 8px)',
                transition:
                  isDragging || prefersReducedMotion
                    ? 'none'
                    : 'height 440ms cubic-bezier(0.34, 1.56, 0.64, 1)'
              }}
            />

            {/* Nút thắt & Hạt ngọc vàng kim */}
            <span
              className={`relative -mt-0.5 w-6 h-6 rounded-full flex items-center justify-center border transition-all duration-200 ${
                reachedThreshold
                  ? 'scale-125 border-yellow-100 shadow-[0_0_24px_rgba(253,224,71,1)]'
                  : 'border-amber-200/90 group-hover:scale-110 shadow-[0_0_16px_rgba(245,158,11,0.75)]'
              }`}
              style={{
                background:
                  'radial-gradient(circle at 32% 30%, #FFFBEB 0%, #FDE047 38%, #EA580C 82%, #9A3412 100%)'
              }}
            >
              <span className="w-2 h-2 rounded-full bg-white/80" />
            </span>

            {/* Tua rua vàng cổ trang treo dưới hạt ngọc */}
            <span className="flex items-start justify-center gap-[3px] -mt-0.5 pointer-events-none">
              <span className="w-[1.5px] h-5 rounded-full bg-gradient-to-b from-amber-300 via-amber-500 to-orange-700/80" />
              <span className="w-[2px] h-6 rounded-full bg-gradient-to-b from-yellow-200 via-amber-400 to-orange-700" />
              <span className="w-[1.5px] h-5 rounded-full bg-gradient-to-b from-amber-300 via-amber-500 to-orange-700/80" />
            </span>
          </button>

          {/* Dòng chữ hướng dẫn phát sáng dịu khi đèn đang tắt */}
          {!isLit && (
            <span className="mt-2 px-4 py-1.5 rounded-full bg-amber-950/60 border border-amber-300/35 text-xs sm:text-sm font-medium text-amber-100/95 tracking-wide shadow-[0_0_24px_rgba(251,191,36,0.28)] drop-shadow-[0_0_10px_rgba(251,191,36,0.65)] whitespace-nowrap pointer-events-none select-none">
              {hintText}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
