import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChefHat, Loader2 } from 'lucide-react';
import { authApi } from '../../api/authApi';
import AuthSplitLayout from '../../components/auth/AuthSplitLayout';

export default function RegisterPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: '',
    password: '',
    fullName: '',
    email: '',
    phone: '',
    address: '',
    role: 'CUSTOMER',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [success, setSuccess] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validateForm = () => {
    const errs = {};
    const uname = form.username.trim();
    const fname = form.fullName.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (!uname) {
      errs.username = 'Vui lòng nhập tên đăng nhập.';
    } else if (uname.length < 3 || uname.length > 50 || !/^[a-zA-Z0-9_.-]+$/.test(uname)) {
      errs.username = 'Tên đăng nhập từ 3–50 ký tự, chỉ gồm chữ, số, dấu gạch dưới, gạch ngang hoặc chấm.';
    }

    if (!form.password) {
      errs.password = 'Vui lòng nhập mật khẩu.';
    } else if (form.password.length < 6 || form.password.length > 72) {
      errs.password = 'Mật khẩu phải từ 6 đến 72 ký tự.';
    }

    if (!fname) {
      errs.fullName = 'Vui lòng nhập họ và tên.';
    }

    if (!email) {
      errs.email = 'Vui lòng nhập email.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = 'Email không hợp lệ.';
    }

    if (!phone) {
      errs.phone = 'Vui lòng nhập số điện thoại.';
    } else if (!/^(0|\+84)\d{8,10}$/.test(phone.replace(/[\s.-]/g, ''))) {
      errs.phone = 'Số điện thoại không hợp lệ (ví dụ: 0901234567 hoặc +84901234567).';
    }

    return errs;
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setSuccess('');
    setFieldErrors({});

    const clientErrors = validateForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setError('Vui lòng kiểm tra lại các thông tin bên dưới.');
      return;
    }

    setLoading(true);
    try {
      await authApi.register({
        ...form,
        username: form.username.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim().replace(/[\s.-]/g, ''),
        address: form.address.trim() || undefined,
      });
      setSuccess('Đăng ký tài khoản thành công. Đang chuyển hướng sang trang đăng nhập...');
      setTimeout(() => navigate('/login'), 900);
    } catch (err) {
      const apiFieldErrors = {};
      if (Array.isArray(err?.errors)) {
        err.errors.forEach((item) => {
          if (item?.field && item?.message) {
            apiFieldErrors[item.field] = item.message;
          }
        });
      }
      if (err?.errorCode === 'USERNAME_ALREADY_USED' && !apiFieldErrors.username) {
        apiFieldErrors.username = err.message || 'Tên đăng nhập đã tồn tại';
      }
      if (err?.errorCode === 'EMAIL_ALREADY_USED' && !apiFieldErrors.email) {
        apiFieldErrors.email = err.message || 'Email đã được sử dụng';
      }
      if (err?.errorCode === 'PHONE_ALREADY_USED' && !apiFieldErrors.phone) {
        apiFieldErrors.phone = err.message || 'Số điện thoại đã được sử dụng';
      }
      setFieldErrors(apiFieldErrors);
      const messages = Object.values(apiFieldErrors);
      setError(
        messages.length > 1
          ? messages.join(' · ')
          : err?.message || 'Đăng ký không thành công. Tên đăng nhập hoặc email/số điện thoại có thể đã tồn tại.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout variant="register">
      <div className="w-full bg-white/95 backdrop-blur-[2px] border border-sky-100 rounded-3xl shadow-[0_14px_40px_rgba(11,116,229,0.09)] p-[clamp(1.25rem,2vw,1.85rem)] space-y-4">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ChefHat className="w-7 h-7" strokeWidth={2} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Tạo tài khoản mới</h1>
          <p className="text-xs text-slate-500">
            Đăng ký để đặt món giao tận nơi hoặc mở gian hàng trên FoodOrder VN
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{success}</span>
          </div>
        )}

        <form onSubmit={handleRegister} noValidate className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Bạn tham gia với vai trò
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'CUSTOMER' }))}
                className={`py-2.5 px-3 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  form.role === 'CUSTOMER'
                    ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                    : 'border-sky-100 bg-white text-slate-600 hover:bg-sky-50/50'
                }`}
              >
                Khách hàng đặt món
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'SELLER' }))}
                className={`py-2.5 px-3 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  form.role === 'SELLER'
                    ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                    : 'border-sky-100 bg-white text-slate-600 hover:bg-sky-50/50'
                }`}
              >
                Chủ quán / Bán đồ ăn
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="reg-username" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tên đăng nhập *
              </label>
              <input
                id="reg-username"
                name="username"
                type="text"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                  fieldErrors.username
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-sky-200 focus:border-[#0B74E5] focus:ring-sky-100'
                }`}
                placeholder="vd: nguyenvana"
                value={form.username}
                onChange={handleChange}
                required
              />
              {fieldErrors.username && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.username}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mật khẩu *
              </label>
              <input
                id="reg-password"
                name="password"
                type="password"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors font-mono ${
                  fieldErrors.password
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-sky-200 focus:border-[#0B74E5] focus:ring-sky-100'
                }`}
                placeholder="Tối thiểu 6 ký tự"
                value={form.password}
                onChange={handleChange}
                required
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="reg-fullname" className="block text-xs font-medium text-slate-700 mb-1.5">
              Họ và tên *
            </label>
            <input
              id="reg-fullname"
              name="fullName"
              type="text"
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                fieldErrors.fullName
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                  : 'border-sky-200 focus:border-[#0B74E5] focus:ring-sky-100'
              }`}
              placeholder="Nguyễn Văn A"
              value={form.fullName}
              onChange={handleChange}
              required
            />
            {fieldErrors.fullName && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.fullName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Email *
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                  fieldErrors.email
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-sky-200 focus:border-[#0B74E5] focus:ring-sky-100'
                }`}
                placeholder="a@gmail.com"
                value={form.email}
                onChange={handleChange}
                required
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                Số điện thoại *
              </label>
              <input
                id="reg-phone"
                name="phone"
                type="text"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-colors font-mono tabular-nums ${
                  fieldErrors.phone
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-sky-200 focus:border-[#0B74E5] focus:ring-sky-100'
                }`}
                placeholder="0901234567"
                value={form.phone}
                onChange={handleChange}
                required
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
              )}
            </div>
          </div>

          {form.role === 'CUSTOMER' && (
            <div>
              <label htmlFor="reg-address" className="block text-xs font-medium text-slate-700 mb-1.5">
                Địa chỉ nhận hàng mặc định (tùy chọn)
              </label>
              <input
                id="reg-address"
                name="address"
                type="text"
                className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện"
                value={form.address}
                onChange={handleChange}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.25)] transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 mt-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}</span>
          </button>
        </form>

        <div className="text-center text-xs text-slate-500 pt-3 border-t border-sky-100">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-[#0B74E5] hover:underline">
            Đăng nhập ngay
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
