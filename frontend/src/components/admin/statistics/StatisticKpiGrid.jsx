import React from 'react';
import {
  BadgePercent,
  CheckCircle2,
  CreditCard,
  Percent,
  RotateCcw,
  ShoppingBag,
  Store,
  TrendingDown,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import { formatMoney } from '../../../utils/formatMoney';

function GrowthBadge({ value }) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#E4EFF8] bg-[#EAF6FF]/60 px-2 py-0.5 text-[11px] font-medium text-slate-500">
        Chưa đủ dữ liệu kỳ trước
      </span>
    );
  }
  const num = Number(value);
  const up = num >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
        up
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-rose-200 bg-rose-50 text-rose-700'
      }`}
    >
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? `+${num}%` : `${num}%`} so với kỳ trước
    </span>
  );
}

function MetricRow({ label, value, highlight = false }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-500">{label}</span>
      <span
        className={`font-semibold tabular-nums ${
          highlight ? 'text-[#0878DF]' : 'text-slate-800'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function KpiSectionCard({ icon: Icon, title, mainValue, subtitleBadge, rows = [], loading }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-3">
        <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
        <div className="h-7 w-2/3 animate-pulse rounded bg-slate-100" />
        <div className="space-y-2 pt-2">
          <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-slate-100" />
          <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#E4EFF8] bg-white p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] flex flex-col justify-between gap-4 transition-shadow hover:shadow-[0_12px_28px_rgba(8,120,223,0.1)]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-600">{title}</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
              {mainValue}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4EFF8] bg-[#EAF6FF] text-[#0878DF]">
            <Icon className="h-5 w-5" strokeWidth={1.85} />
          </span>
        </div>
        {subtitleBadge && <div className="mt-2">{subtitleBadge}</div>}
      </div>

      <div className="space-y-1.5 border-t border-[#E4EFF8] pt-3">
        {rows.map((r) => (
          <MetricRow key={r.label} label={r.label} value={r.value} highlight={r.highlight} />
        ))}
      </div>
    </div>
  );
}

export default function StatisticKpiGrid({ stats, loading }) {
  const showSkeleton = loading && !stats;
  const rev = stats?.revenue || {};
  const comm = stats?.commission || {};
  const ord = stats?.orders || {};
  const sh = stats?.shops || {};
  const us = stats?.users || {};
  const pay = stats?.payments || {};
  const growth = stats?.growth || {};

  const commissionRate = Number(comm.commissionRate ?? 3);

  const formatRate = (val) => {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return 'Chưa đủ dữ liệu';
    const n = Number(val);
    return `${n >= 0 ? '+' : ''}${n}%`;
  };

  return (
    <div className="space-y-6">
      {/* 6 thẻ thống kê Doanh thu món ăn & Hoa hồng sàn 3% */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Thẻ 1: Tổng doanh thu món ăn */}
        <KpiSectionCard
          icon={Utensils}
          title="Tổng doanh thu món ăn"
          mainValue={formatMoney(comm.totalFoodRevenue ?? 0)}
          loading={showSkeleton}
          rows={[
            {
              label: 'Doanh thu tính hoa hồng',
              value: formatMoney(comm.commissionableRevenue ?? 0),
              highlight: true,
            },
            {
              label: 'Giảm giá cửa hàng / sàn tài trợ',
              value: `${formatMoney(comm.storeDiscountAmount ?? 0)} · ${formatMoney(comm.platformDiscountAmount ?? 0)}`,
            },
          ]}
        />

        {/* Thẻ 2: Hoa hồng sàn (3%) */}
        <KpiSectionCard
          icon={BadgePercent}
          title="Hoa hồng sàn (3%)"
          mainValue={formatMoney(comm.platformCommission ?? 0)}
          subtitleBadge={
            <GrowthBadge value={comm.commissionGrowthPercent ?? growth.commission} />
          }
          loading={showSkeleton}
          rows={[
            {
              label: 'Ghi nhận doanh thu sàn FoodOrder VN',
              value: formatMoney(comm.platformCommission ?? 0),
              highlight: true,
            },
            {
              label: 'Hoa hồng kỳ trước',
              value: formatMoney(comm.previousPlatformCommission ?? 0),
            },
          ]}
        />

        {/* Thẻ 3: Doanh thu cửa hàng được hưởng */}
        <KpiSectionCard
          icon={Store}
          title="Doanh thu cửa hàng được hưởng"
          mainValue={formatMoney(comm.storeNetEarnings ?? 0)}
          loading={showSkeleton}
          rows={[
            {
              label: 'Phần cửa hàng sau trừ hoa hồng 3%',
              value: formatMoney(comm.storeNetEarnings ?? 0),
              highlight: true,
            },
            {
              label: 'Tổng doanh thu tính hoa hồng',
              value: formatMoney(comm.commissionableRevenue ?? 0),
            },
          ]}
        />

        {/* Thẻ 4: Tổng đơn hàng hợp lệ */}
        <KpiSectionCard
          icon={CheckCircle2}
          title="Tổng đơn hàng hợp lệ"
          mainValue={(comm.eligibleOrders ?? rev.completedOrders ?? 0).toLocaleString('vi-VN')}
          loading={showSkeleton}
          rows={[
            {
              label: 'Đủ điều kiện ghi nhận hoa hồng',
              value: `${(comm.eligibleOrders ?? 0).toLocaleString('vi-VN')} / ${(comm.totalOrders ?? ord.total ?? 0).toLocaleString('vi-VN')} đơn`,
              highlight: true,
            },
            {
              label: 'Loại trừ đơn hủy / từ chối / hoàn tiền',
              value: `${((ord.cancelled ?? 0) + (ord.rejected ?? 0)).toLocaleString('vi-VN')} đơn`,
            },
          ]}
        />

        {/* Thẻ 5: Tổng tiền hoàn trả */}
        <KpiSectionCard
          icon={RotateCcw}
          title="Tổng tiền hoàn trả"
          mainValue={formatMoney(comm.totalRefunded ?? rev.totalRefunded ?? 0)}
          loading={showSkeleton}
          rows={[
            {
              label: 'Số giao dịch đã hoàn tiền',
              value: `${(comm.refundCount ?? rev.refundCount ?? 0).toLocaleString('vi-VN')} giao dịch`,
              highlight: true,
            },
            {
              label: 'Đã loại trừ khỏi hoa hồng sàn',
              value: '0 ₫ hoa hồng',
            },
          ]}
        />

        {/* Thẻ 6: Tỷ lệ hoa hồng */}
        <KpiSectionCard
          icon={Percent}
          title="Tỷ lệ hoa hồng"
          mainValue={`${commissionRate}%`}
          loading={showSkeleton}
          rows={[
            {
              label: 'Áp dụng trên doanh thu món ăn',
              value: 'Không gồm phí giao hàng',
              highlight: true,
            },
            {
              label: 'Chính sách sàn FoodOrder VN',
              value: `${commissionRate}% mặc định`,
            },
          ]}
        />
      </div>

      {/* Chỉ số vận hành hệ thống */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* A. Tổng doanh thu hệ thống */}
        <KpiSectionCard
          icon={Wallet}
          title="Tổng doanh thu hệ thống"
        mainValue={formatMoney(rev.grossRevenue ?? rev.totalRevenue ?? 0)}
        subtitleBadge={<GrowthBadge value={rev.growthPercent ?? growth.revenue} />}
        loading={showSkeleton}
        rows={[
          { label: 'Doanh thu đã thanh toán', value: formatMoney(rev.paidRevenue ?? 0) },
          { label: 'Số tiền hoàn trả', value: formatMoney(rev.totalRefunded ?? 0) },
          {
            label: 'Doanh thu sau hoàn tiền',
            value: formatMoney(rev.netRevenue ?? rev.totalRevenue ?? 0),
            highlight: true,
          },
        ]}
      />

      {/* B. Tổng đơn hàng */}
      <KpiSectionCard
        icon={ShoppingBag}
        title="Tổng đơn hàng"
        mainValue={(ord.total || 0).toLocaleString('vi-VN')}
        subtitleBadge={<GrowthBadge value={ord.growthPercent ?? growth.orders} />}
        loading={showSkeleton}
        rows={[
          { label: 'Đơn hoàn thành', value: (ord.completed ?? ord.byStatus?.COMPLETED ?? 0).toLocaleString('vi-VN'), highlight: true },
          { label: 'Đơn đang xử lý', value: (ord.processing ?? 0).toLocaleString('vi-VN') },
          {
            label: 'Đơn bị hủy / từ chối',
            value: `${(ord.cancelled ?? ord.byStatus?.CANCELLED ?? 0).toLocaleString('vi-VN')} hủy · ${(ord.rejected ?? ord.byStatus?.REJECTED ?? 0).toLocaleString('vi-VN')} từ chối`,
          },
        ]}
      />

      {/* C. Cửa hàng */}
      <KpiSectionCard
        icon={Store}
        title="Cửa hàng"
        mainValue={(sh.total || 0).toLocaleString('vi-VN')}
        subtitleBadge={<GrowthBadge value={sh.growthPercent ?? growth.shops} />}
        loading={showSkeleton}
        rows={[
          { label: 'Cửa hàng đang hoạt động', value: (sh.open || 0).toLocaleString('vi-VN'), highlight: true },
          { label: 'Cửa hàng chờ duyệt', value: (sh.pendingApproval || 0).toLocaleString('vi-VN') },
          { label: 'Cửa hàng bị khóa', value: (sh.locked || 0).toLocaleString('vi-VN') },
        ]}
      />

      {/* D. Tài khoản người dùng */}
      <KpiSectionCard
        icon={Users}
        title="Tài khoản người dùng"
        mainValue={(us.total ?? (us.customers || 0) + (us.sellers || 0) + (us.admins || 0)).toLocaleString('vi-VN')}
        subtitleBadge={<GrowthBadge value={us.customerGrowthPercent ?? growth.customers} />}
        loading={showSkeleton}
        rows={[
          {
            label: 'Tổng khách hàng / người bán',
            value: `${(us.customers || 0).toLocaleString('vi-VN')} KH · ${(us.sellers || 0).toLocaleString('vi-VN')} NB`,
          },
          { label: 'Tài khoản mới trong kỳ', value: (us.newInPeriod || 0).toLocaleString('vi-VN'), highlight: true },
          {
            label: 'Đang hoạt động / bị khóa',
            value: `${(us.active || 0).toLocaleString('vi-VN')} mở · ${(us.locked || 0).toLocaleString('vi-VN')} khóa`,
          },
        ]}
      />

      {/* E. Giao dịch thanh toán */}
      <KpiSectionCard
        icon={CreditCard}
        title="Giao dịch thanh toán"
        mainValue={(pay.total || 0).toLocaleString('vi-VN')}
        loading={showSkeleton}
        rows={[
          {
            label: 'Thành công / đang chờ',
            value: `${(pay.paid || 0).toLocaleString('vi-VN')} thành công · ${(pay.pending || 0).toLocaleString('vi-VN')} chờ`,
            highlight: true,
          },
          { label: 'Giao dịch thất bại', value: (pay.failed || 0).toLocaleString('vi-VN') },
          { label: 'Tiền hoàn giao dịch', value: formatMoney(pay.totalRefunded ?? rev.totalRefunded ?? 0) },
        ]}
      />

      {/* F. Tỷ lệ tăng trưởng */}
      <KpiSectionCard
        icon={TrendingUp}
        title="Tỷ lệ tăng trưởng"
        mainValue={
          growth.revenue !== null && growth.revenue !== undefined
            ? formatRate(growth.revenue)
            : 'So sánh kỳ trước'
        }
        loading={showSkeleton}
        rows={[
          { label: 'Tăng trưởng doanh thu', value: formatRate(growth.revenue), highlight: growth.revenue !== null },
          { label: 'Tăng trưởng đơn hàng', value: formatRate(growth.orders) },
          {
            label: 'Cửa hàng / khách hàng mới',
            value: `${formatRate(growth.shops)} CH · ${formatRate(growth.customers)} KH`,
          },
        ]}
      />
      </div>
    </div>
  );
}
