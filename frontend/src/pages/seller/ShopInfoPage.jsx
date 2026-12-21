import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Save,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import { sellerApi } from '../../api/sellerApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { compressImageFile } from '../../utils/shopMediaStorage';
import { resolveAssetUrl } from '../../utils/apiUrl';
import {
  AdminErrorBanner,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const PHONE_REGEX = /^(0|\+84)\d{8,10}$/;

const splitHours = (str = '') => {
  const m = String(str).match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (m) return { openTime: m[1].padStart(5, '0'), closeTime: m[2].padStart(5, '0') };
  return { openTime: '07:00', closeTime: '21:00' };
};

export default function ShopInfoPage() {
  const toast = useToast();

  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [openTime, setOpenTime] = useState('07:00');
  const [closeTime, setCloseTime] = useState('21:00');
  const [avatar, setAvatar] = useState('');
  const [cover, setCover] = useState('');

  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const hydrateForm = (data) => {
    if (!data) return;
    setName(data.name || '');
    setPhone(data.phone || '');
    setAddress(data.address || '');
    setDescription(data.description || '');
    const { openTime: ot, closeTime: ct } = splitHours(data.openingHours);
    setOpenTime(ot);
    setCloseTime(ct);
    setAvatar(data.avatar || data.logoImage || '');
    setCover(data.cover || data.coverImage || '');
  };

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await sellerApi.getMyShop();
      setShop(res?.data || null);
      if (!silent) {
        hydrateForm(res?.data);
      }
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải thông tin cửa hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['sellers'], () => load({ silent: true }));

  const handleUploadImage = async (file, setter, options) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, options);
      if (dataUrl) {
        setter(dataUrl);
        setSavedNotice('');
      }
    } catch {
      const msg = 'Không thể đọc tệp ảnh đã chọn';
      setError(msg);
      toast?.error?.(msg);
    }
  };

  const handleToggleOpen = async () => {
    if (!shop || toggling) return;
    const nextStatus = shop.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    const prevShop = shop;
    setToggling(true);
    setError('');
    setShop((s) => (s ? { ...s, status: nextStatus } : s));
    try {
      const res = await sellerApi.changeMyShopStatus(nextStatus);
      const updated = res?.data ? { ...shop, ...res.data, status: nextStatus } : { ...shop, status: nextStatus };
      setShop(updated);
      toast?.success?.(
        nextStatus === 'OPEN' ? 'Cửa hàng đã mở cửa đón khách' : 'Cửa hàng đã tạm nghỉ'
      );
    } catch (err) {
      setShop(prevShop);
      const msg = err?.message || 'Không thể đổi trạng thái hoạt động';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSavedNotice('');

    const cleanName = name.trim();
    const cleanPhone = phone.replace(/[\s.-]/g, '').trim();
    const cleanAddress = address.trim();

    if (!cleanName) {
      const msg = 'Tên cửa hàng không được để trống';
      setError(msg);
      toast?.error?.(msg);
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      const msg = 'Số điện thoại không hợp lệ (ví dụ: 0243000001 hoặc +84901234567)';
      setError(msg);
      toast?.error?.(msg);
      return;
    }
    if (!cleanAddress) {
      const msg = 'Địa chỉ cửa hàng không được để trống';
      setError(msg);
      toast?.error?.(msg);
      return;
    }

    setSaving(true);
    try {
      const openingHours = `${openTime} - ${closeTime}`;
      const res = await sellerApi.updateMyShop({
        name: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        description,
        openingHours,
        avatar,
        cover,
      });
      if (res?.data) {
        setShop((prev) => ({ ...(prev || {}), ...res.data }));
        hydrateForm(res.data);
      }
      setSavedNotice('Đã lưu thông tin cửa hàng thành công');
      toast?.success?.('Cập nhật thông tin cửa hàng thành công');
      if (res?.mediaWarning) {
        toast?.info?.(res.mediaWarning);
      }
    } catch (err) {
      const msg = err?.message || 'Cập nhật cửa hàng thất bại';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const isApproved = shop && (shop.status === 'OPEN' || shop.status === 'CLOSED');
  const isOpen = shop?.status === 'OPEN';

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Thông tin cửa hàng"
        subtitle="Chỉnh sửa hồ sơ hiển thị, giờ phục vụ và bật tắt trạng thái mở cửa nhận đơn."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
        actions={
          isApproved ? (
            <Link
              to={`/restaurants/${shop.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-semibold text-[#0B74E5] transition-colors hover:bg-sky-100"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Xem trang cửa hàng</span>
            </Link>
          ) : null
        }
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {loading && !shop ? (
        <div className="h-72 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="h-32 rounded-xl bg-slate-100" />
          <div className="mt-4 h-6 w-1/3 rounded bg-slate-100" />
          <div className="mt-3 h-20 rounded-xl bg-slate-50" />
        </div>
      ) : !isApproved ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#0B74E5]">
            <Store className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              {!shop
                ? 'Tài khoản chưa có cửa hàng'
                : shop.status === 'PENDING_APPROVAL'
                  ? `Cửa hàng "${shop.name}" đang chờ Admin duyệt`
                  : `Hồ sơ "${shop.name}" đã bị từ chối`}
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {!shop
                ? 'Vui lòng gửi hồ sơ đăng ký mở quán để bắt đầu kinh doanh trên FoodOrderVN.'
                : shop.status === 'PENDING_APPROVAL'
                  ? 'Sau khi quản trị viên phê duyệt, bạn có thể cập nhật ảnh quán, giờ mở cửa và nhận đơn.'
                  : shop.rejectReason || 'Vui lòng cập nhật lại thông tin và gửi duyệt lại.'}
            </p>
          </div>
          <Link
            to="/seller/register-shop"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0284C7]"
          >
            Đi tới trang Đăng ký cửa hàng
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Thẻ ảnh bìa, ảnh đại diện & công tắc Đang mở cửa / Tạm nghỉ */}
          <section className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-xs">
            <div className="relative h-44 sm:h-52 bg-gradient-to-r from-slate-800 to-slate-700">
              {cover ? (
                <img src={resolveAssetUrl(cover)} alt="Ảnh bìa quán" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
                  <span className="text-xs font-medium">Chưa có ảnh bìa cửa hàng</span>
                </div>
              )}

              <div className="absolute right-4 bottom-4 flex items-center gap-2">
                {cover && (
                  <button
                    type="button"
                    onClick={() => {
                      setCover('');
                      setSavedNotice('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-rose-600 shadow-sm hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa ảnh bìa
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-sky-50 cursor-pointer">
                  <Camera className="h-3.5 w-3.5 text-[#0B74E5]" />
                  Đổi ảnh bìa
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Đổi ảnh bìa"
                    onChange={(e) =>
                      handleUploadImage(e.target.files?.[0], setCover, {
                        maxWidth: 1280,
                        maxHeight: 640,
                        quality: 0.8,
                      })
                    }
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-6">
              <div className="flex items-end gap-4 -mt-10 relative z-10">
                <div className="relative h-20 w-20 rounded-2xl border-4 border-white bg-sky-50 shadow-md overflow-hidden flex items-center justify-center">
                  {avatar ? (
                    <img src={resolveAssetUrl(avatar)} alt={name} className="h-full w-full object-cover" />
                  ) : (
                    <Store className="h-8 w-8 text-[#0B74E5]" strokeWidth={1.6} />
                  )}
                  <label
                    title="Tải ảnh đại diện quán"
                    className="absolute inset-0 flex items-center justify-center bg-slate-900/40 opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Upload className="h-5 w-5 text-white" />
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Đổi ảnh đại diện"
                      onChange={(e) =>
                        handleUploadImage(e.target.files?.[0], setAvatar, {
                          maxWidth: 360,
                          maxHeight: 360,
                          quality: 0.85,
                        })
                      }
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="pt-10">
                  <h2 className="text-lg font-bold text-slate-900">{name || shop.name}</h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#0B74E5]" />
                      <span className="tabular-nums">{openTime} – {closeTime}</span>
                    </span>
                    {avatar && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatar('');
                          setSavedNotice('');
                        }}
                        className="text-rose-600 hover:underline font-medium cursor-pointer"
                      >
                        Xóa ảnh đại diện
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Công tắc Đang mở cửa / Tạm nghỉ */}
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5">
                <div>
                  <div className="text-xs font-medium text-slate-500">Trạng thái đón khách</div>
                  <div className={`text-sm font-semibold ${isOpen ? 'text-emerald-700' : 'text-slate-600'}`}>
                    {isOpen ? 'Đang mở cửa' : 'Tạm nghỉ'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOpen}
                  disabled={toggling}
                  onClick={handleToggleOpen}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    isOpen ? 'border-[#0B74E5] bg-[#0B74E5]' : 'border-slate-300 bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      isOpen ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Form thông tin chi tiết */}
          <section className="rounded-2xl border border-sky-100 bg-white p-6 shadow-xs space-y-5">
            {savedNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {savedNotice}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="shop-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Tên cửa hàng <span className="text-rose-500">*</span>
                </label>
                <input
                  id="shop-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label
                  htmlFor="shop-phone"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Số điện thoại liên hệ <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="shop-phone"
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="shop-address"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Địa chỉ cửa hàng <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="shop-address"
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="shop-open-time"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Giờ mở cửa – đóng cửa
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="shop-open-time"
                    type="time"
                    aria-label="Giờ mở cửa"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5]"
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    id="shop-close-time"
                    type="time"
                    aria-label="Giờ đóng cửa"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="shop-description"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Mô tả cửa hàng
              </label>
              <textarea
                id="shop-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Giới thiệu món đặc trưng, cam kết vệ sinh và thời gian chuẩn bị món..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Lưu thay đổi
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
