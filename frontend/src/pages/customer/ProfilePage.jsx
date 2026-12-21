import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { USE_MOCK } from '../../api/axiosClient';
import { authApi } from '../../api/authApi';
import { uploadApi } from '../../api/uploadApi';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { resolveAssetUrl } from '../../utils/apiUrl';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const fileInputRef = useRef(null);

  const avatarKey = user ? `userAvatar_${user.accountId || user.username}` : '';

  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
  });
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState(() => {
    if (!USE_MOCK) return user?.avatar || '';
    return avatarKey ? localStorage.getItem(avatarKey) || user?.avatar || '' : user?.avatar || '';
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');

  useEffect(() => {
    const loadProfile = async () => {
      if (user?.role && user.role !== 'CUSTOMER' && user.role !== 'SELLER') {
        setLoading(false);
        return;
      }
      try {
        const res =
          user?.role === 'SELLER'
            ? await authApi.getSellerProfile()
            : await authApi.getCustomerProfile();
        const data = res?.data;
        if (data) {
          setForm({
            fullName: data.fullName || '',
            email: data.email || '',
            phone: data.phone || '',
            address: data.address || '',
          });
          if (user?.role !== 'SELLER') {
            setLoyaltyPoints(data.loyaltyPoints ?? 0);
          }
          if (data.avatar !== undefined) {
            setAvatarUrl(data.avatar || '');
            if (!USE_MOCK && user) {
              const nextUser = { ...user, avatar: data.avatar || null };
              localStorage.setItem('currentUser', JSON.stringify(nextUser));
              setUser(nextUser);
            }
          }
        }
      } catch (err) {
        setError(err?.message || 'Không thể tải thông tin hồ sơ');
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [user?.role, user?.accountId]);

  useRealtimeRefresh(
    ['orders', 'profile'],
    async () => {
      if (user?.role && user.role !== 'CUSTOMER') return;
      try {
        const res = await authApi.getCustomerProfile();
        if (res?.data && res.data.loyaltyPoints !== undefined) {
          setLoyaltyPoints(res.data.loyaltyPoints ?? 0);
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có
      }
    },
    { enabled: !user?.role || user.role === 'CUSTOMER' }
  );

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleAvatarFile = async (e) => {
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

    if (USE_MOCK) {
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
      return;
    }

    setError('');
    setSuccess('');
    try {
      const uploadedUrl = await uploadApi.uploadImageFile(file, 'avatar');
      if (!uploadedUrl) {
        throw new Error('Không nhận được đường dẫn ảnh từ máy chủ');
      }
      await authApi.updateMyAvatar(uploadedUrl);
      setAvatarUrl(uploadedUrl);
      if (user) {
        const nextUser = { ...user, avatar: uploadedUrl };
        localStorage.setItem('currentUser', JSON.stringify(nextUser));
        setUser(nextUser);
      }
      window.dispatchEvent(new Event('avatar-updated'));
      setSuccess('Đã cập nhật ảnh đại diện');
    } catch (err) {
      setError(err?.message || 'Không thể tải ảnh đại diện lên máy chủ');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (USE_MOCK) {
      if (avatarKey) {
        localStorage.removeItem(avatarKey);
        window.dispatchEvent(new Event('avatar-updated'));
      }
      setAvatarUrl('');
      setSuccess('Đã gỡ ảnh đại diện');
      return;
    }
    setError('');
    setSuccess('');
    try {
      await authApi.updateMyAvatar(null);
      setAvatarUrl('');
      if (user) {
        const nextUser = { ...user, avatar: null };
        localStorage.setItem('currentUser', JSON.stringify(nextUser));
        setUser(nextUser);
      }
      window.dispatchEvent(new Event('avatar-updated'));
      setSuccess('Đã gỡ ảnh đại diện');
    } catch (err) {
      setError(err?.message || 'Không thể gỡ ảnh đại diện');
    }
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
        address: form.address.trim() || null,
      };

      if (user?.role === 'CUSTOMER') {
        const res = await authApi.updateCustomerProfile(payload);
        const updated = res?.data;
        if (updated) {
          setForm({
            fullName: updated.fullName || '',
            email: updated.email || '',
            phone: updated.phone || '',
            address: updated.address || '',
          });
        }
      } else if (user?.role === 'SELLER') {
        const sellerPayload = {
          fullName: payload.fullName,
          email: payload.email,
          phone: payload.phone,
        };
        const res = await authApi.updateSellerProfile(sellerPayload);
        const updated = res?.data;
        if (updated) {
          setForm((prev) => ({
            ...prev,
            fullName: updated.fullName || '',
            email: updated.email || '',
            phone: updated.phone || '',
          }));
        }
      }

      if (user) {
        const nextUser =
          user.role === 'SELLER'
            ? { ...user, fullName: payload.fullName, email: payload.email, phone: payload.phone }
            : { ...user, ...payload };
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
        newPassword: pwdForm.newPassword,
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
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hồ sơ cá nhân</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Quản lý ảnh đại diện, thông tin liên hệ và bảo mật tài khoản
        </p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] p-6 space-y-5 h-fit">
          <div className="flex flex-col items-center text-center space-y-3">
            {avatarUrl ? (
              <img
                src={resolveAssetUrl(avatarUrl)}
                alt={displayName}
                className="w-24 h-24 rounded-full object-cover border-2 border-sky-200"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-sky-50 text-[#0B74E5] border-2 border-sky-200 flex items-center justify-center text-2xl font-bold">
                {initials || 'U'}
              </div>
            )}

            <div>
              <div className="text-sm font-bold text-slate-900">{displayName}</div>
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
                className="px-3.5 py-1.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-[#0284C7] transition-colors cursor-pointer"
              >
                Đổi avatar
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  className="px-3.5 py-1.5 rounded-full border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
                >
                  Xóa ảnh
                </button>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-sky-100 space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Vai trò</span>
              <span className="font-semibold text-slate-900">
                {user?.role === 'ADMIN' ? 'Quản trị' : user?.role === 'SELLER' ? 'Chủ quán' : 'Khách hàng'}
              </span>
            </div>
            {user?.role === 'CUSTOMER' && (
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Điểm tích lũy</span>
                <span className="font-mono font-bold text-[#F97316] tabular-nums">
                  {loyaltyPoints} điểm
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="md:col-span-2 space-y-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] p-6 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-sky-100">
              Thông tin cá nhân
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Họ và tên</label>
              <input
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={handleChange}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                placeholder="Nguyễn Văn An"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                  placeholder="email@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Số điện thoại</label>
                <input
                  name="phone"
                  type="text"
                  value={form.phone}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 font-mono tabular-nums focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                  placeholder="0901000001"
                />
              </div>
            </div>

            {user?.role !== 'SELLER' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Địa chỉ giao hàng</label>
                <input
                  name="address"
                  type="text"
                  value={form.address}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                  placeholder="Số nhà, tên đường, phường/xã, quận/huyện"
                />
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] p-6 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 pb-3 border-b border-sky-100">
              Đổi mật khẩu
            </h2>

            {pwdError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{pwdError}</span>
              </div>
            )}

            {pwdSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{pwdSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Mật khẩu hiện tại</label>
              <input
                name="currentPassword"
                type="password"
                value={pwdForm.currentPassword}
                onChange={handlePwdChange}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                placeholder="Nhập mật khẩu hiện tại"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Mật khẩu mới</label>
                <input
                  name="newPassword"
                  type="password"
                  value={pwdForm.newPassword}
                  onChange={handlePwdChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 text-sm text-slate-900 font-mono focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={changingPwd}
                className="px-5 py-2.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0284C7] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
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
