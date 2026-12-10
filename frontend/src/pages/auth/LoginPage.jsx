import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ChefHat, Eye, EyeOff, KeyRound, Loader2, Lock, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import AuthSplitLayout from '../../components/auth/AuthSplitLayout';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgotNote, setShowForgotNote] = useState(false);

  const navigateByRole = (user) => {
    if (user?.role === 'ADMIN') {
      navigate('/admin/statistics');
    } else if (user?.role === 'SELLER') {
      navigate('/seller/orders');
    } else {
      navigate('/');
    }
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    if (loading) return;

    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await login({ username: username.trim(), password });
      const user = res.data?.user;
      navigateByRole(user);
    } catch (err) {
      setError(err?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const fillQuickAccount = (u, p) => {
    if (loading) return;
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <AuthSplitLayout variant="login">
      <div className="w-full bg-white/95 backdrop-blur-[2px] border border-sky-100 rounded-3xl shadow-[0_14px_40px_rgba(11,116,229,0.09)] p-[clamp(1.25rem,2.2vw,2rem)] space-y-5">
        <div className="text-center space-y-2.5">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ChefHat className="w-7 h-7" strokeWidth={2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Đăng nhập</h1>
          <p className="text-xs text-slate-500">
            Đăng nhập vào FoodOrder VN để đặt món nhanh chóng
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tên đăng nhập
            </label>
            <div className="relative">
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                placeholder="vd: kh_an, nb_hung, admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
              />
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                Mật khẩu
              </label>
              <button
                type="button"
                onClick={() => setShowForgotNote((v) => !v)}
                className="text-xs font-medium text-[#0B74E5] hover:underline cursor-pointer"
              >
                Quên mật khẩu?
              </button>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors font-mono"
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {showForgotNote && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-600 flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-[#0B74E5] shrink-0 mt-0.5" />
              <span>
                Mật khẩu mặc định cho tài khoản mẫu là <strong className="text-slate-900">123456</strong>. Với tài khoản tự đăng ký, vui lòng liên hệ quản trị viên để hỗ trợ.
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.25)] transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-sky-100 space-y-2.5">
          <p className="text-xs text-slate-500 text-center">
            Chọn nhanh tài khoản mẫu (mật khẩu: 123456)
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillQuickAccount('kh_an', '123456')}
              className="p-2.5 rounded-xl border border-sky-100 hover:border-[#0B74E5] bg-[#F8FBFF] hover:bg-sky-50 text-center transition-colors cursor-pointer"
            >
              <div className="font-semibold text-slate-800">Khách hàng</div>
              <div className="text-[11px] text-[#0284C7] font-mono mt-0.5">kh_an</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('nb_hung', '123456')}
              className="p-2.5 rounded-xl border border-sky-100 hover:border-[#0B74E5] bg-[#F8FBFF] hover:bg-sky-50 text-center transition-colors cursor-pointer"
            >
              <div className="font-semibold text-slate-800">Chủ quán</div>
              <div className="text-[11px] text-[#0284C7] font-mono mt-0.5">nb_hung</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('admin', '123456')}
              className="p-2.5 rounded-xl border border-sky-100 hover:border-[#0B74E5] bg-[#F8FBFF] hover:bg-sky-50 text-center transition-colors cursor-pointer"
            >
              <div className="font-semibold text-slate-800">Quản trị</div>
              <div className="text-[11px] text-[#0284C7] font-mono mt-0.5">admin</div>
            </button>
          </div>
        </div>

        <div className="text-center text-xs text-slate-500">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-[#0B74E5] hover:underline">
            Đăng ký ngay
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
