import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { authApi } from '../../api/authApi';
import RegisterSpiritCanvas from '../../components/RegisterSpiritCanvas';
import SpatialWarpOverlay from '../../components/SpatialWarpOverlay';
import LampPullWrapper from '../../components/LampPullWrapper';
import FlyingSwordsCanvas from '../../components/FlyingSwordsCanvas';

export default function RegisterPage() {
  const navigate = useNavigate();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [isFormOpen, setIsFormOpen] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [orbDissolving, setOrbDissolving] = useState(false);
  const [portalPhase, setPortalPhase] = useState('idle');

  const [form, setForm] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
    phone: '',
    address: '',
    role: 'CUSTOMER'
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const bgRef = useRef(null);
  const elderParallaxRef = useRef(null);
  const orbRef = useRef(null);
  const canvasRef = useRef(null);
  const timersRef = useRef([]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) setIsFormOpen(true);
    };
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
      timersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  // Hiệu ứng 3D tách lớp theo chuột (lerp 0.08 bằng requestAnimationFrame)
  useEffect(() => {
    if (prefersReducedMotion || portalPhase !== 'idle') {
      if (bgRef.current) bgRef.current.style.transform = '';
      if (elderParallaxRef.current) elderParallaxRef.current.style.transform = '';
      return undefined;
    }
    const isCoarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    if (isCoarse) return undefined;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const handleMouseMove = (e) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const handleMouseLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;

      if (bgRef.current) {
        const bgX = (-curX * 8).toFixed(2);
        const bgY = (-curY * 6).toFixed(2);
        bgRef.current.style.transform = `translate3d(${bgX}px, ${bgY}px, 0px) scale(1.05)`;
      }

      if (elderParallaxRef.current) {
        const elX = (curX * 30).toFixed(2);
        const elY = (curY * 18).toFixed(2);
        const rotY = (curX * 5.5).toFixed(2);
        const rotX = (-curY * 3).toFixed(2);
        elderParallaxRef.current.style.transform = `translate3d(${elX}px, ${elY}px, 0px) rotateY(${rotY}deg) rotateX(${rotX}deg)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      if (bgRef.current) bgRef.current.style.transform = '';
      if (elderParallaxRef.current) elderParallaxRef.current.style.transform = '';
    };
  }, [prefersReducedMotion, portalPhase]);

  const handleOrbClick = () => {
    if (isFormOpen || orbDissolving) return;

    if (orbRef.current && canvasRef.current) {
      const rect = orbRef.current.getBoundingClientRect();
      canvasRef.current.burstAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }

    setOrbDissolving(true);
    const t = setTimeout(() => {
      setIsFormOpen(true);
      setOrbDissolving(false);
    }, 180);
    timersRef.current.push(t);
  };

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (loading || portalPhase !== 'idle') return;
    setError('');
    setSuccess('');

    if (!form.username.trim() || !form.password || !form.fullName.trim() || !form.email.trim() || !form.phone.trim()) {
      setError('Vui lòng điền đầy đủ các thông tin bắt buộc.');
      return;
    }

    setLoading(true);
    try {
      await authApi.register(form);
      setSuccess('Đăng ký tài khoản thành công. Đang chuyển hướng sang trang đăng nhập...');

      const reduceMotion =
        prefersReducedMotion ||
        (typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (reduceMotion) {
        navigate('/login');
        return;
      }

      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];

      const schedule = (fn, delay) => {
        const id = setTimeout(fn, delay);
        timersRef.current.push(id);
      };

      setPortalPhase('summoning');
      schedule(() => setPortalPhase('portal'), 500);
      schedule(() => setPortalPhase('warping'), 1200);
      schedule(() => setPortalPhase('flash'), 2250);
      schedule(() => navigate('/login', { state: { fromPortal: true } }), 2550);
    } catch (err) {
      setPortalPhase('idle');
      setError(err?.message || 'Đăng ký không thành công. Tên đăng nhập hoặc email/sđt có thể đã tồn tại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <LampPullWrapper
      defaultLit={false}
      hintText="Kéo dây đèn để thỉnh Linh Cầu Đăng Ký"
    >
      <div className="relative isolate w-full flex-1 min-h-screen overflow-hidden">
      <style>{`
        @keyframes elderFloat {
          0%   { transform: translate3d(0, 0px, 0); }
          100% { transform: translate3d(0, -10px, 0); }
        }
        @keyframes spiritOrbSpin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes spiritOrbSpinReverse {
          from { transform: rotate(360deg); }
          to   { transform: rotate(0deg); }
        }
        .elder-float {
          animation: elderFloat 4.6s ease-in-out infinite alternate;
        }
        .spirit-orb-ring-cw {
          animation: spiritOrbSpin 9s linear infinite;
        }
        .spirit-orb-ring-ccw {
          animation: spiritOrbSpinReverse 13s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .elder-float,
          .spirit-orb-ring-cw,
          .spirit-orb-ring-ccw {
            animation: none;
          }
        }
      `}</style>

      {/* Lớp 1 — Nền điện tiên cảnh tách lớp (-z-20) */}
      <img
        ref={bgRef}
        src="/images/register-bg.png"
        alt=""
        className={`fixed inset-0 w-full h-full object-cover -z-20 pointer-events-none select-none will-change-transform ${
          portalPhase === 'idle'
            ? 'scale-105'
            : portalPhase === 'warping' || portalPhase === 'flash'
              ? 'scale-[2.2] blur-sm transition-[transform,filter] duration-[1050ms] ease-in'
              : portalPhase === 'portal'
                ? 'scale-[1.14] blur-[1px] transition-[transform,filter] duration-[700ms] ease-out'
                : 'scale-105 transition-[transform,filter] duration-500 ease-out'
        }`}
      />
      <div
        className="fixed inset-0 -z-10 pointer-events-none bg-gradient-to-t from-amber-950/30 via-transparent to-black/10"
        aria-hidden="true"
      />

      {/* Lớp 2 — Ông đạo sĩ + Quả cầu linh khí gắn trên lòng bàn tay */}
      <div
        className={`fixed pointer-events-none ${
          portalPhase === 'warping' || portalPhase === 'flash'
            ? 'left-[50%] bottom-[50%] -translate-x-1/2 translate-y-1/2 scale-[0.12] z-[34] opacity-0 blur-[2px] transition-all duration-[950ms] ease-in'
            : portalPhase === 'portal'
              ? 'left-[50%] bottom-[0%] -translate-x-1/2 translate-y-0 scale-[1.03] z-[34] opacity-100 transition-all duration-[700ms] ease-in-out'
              : portalPhase === 'summoning'
                ? 'left-[0%] sm:left-[1%] bottom-[0%] translate-x-0 translate-y-0 scale-100 z-[34] opacity-100 transition-all duration-500 ease-out'
                : `left-[0%] sm:left-[1%] bottom-[0%] translate-x-0 translate-y-0 scale-100 z-[5] transition-opacity duration-500 ${
                    isFormOpen ? 'opacity-45 sm:opacity-90 lg:opacity-100' : 'opacity-100'
                  }`
        }`}
        style={{ perspective: '1100px' }}
      >
        <div
          ref={elderParallaxRef}
          className="will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div className="elder-float relative w-[84vw] max-w-[340px] sm:w-auto sm:max-w-none sm:h-[74vh] lg:h-[85vh] aspect-[1792/2400]">
            <img
              src="/images/register-elder.png"
              alt="Đạo sĩ FoodOrderVN"
              className={`w-full h-full object-contain block pointer-events-none select-none transition-all duration-500 ${
                portalPhase === 'warping' || portalPhase === 'flash'
                  ? 'drop-shadow-[0_0_72px_rgba(255,255,255,1)] brightness-150'
                  : portalPhase === 'portal'
                    ? 'drop-shadow-[0_0_46px_rgba(253,224,71,0.95)] brightness-110'
                    : portalPhase === 'summoning'
                      ? 'drop-shadow-[0_0_28px_rgba(251,191,36,0.75)] brightness-105'
                      : 'drop-shadow-[0_18px_36px_rgba(92,45,12,0.34)]'
              }`}
            />

            {/* Quả cầu linh khí tương tác nằm ngay trên lòng bàn tay ông đạo sĩ */}
            <div
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-300 ease-out ${
                isFormOpen || portalPhase !== 'idle'
                  ? 'opacity-0 scale-50 pointer-events-none'
                  : orbDissolving
                    ? 'opacity-0 scale-150 pointer-events-none'
                    : 'opacity-100 scale-100 pointer-events-auto'
              }`}
              style={{ left: '88%', top: '28.5%' }}
            >
              <button
                ref={orbRef}
                type="button"
                onClick={handleOrbClick}
                aria-label="Chạm vào linh cầu để đăng ký"
                className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center cursor-pointer transition-transform duration-300 hover:scale-110 active:scale-95 focus:outline-none"
              >
                {/* Vòng trận pháp xoay tròn bên ngoài */}
                <span
                  className="spirit-orb-ring-cw absolute -inset-3 rounded-full border-2 border-dashed border-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.55)] group-hover:border-yellow-200 group-hover:shadow-[0_0_38px_rgba(253,224,71,0.85)] transition-shadow"
                  aria-hidden="true"
                />
                <span
                  className="spirit-orb-ring-ccw absolute -inset-1 rounded-full border border-dotted border-yellow-200/90"
                  aria-hidden="true"
                />

                {/* Hào quang tỏa sáng nhiều lớp */}
                <span
                  className="absolute inset-0 rounded-full bg-amber-400/50 blur-lg group-hover:bg-yellow-300/75 transition-colors"
                  aria-hidden="true"
                />

                {/* Lõi cầu 3D gradient vàng cam */}
                <span
                  className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center border border-yellow-100/90 shadow-[inset_-6px_-8px_14px_rgba(180,83,9,0.7),inset_4px_4px_12px_rgba(255,255,255,0.85),0_0_32px_rgba(245,158,11,0.85)] group-hover:shadow-[inset_-6px_-8px_14px_rgba(180,83,9,0.7),inset_4px_4px_14px_rgba(255,255,255,0.95),0_0_48px_rgba(253,224,71,1)] transition-shadow"
                  style={{
                    background:
                      'radial-gradient(circle at 32% 30%, #FFFBEB 0%, #FDE047 32%, #F59E0B 72%, #C2410C 100%)',
                  }}
                >
                  <Sparkles className="w-6 h-6 text-amber-950/80 drop-shadow-sm" />
                </span>
              </button>

              <span className="mt-4 px-3 py-1 rounded-full bg-[#24160b]/80 backdrop-blur-md border border-amber-300/50 text-[11px] sm:text-xs font-semibold text-amber-100 whitespace-nowrap shadow-lg">
                Chạm vào linh cầu để đăng ký
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Lớp 3 — Canvas linh khí & lá thu */}
      <RegisterSpiritCanvas ref={canvasRef} />

      {/* Hiệu ứng ông đạo sĩ mở cổng xuyên không gian sau khi đăng ký thành công */}
      <SpatialWarpOverlay phase={portalPhase} />

      {/* Hiệu ứng 4 thanh phi kiếm tu tiên bay theo chuột */}
      <FlyingSwordsCanvas />

      {/* Lớp 4 — Bảng đăng ký kính mờ trong suốt đồng điệu nền tiên cảnh */}
      <div
        className={`relative z-20 min-h-screen w-full flex items-center justify-center lg:justify-end px-4 sm:px-8 lg:pr-16 pt-24 pb-10 transition-all duration-[450ms] ease-out ${
          portalPhase !== 'idle'
            ? 'opacity-0 scale-75 pointer-events-none'
            : isFormOpen
              ? 'opacity-100 scale-100 pointer-events-auto'
              : 'opacity-0 scale-[0.8] pointer-events-none'
        }`}
      >
        <div className="relative w-full max-w-lg h-auto bg-[#fdf2e3]/42 backdrop-blur-lg border border-amber-800/25 ring-1 ring-white/45 rounded-3xl shadow-[0_20px_50px_rgba(92,45,12,0.16)] p-6 sm:p-7 space-y-5">
          {/* Nút thu gọn về quả cầu linh khí */}
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              title="Thu gọn về linh cầu"
              aria-label="Thu gọn bảng đăng ký"
              className="absolute top-4 right-4 w-8 h-8 rounded-full border border-amber-900/20 bg-[#fff8ef]/40 hover:bg-[#fff8ef]/75 text-[#4a2e1b] hover:text-[#c2410c] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="text-center space-y-2">
            <img
              src="/logo.png"
              alt="FoodOrderVN Logo"
              className="mx-auto w-14 h-14 object-cover rounded-full border border-amber-700/40 shadow-sm"
            />
            <h1 className="font-sans text-2xl font-bold text-[#241409] tracking-tight">
              Tạo tài khoản mới
            </h1>
            <p className="text-xs text-[#573722]">
              Đăng ký để đặt món giao tận nơi hoặc mở gian hàng ẩm thực
            </p>
          </div>

          {error && (
            <div className="p-3 text-xs bg-rose-100/80 backdrop-blur-sm border border-rose-400/70 text-rose-900 rounded-xl flex items-start gap-2">
              <svg className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 text-xs bg-emerald-100/80 backdrop-blur-sm border border-emerald-400/70 text-emerald-900 rounded-xl flex items-start gap-2">
              <svg className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span className="leading-relaxed">{success}</span>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                Bạn tham gia với vai trò
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, role: 'CUSTOMER' }))}
                  className={`py-2.5 px-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                    form.role === 'CUSTOMER'
                      ? 'border-[#EA580C] bg-[#EA580C]/15 text-[#9a3412] font-semibold'
                      : 'border-amber-900/20 bg-[#fff9f1]/30 text-[#3f2514] hover:border-amber-800/45 hover:bg-[#fff9f1]/50'
                  }`}
                >
                  Khách hàng đặt món
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, role: 'SELLER' }))}
                  className={`py-2.5 px-3 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                    form.role === 'SELLER'
                      ? 'border-[#EA580C] bg-[#EA580C]/15 text-[#9a3412] font-semibold'
                      : 'border-amber-900/20 bg-[#fff9f1]/30 text-[#3f2514] hover:border-amber-800/45 hover:bg-[#fff9f1]/50'
                  }`}
                >
                  Chủ quán / Bán đồ ăn
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                  Tên đăng nhập *
                </label>
                <input
                  name="username"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors"
                  placeholder="vd: nguyenvana"
                  value={form.username}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                  Mật khẩu *
                </label>
                <input
                  name="password"
                  type="password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors font-mono"
                  placeholder="Tối thiểu 6 ký tự"
                  value={form.password}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                Họ và tên *
              </label>
              <input
                name="fullName"
                type="text"
                className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors"
                placeholder="Nguyễn Văn A"
                value={form.fullName}
                onChange={handleChange}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                  Email *
                </label>
                <input
                  name="email"
                  type="email"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors"
                  placeholder="a@gmail.com"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                  Số điện thoại *
                </label>
                <input
                  name="phone"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors font-mono"
                  placeholder="0901234567"
                  value={form.phone}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            {form.role === 'CUSTOMER' && (
              <div>
                <label className="block text-xs font-medium text-[#2f1a0d] mb-1.5">
                  Địa chỉ nhận hàng mặc định (tùy chọn)
                </label>
                <input
                  name="address"
                  type="text"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-900/20 hover:border-amber-800/45 bg-[#fffaf3]/40 focus:bg-[#fffaf3]/75 text-sm text-[#241409] placeholder-[#6e4b30]/70 focus:outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition-colors"
                  placeholder="Số nhà, tên đường, phường/xã, quận/huyện"
                  value={form.address}
                  onChange={handleChange}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || portalPhase !== 'idle'}
              className="w-full py-2.5 px-4 rounded-xl bg-[#EA580C] hover:bg-orange-700 text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer mt-2"
            >
              {loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
            </button>
          </form>

          <div className="text-center text-xs text-[#4a2e1b] pt-3 border-t border-amber-900/15">
            Đã có tài khoản?{' '}
            <Link to="/login" className="font-semibold text-[#c2410c] hover:text-[#9a3412] hover:underline">
              Đăng nhập ngay
            </Link>
          </div>
        </div>
      </div>
    </div>
    </LampPullWrapper>
  );
}
