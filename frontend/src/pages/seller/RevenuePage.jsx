import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Ban,
  BarChart3,
  Calendar,
  Check,
  FileSpreadsheet,
  Loader2,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';
import { resolveRevenueDateRange, sellerApi } from '../../api/sellerApi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const PRESETS = [
  { key: 'today', label: 'Hôm nay' },
  { key: '7days', label: '7 ngày qua' },
  { key: 'month', label: 'Tháng này' },
];

const formatDay = (iso) => {
  const parts = String(iso || '').split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
};

function DailyBarChart({ series = [], reduce }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const visible = useMemo(() => series.slice(-14), [series]);
  const maxRevenue = useMemo(
    () => Math.max(10000, ...visible.map((d) => Number(d.revenue) || 0)),
    [visible]
  );

  if (visible.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-14 text-slate-400">
        <BarChart3 className="h-9 w-9 text-sky-300" />
        <p className="mt-2 text-sm font-medium text-slate-600">Chưa có doanh thu phát sinh trong khoảng này</p>
        <p className="text-xs text-slate-400">Hãy chọn khoảng 7 ngày qua hoặc Tháng này để xem thêm.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span className="font-medium text-slate-700">Doanh thu theo ngày (VNĐ)</span>
        {hoveredIdx !== null && visible[hoveredIdx] && (
          <span className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1 font-medium text-slate-800 tabular-nums">
            Ngày <strong className="text-[#0B74E5]">{formatDay(visible[hoveredIdx].period)}</strong>:
            {' '}<strong>{formatMoney(visible[hoveredIdx].revenue)}</strong> ({visible[hoveredIdx].orders} đơn)
          </span>
        )}
      </div>

      <div className="relative h-56 flex items-end gap-2 sm:gap-3 pt-6 overflow-x-auto pb-1 border-t border-dashed border-slate-100">
        {visible.map((pt, idx) => {
          const pct = Math.round(((Number(pt.revenue) || 0) / maxRevenue) * 100);
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={pt.period}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="group relative flex-1 min-w-[44px] h-full flex flex-col justify-end items-center cursor-pointer"
            >
              {isHovered && (
                <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] text-white shadow-md">
                  <span className="tabular-nums font-semibold">{formatMoney(pt.revenue)}</span>
                  <span className="ml-1.5 text-slate-300">({pt.orders} đơn)</span>
                </div>
              )}

              <div className="w-full max-w-[42px] h-[calc(100%-2rem)] flex items-end">
                <motion.div
                  initial={reduce ? false : { height: 0 }}
                  animate={{ height: `${pt.revenue > 0 ? Math.max(pct, 8) : 3}%` }}
                  transition={reduce ? { duration: 0 } : { duration: 0.35, delay: idx * 0.03 }}
                  className={`w-full rounded-t-lg transition-colors ${
                    isHovered ? 'bg-[#0284C7]' : 'bg-[#0B74E5]'
                  }`}
                />
              </div>

              <span
                className={`mt-2 text-[11px] tabular-nums ${
                  isHovered ? 'font-semibold text-[#0B74E5]' : 'text-slate-500'
                }`}
              >
                {formatDay(pt.period)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function RevenuePage() {
  const reduce = useReducedMotion();
  const toast = useToast();
  const [preset, setPreset] = useState('7days');
  const [customRange, setCustomRange] = useState(() => {
    const r = resolveRevenueDateRange('7days');
    return { startDate: r.from, endDate: r.to };
  });
  const [activeRange, setActiveRange] = useState(() => resolveRevenueDateRange('7days'));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await sellerApi.getShopRevenue(preset, {
        startDate: activeRange.from,
        endDate: activeRange.to,
      });
      setReport(res?.data || null);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải báo cáo doanh thu cửa hàng.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [preset, activeRange.from, activeRange.to]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['orders', 'payments', 'refunds', 'statistics'], () =>
    load({ silent: true })
  );

  const handleSelectPreset = (nextPreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const next = resolveRevenueDateRange(nextPreset);
      setCustomRange({ startDate: next.from, endDate: next.to });
      setActiveRange(next);
    }
  };

  const handleApplyCustomRange = () => {
    if (
      customRange.startDate &&
      customRange.endDate &&
      customRange.startDate > customRange.endDate
    ) {
      toast?.error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
      return;
    }
    setActiveRange({
      from: customRange.startDate,
      to: customRange.endDate,
    });
  };

  const handleExportExcel = useCallback(async () => {
    if (exporting) return;
    const range =
      report?.range?.from && report?.range?.to
        ? report.range
        : resolveRevenueDateRange(preset, {
            startDate: activeRange.from,
            endDate: activeRange.to,
          });
    setExporting(true);
    try {
      const { blob, fileName } = await sellerApi.exportShopRevenueExcel({
        startDate: range.from,
        endDate: range.to,
        preset,
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast?.success('Xuất báo cáo Excel thành công');
    } catch (e) {
      if (e?.errorCode === 'NO_EXPORT_DATA') {
        toast?.info(e?.message || 'Không có dữ liệu để xuất trong khoảng thời gian này');
      } else {
        toast?.error(e?.message || 'Không thể xuất báo cáo Excel.');
      }
    } finally {
      setExporting(false);
    }
  }, [exporting, preset, report, activeRange.from, activeRange.to, toast]);

  const summary = report?.summary || {
    totalRevenue: 0,
    totalOrders: 0,
    averageOrderValue: 0,
    cancelledOrders: 0,
    cancelRate: 0,
  };
  const series = report?.series || [];
  const topDishes = report?.topDishes || [];
  const maxDishQty = Math.max(1, ...topDishes.map((d) => Number(d.quantity) || 0));

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Thống kê doanh thu"
        subtitle={
          report?.shopName
            ? `Theo dõi hiệu quả bán hàng và món ăn bán chạy tại ${report.shopName}.`
            : 'Theo dõi doanh thu, giá trị đơn trung bình và danh sách món bán chạy nhất.'
        }
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
        leadingActions={
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || loading}
            title="Xuất báo cáo doanh thu Excel"
            aria-label="Xuất báo cáo doanh thu Excel"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0878DF] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0868C5] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" />
            )}
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
        }
        actions={
          <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 bg-white p-1">
            {PRESETS.map((p) => {
              const active = preset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleSelectPreset(p.key)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'bg-[#0B74E5] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleSelectPreset('custom')}
              title="Chọn ngày bắt đầu và kết thúc trong lịch"
              aria-label="Chọn ngày trên lịch"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                preset === 'custom'
                  ? 'bg-[#0B74E5] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Chọn ngày
            </button>
          </div>
        }
      />

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Calendar className="h-4 w-4 text-[#0878DF]" />
              Chọn khoảng thời gian:
            </span>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Từ ngày</span>
              <input
                type="date"
                aria-label="Từ ngày"
                value={customRange.startDate}
                onChange={(e) =>
                  setCustomRange((prev) => ({ ...prev, startDate: e.target.value }))
                }
                className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0878DF] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Đến ngày</span>
              <input
                type="date"
                aria-label="Đến ngày"
                value={customRange.endDate}
                onChange={(e) =>
                  setCustomRange((prev) => ({ ...prev, endDate: e.target.value }))
                }
                className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0878DF] focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={handleApplyCustomRange}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0878DF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0868C5] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              Áp dụng
            </button>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Đang chọn: <strong className="text-slate-700">{activeRange.from}</strong> →{' '}
            <strong className="text-slate-700">{activeRange.to}</strong>
          </span>
        </div>
      )}

      <AdminErrorBanner error={error} onRetry={load} />

      {/* 4 thẻ KPI doanh thu */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          icon={Wallet}
          label="Doanh thu thuần"
          value={loading && !report ? '—' : formatMoney(summary.totalRevenue)}
          hint="Đã trừ voucher cửa hàng & hoa hồng sàn 3%"
          accent="orange"
        />
        <AdminKpiCard
          icon={ShoppingBag}
          label="Tổng đơn thành công"
          value={loading && !report ? '—' : (summary.totalOrders || 0).toLocaleString('vi-VN')}
          hint="Đơn đã giao và thu tiền thành công"
          accent="emerald"
        />
        <AdminKpiCard
          icon={Receipt}
          label="Giá trị đơn trung bình"
          value={loading && !report ? '—' : formatMoney(summary.averageOrderValue)}
          hint="Doanh thu thuần / số đơn thành công"
          accent="sky"
        />
        <AdminKpiCard
          icon={Ban}
          label="Tỷ lệ hủy đơn"
          value={loading && !report ? '—' : `${summary.cancelRate ?? 0}%`}
          hint={`${summary.cancelledOrders || 0} đơn hủy hoặc từ chối`}
          accent="amber"
        />
      </div>

      {/* Tóm tắt đối soát doanh thu, voucher cửa hàng & hoa hồng sàn 3% */}
      {(summary.grossFoodRevenue !== undefined ||
        summary.storeDiscountCost > 0 ||
        summary.platformCommission > 0) && (
        <div className="rounded-2xl border border-sky-100 bg-white px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <span>
              Doanh thu món ăn:{' '}
              <strong className="text-slate-900 tabular-nums">
                {formatMoney(summary.grossFoodRevenue ?? summary.totalRevenue)}
              </strong>
            </span>
            <span>
              Chi phí voucher cửa hàng tài trợ:{' '}
              <strong className="text-amber-700 tabular-nums">
                -{formatMoney(summary.storeDiscountCost ?? 0)}
              </strong>
            </span>
            <span>
              Hoa hồng sàn ({Number(summary.commissionRate ?? 3)}%):{' '}
              <strong className="text-rose-600 tabular-nums">
                -{formatMoney(summary.platformCommission ?? 0)}
              </strong>
            </span>
            <span>
              Tiền thực nhận cửa hàng:{' '}
              <strong className="text-[#0878DF] tabular-nums">
                {formatMoney(summary.totalRevenue)}
              </strong>
            </span>
            {Number(summary.refundedAmount || 0) > 0 && (
              <span>
                Đã hoàn trả khách:{' '}
                <strong className="text-rose-600 tabular-nums">
                  -{formatMoney(summary.refundedAmount)}
                </strong>
                {summary.refundCount > 0 && (
                  <span className="ml-1 text-slate-500">({summary.refundCount} GD)</span>
                )}
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Hoa hồng sàn FoodOrder VN (3%) tính trên doanh thu món ăn sau giảm giá cửa hàng. Các khoản hoàn tiền đã được Admin xác minh được tự động khấu trừ.
          </span>
        </div>
      )}

      {/* Biểu đồ + Món bán chạy nhất */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-sky-100 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0B74E5]" />
                Biểu đồ doanh thu theo ngày
              </h2>
              {report?.range && (
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  Từ {formatDay(report.range.from)} đến {formatDay(report.range.to)}
                </p>
              )}
            </div>
          </div>

          {loading && !report ? (
            <div className="h-56 w-full rounded-xl bg-slate-100" />
          ) : (
            <DailyBarChart series={series} reduce={reduce} />
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-sky-100 bg-white p-5 sm:p-6 shadow-xs flex flex-col">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <Utensils className="h-4 w-4 text-[#0B74E5]" />
            <h2 className="text-base font-bold text-slate-900">Món bán chạy nhất</h2>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            {loading && !report ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : topDishes.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">Chưa có món nào bán trong kỳ.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs font-semibold text-slate-400">
                  <tr>
                    <th className="pb-2.5">Tên món</th>
                    <th className="pb-2.5 text-right">Đã bán</th>
                    <th className="pb-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topDishes.map((dish, idx) => {
                    const share = Math.round(((Number(dish.quantity) || 0) / maxDishQty) * 100);
                    return (
                      <tr key={dish.dishId ?? idx}>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-800">{dish.name}</div>
                          <div className="mt-1.5 h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#0B74E5]"
                              style={{ width: `${Math.max(share, 8)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 text-right font-medium text-slate-700 tabular-nums">
                          {dish.quantity}
                        </td>
                        <td className="py-3 text-right font-semibold text-[#0B74E5] tabular-nums">
                          {formatMoney(dish.revenue)}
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
