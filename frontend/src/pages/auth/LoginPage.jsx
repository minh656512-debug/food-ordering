import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e?.preventDefault();
    if (!username.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await login({ username: username.trim(), password });
      const user = res.data?.user;

      if (user?.role === 'ADMIN') {
        navigate('/admin/transactions');
      } else if (user?.role === 'SELLER') {
        navigate('/seller/orders');
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const fillQuickAccount = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="relative w-full flex-1 flex items-center justify-center lg:justify-start py-10 px-4 sm:px-8 lg:pl-12 xl:pl-20 min-h-[calc(100vh-4rem)] overflow-hidden bg-white">
      {/* Background hình ảnh món ăn Việt Nam toàn màn hình */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat pointer-events-none"
        style={{
          backgroundImage: `url('/background.webp')`
        }}
      />

      {/* Khung đăng nhập đặt bên trái, nền trong suốt trên desktop để hòa vào vùng trắng của background */}
      <div className="relative z-10 max-w-[400px] w-full bg-white/85 backdrop-blur-sm lg:bg-transparent lg:backdrop-blur-none rounded-2xl border-[1.5px] border-orange-500/75 p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-2">
          <img
            src="/logo.png"
            alt="FoodOrderVN Logo"
            className="mx-auto w-16 h-16 object-cover rounded-full border-2 border-orange-500/80"
          />
          <h1 className="font-sans text-2xl font-extrabold text-slate-900 tracking-tight">
            Đăng nhập tài khoản
          </h1>
          <p className="text-xs text-slate-600">
            Khám phá và đặt hàng trăm món ăn hấp dẫn ngay hôm nay
          </p>
        </div>

        {error && (
          <div className="p-3 text-xs bg-rose-50/90 border border-rose-400 text-rose-800 rounded-xl flex items-start gap-2">
            <svg className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1.5">
              Tên đăng nhập
            </label>
            <div className="relative">
              <input
                type="text"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="vd: kh_an, nb_hung, admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
              />
              <div className="absolute left-3.5 top-3 text-orange-600 pointer-events-none">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1.5">
              Mật khẩu
            </label>
            <div className="relative">
              <input
                type="password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors font-mono"
                placeholder="Nhập mật khẩu (mặc định: 123456)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <div className="absolute left-3.5 top-3 text-orange-600 pointer-events-none">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl border-[1.5px] border-orange-600 bg-orange-600 hover:bg-orange-700 text-white font-medium text-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Đang xác thực...' : 'Đăng nhập'}
          </button>
        </form>

        {/* Tài khoản mẫu thử nghiệm */}
        <div className="pt-4 border-t border-orange-500/25 space-y-2.5">
          <p className="text-xs text-slate-700 text-center">
            Chọn nhanh tài khoản mẫu (mật khẩu: 123456)
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillQuickAccount('kh_an', '123456')}
              className="p-2 rounded-xl border-[1.5px] border-orange-500/50 hover:border-orange-600 bg-transparent text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-slate-900 group-hover:text-orange-700">Khách hàng</div>
              <div className="text-[11px] text-slate-600 font-mono">kh_an</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('nb_hung', '123456')}
              className="p-2 rounded-xl border-[1.5px] border-orange-500/50 hover:border-orange-600 bg-transparent text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-slate-900 group-hover:text-orange-700">Chủ quán</div>
              <div className="text-[11px] text-slate-600 font-mono">nb_hung</div>
            </button>
            <button
              type="button"
              onClick={() => fillQuickAccount('admin', '123456')}
              className="p-2 rounded-xl border-[1.5px] border-orange-500/50 hover:border-orange-600 bg-transparent text-center transition-colors cursor-pointer group"
            >
              <div className="font-medium text-slate-900 group-hover:text-orange-700">Quản trị</div>
              <div className="text-[11px] text-slate-600 font-mono">admin</div>
            </button>
          </div>
        </div>

        <div className="text-center text-xs text-slate-700">
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-orange-700 hover:text-orange-800 hover:underline">
            Đăng ký ngay
          </Link>
        </div>
      </div>
    </div>
  );
}
