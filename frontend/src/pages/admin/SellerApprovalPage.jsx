import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  Store,
  User,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatDateTime } from '../../utils/orderMeta';
import { matchesQuery } from '../../utils/searchUtils';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const STATUS_TABS = [
  { key: 'PENDING', label: 'Chờ duyệt', match: (s) => s === 'PENDING_APPROVAL' },
  { key: 'APPROVED', label: 'Đã duyệt', match: (s) => s === 'OPEN' || s === 'CLOSED' },
  { key: 'REJECTED', label: 'Từ chối', match: (s) => s === 'REJECTED' },
];

const SHOP_BADGE = {
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OPEN: { label: 'Đã duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Đang đóng cửa', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  REJECTED: { label: 'Từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const QUICK_REASONS = [
  'Địa chỉ cửa hàng chưa rõ ràng',
  'Số điện thoại liên hệ không hợp lệ',
  'Thiếu thông tin mô tả thực đơn / giấy phép',
];

export default function SellerApprovalPage() {
  const reduce = useReducedMotion();
  const toast = useToast();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [tab, setTab] = useState('PENDING');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [detailApp, setDetailApp] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await adminApi.getSellerApplications();
      setApplications(res?.data?.items || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải danh sách hồ sơ đăng ký mở quán.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['sellers', 'shops', 'accounts'], () => load({ silent: true }));

  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUS_TABS.map((t) => [t.key, applications.filter((a) => t.match(a.shop?.status)).length])
      ),
    [applications]
  );

  const visible = useMemo(() => {
    const activeTab = STATUS_TABS.find((t) => t.key === tab) || STATUS_TABS[0];
    return applications
      .filter((a) => activeTab.match(a.shop?.status))
      .filter((a) => {
        if (!query.trim()) return true;
        return (
          matchesQuery(a.shop?.name, query) ||
          matchesQuery(a.fullName, query) ||
          matchesQuery(a.username, query) ||
          matchesQuery(a.phone || a.shop?.phone, query) ||
          matchesQuery(a.shop?.address, query)
        );
      })
      .sort((a, b) => new Date(b.shop?.createdAt || 0) - new Date(a.shop?.createdAt || 0));
  }, [applications, tab, query]);

  const handleApprove = async (app) => {
    if (busyId) return;
    setBusyId(app.sellerId);
    try {
      const res = await adminApi.approveSeller(app.sellerId);
      setApplications((prev) =>
        prev.map((item) =>
          item.sellerId === app.sellerId
            ? {
                ...item,
                accountStatus: 'ACTIVE',
                shop: { ...(item.shop || {}), ...(res?.data?.shop || {}), status: 'OPEN', rejectReason: null },
              }
            : item
        )
      );
      setDetailApp(null);
      toast?.success?.(`Đã phê duyệt quán "${app.shop?.name}"`);
    } catch (e) {
      toast?.error?.(e?.message || 'Phê duyệt hồ sơ thất bại');
    } finally {
      setBusyId(null);
    }
  };

  const openRejectModal = (app) => {
    setRejectTarget(app);
    setRejectReason('');
  };

  const submitReject = async (e) => {
    e?.preventDefault();
    const text = rejectReason.trim();
    if (!rejectTarget || !text || busyId) return;
    setBusyId(rejectTarget.sellerId);
    try {
      const res = await adminApi.rejectSeller(rejectTarget.sellerId, text, rejectTarget);
      setApplications((prev) =>
        prev.map((item) =>
          item.sellerId === rejectTarget.sellerId
            ? {
                ...item,
                shop: {
                  ...(item.shop || {}),
                  ...(res?.data?.shop || {}),
                  status: 'REJECTED',
                  rejectReason: text,
                },
              }
            : item
        )
      );
      toast?.success?.(`Đã từ chối hồ sơ "${rejectTarget.shop?.name}"`);
      setRejectTarget(null);
      setDetailApp(null);
      setRejectReason('');
    } catch (err) {
      toast?.error?.(err?.message || 'Từ chối hồ sơ thất bại');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Duyệt người bán & cửa hàng"
        subtitle="Kiểm tra hồ sơ đăng ký mở quán, phê duyệt hoạt động hoặc phản hồi lý do từ chối."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* Thống kê nhanh */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminKpiCard
          icon={Clock}
          label="Hồ sơ chờ duyệt"
          value={counts.PENDING || 0}
          hint="Cần quản trị viên kiểm tra và xét duyệt"
          accent="amber"
          delay={0}
        />
        <AdminKpiCard
          icon={CheckCircle2}
          label="Quán đã phê duyệt"
          value={counts.APPROVED || 0}
          hint="Đang hoạt động trên sàn FoodOrderVN"
          accent="emerald"
          delay={0.04}
        />
        <AdminKpiCard
          icon={XCircle}
          label="Hồ sơ bị từ chối"
          value={counts.REJECTED || 0}
          hint="Chủ quán có thể cập nhật và gửi lại"
          accent="orange"
          delay={0.08}
        />
      </div>

      {/* Thanh tab lọc & ô tìm kiếm */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {STATUS_TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`relative inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50/80'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-sky-100 text-[#0B74E5]'
                  }`}
                >
                  {counts[t.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tên quán, chủ sở hữu, SĐT..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
        </div>
      </div>

      {/* Bảng danh sách hồ sơ */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Tên quán</th>
                <th className="px-4 py-3.5">Chủ sở hữu</th>
                <th className="px-4 py-3.5">SĐT</th>
                <th className="px-4 py-3.5">Địa chỉ</th>
                <th className="px-4 py-3.5">Ngày gửi yêu cầu</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <div className="h-4 animate-pulse rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              <AnimatePresence initial={false}>
                {!loading &&
                  visible.map((app) => {
                    const shop = app.shop || {};
                    const st = SHOP_BADGE[shop.status] || SHOP_BADGE.PENDING_APPROVAL;
                    const isPending = shop.status === 'PENDING_APPROVAL';
                    const isBusy = busyId === app.sellerId;

                    return (
                      <motion.tr
                        key={app.sellerId}
                        layout={!reduce}
                        initial={reduce ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="hover:bg-sky-50/50 transition-colors"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0B74E5] border border-sky-100">
                              <Store className="h-4 w-4" />
                            </span>
                            <div>
                              <div className="font-bold text-slate-900">{shop.name || 'Chưa đặt tên'}</div>
                              {shop.openingHours && (
                                <div className="text-xs text-slate-400">Giờ mở: {shop.openingHours}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800">{app.fullName}</div>
                          <div className="text-xs text-slate-400">@{app.username}</div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 tabular-nums">
                          {app.phone || shop.phone || '—'}
                        </td>
                        <td className="px-4 py-3.5 max-w-[240px]">
                          <p className="text-slate-600 line-clamp-2">{shop.address || '—'}</p>
                          {shop.rejectReason && (
                            <p className="mt-1 text-xs text-rose-600 line-clamp-1">
                              Lý do: {shop.rejectReason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateTime(shop.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailApp(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#0B74E5]" />
                              Chi tiết
                            </button>
                            {isPending && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleApprove(app)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Phê duyệt
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => openRejectModal(app)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Từ chối
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        {!loading && visible.length === 0 && !error && (
          <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
            <Inbox className="h-9 w-9 text-sky-300" />
            <p className="text-sm font-medium text-slate-600">
              Không có hồ sơ nào trong mục “{STATUS_TABS.find((t) => t.key === tab)?.label}”
            </p>
          </div>
        )}
      </div>

      {/* Modal Xem chi tiết hồ sơ */}
      <AdminModal
        open={!!detailApp}
        title={detailApp?.shop?.name || 'Chi tiết hồ sơ người bán'}
        subtitle={detailApp ? `Mã người bán #${detailApp.sellerId} · @${detailApp.username}` : ''}
        onClose={() => setDetailApp(null)}
        maxWidth="max-w-2xl"
        footer={
          detailApp && (
            <>
              <button
                type="button"
                onClick={() => setDetailApp(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              {detailApp.shop?.status === 'PENDING_APPROVAL' && (
                <>
                  <button
                    type="button"
                    disabled={busyId === detailApp.sellerId}
                    onClick={() => openRejectModal(detailApp)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" /> Từ chối
                  </button>
                  <button
                    type="button"
                    disabled={busyId === detailApp.sellerId}
                    onClick={() => handleApprove(detailApp)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Phê duyệt mở quán
                  </button>
                </>
              )}
            </>
          )
        }
      >
        {detailApp && (
          <div className="space-y-5 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5">
                <h3 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <User className="h-4 w-4 text-[#0B74E5]" /> Chủ sở hữu
                </h3>
                <div className="space-y-1.5 text-slate-700">
                  <p>
                    Họ tên: <strong className="text-slate-900">{detailApp.fullName}</strong>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {detailApp.email || '—'}
                  </p>
                  <p className="flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> {detailApp.phone || '—'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-sky-100 bg-sky-50/50 p-4 space-y-2.5">
                <h3 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Store className="h-4 w-4 text-[#0B74E5]" /> Thông tin cửa hàng
                </h3>
                <div className="space-y-1.5 text-slate-700">
                  <p className="flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> Hotline quán: {detailApp.shop?.phone || '—'}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" /> Giờ mở cửa: {detailApp.shop?.openingHours || '—'}
                  </p>
                  <p className="flex items-center gap-1.5 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" /> Ngày gửi: {formatDateTime(detailApp.shop?.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <p className="flex items-start gap-2 text-slate-700">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B74E5]" />
                <span>
                  <strong className="text-slate-900">Địa chỉ quán:</strong> {detailApp.shop?.address || '—'}
                </span>
              </p>
              <p className="text-slate-600 leading-relaxed">
                <strong className="text-slate-900">Mô tả:</strong> {detailApp.shop?.description || 'Không có mô tả'}
              </p>
              {detailApp.shop?.cuisineType && (
                <p className="text-slate-700">
                  <strong className="text-slate-900">Loại hình ẩm thực:</strong> {detailApp.shop.cuisineType}
                </p>
              )}
              {detailApp.shop?.licenseImage && (
                <div className="pt-2 space-y-1.5">
                  <strong className="text-slate-900 block">Giấy phép / Ảnh mặt tiền:</strong>
                  <img
                    src={resolveAssetUrl(detailApp.shop.licenseImage)}
                    alt={`Giấy phép ${detailApp.shop?.name || ''}`}
                    className="max-h-56 w-auto rounded-xl border border-slate-200 object-contain bg-slate-50"
                  />
                </div>
              )}
            </div>

            {detailApp.shop?.rejectReason && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700">
                <strong>Lý do từ chối:</strong> {detailApp.shop.rejectReason}
              </div>
            )}
          </div>
        )}
      </AdminModal>

      {/* Modal Từ chối hồ sơ kèm lý do */}
      <AdminModal
        open={!!rejectTarget}
        title="Từ chối hồ sơ đăng ký mở quán"
        subtitle={rejectTarget ? `${rejectTarget.shop?.name} (${rejectTarget.fullName})` : ''}
        onClose={() => setRejectTarget(null)}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="reject-seller-form"
              disabled={!rejectReason.trim() || busyId === rejectTarget?.sellerId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {busyId === rejectTarget?.sellerId && <Loader2 className="h-4 w-4 animate-spin" />}
              Xác nhận từ chối
            </button>
          </>
        }
      >
        <form id="reject-seller-form" onSubmit={submitReject} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            Lý do từ chối <span className="text-rose-500">*</span>
          </label>
          <textarea
            autoFocus
            rows={3}
            maxLength={255}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Nhập lý do rõ ràng để chủ quán chỉnh sửa hồ sơ..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-800 outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRejectReason(preset)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-[#0B74E5] cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
