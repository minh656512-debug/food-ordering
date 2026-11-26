import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../../api/authApi';

export default function RegisterPage() {
  const navigate = useNavigate();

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

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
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
      setTimeout(() => {
        navigate('/login');
      }, 1500);
    } catch (err) {
      setError(err?.message || 'Đăng ký không thành công. Tên đăng nhập hoặc email/sđt có thể đã tồn tại.');
    } finally {
      setLoading(false);
    }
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

      {/* Khung đăng ký đặt bên trái, nền trong suốt trên desktop để hòa vào vùng trắng của background */}
      <div className="relative z-10 max-w-[440px] w-full bg-white/85 backdrop-blur-sm lg:bg-transparent lg:backdrop-blur-none rounded-2xl border-[1.5px] border-orange-500/75 p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-2.5">
          <img
            src="/logo.png"
            alt="FoodOrderVN Logo"
            className="mx-auto w-16 h-16 object-cover rounded-full border-2 border-orange-500/80"
          />
          <h1 className="font-sans text-2xl font-extrabold text-slate-900 tracking-tight">
            Tạo tài khoản mới
          </h1>
          <p className="text-xs text-slate-600">
            Đăng ký để đặt món giao tận nơi hoặc mở gian hàng ẩm thực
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

        {success && (
          <div className="p-3 text-xs bg-emerald-50/90 border border-emerald-400 text-emerald-800 rounded-xl flex items-start gap-2">
            <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span className="leading-relaxed">{success}</span>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1.5">
              Bạn tham gia với vai trò
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'CUSTOMER' }))}
                className={`py-2.5 px-3 text-xs font-medium rounded-xl border-[1.5px] bg-transparent transition-colors cursor-pointer ${
                  form.role === 'CUSTOMER'
                    ? 'border-orange-600 text-orange-700 ring-1 ring-orange-500/30'
                    : 'border-orange-500/45 text-slate-800 hover:border-orange-500'
                }`}
              >
                Khách hàng đặt món
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'SELLER' }))}
                className={`py-2.5 px-3 text-xs font-medium rounded-xl border-[1.5px] bg-transparent transition-colors cursor-pointer ${
                  form.role === 'SELLER'
                    ? 'border-orange-600 text-orange-700 ring-1 ring-orange-500/30'
                    : 'border-orange-500/45 text-slate-800 hover:border-orange-500'
                }`}
              >
                Chủ quán / Bán đồ ăn
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-900 mb-1.5">
                Tên đăng nhập *
              </label>
              <input
                name="username"
                type="text"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="vd: nguyenvana"
                value={form.username}
                onChange={handleChange}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-900 mb-1.5">
                Mật khẩu *
              </label>
              <input
                name="password"
                type="password"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors font-mono"
                placeholder="Tối thiểu 6 ký tự"
                value={form.password}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-900 mb-1.5">
              Họ và tên *
            </label>
            <input
              name="fullName"
              type="text"
              className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors"
              placeholder="Nguyễn Văn A"
              value={form.fullName}
              onChange={handleChange}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-900 mb-1.5">
                Email *
              </label>
              <input
                name="email"
                type="email"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="a@gmail.com"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-900 mb-1.5">
                Số điện thoại *
              </label>
              <input
                name="phone"
                type="text"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors font-mono"
                placeholder="0901234567"
                value={form.phone}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {form.role === 'CUSTOMER' && (
            <div>
              <label className="block text-xs font-medium text-slate-900 mb-1.5">
                Địa chỉ nhận hàng mặc định (tùy chọn)
              </label>
              <input
                name="address"
                type="text"
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-orange-500/60 hover:border-orange-500 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện"
                value={form.address}
                onChange={handleChange}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl border-[1.5px] border-orange-600 bg-orange-600 hover:bg-orange-700 text-white font-medium text-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer mt-2"
          >
            {loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-700 pt-3 border-t border-orange-500/25">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-orange-700 hover:text-orange-800 hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </div>
  );
}
