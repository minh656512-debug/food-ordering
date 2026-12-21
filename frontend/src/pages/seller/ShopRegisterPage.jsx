import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  MapPin,
  Phone,
  Send,
  Store,
  Upload,
  XCircle,
} from 'lucide-react';
import { sellerApi } from '../../api/sellerApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatDateTime } from '../../utils/orderMeta';
import { resolveAssetUrl } from '../../utils/apiUrl';
import {
  AdminErrorBanner,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const CUISINE_TYPES = [
  'Cơm & Món mặn',
  'Bún - Phở - Mì',
  'Trà sữa & Đồ uống',
  'Ăn vặt & Bánh mì',
  'Tráng miệng & Chè',
  'Đa dạng món Việt',
];

const getStatusMeta = (shop) => {
  if (!shop) {
    return {
      label: 'Chưa đăng ký',
      desc: 'Điền thông tin cửa hàng bên dưới để gửi Admin xét duyệt.',
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      Icon: Store,
    };
  }
  if (shop.status === 'PENDING_APPROVAL') {
    return {
      label: 'Đang chờ Admin duyệt',
      desc: 'Hồ sơ của bạn đã được ghi nhận và đang chờ quản trị viên phê duyệt.',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      Icon: Clock,
    };
  }
  if (shop.status === 'REJECTED') {
    return {
      label: 'Hồ sơ cần chỉnh sửa',
      desc: shop.rejectReason || 'Hồ sơ trước đây chưa đạt yêu cầu, hãy cập nhật và gửi lại.',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      Icon: XCircle,
    };
  }
  return {
    label: 'Đã duyệt',
    desc: 'Cửa hàng đã được phê duyệt và sẵn sàng tiếp nhận đơn hàng.',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  };
};

export default function ShopRegisterPage() {
  const toast = useToast();

  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [showAdditionalForm, setShowAdditionalForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    address: '',
    phone: '',
    cuisineType: CUISINE_TYPES[0],
    openingHours: '07:00 - 21:00',
    description: '',
    licenseImage: '',
  });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await sellerApi.getMyShop();
      const s = res?.data || null;
      setShop(s);
      setFromMock(!!res?.fromMock);
      if (!silent && s && s.status === 'REJECTED') {
        setForm({
          name: s.name || '',
          address: s.address || '',
          phone: s.phone || '',
          cuisineType: s.cuisineType || CUISINE_TYPES[0],
          openingHours: s.openingHours || '07:00 - 21:00',
          description: s.description || '',
          licenseImage: s.licenseImage || '',
        });
      }
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể kiểm tra trạng thái đăng ký cửa hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['sellers', 'shops'], () => load({ silent: true }));

  const handleUploadLicense = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((f) => ({ ...f, licenseImage: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim() || !form.phone.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await sellerApi.registerShop(form);
      setShop(res?.data || null);
      setShowAdditionalForm(false);
      setForm({
        name: '',
        address: '',
        phone: '',
        cuisineType: CUISINE_TYPES[0],
        openingHours: '07:00 - 21:00',
        description: '',
        licenseImage: '',
      });
      toast?.success?.(res?.message || 'Đã gửi yêu cầu đăng ký cửa hàng thành công');
    } catch (err) {
      toast?.error?.(err?.message || 'Gửi yêu cầu đăng ký thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const statusMeta = getStatusMeta(shop);
  const StatusIcon = statusMeta.Icon;
  const canSubmit = !shop || shop.status === 'REJECTED' || showAdditionalForm;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Đăng ký cửa hàng"
        subtitle="Theo dõi trạng thái xét duyệt hồ sơ mở quán hoặc gửi thông tin đăng ký mới."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* Thẻ trạng thái hồ sơ hiện tại */}
      <section className="rounded-2xl border border-sky-100 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-[#0B74E5]">
              <StatusIcon className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900">
                  {shop ? shop.name : 'Trạng thái hồ sơ cửa hàng'}
                </h2>
                <span className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${statusMeta.cls}`}>
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-sm text-slate-600">{statusMeta.desc}</p>
              {shop && (
                <p className="text-xs text-slate-400 tabular-nums">
                  {shop.address} · SĐT: {shop.phone}
                  {shop.createdAt ? ` · Ngày gửi: ${formatDateTime(shop.createdAt)}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {shop && (shop.status === 'OPEN' || shop.status === 'CLOSED') && (
              <Link
                to="/seller/shop-info"
                className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-[#0B74E5] hover:bg-sky-100"
              >
                Quản lý thông tin quán
              </Link>
            )}
            {shop && shop.status !== 'REJECTED' && (
              <button
                type="button"
                onClick={() => setShowAdditionalForm((v) => !v)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {showAdditionalForm ? 'Ẩn form đăng ký thêm' : 'Đăng ký quán mới'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Form đăng ký cửa hàng */}
      {canSubmit && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-sky-100 bg-white p-6 shadow-xs space-y-5"
        >
          <div className="border-b border-slate-100 pb-3.5">
            <h2 className="text-base font-bold text-slate-900">
              {shop?.status === 'REJECTED' ? 'Cập nhật và gửi duyệt lại hồ sơ' : 'Thông tin đăng ký cửa hàng mới'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sau khi gửi, hồ sơ sẽ chuyển sang trạng thái chờ Admin phê duyệt.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên cửa hàng <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ví dụ: Bún Bò Huế Gia Truyền"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Số điện thoại liên hệ <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="0902000111"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Loại hình ẩm thực
              </label>
              <select
                value={form.cuisineType}
                onChange={(e) => setForm((f) => ({ ...f, cuisineType: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              >
                {CUISINE_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giờ hoạt động dự kiến
              </label>
              <input
                type="text"
                value={form.openingHours}
                onChange={(e) => setForm((f) => ({ ...f, openingHours: e.target.value }))}
                placeholder="07:00 - 21:00"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Địa chỉ cửa hàng <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Số nhà, đường, phường/xã, quận/huyện, thành phố"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Mô tả quán
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Giới thiệu thế mạnh món ăn, phong cách phục vụ..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Giấy phép kinh doanh / Ảnh mặt tiền quán
            </label>
            <div className="flex flex-wrap items-center gap-4">
              {form.licenseImage ? (
                <img
                  src={resolveAssetUrl(form.licenseImage)}
                  alt="Ảnh hồ sơ quán"
                  className="h-20 w-28 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-28 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                  <FileCheck2 className="h-6 w-6" />
                </div>
              )}

              <div className="flex-1 min-w-[200px] space-y-2">
                <input
                  type="text"
                  value={form.licenseImage.startsWith('data:') ? '' : form.licenseImage}
                  onChange={(e) => setForm((f) => ({ ...f, licenseImage: e.target.value }))}
                  placeholder="Dán liên kết ảnh hoặc tải ảnh giấy phép / quán từ máy"
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0B74E5]"
                />
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:border-sky-300 cursor-pointer">
                    <Upload className="h-3.5 w-3.5 text-[#0B74E5]" />
                    Chọn ảnh minh họa
                    <input type="file" accept="image/*" onChange={handleUploadLicense} className="sr-only" />
                  </label>
                  {form.licenseImage && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, licenseImage: '' }))}
                      className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B74E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0284C7] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Gửi yêu cầu đăng ký
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
