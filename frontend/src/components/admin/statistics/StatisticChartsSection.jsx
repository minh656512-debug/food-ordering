import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BarChart3, CreditCard, ShoppingBag, Store, TrendingUp, Users } from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';
import { PAYMENT_METHOD_META } from '../../../utils/orderMeta';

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

function HorizontalBreakdownChart({ title, icon: Icon, items = [], emptyMessage, loading }) {
  const maxValue = Math.max(1, ...items.map((it) => Number(it.value) || 0));

  return (
    <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-4">
      <div className="flex items-center gap-2 border-b border-[#E4EFF8] pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6FF] text-[#0878DF]">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      </div>

      {loading ? (
        <div className="space-y-3 py-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-7 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : items.every((it) => (Number(it.value) || 0) === 0) && items.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">{emptyMessage}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = item.value > 0 ? Math.max(6, Math.round((item.value / maxValue) * 100)) : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {item.displayValue ?? item.value.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAF6FF]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.colorClass || 'bg-[#0878DF]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function StatisticChartsSection({ stats, groupBy, onChangeGroupBy, loading }) {
  const reduce = useReducedMotion();
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const rawSeries = stats?.commissionSeries?.length ? stats.commissionSeries : stats?.series || [];
  const visibleSeries = useMemo(() => rawSeries.slice(-14), [rawSeries]);
  const maxRevenue = useMemo(
    () =>
      Math.max(
        10000,
        ...visibleSeries.map((d) =>
          Math.max(Number(d.commissionableRevenue ?? d.revenue) || 0, Number(d.foodRevenue) || 0)
        )
      ),
    [visibleSeries]
  );
  const maxOrders = useMemo(
    () => Math.max(1, ...visibleSeries.map((d) => Number(d.eligibleOrders ?? d.orders) || 0)),
    [visibleSeries]
  );

  const ord = stats?.orders || {};
  const sh = stats?.shops || {};
  const us = stats?.users || {};
  const pay = stats?.payments || {};
  const prevSummary = stats?.previousSeriesSummary;

  const orderStatusItems = [
    { label: 'Đã hoàn thành', value: ord.completed || 0, colorClass: 'bg-[#0878DF]' },
    { label: 'Đang xử lý', value: ord.processing || 0, colorClass: 'bg-[#16A6D8]' },
    { label: 'Đã hủy', value: ord.cancelled || 0, colorClass: 'bg-slate-400' },
    { label: 'Bị từ chối', value: ord.rejected || 0, colorClass: 'bg-rose-400' },
  ];

  const paymentMethodItems = (pay.byMethod || []).map((m, idx) => ({
    label: PAYMENT_METHOD_META[m.method]?.label || m.method,
    value: Number(m.count || 0),
    displayValue: `${m.count} GD · ${formatMoney(m.paidAmount ?? m.amount ?? 0)}`,
    colorClass: idx % 2 === 0 ? 'bg-[#0878DF]' : 'bg-[#16A6D8]',
  }));

  const shopGrowthItems = [
    { label: 'Cửa hàng mới đăng ký', value: sh.newInPeriod || 0, colorClass: 'bg-[#16A6D8]' },
    { label: 'Cửa hàng đã được duyệt', value: sh.approvedInPeriod || 0, colorClass: 'bg-[#0878DF]' },
    { label: 'Cửa hàng đang hoạt động', value: sh.open || 0, colorClass: 'bg-[#0868C5]' },
    { label: 'Cửa hàng bị khóa', value: sh.locked || 0, colorClass: 'bg-rose-400' },
  ];

  const userGrowthItems = [
    { label: 'Khách hàng mới', value: us.newCustomersInPeriod || 0, colorClass: 'bg-[#16A6D8]' },
    { label: 'Người bán mới', value: us.newSellersInPeriod || 0, colorClass: 'bg-[#0878DF]' },
    { label: 'Tổng tài khoản hoạt động', value: us.active || 0, colorClass: 'bg-[#0868C5]' },
    { label: 'Tài khoản bị khóa', value: us.locked || 0, colorClass: 'bg-slate-400' },
  ];

  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="space-y-6">
      {/* Biểu đồ chính: Doanh thu & đơn hàng */}
      <section className="rounded-2xl border border-[#E4EFF8] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#0878DF]" />
              <h2 className="text-base font-bold text-slate-900">Biểu đồ doanh thu & đơn hàng</h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>
                Xem theo {groupBy === 'day' ? 'từng ngày' : groupBy === 'week' ? 'từng tuần' : 'từng tháng'}
              </span>
              {stats?.rangeSummary && (
                <span className="font-semibold text-slate-700 tabular-nums">
                  · Kỳ này: {formatMoney(stats.rangeSummary.totalRevenue)} ({stats.rangeSummary.totalOrders} đơn)
                </span>
              )}
              {prevSummary && (
                <span className="rounded-lg bg-[#EAF6FF] px-2 py-0.5 font-medium text-[#0868C5] tabular-nums">
                  Kỳ trước: {formatMoney(prevSummary.totalRevenue)} ({prevSummary.totalOrders} đơn)
                </span>
              )}
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-[#E4EFF8] bg-[#EAF6FF]/50 p-1">
            {PERIOD_TABS.map((t) => {
              const active = groupBy === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onChangeGroupBy(t.key)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active ? 'bg-[#0878DF] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
        ) : visibleSeries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4EFF8] bg-[#EAF6FF]/30 py-14 text-slate-400">
            <BarChart3 className="h-9 w-9 text-[#16A6D8]" />
            <p className="mt-2 text-sm font-medium text-slate-600">Chưa có doanh thu phát sinh trong khoảng thời gian này</p>
            <p className="text-xs text-slate-400">Thử chọn khoảng thời gian rộng hơn hoặc chế độ Theo tuần / Theo tháng.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#0878DF]" />
                  Doanh thu món ăn
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#16A6D8]" />
                  Cửa hàng được hưởng
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Hoa hồng sàn 3%
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
                  Số đơn hợp lệ
                </span>
              </div>
              {hoveredIdx !== null && visibleSeries[hoveredIdx] && (() => {
                const hv = visibleSeries[hoveredIdx];
                const hvRev = Number(hv.commissionableRevenue ?? hv.revenue ?? 0);
                const hvComm = Number(hv.platformCommission ?? Math.round(hvRev * 0.03));
                const hvStore = Number(hv.storeNetEarnings ?? Math.max(0, hvRev - hvComm));
                const hvOrd = Number(hv.eligibleOrders ?? hv.orders ?? 0);
                return (
                  <div className="rounded-lg border border-[#E4EFF8] bg-[#EAF6FF] px-3 py-1 text-xs font-medium text-slate-800 tabular-nums">
                    <span className="font-semibold text-[#0878DF]">
                      {formatPeriodLabel(hv.period, groupBy)}
                    </span>
                    {' · '}DT tính HH: <strong>{formatMoney(hvRev)}</strong>
                    {' · '}HH sàn 3%: <strong className="text-emerald-700">{formatMoney(hvComm)}</strong>
                    {' · '}CH hưởng: <strong>{formatMoney(hvStore)}</strong>
                    {' · '}Đơn: <strong>{hvOrd}</strong>
                  </div>
                );
              })()}
            </div>

            <div className="relative flex gap-3 pt-4">
              <div className="hidden sm:flex flex-col justify-between pb-8 text-right text-[11px] font-medium text-slate-400 tabular-nums select-none w-12 shrink-0">
                {ticks.map((t) => (
                  <span key={t}>{formatCompactMoney(maxRevenue * t)}</span>
                ))}
              </div>

              <div className="relative flex-1 min-w-0">
                <div className="pointer-events-none absolute inset-0 bottom-8 flex flex-col justify-between">
                  {ticks.map((t) => (
                    <div key={t} className="w-full border-b border-dashed border-slate-100" />
                  ))}
                </div>

                <div className="relative z-10 flex h-56 items-end gap-2 sm:gap-3 overflow-x-auto pb-1">
                  {visibleSeries.map((pt, idx) => {
                    const foodRev = Number(pt.foodRevenue ?? pt.commissionableRevenue ?? pt.revenue ?? 0);
                    const commRev = Number(pt.commissionableRevenue ?? pt.revenue ?? 0);
                    const platComm = Number(pt.platformCommission ?? Math.round(commRev * 0.03));
                    const storeRev = Number(pt.storeNetEarnings ?? Math.max(0, commRev - platComm));
                    const ordCount = Number(pt.eligibleOrders ?? pt.orders ?? 0);

                    const foodPct = Math.round((foodRev / maxRevenue) * 100);
                    const storePct = Math.round((storeRev / maxRevenue) * 100);
                    const commPct = Math.round(((platComm * 10) / maxRevenue) * 100);
                    const ordPct = Math.round((ordCount / maxOrders) * 100);
                    const isHovered = hoveredIdx === idx;
                    return (
                      <div
                        key={pt.period}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        className="group relative flex flex-1 min-w-[54px] h-full flex-col justify-end items-center cursor-pointer"
                      >
                        {isHovered && (
                          <div
                            role="tooltip"
                            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-[11px] text-white shadow-lg space-y-0.5"
                          >
                            <div className="font-semibold text-[#16A6D8]">
                              Ngày: {formatPeriodLabel(pt.period, groupBy)}
                            </div>
                            <div className="tabular-nums">
                              DT tính hoa hồng: <strong>{formatMoney(commRev)}</strong>
                            </div>
                            <div className="tabular-nums text-emerald-300">
                              Hoa hồng sàn (3%): <strong>{formatMoney(platComm)}</strong>
                            </div>
                            <div className="tabular-nums text-sky-200">
                              Cửa hàng hưởng: <strong>{formatMoney(storeRev)}</strong>
                            </div>
                            <div className="tabular-nums text-indigo-200">
                              Đơn hợp lệ: <strong>{ordCount} đơn</strong>
                            </div>
                          </div>
                        )}

                        <div className="flex w-full max-w-[60px] h-[calc(100%-2rem)] items-end justify-center gap-0.5 px-0.5">
                          <motion.div
                            initial={reduce ? false : { height: 0 }}
                            animate={{ height: `${foodRev > 0 ? Math.max(foodPct, 6) : 2}%` }}
                            transition={reduce ? { duration: 0 } : { duration: 0.4, delay: idx * 0.025 }}
                            className={`w-1/4 rounded-t-md transition-colors ${
                              foodRev > 0 ? 'bg-[#0878DF] group-hover:bg-[#0868C5]' : 'bg-slate-200'
                            }`}
                          />
                          <motion.div
                            initial={reduce ? false : { height: 0 }}
                            animate={{ height: `${storeRev > 0 ? Math.max(storePct, 6) : 2}%` }}
                            transition={reduce ? { duration: 0 } : { duration: 0.4, delay: idx * 0.025 + 0.02 }}
                            className={`w-1/4 rounded-t-md transition-colors ${
                              storeRev > 0 ? 'bg-[#16A6D8] group-hover:bg-sky-500' : 'bg-slate-200'
                            }`}
                          />
                          <motion.div
                            initial={reduce ? false : { height: 0 }}
                            animate={{ height: `${platComm > 0 ? Math.max(commPct, 6) : 2}%` }}
                            transition={reduce ? { duration: 0 } : { duration: 0.4, delay: idx * 0.025 + 0.04 }}
                            className={`w-1/4 rounded-t-md transition-colors ${
                              platComm > 0 ? 'bg-emerald-500 group-hover:bg-emerald-600' : 'bg-slate-200'
                            }`}
                          />
                          <motion.div
                            initial={reduce ? false : { height: 0 }}
                            animate={{ height: `${ordCount > 0 ? Math.max(ordPct, 8) : 2}%` }}
                            transition={reduce ? { duration: 0 } : { duration: 0.4, delay: idx * 0.025 + 0.06 }}
                            className={`w-1/4 rounded-t-md transition-colors ${
                              ordCount > 0 ? 'bg-indigo-400 group-hover:bg-indigo-500' : 'bg-slate-200'
                            }`}
                          />
                        </div>

                        <span
                          className={`mt-2 h-6 text-[11px] font-medium tabular-nums ${
                            isHovered ? 'text-[#0878DF] font-bold' : 'text-slate-500'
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
        )}
      </section>

      {/* 4 biểu đồ phân tích bổ sung (2 cột desktop, 1 cột mobile) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <HorizontalBreakdownChart
          title="Biểu đồ trạng thái đơn hàng"
          icon={ShoppingBag}
          items={orderStatusItems}
          emptyMessage="Chưa có dữ liệu đơn hàng trong kỳ."
          loading={loading && !stats}
        />
        <HorizontalBreakdownChart
          title="Biểu đồ phương thức thanh toán"
          icon={CreditCard}
          items={paymentMethodItems}
          emptyMessage="Chưa có giao dịch thanh toán trong kỳ."
          loading={loading && !stats}
        />
        <HorizontalBreakdownChart
          title="Biểu đồ tăng trưởng cửa hàng"
          icon={Store}
          items={shopGrowthItems}
          emptyMessage="Chưa có dữ liệu cửa hàng."
          loading={loading && !stats}
        />
        <HorizontalBreakdownChart
          title="Biểu đồ người dùng"
          icon={Users}
          items={userGrowthItems}
          emptyMessage="Chưa có dữ liệu tài khoản người dùng."
          loading={loading && !stats}
        />
      </div>
    </div>
  );
}
