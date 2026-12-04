import React, { useState, useEffect, useRef } from 'react';
import { authApi } from '../../api/authApi';
import { useAuth } from '../../hooks/useAuth';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const fileInputRef = useRef(null);

  const avatarKey = user ? `userAvatar_${user.accountId || user.username}` : '';

  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || ''
  });
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState(() => (avatarKey ? localStorage.getItem(avatarKey) || '' : ''));

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // State đổi mật khẩu
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  useEffect(() => {
    const loadProfile = async () => {
      if (user?.role && user.role !== 'CUSTOMER') {
        setLoading(false);
        return;
      }
      try {
        const res = await authApi.getCustomerProfile();
        const data = res.data;
        if (data) {
          setForm({
            fullName: data.fullName || '',
            email: data.email || '',
            phone: data.phone || '',
            address: data.address || ''
          });
          setLoyaltyPoints(data.loyaltyPoints ?? 0);
        }
      } catch (err) {
        setError(err?.message || 'Không thể tải thông tin hồ sơ');
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [user?.role]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleAvatarFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP)');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Ảnh đại diện cần nhỏ hơn 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (avatarKey) {
        localStorage.setItem(avatarKey, result);
        window.dispatchEvent(new Event('avatar-updated'));
      }
      setAvatarUrl(result);
      setError('');
      setSuccess('Đã cập nhật ảnh đại diện');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    if (avatarKey) {
      localStorage.removeItem(avatarKey);
      window.dispatchEvent(new Event('avatar-updated'));
    }
    setAvatarUrl('');
    setSuccess('Đã gỡ ảnh đại diện');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim()) {
      setError('Họ tên, email và số điện thoại là bắt buộc');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim() || null
      };

      if (user?.role === 'CUSTOMER') {
        const res = await authApi.updateCustomerProfile(payload);
        const updated = res.data;
        if (updated) {
          setForm({
            fullName: updated.fullName || '',
            email: updated.email || '',
            phone: updated.phone || '',
            address: updated.address || ''
          });
        }
      }

      if (user) {
        const nextUser = { ...user, ...payload };
        localStorage.setItem('currentUser', JSON.stringify(nextUser));
        setUser(nextUser);
      }

      setSuccess('Đã lưu thông tin cá nhân');
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật thông tin. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const handlePwdChange = (e) => {
    setPwdForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');

    if (!pwdForm.currentPassword || !pwdForm.newPassword || !pwdForm.confirmPassword) {
      setPwdError('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới');
      return;
    }
    if (pwdForm.newPassword.length < 6) {
      setPwdError('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('Xác nhận mật khẩu mới không khớp');
      return;
    }

    setChangingPwd(true);
    try {
      await authApi.changePassword({
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwdSuccess('Đổi mật khẩu thành công');
    } catch (err) {
      setPwdError(err?.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại.');
    } finally {
      setChangingPwd(false);
    }
  };

  const displayName = form.fullName || user?.fullName || user?.username || 'Tài khoản';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center text-sm text-slate-500">
        Đang tải thông tin hồ sơ...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Hồ sơ cá nhân</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Quản lý ảnh đại diện và thông tin liên hệ của bạn
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
          <svg className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2.5">
          <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Cột trái: Avatar & tóm tắt tài khoản */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 h-fit">
          <div className="flex flex-col items-center text-center space-y-3">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-24 h-24 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-orange-50 text-orange-700 border border-orange-200 flex items-center justify-center text-2xl font-semibold">
                {initials || 'U'}
              </div>
            )}

            <div>
              <div className="text-sm font-semibold text-slate-900">{displayName}</div>
              <div className="text-xs text-slate-500 font-mono mt-0.5">@{user?.username}</div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFile}
              className="hidden"
            />

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
              >
                Đổi avatar
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-xs font-medium text-rose-600 transition-colors cursor-pointer"
                >
                  Xóa ảnh
                </button>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Vai trò</span>
              <span className="font-medium text-slate-900">
                {user?.role === 'ADMIN' ? 'Quản trị' : user?.role === 'SELLER' ? 'Chủ quán' : 'Khách hàng'}
              </span>
            </div>
            {user?.role === 'CUSTOMER' && (
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Điểm tích lũy</span>
                <span className="font-mono font-semibold text-orange-600 tabular-nums">
                  {loyaltyPoints} điểm
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Cột phải: Thông tin cá nhân & Đổi mật khẩu */}
        <div className="md:col-span-2 space-y-6">
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
              Thông tin cá nhân
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Họ và tên
              </label>
              <input
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={handleChange}
                required
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="Nguyễn Văn An"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email
                </label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                  placeholder="email@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Số điện thoại
                </label>
                <input
                  name="phone"
                  type="text"
                  value={form.phone}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                  placeholder="0901000001"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Địa chỉ giao hàng
              </label>
              <input
                name="address"
                type="text"
                value={form.address}
                onChange={handleChange}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>

          {/* Đổi mật khẩu */}
          <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
              Đổi mật khẩu
            </h2>

            {pwdError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                <svg className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{pwdError}</span>
              </div>
            )}

            {pwdSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{pwdSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Mật khẩu hiện tại
              </label>
              <input
                name="currentPassword"
                type="password"
                value={pwdForm.currentPassword}
                onChange={handlePwdChange}
                required
                className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                placeholder="Nhập mật khẩu hiện tại"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mật khẩu mới
                </label>
                <input
                  name="newPassword"
                  type="password"
                  value={pwdForm.newPassword}
                  onChange={handlePwdChange}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                  placeholder="Tối thiểu 6 ký tự"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  name="confirmPassword"
                  type="password"
                  value={pwdForm.confirmPassword}
                  onChange={handlePwdChange}
                  required
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition-colors"
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={changingPwd}
                className="px-5 py-2.5 rounded-lg border border-slate-200 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                {changingPwd ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
