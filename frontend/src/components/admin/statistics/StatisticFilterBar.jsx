import React from 'react';
import { Calendar, Check, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react';
import { ADMIN_DATE_PRESETS } from '../../../api/adminApi';

const QUICK_PRESETS = ADMIN_DATE_PRESETS.filter((p) => p.key !== 'custom');

export default function StatisticFilterBar({
  preset,
  onSelectPreset,
  customRange,
  onChangeCustomRange,
  onApply,
  onRefresh,
  onExportExcel,
  loading = false,
  exporting = false,
  appliedRange = null,
}) {
  return (
    <div className="rounded-2xl border border-[#E4EFF8] bg-white p-4 sm:p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Chọn nhanh các mốc thời gian */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 mr-1 text-xs font-semibold text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-[#0878DF]" />
            Khoảng thời gian:
          </span>
          {QUICK_PRESETS.map((p) => {
            const active = preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => onSelectPreset(p.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0878DF] text-white shadow-xs'
                    : 'border border-[#E4EFF8] bg-[#EAF6FF]/50 text-slate-600 hover:bg-[#EAF6FF] hover:text-[#0868C5]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectPreset('custom')}
            title="Chọn ngày bắt đầu và kết thúc trong lịch"
            aria-label="Chọn ngày trên lịch"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              preset === 'custom'
                ? 'bg-[#0878DF] text-white shadow-xs'
                : 'border border-[#E4EFF8] bg-white text-slate-600 hover:bg-[#EAF6FF] hover:text-[#0868C5]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Chọn ngày
          </button>
        </div>

        {/* Nút Làm mới & Xuất Excel */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4EFF8] bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0878DF] hover:bg-[#EAF6FF] hover:text-[#0868C5] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0878DF] ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            disabled={exporting || loading}
            title="Xuất báo cáo thống kê hệ thống Excel"
            aria-label="Xuất báo cáo thống kê hệ thống Excel"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0878DF] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0868C5] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
        </div>
      </div>

      {/* Hàng chọn ngày tùy chỉnh + nút Áp dụng */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4EFF8] pt-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {preset === 'custom' ? (
            <>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Từ ngày</span>
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={customRange.startDate}
                  onChange={(e) =>
                    onChangeCustomRange((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  className="rounded-lg border border-[#E4EFF8] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0878DF] focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>Đến ngày</span>
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={customRange.endDate}
                  onChange={(e) =>
                    onChangeCustomRange((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  className="rounded-lg border border-[#E4EFF8] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[#0878DF] focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={onApply}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg bg-[#16A6D8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0878DF] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                Áp dụng
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onApply}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E4EFF8] bg-[#EAF6FF]/60 px-3 py-1.5 text-xs font-semibold text-[#0868C5] hover:bg-[#EAF6FF] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              Áp dụng bộ lọc
            </button>
          )}
        </div>

        {appliedRange?.from && appliedRange?.to && (
          <p className="text-xs text-slate-500 tabular-nums">
            Đang hiển thị dữ liệu từ{' '}
            <strong className="text-slate-700">{appliedRange.from}</strong> đến{' '}
            <strong className="text-slate-700">{appliedRange.to}</strong>
          </p>
        )}
      </div>
    </div>
  );
}
