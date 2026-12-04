import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Receipt,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { formatMoney } from '../../utils/formatMoney';
import { ORDER_STATUS_META, formatDateTime } from '../../utils/orderMeta';
import { AdminErrorBanner, AdminKpiCard, AdminPageHeader } from '../../components/admin/AdminUi';

const PERIOD_TABS = [
  { key: 'day', label: 'Theo ngày' },
  { key: 'week', label: 'Theo tuần' },
  { key: 'month', label: 'Theo tháng' },
];

const formatPeriodLabel = (period, groupBy) => {
  if (!period) return '';
  if (groupBy === 'month') {
    const [y, m] = String(period).split('-');
    return m && y ? `T${m}/${y.slice(-2)}` : period;
  }
  const parts = String(period).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : period;
};

const formatCompactMoney = (val) => {
  const num = Number(val) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}k`;
  return String(num);
};

function RevenueOrderChart({ series = [], groupBy, reduce }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const visibleSeries = useMemo(() => series.slice(-14), [series]);
  const maxRevenue = useMemo(
    () => Math.max(10000, ...visibleSeries.map((d) => Number(d.revenue) || 0)),
    [visibleSeries]
  );
  const maxOrders = useMemo(
    () => Math.max(1, ...visibleSeries.map((d) => Number(d.orders) || 0)),
    [visibleSeries]
  );

  if (visibleSeries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-14 text-slate-400">
        <BarChart3 className="h-9 w-9 text-orange-300" />
        <p className="mt-2 text-sm font-medium text-slate-600">Chưa có dữ liệu biểu đồ trong kỳ này</p>
        <p className="text-xs text-slate-400">Thử chuyển chế độ xem theo tuần hoặc theo tháng.</p>
      </div>
    );
  }

  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-t from-[#EA580C] to-amber-400" />
            Doanh thu (VNĐ)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
            Số đơn hàng
          </span>
        </div>
        {hoveredIdx !== null && visibleSeries[hoveredIdx] && (
          <div className="rounded-lg border border-orange-200 bg-orange-50/90 px-3 py-1 text-xs font-medium text-slate-800 tabular-nums">
            <span className="font-semibold text-[#EA580C]">
              {formatPeriodLabel(visibleSeries[hoveredIdx].period, groupBy)}
            </span>
            {' · '}Doanh thu: <strong>{formatMoney(visibleSeries[hoveredIdx].revenue)}</strong>
            {' · '}Đơn: <strong>{visibleSeries[hoveredIdx].orders}</strong>
          </div>
        )}
      </div>

      <div className="relative flex gap-3 pt-4">
        {/* Trục Y giá trị doanh thu */}
        <div className="hidden sm:flex flex-col justify-between pb-8 text-right text-[11px] font-medium text-slate-400 tabular-nums select-none w-11 shrink-0">
          {ticks.map((t) => (
            <span key={t}>{formatCompactMoney(maxRevenue * t)}</span>
          ))}
        </div>

        {/* Vùng cột biểu đồ */}
        <div className="relative flex-1 min-w-0">
          <div className="pointer-events-none absolute inset-0 bottom-8 flex flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className="w-full border-b border-dashed border-slate-100" />
            ))}
          </div>

          <div className="relative z-10 flex h-56 items-end gap-2 sm:gap-3 overflow-x-auto pb-1">
            {visibleSeries.map((pt, idx) => {
              const revPct = Math.round(((Number(pt.revenue) || 0) / maxRevenue) * 100);
              const ordPct = Math.round(((Number(pt.orders) || 0) / maxOrders) * 100);
              const isHovered = hoveredIdx === idx;

              return (
                <div
                  key={pt.period}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="group relative flex flex-1 min-w-[42px] h-full flex-col justify-end items-center cursor-pointer"
                >
                  {/* Tooltip nổi khi hover từng cột */}
                  {isHovered && (
                    <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg">
                      <div className="font-semibold text-amber-300">
                        {formatPeriodLabel(pt.period, groupBy)}
                      </div>
                      <div className="tabular-nums">{formatMoney(pt.revenue)}</div>
                      <div className="tabular-nums text-sky-300">{pt.orders} đơn hàng</div>
                    </div>
                  )}

                  <div className="flex w-full max-w-[44px] h-[calc(100%-2rem)] items-end justify-center gap-1 px-0.5">
                    {/* Cột doanh thu */}
                    <motion.div
                      initial={reduce ? false : { height: 0 }}
                      animate={{ height: `${pt.revenue > 0 ? Math.max(revPct, 6) : 2}%` }}
                      transition={reduce ? { duration: 0 } : { duration: 0.45, delay: idx * 0.03 }}
                      className={`w-1/2 rounded-t-lg transition-all ${
                        pt.revenue > 0
                          ? 'bg-gradient-to-t from-[#EA580C] to-amber-400 group-hover:from-orange-700 group-hover:to-amber-300 shadow-xs'
                          : 'bg-slate-200'
                      }`}
                    />
                    {/* Cột số đơn hàng */}
                    <motion.div
                      initial={reduce ? false : { height: 0 }}
                      animate={{ height: `${pt.orders > 0 ? Math.max(ordPct, 8) : 2}%` }}
                      transition={reduce ? { duration: 0 } : { duration: 0.45, delay: idx * 0.03 + 0.05 }}
                      className={`w-1/2 rounded-t-lg transition-all ${
                        pt.orders > 0
                          ? 'bg-sky-500 group-hover:bg-sky-600'
                          : 'bg-slate-200'
                      }`}
                    />
                  </div>

                  <span
                    className={`mt-2 h-6 text-[11px] font-medium tabular-nums transition-colors ${
                      isHovered ? 'text-[#EA580C] font-bold' : 'text-slate-500'
                    }`}
                  >
                    {formatPeriodLabel(pt.period, groupBy)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StatisticPage() {
  const reduce = useReducedMotion();
  const [groupBy, setGroupBy] = useState('day');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getSystemStatistics({ groupBy });
      setStats(res?.data || null);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      setError(e?.message || 'Không thể tải dữ liệu thống kê hệ thống.');
    } finally {
      setLoading(false);
    }
  }, [groupBy]);

  useEffect(() => {
    load();
  }, [load]);

  const users = stats?.users || { customers: 0, sellers: 0, admins: 0 };
  const shops = stats?.shops || { total: 0, open: 0, pendingApproval: 0 };
  const orders = stats?.orders || { total: 0, byStatus: {} };
  const revenue = stats?.revenue || { totalRevenue: 0, completedOrders: 0, totalRefunded: 0 };
  const series = stats?.series || [];
  const topShops = stats?.topShops || [];
  const recentOrders = stats?.recentOrders || [];

  const totalUsers = (users.customers || 0) + (users.sellers || 0) + (users.admins || 0);
  const activeOrdersCount =
    (orders.byStatus?.PENDING || 0) +
    (orders.byStatus?.CONFIRMED || 0) +
    (orders.byStatus?.PREPARING || 0) +
    (orders.byStatus?.DELIVERING || 0);
  const maxShopRevenue = Math.max(1, ...topShops.map((s) => Number(s.revenue) || 0));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Thống kê hệ thống"
        subtitle="Tổng quan doanh thu, đơn hàng, cửa hàng hoạt động và tăng trưởng trên FoodOrderVN."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* 4 thẻ KPI tổng quan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          icon={Wallet}
          label="Tổng doanh thu"
          value={loading && !stats ? '—' : formatMoney(revenue.totalRevenue)}
          hint={`${revenue.completedOrders || 0} đơn đã thanh toán · Hoàn tiền ${formatMoney(revenue.totalRefunded || 0)}`}
          accent="orange"
          delay={0}
        />
        <AdminKpiCard
          icon={ShoppingBag}
          label="Tổng đơn hàng"
          value={loading && !stats ? '—' : (orders.total || 0).toLocaleString('vi-VN')}
          hint={`Hoàn thành: ${orders.byStatus?.COMPLETED || 0} · Đang xử lý: ${activeOrdersCount}`}
          accent="sky"
          delay={0.04}
        />
        <AdminKpiCard
          icon={Store}
          label="Cửa hàng đang hoạt động"
          value={loading && !stats ? '—' : (shops.open || 0).toLocaleString('vi-VN')}
          hint={`Tổng ${shops.total || 0} cửa hàng · Chờ duyệt: ${shops.pendingApproval || 0}`}
          accent="emerald"
          delay={0.08}
        />
        <AdminKpiCard
          icon={Users}
          label="Tài khoản người dùng"
          value={loading && !stats ? '—' : totalUsers.toLocaleString('vi-VN')}
          hint={`${users.customers || 0} khách · ${users.sellers || 0} người bán · ${users.admins || 0} admin`}
          accent="amber"
          delay={0.12}
        />
      </div>

      {/* Biểu đồ doanh thu & số đơn */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#EA580C]" />
              <h2 className="text-base font-bold text-slate-900">Biểu đồ doanh thu & đơn hàng</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Tổng hợp theo {groupBy === 'day' ? 'từng ngày' : groupBy === 'week' ? 'từng tuần' : 'từng tháng'}
              {stats?.rangeSummary && (
                <span className="ml-2 text-slate-600 font-medium tabular-nums">
                  · Trong kỳ: {formatMoney(stats.rangeSummary.totalRevenue)} ({stats.rangeSummary.totalOrders} đơn)
                </span>
              )}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {PERIOD_TABS.map((t) => {
              const active = groupBy === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setGroupBy(t.key)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#EA580C] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading && !stats ? (
          <div className="h-60 w-full animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <RevenueOrderChart series={series} groupBy={groupBy} reduce={reduce} />
        )}
      </section>

      {/* Hai bảng nhỏ: Top cửa hàng doanh thu cao & Đơn hàng mới nhất */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top cửa hàng */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[#EA580C]" />
              <h2 className="text-base font-bold text-slate-900">Top cửa hàng doanh thu cao</h2>
            </div>
            <Link
              to="/admin/sellers"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
            >
              Quản lý quán <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            {loading && !stats ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : topShops.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Chưa có dữ liệu doanh thu cửa hàng.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs font-semibold text-slate-400">
                  <tr>
                    <th className="pb-2.5 pr-2">#</th>
                    <th className="pb-2.5">Cửa hàng</th>
                    <th className="pb-2.5 text-right">Đơn</th>
                    <th className="pb-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topShops.map((shop, idx) => {
                    const share = Math.round(((Number(shop.revenue) || 0) / maxShopRevenue) * 100);
                    return (
                      <tr key={shop.shopId ?? idx} className="hover:bg-orange-50/40">
                        <td className="py-3 pr-2">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                              idx === 0
                                ? 'bg-[#EA580C] text-white'
                                : idx === 1
                                  ? 'bg-orange-100 text-[#EA580C]'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-800">{shop.name}</div>
                          <div className="mt-1.5 h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-amber-400"
                              style={{ width: `${Math.max(share, 6)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 text-right font-medium text-slate-600 tabular-nums">
                          {shop.orders}
                        </td>
                        <td className="py-3 text-right font-bold text-[#EA580C] tabular-nums">
                          {formatMoney(shop.revenue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Đơn hàng mới nhất */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#EA580C]" />
              <h2 className="text-base font-bold text-slate-900">Đơn hàng mới nhất</h2>
            </div>
            <Link
              to="/admin/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
            >
              Xem tất cả <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            {loading && !stats ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : recentOrders.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">Chưa có đơn hàng nào gần đây.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs font-semibold text-slate-400">
                  <tr>
                    <th className="pb-2.5 pr-2">Mã đơn</th>
                    <th className="pb-2.5">Khách / Cửa hàng</th>
                    <th className="pb-2.5">Trạng thái</th>
                    <th className="pb-2.5 text-right">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((ord) => {
                    const st = ORDER_STATUS_META[ord.status] || {
                      label: ord.status,
                      badge: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    return (
                      <tr key={ord.id} className="hover:bg-orange-50/40">
                        <td className="py-3 pr-2 align-top">
                          <div className="font-bold text-slate-900 tabular-nums">#{ord.id}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(ord.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 pr-2">
                          <div className="font-medium text-slate-800">{ord.receiverName || '—'}</div>
                          <div className="text-xs text-slate-400">{ord.shop?.name || '—'}</div>
                        </td>
                        <td className="py-3 pr-2">
                          <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 text-right font-bold text-slate-900 tabular-nums">
                          {formatMoney(ord.totalAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
