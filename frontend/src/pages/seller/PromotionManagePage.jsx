import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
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
  Store,
  Ticket,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { promotionApi } from '../../api/promotionApi';
import { sellerApi } from '../../api/sellerApi';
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
];

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'SCHEDULED', label: 'Đã lên lịch' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'PAUSED', label: 'Tạm dừng' },
];

const STATUS_BADGES = {
  DRAFT: { label: 'Nháp', cls: 'border-slate-200 bg-slate-100 text-slate-600' },
  SCHEDULED: { label: 'Đã lên lịch', cls: 'border-sky-200 bg-[#EAF6FF] text-[#0878DF]' },
  ACTIVE: { label: 'Đang hoạt động', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  PAUSED: { label: 'Tạm dừng', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  EXPIRED: { label: 'Hết hạn', cls: 'border-rose-200 bg-rose-50 text-rose-700' },
};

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

const defaultSellerForm = () => {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return {
    name: '',
    code: '',
    description: '',
    discountMode: 'PERCENT',
    discountValue: '20',
    maxDiscount: '30000',
    minOrderValue: '100000',
    usageLimit: '200',
    perUserLimit: '2',
    startDate: now.toISOString().slice(0, 10),
    endDate: nextMonth.toISOString().slice(0, 10),
    applicableScope: 'SHOP_ALL',
    applicableDishIds: [],
    terms: '',
    status: 'ACTIVE',
  };
};

export default function SellerPromotionManagePage() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('VOUCHERS'); // VOUCHERS | RECONCILE
  const [shop, setShop] = useState(null);
  const [dishes, setDishes] = useState([]);
  const [promos, setPromos] = useState([]);
  const [stats, setStats] = useState(null);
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
  const [form, setForm] = useState(defaultSellerForm);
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
      const [promoRes, statRes, menuRes] = await Promise.all([
        promotionApi.sellerGetPromotions(),
        promotionApi
          .sellerGetStatistics({
            from: reconcileFrom || undefined,
            to: reconcileTo || undefined,
            groupBy: reconcileGroupBy,
          })
          .catch(() => null),
        sellerApi.getMyMenu().catch(() => null),
      ]);

      setShop(promoRes?.data?.shop || menuRes?.data?.shop || null);
      setPromos(promoRes?.data?.items || []);
      setStats(statRes?.data || null);
      setDishes(menuRes?.data?.dishes || []);
      setFromMock(!!promoRes?.fromMock);
    } catch (err) {
      if (!silent) setError(err?.message || 'Không thể tải danh sách voucher cửa hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [reconcileFrom, reconcileTo, reconcileGroupBy]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['promotions', 'vouchers', 'orders', 'dishes'], () =>
    load({ silent: true })
  );

  const kpiSummary = useMemo(() => {
    const now = new Date();
    const total = promos.length;
    const active = promos.filter(
      (p) =>
        (p.lifecycleStatus || p.status) === 'ACTIVE' &&
        (!p.endDate || new Date(p.endDate) >= now)
    ).length;
    const expired = promos.filter(
      (p) =>
        (p.lifecycleStatus || p.status) === 'EXPIRED' ||
        (p.endDate && new Date(p.endDate) < now)
    ).length;
    const totalUsages =
      stats?.appliedUsages ?? promos.reduce((s, p) => s + Number(p.usedCount || 0), 0);
    const totalSponsored =
      stats?.totalStoreSponsoredCost ??
      promos.reduce((s, p) => s + Number(p.sponsoredCost || 0), 0);
    return { total, active, expired, totalUsages, totalSponsored };
  }, [promos, stats]);

  const filtered = useMemo(() => {
    return promos.filter((p) => {
      const effective = p.lifecycleStatus || p.status;
      if (statusFilter !== 'ALL' && effective !== statusFilter && p.status !== statusFilter) {
        return false;
      }
      if (!query.trim()) return true;
      return (
        matchesQuery(p.name, query) ||
        matchesQuery(p.description, query) ||
        (p.vouchers || []).some((v) => matchesQuery(v.code, query))
      );
    });
  }, [promos, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(defaultSellerForm());
    setModalOpen(true);
  };

  const openEdit = (promo) => {
    setEditing(promo);
    const primaryVoucher = promo.vouchers?.[0];
    setForm({
      name: promo.name || '',
      code: primaryVoucher?.code || '',
      description: promo.description || '',
      discountMode: promo.discountMode || 'PERCENT',
      discountValue: String(promo.discountValue ?? ''),
      maxDiscount: promo.maxDiscount != null ? String(promo.maxDiscount) : '',
      minOrderValue: String(promo.minOrderValue ?? 0),
      usageLimit: promo.usageLimit != null ? String(promo.usageLimit) : '',
      perUserLimit: String(primaryVoucher?.perUserLimit ?? 1),
      startDate: toInputDate(promo.startDate),
      endDate: toInputDate(promo.endDate),
      applicableScope: promo.applicableScope || 'SHOP_ALL',
      applicableDishIds: promo.applicableDishIds || (promo.dishId ? [promo.dishId] : []),
      terms: promo.terms || '',
      status: promo.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const toggleDishId = (dishId) => {
    const id = Number(dishId);
    setForm((prev) => {
      const exists = prev.applicableDishIds.includes(id);
      return {
        ...prev,
        applicableDishIds: exists
          ? prev.applicableDishIds.filter((x) => x !== id)
          : [...prev.applicableDishIds, id],
      };
    });
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.name.trim() || (!editing && !form.code.trim()) || saving) return;

    if (form.applicableScope === 'SELECTED_DISHES' && form.applicableDishIds.length === 0) {
      toast?.error?.('Vui lòng chọn ít nhất một món ăn của cửa hàng');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        promotionType: form.discountMode === 'PERCENT' ? 'PERCENTAGE' : 'FIXED_AMOUNT',
        discountMode: form.discountMode,
        discountValue: Number(form.discountValue),
        maxDiscount: form.maxDiscount !== '' ? Number(form.maxDiscount) : null,
        minOrderValue: Number(form.minOrderValue || 0),
        usageLimit: form.usageLimit !== '' ? Number(form.usageLimit) : null,
        perUserLimit: Number(form.perUserLimit || 1),
        startDate: new Date(`${form.startDate}T00:00:00`).toISOString(),
        endDate: new Date(`${form.endDate}T23:59:59`).toISOString(),
        applicableScope: form.applicableScope,
        applicableDishIds:
          form.applicableScope === 'SELECTED_DISHES' ? form.applicableDishIds : [],
        terms: form.terms.trim(),
        status: form.status,
        ...(!editing ? { code: form.code.trim().toUpperCase() } : {}),
      };

      if (editing) {
        await promotionApi.sellerUpdatePromotion(editing.id, payload);
        toast?.success?.(`Đã cập nhật voucher "${form.name.trim()}"`);
      } else {
        await promotionApi.sellerCreatePromotion(payload);
        toast?.success?.(`Đã tạo voucher cửa hàng "${form.name.trim()}"`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Lưu voucher cửa hàng thất bại');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (promo) => {
    const nextStatus = promo.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await promotionApi.sellerUpdatePromotionStatus(promo.id, nextStatus);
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
      const res = await promotionApi.sellerGetPromotionUsages(promo.id);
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
      const res = await promotionApi.sellerDeletePromotion(deleteTarget.id);
      toast?.success?.(res?.message || `Đã xử lý "${deleteTarget.name}"`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể xóa voucher');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý voucher cửa hàng"
        subtitle={
          shop?.name
            ? `Tạo và quản lý mã giảm giá riêng cho ${shop.name}. Chi phí khuyến mãi được trừ trực tiếp vào doanh thu cửa hàng.`
            : 'Tạo và đối soát mã giảm giá do cửa hàng của bạn tự tài trợ.'
        }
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
            Tạo voucher cửa hàng
          </button>
        }
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* 5 thẻ thống kê */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <AdminKpiCard
          icon={Ticket}
          label="Tổng voucher cửa hàng"
          value={kpiSummary.total}
          hint="Voucher thuộc quán của bạn"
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
          icon={XCircle}
          label="Đã hết hạn"
          value={kpiSummary.expired}
          hint="Đã quá thời hạn"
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
          label="Tiền quán đã tài trợ"
          value={formatMoney(kpiSummary.totalSponsored)}
          hint="Tính vào chi phí khuyến mãi quán"
          accent="orange"
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-sky-100 pb-3">
        {[
          { key: 'VOUCHERS', label: `Danh sách voucher (${promos.length})`, Icon: Ticket },
          { key: 'RECONCILE', label: 'Đối soát chi phí voucher', Icon: BarChart3 },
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4EFF8] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#0878DF]" />
                Kỳ đối soát:
              </span>
              <input
                type="date"
                value={reconcileFrom}
                onChange={(e) => setReconcileFrom(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#0878DF]"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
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
            </div>

            <div className="text-xs">
              Tổng chi phí voucher cửa hàng:{' '}
              <strong className="text-sm text-amber-700 tabular-nums">
                {formatMoney(stats?.totalStoreSponsoredCost ?? 0)}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Chi phí từng voucher cửa hàng</h3>
              <table className="w-full text-xs">
                <thead className="bg-[#F4FAFF] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Mã</th>
                    <th className="px-3 py-2 text-left">Tên voucher</th>
                    <th className="px-3 py-2 text-center">Lượt</th>
                    <th className="px-3 py-2 text-right">Cửa hàng chịu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.byVoucher || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        Chưa phát sinh chi phí voucher cửa hàng
                      </td>
                    </tr>
                  ) : (
                    (stats?.byVoucher || []).map((row) => (
                      <tr key={row.promotionId}>
                        <td className="px-3 py-2 font-mono font-bold text-[#0878DF]">
                          {row.voucherCode}
                        </td>
                        <td className="px-3 py-2">{row.promotionName}</td>
                        <td className="px-3 py-2 text-center tabular-nums">{row.usageCount}</td>
                        <td className="px-3 py-2 text-right font-bold text-amber-700 tabular-nums">
                          {formatMoney(row.totalCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Chi phí theo {reconcileGroupBy === 'month' ? 'tháng' : 'ngày'}
              </h3>
              <table className="w-full text-xs">
                <thead className="bg-[#F4FAFF] text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Thời gian</th>
                    <th className="px-3 py-2 text-center">Lượt dùng</th>
                    <th className="px-3 py-2 text-right">Chi phí quán chịu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.byTime || []).length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                        Chưa có dữ liệu theo kỳ
                      </td>
                    </tr>
                  ) : (
                    (stats?.byTime || []).map((row) => (
                      <tr key={row.period}>
                        <td className="px-3 py-2 font-medium tabular-nums">{row.period}</td>
                        <td className="px-3 py-2 text-center tabular-nums">{row.usageCount}</td>
                        <td className="px-3 py-2 text-right font-bold text-amber-700 tabular-nums">
                          {formatMoney(row.totalCost)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Đơn hàng sử dụng voucher của cửa hàng
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F4FAFF] text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Đơn hàng</th>
                    <th className="px-3 py-2.5 text-left">Mã voucher</th>
                    <th className="px-3 py-2.5 text-right">Doanh thu món ăn</th>
                    <th className="px-3 py-2.5 text-right">Voucher quán giảm</th>
                    <th className="px-3 py-2.5 text-right">Thực nhận cửa hàng</th>
                    <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.orders || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                        Chưa có đơn hàng sử dụng voucher của cửa hàng
                      </td>
                    </tr>
                  ) : (
                    (stats?.orders || []).map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-3 py-2.5 font-bold tabular-nums">#{ord.orderId}</td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#0878DF]">
                          {ord.voucherCode}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatMoney(ord.foodSubtotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-amber-700 tabular-nums">
                          -{formatMoney(ord.discountAmount)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[#0878DF] tabular-nums">
                          {formatMoney(ord.storeNetRevenue)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {ord.status === 'APPLIED' ? 'Đã áp dụng' : 'Đã hoàn lượt'}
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên voucher hoặc mã..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0878DF]"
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
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    statusFilter === f.key
                      ? 'border-[#0878DF] bg-[#0878DF] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bảng 12 cột Seller */}
          <div className="overflow-hidden rounded-2xl border border-[#E4EFF8] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-xs">
                <thead className="bg-[#F4FAFF] text-left font-semibold text-[#64748B]">
                  <tr>
                    <th className="px-3 py-3.5 text-center">STT</th>
                    <th className="px-3 py-3.5">Mã voucher</th>
                    <th className="px-3 py-3.5">Tên chương trình</th>
                    <th className="px-3 py-3.5">Loại giảm giá</th>
                    <th className="px-3 py-3.5 text-right">Giá trị giảm</th>
                    <th className="px-3 py-3.5 text-right">Đơn tối thiểu</th>
                    <th className="px-3 py-3.5 text-center">Số lượt sử dụng</th>
                    <th className="px-3 py-3.5">Ngày bắt đầu</th>
                    <th className="px-3 py-3.5">Ngày kết thúc</th>
                    <th className="px-3 py-3.5 text-right">Chi phí cửa hàng chịu</th>
                    <th className="px-3 py-3.5">Trạng thái</th>
                    <th className="px-3 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading &&
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({ length: 12 }).map((__, j) => (
                          <td key={j} className="px-3 py-4">
                            <div className="h-4 animate-pulse rounded bg-slate-100" />
                          </td>
                        ))}
                      </tr>
                    ))}

                  {!loading &&
                    filtered.map((promo, idx) => {
                      const codes = (promo.vouchers || []).map((v) => v.code).join(', ');
                      const effective = promo.lifecycleStatus || promo.status;
                      const badge = STATUS_BADGES[effective] || STATUS_BADGES[promo.status] || STATUS_BADGES.ACTIVE;
                      return (
                        <tr key={promo.id} className="hover:bg-[#F4FAFF]/80 transition-colors">
                          <td className="px-3 py-3.5 text-center text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3.5">
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-[#EAF6FF] border border-[#E4EFF8] font-mono font-bold text-[#0878DF]">
                              {codes || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-3.5 max-w-[200px]">
                            <div className="font-bold text-[#111827] line-clamp-1">{promo.name}</div>
                            <div className="text-[11px] text-[#64748B] mt-0.5">
                              {promo.applicableScope === 'SELECTED_DISHES'
                                ? `Áp dụng ${promo.applicableDishIds?.length || 1} món chọn lọc`
                                : 'Tất cả món ăn của cửa hàng'}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-slate-700">
                            {promo.discountMode === 'PERCENT' ? 'Phần trăm (%)' : 'Số tiền cố định'}
                          </td>
                          <td className="px-3 py-3.5 text-right font-bold text-[#0878DF] tabular-nums">
                            {promo.discountMode === 'PERCENT'
                              ? `${promo.discountValue}%${promo.maxDiscount ? ` (tối đa ${formatMoney(promo.maxDiscount)})` : ''}`
                              : formatMoney(promo.discountValue)}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums">
                            {formatMoney(promo.minOrderValue || 0)}
                          </td>
                          <td className="px-3 py-3.5 text-center tabular-nums font-semibold">
                            {promo.usedCount || 0}
                            {promo.usageLimit ? ` / ${promo.usageLimit}` : ''}
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-slate-600">
                            {formatViDate(promo.startDate)}
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-slate-600">
                            {formatViDate(promo.endDate)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-bold text-amber-700 tabular-nums">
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
                  Cửa hàng chưa có voucher nào phù hợp
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Tạo / Sửa Voucher Cửa Hàng */}
      <AdminModal
        open={modalOpen}
        title={editing ? `Chỉnh sửa voucher "${editing.name}"` : 'Tạo voucher cửa hàng mới'}
        subtitle="Voucher chỉ áp dụng cho đơn hàng đặt tại cửa hàng của bạn."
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
              form="seller-promo-form"
              disabled={!form.name.trim() || (!editing && !form.code.trim()) || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0878DF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0868C5] disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? 'Lưu thay đổi' : 'Tạo voucher cửa hàng'}
            </button>
          </>
        }
      >
        <form id="seller-promo-form" onSubmit={handleSave} className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-2.5">
            <Store className="h-5 w-5 text-amber-700 shrink-0" />
            <div>
              <div className="text-xs font-bold text-amber-900">
                Bên chịu chi phí: CỬA HÀNG CỦA BẠN
              </div>
              <div className="text-[11px] text-amber-800">
                Khoản giảm giá của voucher này được tính vào chi phí khuyến mãi của cửa hàng và trừ vào doanh thu thực nhận.
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="seller-promo-name" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Tên voucher <span className="text-rose-500">*</span>
              </label>
              <input
                id="seller-promo-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ví dụ: Cơm Tấm Cô Ba giảm 20%"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
              />
            </div>

            <div>
              <label htmlFor="seller-promo-code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mã voucher <span className="text-rose-500">*</span>
              </label>
              <input
                id="seller-promo-code"
                type="text"
                required={!editing}
                disabled={Boolean(editing)}
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="COMTAM20"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm uppercase outline-none focus:border-[#0878DF] disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mức giảm</label>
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
              <label htmlFor="seller-promo-value" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giá trị giảm <span className="text-rose-500">*</span>
              </label>
              <input
                id="seller-promo-value"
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
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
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
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Tổng lượt dùng</label>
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
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Tối đa / khách</label>
              <input
                type="number"
                min="1"
                value={form.perUserLimit}
                onChange={(e) => setForm((f) => ({ ...f, perUserLimit: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0878DF]"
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
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Phạm vi áp dụng trong cửa hàng</label>
            <select
              value={form.applicableScope}
              onChange={(e) => setForm((f) => ({ ...f, applicableScope: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0878DF]"
            >
              <option value="SHOP_ALL">Tất cả món ăn của cửa hàng</option>
              <option value="SELECTED_DISHES">Chọn một hoặc nhiều món ăn cụ thể</option>
            </select>

            {form.applicableScope === 'SELECTED_DISHES' && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-sky-100 bg-[#F4FAFF] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {dishes.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.applicableDishIds.includes(Number(d.id))}
                      onChange={() => toggleDishId(d.id)}
                      className="accent-[#0878DF]"
                    />
                    <span className="truncate">{d.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Mô tả voucher</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Mô tả chi tiết điều kiện và ưu đãi cho khách hàng của quán..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#0878DF]"
            />
          </div>
        </form>
      </AdminModal>

      {/* Modal Chi tiết */}
      <AdminModal
        open={Boolean(detailTarget)}
        title={detailTarget ? detailTarget.name : ''}
        subtitle="Voucher cửa hàng (do cửa hàng tài trợ)"
        onClose={() => setDetailTarget(null)}
        maxWidth="max-w-lg"
      >
        {detailTarget && (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="rounded-xl bg-[#EAF6FF] border border-sky-200 p-3 flex items-center justify-between">
              <span className="font-mono font-bold text-base text-[#0878DF]">
                {(detailTarget.vouchers || []).map((v) => v.code).join(', ')}
              </span>
              <span className="font-semibold text-amber-800">Bên chịu: Cửa hàng của bạn</span>
            </div>
            <p>{detailTarget.description || 'Không có mô tả thêm.'}</p>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
              <div>Đơn tối thiểu: <strong>{formatMoney(detailTarget.minOrderValue || 0)}</strong></div>
              <div>Giảm tối đa: <strong>{detailTarget.maxDiscount ? formatMoney(detailTarget.maxDiscount) : 'Không giới hạn'}</strong></div>
              <div>Chi phí cửa hàng chịu: <strong className="text-amber-700">{formatMoney(detailTarget.sponsoredCost || 0)}</strong></div>
              <div>Lượt dùng: <strong>{detailTarget.usedCount || 0}{detailTarget.usageLimit ? ` / ${detailTarget.usageLimit}` : ''}</strong></div>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Modal Lịch sử sử dụng */}
      <AdminModal
        open={Boolean(usageTarget)}
        title={usageTarget ? `Lịch sử sử dụng: ${usageTarget.name}` : ''}
        subtitle="Chỉ hiển thị đơn hàng áp dụng voucher của cửa hàng bạn"
        onClose={() => setUsageTarget(null)}
        maxWidth="max-w-2xl"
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
                  <div className="text-slate-500">Lượt áp dụng</div>
                  <div className="text-base font-bold text-[#0878DF] tabular-nums">
                    {usageData.summary.appliedUsages}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-500">Lượt đã hoàn</div>
                  <div className="text-base font-bold text-slate-700 tabular-nums">
                    {usageData.summary.releasedUsages}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <div className="text-slate-500">Chi phí cửa hàng chịu</div>
                  <div className="text-base font-bold text-amber-700 tabular-nums">
                    {formatMoney(usageData.summary.totalStoreSponsoredCost)}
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
                    <th className="px-3 py-2 text-right">Giảm giá quán</th>
                    <th className="px-3 py-2 text-right">Thực nhận quán</th>
                    <th className="px-3 py-2 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(usageData?.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                        Chưa có lượt sử dụng nào
                      </td>
                    </tr>
                  ) : (
                    (usageData?.items || []).map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2 font-bold">#{u.orderId}</td>
                        <td className="px-3 py-2">{u.customer?.fullName || 'Khách hàng'}</td>
                        <td className="px-3 py-2 text-right font-bold text-amber-700 tabular-nums">
                          -{formatMoney(u.discountAmount)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[#0878DF] tabular-nums">
                          {formatMoney(u.storeNetRevenue)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {u.status === 'APPLIED' ? 'Đã áp dụng' : 'Đã hoàn lượt'}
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
        title="Xác nhận xóa / ngừng voucher"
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
          Nếu voucher đã được khách áp dụng trong đơn hàng, hệ thống sẽ chuyển sang{' '}
          <strong>Tạm dừng</strong> để bảo toàn số liệu đối soát lịch sử.
        </p>
      </AdminModal>
    </div>
  );
}
