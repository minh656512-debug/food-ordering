import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Inbox,
  Loader2,
  PauseCircle,
  Pencil,
  Percent,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Ticket,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { promotionApi } from '../../api/promotionApi';
import { menuApi } from '../../api/menuApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import { matchesQuery } from '../../utils/searchUtils';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const DISCOUNT_MODE_OPTIONS = [
  { value: 'FIXED', label: 'Giảm số tiền cố định (đ)' },
  { value: 'PERCENT', label: 'Giảm theo phần trăm (%)' },
  { value: 'SHIPPING', label: 'Hỗ trợ phí giao hàng (đ)' },
];

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'SCHEDULED', label: 'Đã lên lịch' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'PAUSED', label: 'Tạm dừng' },
  { value: 'EXPIRED', label: 'Hết hạn' },
];

const STATUS_BADGES = {
  DRAFT: { label: 'Nháp', cls: 'border-slate-200 bg-slate-100 text-slate-600' },
  SCHEDULED: { label: 'Đã lên lịch', cls: 'border-sky-200 bg-[#EAF6FF] text-[#0878DF]' },
  ACTIVE: { label: 'Đang hoạt động', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  PAUSED: { label: 'Tạm dừng', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  EXPIRED: { label: 'Hết hạn', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
};

const SCOPE_OPTIONS = [
  { value: 'ALL_PLATFORM', label: 'Toàn sàn FoodOrder VN' },
  { value: 'SELECTED_SHOPS', label: 'Cửa hàng được chọn' },
  { value: 'SELECTED_CATEGORIES', label: 'Danh mục món ăn được chọn' },
];

const toInputDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const formatViDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
};

const defaultForm = () => {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    name: '',
    code: '',
    description: '',
    bannerImage: '',
    discountMode: 'FIXED',
    discountValue: '50000',
    maxDiscount: '50000',
    minOrderValue: '200000',
    startDate: now.toISOString().slice(0, 10),
    endDate: nextMonth.toISOString().slice(0, 10),
    usageLimit: '1000',
    perUserLimit: '1',
    applicableScope: 'ALL_PLATFORM',
    applicableShopIds: [],
    applicableCategoryIds: [],
    terms: '',
    status: 'ACTIVE',
  };
};

const scopeSummaryText = (promo) => {
  if (promo.fundingSource === 'STORE') {
    if (promo.applicableScope === 'SELECTED_DISHES') {
      const cnt = promo.applicableDishIds?.length || (promo.dishId ? 1 : 0);
      return `${promo.shop?.name || 'Cửa hàng'} (${cnt} món)`;
    }
    return promo.shop?.name || 'Cửa hàng';
  }
  if (promo.applicableScope === 'SELECTED_SHOPS') {
    const names = (promo.applicableShops || []).map((s) => s.name);
    return names.length > 0 ? names.join(', ') : `${promo.applicableShopIds?.length || 0} cửa hàng`;
  }
  if (promo.applicableScope === 'SELECTED_CATEGORIES') {
    const names = (promo.applicableCategories || []).map((c) => c.name);
    return names.length > 0 ? `Danh mục: ${names.join(', ')}` : 'Theo danh mục món';
  }
  return 'Toàn sàn FoodOrder VN';
};

export default function PromotionManagePage() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('PLATFORM'); // PLATFORM | RECONCILE | STORE_MONITOR
  const [platformPromos, setPlatformPromos] = useState([]);
  const [storePromos, setStorePromos] = useState([]);
  const [stats, setStats] = useState(null);
  const [shops, setShops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [reconcileFrom, setReconcileFrom] = useState('');
  const [reconcileTo, setReconcileTo] = useState('');
  const [reconcileGroupBy, setReconcileGroupBy] = useState('day');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);

  const [detailTarget, setDetailTarget] = useState(null);
  const [usageTarget, setUsageTarget] = useState(null);
  const [usageData, setUsageData] = useState(null);
  const [loadingUsages, setLoadingUsages] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [platRes, storeRes, statRes, shopRes, catRes] = await Promise.all([
        promotionApi.adminGetPromotions({ fundingSource: 'PLATFORM' }),
        promotionApi.adminGetPromotions({ fundingSource: 'STORE' }).catch(() => null),
        promotionApi
          .adminGetStatistics({
            from: reconcileFrom || undefined,
            to: reconcileTo || undefined,
            groupBy: reconcileGroupBy,
          })
          .catch(() => null),
        menuApi.getShops({ limit: 100 }).catch(() => null),
        menuApi.getCategories().catch(() => null),
      ]);

      setPlatformPromos(platRes?.data?.items || []);
      setStorePromos(storeRes?.data?.items || []);
      setStats(statRes?.data || null);
      setFromMock(!!platRes?.fromMock);

      const rawShops = shopRes?.data;
      setShops(Array.isArray(rawShops) ? rawShops : rawShops?.items || []);
      const rawCats = catRes?.data;
      setCategories(Array.isArray(rawCats) ? rawCats : rawCats?.items || []);
    } catch (err) {
      if (!silent) setError(err?.message || 'Không thể tải danh sách voucher sàn.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [reconcileFrom, reconcileTo, reconcileGroupBy]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['promotions', 'vouchers', 'orders', 'shops', 'categories'], () =>
    load({ silent: true })
  );

  const kpiSummary = useMemo(() => {
    const now = new Date();
    const total = platformPromos.length;
    const active = platformPromos.filter(
      (p) =>
        (p.lifecycleStatus || p.status) === 'ACTIVE' &&
        (!p.endDate || new Date(p.endDate) >= now)
    ).length;
    const upcoming = platformPromos.filter(
      (p) =>
        (p.lifecycleStatus || p.status) === 'SCHEDULED' ||
        (p.status === 'ACTIVE' && p.startDate && new Date(p.startDate) > now)
    ).length;
    const expired = platformPromos.filter(
      (p) =>
        (p.lifecycleStatus || p.status) === 'EXPIRED' ||
        (p.endDate && new Date(p.endDate) < now)
    ).length;
    const totalUsages =
      stats?.appliedUsages ??
      platformPromos.reduce((s, p) => s + Number(p.usedCount || 0), 0);
    const totalSubsidy =
      stats?.totalPlatformSubsidy ??
      platformPromos.reduce((s, p) => s + Number(p.sponsoredCost || 0), 0);
    return { total, active, upcoming, expired, totalUsages, totalSubsidy };
  }, [platformPromos, stats]);

  const currentList = activeTab === 'STORE_MONITOR' ? storePromos : platformPromos;

  const filtered = useMemo(() => {
    return currentList.filter((p) => {
      const effective = p.lifecycleStatus || p.status;
      if (statusFilter !== 'ALL' && effective !== statusFilter && p.status !== statusFilter) {
        return false;
      }
      if (!query.trim()) return true;
      return (
        matchesQuery(p.name, query) ||
        matchesQuery(p.description, query) ||
        matchesQuery(p.shop?.name, query) ||
        (p.vouchers || []).some((v) => matchesQuery(v.code, query))
      );
    });
  }, [currentList, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(defaultForm());
    setModalOpen(true);
  };

  const openEdit = (promo) => {
    setEditing(promo);
    const primaryVoucher = promo.vouchers?.[0];
    setForm({
      name: promo.name || '',
      code: primaryVoucher?.code || '',
      description: promo.description || '',
      bannerImage: promo.bannerImage || '',
      discountMode: promo.discountMode || 'FIXED',
      discountValue: String(promo.discountValue ?? ''),
      maxDiscount: promo.maxDiscount != null ? String(promo.maxDiscount) : '',
      minOrderValue: String(promo.minOrderValue ?? 0),
      startDate: toInputDate(promo.startDate),
      endDate: toInputDate(promo.endDate),
      usageLimit: promo.usageLimit != null ? String(promo.usageLimit) : '',
      perUserLimit: String(primaryVoucher?.perUserLimit ?? 1),
      applicableScope: promo.applicableScope || 'ALL_PLATFORM',
      applicableShopIds: promo.applicableShopIds || (promo.shopId ? [promo.shopId] : []),
      applicableCategoryIds: promo.applicableCategoryIds || [],
      terms: promo.terms || '',
      status: promo.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const toggleIdInArray = (field, id) => {
    const numId = Number(id);
    setForm((prev) => {
      const current = prev[field] || [];
      const exists = current.includes(numId);
      return {
        ...prev,
        [field]: exists ? current.filter((x) => x !== numId) : [...current, numId],
      };
    });
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.name.trim() || (!editing && !form.code.trim()) || saving) return;

    if (form.applicableScope === 'SELECTED_SHOPS' && form.applicableShopIds.length === 0) {
      toast?.error?.('Vui lòng chọn ít nhất một cửa hàng áp dụng');
      return;
    }
    if (form.applicableScope === 'SELECTED_CATEGORIES' && form.applicableCategoryIds.length === 0) {
      toast?.error?.('Vui lòng chọn ít nhất một danh mục món ăn');
      return;
    }

    setSaving(true);
    try {
      const promotionType =
        form.discountMode === 'SHIPPING'
          ? 'FREE_SHIPPING'
          : form.discountMode === 'PERCENT'
            ? 'PERCENTAGE'
            : 'FIXED_AMOUNT';

      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        bannerImage: form.bannerImage.trim() || undefined,
        promotionType,
        discountMode: form.discountMode,
        discountValue: Number(form.discountValue),
        maxDiscount: form.maxDiscount !== '' ? Number(form.maxDiscount) : null,
        minOrderValue: Number(form.minOrderValue || 0),
        startDate: new Date(`${form.startDate}T00:00:00`).toISOString(),
        endDate: new Date(`${form.endDate}T23:59:59`).toISOString(),
        usageLimit: form.usageLimit !== '' ? Number(form.usageLimit) : null,
        perUserLimit: Number(form.perUserLimit || 1),
        applicableScope: form.applicableScope,
        applicableShopIds:
          form.applicableScope === 'SELECTED_SHOPS' ? form.applicableShopIds : [],
        applicableCategoryIds:
          form.applicableScope === 'SELECTED_CATEGORIES' ? form.applicableCategoryIds : [],
        terms: form.terms.trim(),
        status: form.status,
        ...(!editing ? { code: form.code.trim().toUpperCase() } : {}),
      };

      if (editing) {
        await promotionApi.adminUpdatePromotion(editing.id, payload);
        toast?.success?.(`Đã cập nhật voucher sàn "${form.name.trim()}"`);
      } else {
        await promotionApi.adminCreatePromotion(payload);
        toast?.success?.(`Đã tạo voucher sàn "${form.name.trim()}"`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Lưu voucher sàn thất bại');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (promo) => {
    const nextStatus = promo.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await promotionApi.adminUpdatePromotionStatus(promo.id, nextStatus);
      toast?.info?.(
        nextStatus === 'ACTIVE'
          ? `Đã kích hoạt voucher "${promo.name}"`
          : `Đã tạm ngừng voucher "${promo.name}"`
      );
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể đổi trạng thái voucher');
    }
  };

  const openUsages = async (promo) => {
    setUsageTarget(promo);
    setUsageData(null);
    setLoadingUsages(true);
    try {
      const res = await promotionApi.adminGetPromotionUsages(promo.id);
      setUsageData(res?.data || null);
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể tải lịch sử sử dụng');
    } finally {
      setLoadingUsages(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await promotionApi.adminDeletePromotion(deleteTarget.id);
      toast?.success?.(res?.message || `Đã xử lý "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể xóa voucher này');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý khuyến mãi & Voucher"
        subtitle="Phát hành voucher sàn FoodOrder VN, cấu hình nguồn tài trợ của sàn và đối soát chi phí khuyến mãi minh bạch."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0878DF] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#0868C5] cursor-pointer transition-colors"
          >
            <Plus className="h-4 w-4" />
            Tạo voucher sàn
          </button>
        }
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* 6 thẻ thống kê Voucher Sàn */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <AdminKpiCard
          icon={Ticket}
          label="Tổng voucher sàn"
          value={kpiSummary.total}
          hint="Chương trình do sàn tạo"
          accent="sky"
        />
        <AdminKpiCard
          icon={CheckCircle2}
          label="Đang hoạt động"
          value={kpiSummary.active}
          hint="Khách có thể áp dụng"
          accent="emerald"
        />
        <AdminKpiCard
          icon={Clock}
          label="Sắp diễn ra"
          value={kpiSummary.upcoming}
          hint="Đã lên lịch phát hành"
          accent="sky"
        />
        <AdminKpiCard
          icon={XCircle}
          label="Đã hết hạn"
          value={kpiSummary.expired}
          hint="Quá hạn hiệu lực"
          accent="amber"
        />
        <AdminKpiCard
          icon={TrendingUp}
          label="Tổng lượt sử dụng"
          value={kpiSummary.totalUsages}
          hint={`${stats?.releasedUsages ?? 0} lượt hoàn khi hủy`}
          accent="sky"
        />
        <AdminKpiCard
          icon={Percent}
          label="Chi phí sàn tài trợ"
          value={formatMoney(kpiSummary.totalSubsidy)}
          hint="Không trừ doanh thu quán"
          accent="orange"
        />
      </div>

      {/* Tabs chuyển đổi chế độ */}
      <div className="flex flex-wrap items-center gap-2 border-b border-sky-100 pb-3">
        {[
          { key: 'PLATFORM', label: `Voucher sàn (${platformPromos.length})`, Icon: Ticket },
          { key: 'RECONCILE', label: 'Đối soát chi phí sàn', Icon: BarChart3 },
          {
            key: 'STORE_MONITOR',
            label: `Voucher cửa hàng giám sát (${storePromos.length})`,
            Icon: Store,
          },
        ].map((t) => {
          const Icon = t.Icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0878DF] text-white shadow-xs'
                  : 'bg-white border border-sky-100 text-slate-600 hover:bg-[#EAF6FF] hover:text-[#0878DF]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'RECONCILE' ? (
        <div className="space-y-6">
          {/* Bộ lọc kỳ đối soát */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4EFF8] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#0878DF]" />
                Kỳ đối soát:
              </span>
              <input
                type="date"
                aria-label="Từ ngày đối soát"
                value={reconcileFrom}
                onChange={(e) => setReconcileFrom(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0878DF]"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                aria-label="Đến ngày đối soát"
                value={reconcileTo}
                onChange={(e) => setReconcileTo(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0878DF]"
              />
              <select
                value={reconcileGroupBy}
                onChange={(e) => setReconcileGroupBy(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0878DF]"
              >
                <option value="day">Theo ngày</option>
                <option value="month">Theo tháng</option>
              </select>
              {(reconcileFrom || reconcileTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setReconcileFrom('');
                    setReconcileTo('');
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Xóa lọc
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span>
                Lượt dùng hợp lệ:{' '}
                <strong className="text-[#0878DF] tabular-nums">{stats?.appliedUsages ?? 0}</strong>
              </span>
              <span>
                Đã hoàn (hủy/hoàn tiền):{' '}
                <strong className="text-slate-700 tabular-nums">
                  {stats?.releasedUsages ?? 0} ({formatMoney(stats?.releasedPlatformSubsidy ?? 0)})
                </strong>
              </span>
              <span>
                Tổng sàn tài trợ:{' '}
                <strong className="text-emerald-700 text-sm tabular-nums">
                  {formatMoney(stats?.totalPlatformSubsidy ?? 0)}
                </strong>
              </span>
            </div>
          </div>

          {/* 2 bảng tổng hợp: Theo chương trình & Theo cửa hàng */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Chi phí sàn theo từng chương trình</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#F4FAFF] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Mã</th>
                      <th className="px-3 py-2 text-left">Chương trình</th>
                      <th className="px-3 py-2 text-center">Lượt</th>
                      <th className="px-3 py-2 text-right">Sàn tài trợ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(stats?.byProgram || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                          Chưa phát sinh lượt sử dụng voucher sàn
                        </td>
                      </tr>
                    ) : (
                      (stats?.byProgram || []).map((row) => (
                        <tr key={row.promotionId}>
                          <td className="px-3 py-2 font-mono font-bold text-[#0878DF]">
                            {row.voucherCode}
                          </td>
                          <td className="px-3 py-2 text-slate-800">{row.promotionName}</td>
                          <td className="px-3 py-2 text-center tabular-nums">{row.usageCount}</td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-700 tabular-nums">
                            {formatMoney(row.totalSubsidy)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Chi phí voucher sàn theo cửa hàng</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#F4FAFF] text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Cửa hàng</th>
                      <th className="px-3 py-2 text-center">Lượt dùng</th>
                      <th className="px-3 py-2 text-right">Chi phí sàn chịu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(stats?.byShop || []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                          Chưa có dữ liệu theo cửa hàng
                        </td>
                      </tr>
                    ) : (
                      (stats?.byShop || []).map((row, idx) => (
                        <tr key={`${row.shopId}-${idx}`}>
                          <td className="px-3 py-2 font-medium text-slate-800">{row.shopName}</td>
                          <td className="px-3 py-2 text-center tabular-nums">{row.usageCount}</td>
                          <td className="px-3 py-2 text-right font-bold text-[#0878DF] tabular-nums">
                            {formatMoney(row.totalSubsidy)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bảng theo thời gian + Danh sách đơn sử dụng voucher sàn */}
          <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Danh sách đơn hàng sử dụng voucher sàn (Snapshot kế toán)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F4FAFF] text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Đơn hàng</th>
                    <th className="px-3 py-2.5 text-left">Cửa hàng</th>
                    <th className="px-3 py-2.5 text-left">Mã voucher sàn</th>
                    <th className="px-3 py-2.5 text-right">Tiền món</th>
                    <th className="px-3 py-2.5 text-right">Sàn tài trợ</th>
                    <th className="px-3 py-2.5 text-right">Quán tài trợ</th>
                    <th className="px-3 py-2.5 text-right">Khách trả</th>
                    <th className="px-3 py-2.5 text-right">Thực nhận quán</th>
                    <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.orders || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-8 text-center text-slate-400">
                        Chưa có đơn hàng nào sử dụng voucher sàn
                      </td>
                    </tr>
                  ) : (
                    (stats?.orders || []).map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-3 py-2.5 font-bold text-slate-900 tabular-nums">
                          #{ord.orderId}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{ord.shop?.name || '—'}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#0878DF]">
                          {ord.voucherCode}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatMoney(ord.foodSubtotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-700 tabular-nums">
                          -{formatMoney(ord.discountAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-700 tabular-nums">
                          {ord.storeDiscountAmount > 0
                            ? `-${formatMoney(ord.storeDiscountAmount)}`
                            : '0 đ'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                          {formatMoney(ord.orderTotalAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#0878DF] tabular-nums">
                          {formatMoney(ord.storeNetRevenue)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              ord.status === 'APPLIED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {ord.status === 'APPLIED' ? 'Đã ghi nhận' : 'Đã hoàn lượt'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Tìm kiếm & Lọc */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên chương trình, mã voucher, cửa hàng..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0878DF] focus:ring-2 focus:ring-sky-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'ACTIVE', label: 'Đang hoạt động' },
                { key: 'SCHEDULED', label: 'Đã lên lịch' },
                { key: 'DRAFT', label: 'Nháp' },
                { key: 'PAUSED', label: 'Tạm dừng' },
                { key: 'EXPIRED', label: 'Hết hạn' },
              ].map((f) => {
                const active = statusFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setStatusFilter(f.key)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0878DF] bg-[#0878DF] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bảng danh sách voucher (13 cột theo đúng đặc tả Admin) */}
          <div className="overflow-hidden rounded-2xl border border-[#E4EFF8] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1160px] text-xs">
                <thead className="bg-[#F4FAFF] text-left font-semibold text-[#64748B]">
                  <tr>
                    <th className="px-3 py-3.5 text-center">STT</th>
                    <th className="px-3 py-3.5">Mã voucher</th>
                    <th className="px-3 py-3.5">Tên chương trình</th>
                    <th className="px-3 py-3.5">Loại giảm giá</th>
                    <th className="px-3 py-3.5 text-right">Giá trị giảm</th>
                    <th className="px-3 py-3.5 text-right">Đơn tối thiểu</th>
                    <th className="px-3 py-3.5 text-right">Giảm tối đa</th>
                    <th className="px-3 py-3.5 text-center">Lượt sử dụng</th>
                    <th className="px-3 py-3.5">Ngày bắt đầu</th>
                    <th className="px-3 py-3.5">Ngày kết thúc</th>
                    <th className="px-3 py-3.5 text-right">
                      {activeTab === 'STORE_MONITOR' ? 'Chi phí quán chịu' : 'Chi phí do sàn chịu'}
                    </th>
                    <th className="px-3 py-3.5">Trạng thái</th>
                    <th className="px-3 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading &&
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({ length: 13 }).map((__, j) => (
                          <td key={j} className="px-3 py-4">
                            <div className="h-4 animate-pulse rounded bg-slate-100" />
                          </td>
                        ))}
                      </tr>
                    ))}

                  {!loading &&
                    filtered.map((promo, index) => {
                      const codes = (promo.vouchers || []).map((v) => v.code).join(', ');
                      const effective = promo.lifecycleStatus || promo.status;
                      const badge = STATUS_BADGES[effective] || STATUS_BADGES[promo.status] || STATUS_BADGES.ACTIVE;
                      const discountTypeText =
                        promo.discountMode === 'PERCENT'
                          ? 'Phần trăm'
                          : promo.discountMode === 'SHIPPING'
                            ? 'Phí vận chuyển'
                            : 'Số tiền cố định';
                      const discountValueText =
                        promo.discountMode === 'PERCENT'
                          ? `${promo.discountValue}%`
                          : formatMoney(promo.discountValue);

                      return (
                        <tr key={promo.id} className="hover:bg-[#F4FAFF]/80 transition-colors">
                          <td className="px-3 py-3.5 text-center font-medium text-slate-500 tabular-nums">
                            {index + 1}
                          </td>
                          <td className="px-3 py-3.5">
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-[#EAF6FF] border border-[#E4EFF8] font-mono font-bold text-[#0878DF]">
                              {codes || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 max-w-[210px]">
                            <div className="font-bold text-[#111827] line-clamp-1">{promo.name}</div>
                            <div className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                              {scopeSummaryText(promo)}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-slate-700">{discountTypeText}</td>
                          <td className="px-3 py-3.5 text-right font-bold text-[#0878DF] tabular-nums">
                            {discountValueText}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">
                            {formatMoney(promo.minOrderValue || 0)}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">
                            {promo.maxDiscount ? formatMoney(promo.maxDiscount) : 'Không giới hạn'}
                          </td>
                          <td className="px-3 py-3.5 text-center tabular-nums font-semibold text-slate-800">
                            {promo.usedCount || 0}
                            {promo.usageLimit ? ` / ${promo.usageLimit}` : ''}
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-slate-600">
                            {formatViDate(promo.startDate)}
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-slate-600">
                            {formatViDate(promo.endDate)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-bold text-emerald-700 tabular-nums">
                            {formatMoney(promo.sponsoredCost || 0)}
                          </td>
                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Xem chi tiết"
                                onClick={() => setDetailTarget(promo)}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-sky-50 hover:text-[#0878DF] cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Lịch sử sử dụng"
                                onClick={() => openUsages(promo)}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-sky-50 hover:text-[#0878DF] cursor-pointer"
                              >
                                <History className="h-3.5 w-3.5" />
                              </button>
                              {activeTab === 'PLATFORM' && (
                                <>
                                  <button
                                    type="button"
                                    title="Chỉnh sửa"
                                    onClick={() => openEdit(promo)}
                                    className="rounded-lg border border-[#E4EFF8] bg-white p-1.5 text-[#0878DF] hover:bg-[#EAF6FF] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title={promo.status === 'ACTIVE' ? 'Tạm ngừng' : 'Kích hoạt'}
                                    onClick={() => toggleStatus(promo)}
                                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                                  >
                                    {promo.status === 'ACTIVE' ? (
                                      <PauseCircle className="h-3.5 w-3.5" />
                                    ) : (
                                      <PlayCircle className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    title="Xóa / Lưu trữ"
                                    onClick={() => setDeleteTarget(promo)}
                                    className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {!loading && filtered.length === 0 && !error && (
              <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
                <Inbox className="h-9 w-9 text-[#16A6D8]" />
                <p className="text-sm font-medium text-[#111827]">
                  Chưa có chương trình khuyến mãi phù hợp
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Tạo / Sửa Voucher Sàn */}
      <AdminModal
        open={modalOpen}
        title={editing ? `Chỉnh sửa voucher sàn "${editing.name}"` : 'Tạo voucher sàn FoodOrder VN'}
        subtitle="Thiết lập thông tin chương trình, mức giảm, điều kiện và phạm vi áp dụng toàn sàn."
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="admin-promo-form"
              disabled={!form.name.trim() || (!editing && !form.code.trim()) || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0878DF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0868C5] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Lưu thay đổi' : 'Tạo voucher sàn'}
            </button>
          </>
        }
      >
        <form id="admin-promo-form" onSubmit={handleSave} className="space-y-4">
          {/* Nguồn chi phí cố định */}
          <div className="rounded-xl border border-sky-200 bg-[#EAF6FF] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#0878DF] shrink-0" />
              <div>
                <div className="text-xs font-bold text-[#0868C5]">
                  Bên chịu chi phí: SÀN FOODORDER VN
                </div>
                <div className="text-[11px] text-slate-600">
                  Khoản giảm giá được ghi nhận vào chi phí khuyến mãi của sàn, không trừ vào doanh thu cửa hàng.
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="promo-name" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên chương trình <span className="text-rose-500">*</span>
              </label>
              <input
                id="promo-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ví dụ: Săn deal cuối năm giảm 50.000đ"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label htmlFor="promo-code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mã voucher <span className="text-rose-500">*</span>
              </label>
              <input
                id="promo-code"
                type="text"
                required={!editing}
                disabled={Boolean(editing)}
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="FOODORDER50"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm uppercase outline-none focus:border-[#0878DF] disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Loại giảm giá</label>
              <select
                value={form.discountMode}
                onChange={(e) => setForm((f) => ({ ...f, discountMode: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0878DF]"
              >
                {DISCOUNT_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="promo-value" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giá trị giảm <span className="text-rose-500">*</span>
              </label>
              <input
                id="promo-value"
                type="number"
                min="1"
                max={form.discountMode === 'PERCENT' ? 100 : undefined}
                required
                value={form.discountValue}
                onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Trạng thái</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0878DF]"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Giảm tối đa (đ)</label>
              <input
                type="number"
                min="0"
                value={form.maxDiscount}
                onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                placeholder="Không giới hạn"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Đơn tối thiểu (đ)</label>
              <input
                type="number"
                min="0"
                value={form.minOrderValue}
                onChange={(e) => setForm((f) => ({ ...f, minOrderValue: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Số lượng voucher</label>
              <input
                type="number"
                min="1"
                value={form.usageLimit}
                onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))}
                placeholder="Không giới hạn"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Giới hạn / khách</label>
              <input
                type="number"
                min="1"
                value={form.perUserLimit}
                onChange={(e) => setForm((f) => ({ ...f, perUserLimit: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Ngày bắt đầu</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Ngày kết thúc</label>
              <input
                type="date"
                required
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Phạm vi áp dụng</label>
            <select
              value={form.applicableScope}
              onChange={(e) => setForm((f) => ({ ...f, applicableScope: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0878DF]"
            >
              {SCOPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            {form.applicableScope === 'SELECTED_SHOPS' && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-sky-100 bg-[#F4FAFF] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {shops.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.applicableShopIds.includes(Number(s.id))}
                      onChange={() => toggleIdInArray('applicableShopIds', s.id)}
                      className="accent-[#0878DF]"
                    />
                    <span className="truncate">{s.name}</span>
                  </label>
                ))}
              </div>
            )}

            {form.applicableScope === 'SELECTED_CATEGORIES' && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-sky-100 bg-[#F4FAFF] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {categories.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.applicableCategoryIds.includes(Number(c.id))}
                      onChange={() => toggleIdInArray('applicableCategoryIds', c.id)}
                      className="accent-[#0878DF]"
                    />
                    <span className="truncate">{c.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Hình ảnh banner (URL)</label>
              <input
                type="text"
                value={form.bannerImage}
                onChange={(e) => setForm((f) => ({ ...f, bannerImage: e.target.value }))}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Điều kiện & Điều khoản</label>
              <input
                type="text"
                value={form.terms}
                onChange={(e) => setForm((f) => ({ ...f, terms: e.target.value }))}
                placeholder="Áp dụng toàn sàn..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mô tả chương trình</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Mô tả chi tiết quyền lợi ưu đãi..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
            />
          </div>
        </form>
      </AdminModal>

      {/* Modal Xem chi tiết */}
      <AdminModal
        open={Boolean(detailTarget)}
        title={detailTarget ? detailTarget.name : ''}
        subtitle={detailTarget?.sponsorLabel || 'Chi tiết chương trình khuyến mãi'}
        onClose={() => setDetailTarget(null)}
        maxWidth="max-w-lg"
      >
        {detailTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="rounded-xl bg-[#EAF6FF] border border-sky-200 p-3 flex items-center justify-between">
              <span className="font-mono font-bold text-base text-[#0878DF]">
                {(detailTarget.vouchers || []).map((v) => v.code).join(', ')}
              </span>
              <span className="font-semibold text-[#0868C5]">{detailTarget.fundingLabel}</span>
            </div>
            <p>{detailTarget.description || 'Không có mô tả thêm.'}</p>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <div>Phạm vi: <strong>{scopeSummaryText(detailTarget)}</strong></div>
              <div>Đơn tối thiểu: <strong>{formatMoney(detailTarget.minOrderValue || 0)}</strong></div>
              <div>Giảm tối đa: <strong>{detailTarget.maxDiscount ? formatMoney(detailTarget.maxDiscount) : 'Không giới hạn'}</strong></div>
              <div>Chi phí đã tài trợ: <strong className="text-emerald-700">{formatMoney(detailTarget.sponsoredCost || 0)}</strong></div>
              <div>Bắt đầu: <strong>{formatViDate(detailTarget.startDate)}</strong></div>
              <div>Kết thúc: <strong>{formatViDate(detailTarget.endDate)}</strong></div>
            </div>
            {detailTarget.terms && (
              <p className="text-slate-500">
                <strong className="text-slate-800">Điều kiện:</strong> {detailTarget.terms}
              </p>
            )}
          </div>
        )}
      </AdminModal>

      {/* Modal Lịch sử sử dụng */}
      <AdminModal
        open={Boolean(usageTarget)}
        title={usageTarget ? `Lịch sử sử dụng: ${usageTarget.name}` : ''}
        subtitle="Số liệu đối soát theo snapshot tại thời điểm đặt đơn"
        onClose={() => setUsageTarget(null)}
        maxWidth="max-w-3xl"
      >
        {loadingUsages ? (
          <div className="py-10 text-center text-slate-500 text-xs">
            <Loader2 className="h-5 w-5 mx-auto mb-2 animate-spin text-[#0878DF]" />
            Đang tải lịch sử sử dụng...
          </div>
        ) : (
          <div className="space-y-4">
            {usageData?.summary && (
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#EAF6FF] p-3">
                  <div className="text-slate-500">Lượt áp dụng hợp lệ</div>
                  <div className="text-base font-bold text-[#0878DF] tabular-nums">
                    {usageData.summary.appliedUsages}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-500">Lượt đã hoàn (hủy/hoàn)</div>
                  <div className="text-base font-bold text-slate-700 tabular-nums">
                    {usageData.summary.releasedUsages}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3">
                  <div className="text-slate-500">Tổng chi phí tài trợ</div>
                  <div className="text-base font-bold text-emerald-700 tabular-nums">
                    {formatMoney(usageData.summary.totalSponsoredCost)}
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Đơn</th>
                    <th className="px-3 py-2 text-left">Khách hàng</th>
                    <th className="px-3 py-2 text-left">Cửa hàng</th>
                    <th className="px-3 py-2 text-right">Giảm giá</th>
                    <th className="px-3 py-2 text-center">Trạng thái</th>
                    <th className="px-3 py-2 text-left">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(usageData?.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                        Chưa có lượt sử dụng nào
                      </td>
                    </tr>
                  ) : (
                    (usageData?.items || []).map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2 font-bold">#{u.orderId}</td>
                        <td className="px-3 py-2">{u.customer?.fullName || 'Khách hàng'}</td>
                        <td className="px-3 py-2">{u.shop?.name || '—'}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-700 tabular-nums">
                          {formatMoney(u.discountAmount)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {u.status === 'APPLIED' ? 'Đã áp dụng' : 'Đã hoàn lượt'}
                        </td>
                        <td className="px-3 py-2 text-slate-500 tabular-nums">
                          {u.usedAt ? new Date(u.usedAt).toLocaleString('vi-VN') : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Modal Xác nhận xóa */}
      <AdminModal
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa / ngừng voucher sàn"
        subtitle={deleteTarget ? deleteTarget.name : ''}
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
        footer={
          deleteTarget && (
            <>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Xác nhận
              </button>
            </>
          )
        }
      >
        <p className="text-sm text-[#64748B]">
          Nếu voucher đã có lượt sử dụng trong đơn hàng, hệ thống sẽ chuyển sang trạng thái{' '}
          <strong>Tạm dừng</strong> thay vì xóa vĩnh viễn để bảo toàn lịch sử đối soát.
        </p>
      </AdminModal>
    </div>
  );
}
