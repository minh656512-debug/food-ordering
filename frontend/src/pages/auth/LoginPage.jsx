import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, Sparkles, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import GateLoginScene from '../../components/GateLoginScene';
import LampPullWrapper from '../../components/LampPullWrapper';
import FlyingSwordsCanvas from '../../components/FlyingSwordsCanvas';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [portalLandingState, setPortalLandingState] = useState(() => {
    const fromPortal = Boolean(location.state?.fromPortal);
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return fromPortal && !reduceMotion ? 'bright' : 'done';
  });

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgotNote, setShowForgotNote] = useState(false);

  const [gatePhase, setGatePhase] = useState('idle');
  const [shake, setShake] = useState(false);
  const timeoutsRef = useRef([]);

  const clearScheduledTimers = () => {
    timeoutsRef.current.forEach((id) => clearTimeout(id));
    timeoutsRef.current = [];
  };

  useEffect(() => {
    return () => clearScheduledTimers();
  }, []);

  useEffect(() => {
    if (portalLandingState !== 'bright') return undefined;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setPortalLandingState('fading');
      });
    });
    const doneTimer = setTimeout(() => {
      setPortalLandingState('done');
    }, 650);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(doneTimer);
    };
  }, [portalLandingState]);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      const t = setTimeout(() => setShake(false), 520);
      timeoutsRef.current.push(t);
    });
  };

  const navigateByRole = (user) => {
    if (user?.role === 'ADMIN') {
      navigate('/admin/transactions');
    } else if (user?.role === 'SELLER') {
      navigate('/seller/orders');
    } else {
      navigate('/');
    }
  };

  const startGateSequence = (user) => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      navigateByRole(user);
      return;
    }

    clearScheduledTimers();
    setGatePhase('activating');

    const schedule = (fn, delay) => {
      const id = setTimeout(fn, delay);
      timeoutsRef.current.push(id);
    };

    schedule(() => setGatePhase('opening'), 400);
    schedule(() => setGatePhase('tunnel'), 1250);
    schedule(() => setGatePhase('flash'), 2150);
    schedule(() => navigateByRole(user), 2400);
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    if (loading || gatePhase !== 'idle') return;

    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      setGatePhase('idle');
      triggerShake();
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await login({ username: username.trim(), password });
      const user = res.data?.user;
      setLoading(false);
      startGateSequence(user);
    } catch (err) {
      setLoading(false);
      setGatePhase('idle');
      setError(err?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.');
      triggerShake();
    }
  };

  const fillQuickAccount = (u, p) => {
    if (loading || gatePhase !== 'idle') return;
    setUsername(u);
    setPassword(p);
    setError('');
  };

  const isLocked = loading || gatePhase !== 'idle';

  return (
    <LampPullWrapper
      defaultLit={Boolean(location.state?.fromPortal)}
      hintText="Kéo dây đèn để mở Sơn Môn Đăng Nhập"
    >
      <GateLoginScene phase={gatePhase}>
      <style>{`
        @keyframes gateLoginShake {
          0%, 100% { transform: translateX(0); }
          18% { transform: translateX(-8px); }
          36% { transform: translateX(7px); }
          54% { transform: translateX(-5px); }
          72% { transform: translateX(4px); }
          90% { transform: translateX(-2px); }
        }
        .gate-login-shake {
          animation: gateLoginShake 460ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
      `}</style>

      <div
        className={`w-full bg-[#1c140e]/60 backdrop-blur-xl border border-amber-300/50 rounded-3xl shadow-[0_0_50px_rgba(251,191,36,0.28)] p-6 sm:p-7 space-y-5 text-amber-50 ${
          shake ? 'gate-login-shake' : ''
        }`}
      >
        <div className="text-center space-y-2">
          <div className="relative mx-auto w-16 h-16">
            <img
              src="/logo.png"
              alt="FoodOrderVN Logo"
              className="w-16 h-16 object-cover rounded-full border-2 border-amber-300/80 shadow-[0_0_20px_rgba(251,191,36,0.45)]"
            />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow-sm">
            Đăng nhập tài khoản
          </h1>
          <p className="text-xs text-amber-100/80">
            Bước qua Cổng Tiên Cảnh để khám phá mỹ vị FoodOrderVN
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 text-xs bg-rose-950/75 border border-rose-400/70 text-rose-100 rounded-xl flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-xs font-medium text-amber-100 mb-1.5">
              Tên đăng nhập
            </label>
            <div className="relative">
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-amber-200/35 hover:border-amber-300/70 bg-black/30 text-sm text-white placeholder-amber-100/50 focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-400/25 transition-colors"
                placeholder="vd: kh_an, nb_hung, admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isLocked}
              />
              <User className="w-4 h-4 text-amber-300/90 absolute left-3.5 top-3 pointer-events-none" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-amber-100">
                Mật khẩu
              </label>
              <button
                type="button"
                onClick={() => setShowForgotNote((v) => !v)}
                className="text-[11px] font-medium text-amber-300 hover:text-amber-200 hover:underline cursor-pointer"
              >
                Quên mật khẩu?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-amber-200/35 hover:border-amber-300/70 bg-black/30 text-sm text-white placeholder-amber-100/50 focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-400/25 transition-colors font-mono"
                placeholder="Nhập mật khẩu (mặc định: 123456)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLocked}
              />
              <Lock className="w-4 h-4 text-amber-300/90 absolute left-3.5 top-3 pointer-events-none" />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-3 top-2.5 text-amber-200/70 hover:text-amber-200 p-0.5 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {showForgotNote && (
            <div className="p-3 rounded-xl bg-amber-950/70 border border-amber-300/35 text-[11px] text-amber-100/90 flex items-start gap-2">
              <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <span>
                Mật khẩu mặc định cho toàn bộ tài khoản mẫu là <strong className="text-amber-200">123456</strong>. Với tài khoản tự đăng ký, vui lòng liên hệ quản trị viên để cấp lại mật khẩu.
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLocked}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-600 hover:from-amber-300 hover:via-amber-400 hover:to-orange-500 text-slate-950 font-bold text-sm shadow-[0_10px_28px_rgba(245,158,11,0.4)] hover:shadow-[0_12px_34px_rgba(251,191,36,0.6)] active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Đang mở cổng...' : 'Đăng nhập'}</span>
          </button>
        </form>

        {/* Tài khoản mẫu thử nghiệm */}
        <div className="pt-4 border-t border-amber-200/20 space-y-2.5">
          <p className="text-xs text-amber-100/75 text-center">
            Chọn nhanh tài khoản mẫu (mật khẩu: 123456)
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillQuickAccount('kh_an', '123456')}
              className="p-2 rounded-xl border border-amber-200/30 hover:border-amber-300 bg-white/5 hover:bg-amber-400/15 text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-amber-50 group-hover:text-amber-200">Khách hàng</div>
              <div className="text-[11px] text-amber-200/75 font-mono">kh_an</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('nb_hung', '123456')}
              className="p-2 rounded-xl border border-amber-200/30 hover:border-amber-300 bg-white/5 hover:bg-amber-400/15 text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-amber-50 group-hover:text-amber-200">Chủ quán</div>
              <div className="text-[11px] text-amber-200/75 font-mono">nb_hung</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('admin', '123456')}
              className="p-2 rounded-xl border border-amber-200/30 hover:border-amber-300 bg-white/5 hover:bg-amber-400/15 text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-amber-50 group-hover:text-amber-200">Quản trị</div>
              <div className="text-[11px] text-amber-200/75 font-mono">admin</div>
            </button>
          </div>
        </div>

        <div className="text-center text-xs text-amber-100/80">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-amber-300 hover:text-amber-200 hover:underline">
            Đăng ký ngay
          </Link>
        </div>
      </div>
      </GateLoginScene>

      {/* Hiệu ứng 4 thanh phi kiếm tu tiên bay theo chuột */}
      <FlyingSwordsCanvas />

      {portalLandingState !== 'done' && (
        <div
          className={`fixed inset-0 z-50 pointer-events-none transition-opacity duration-[600ms] ease-out ${
            portalLandingState === 'bright' ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at center, #ffffff 0%, #fef9c3 38%, #fde68a 72%, #fb923c 100%)'
          }}
          aria-hidden="true"
        />
      )}
    </LampPullWrapper>
  );
}
