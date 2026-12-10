import React, { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Database, RefreshCw, X } from 'lucide-react';

export function AdminPageHeader({
  title,
  subtitle,
  fromMock = false,
  loading = false,
  onRefresh,
  leadingActions = null,
  actions = null,
}) {
  const reduce = useReducedMotion();

  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {fromMock && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-[#0284C7]">
              <Database className="h-3 w-3" />
              Dữ liệu mẫu (backend chưa chạy)
            </span>
          )}
        </div>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {leadingActions}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:border-[#0B74E5] hover:bg-sky-50 hover:text-[#0B74E5] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 text-[#0B74E5] ${loading && !reduce ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        )}
        {actions}
      </div>
    </div>
  );
}

export function AdminKpiCard({
  icon: Icon,
  label,
  value,
  hint,
  accent = 'sky',
  delay = 0,
}) {
  const reduce = useReducedMotion();

  const accentStyles = {
    sky: 'bg-sky-50 text-[#0B74E5] border-sky-100',
    orange: 'bg-orange-50 text-[#F97316] border-orange-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
  };

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.24, delay }}
      className="group rounded-2xl border border-sky-100 bg-white p-5 shadow-[0_8px_24px_rgba(14,165,233,0.06)] transition-[border-color,box-shadow] duration-200 hover:border-sky-200 hover:shadow-[0_12px_28px_rgba(14,165,233,0.12)]"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {Icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              accentStyles[accent] || accentStyles.sky
            }`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.85} />
          </span>
        )}
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
    </motion.div>
  );
}

export function AdminErrorBanner({ error, onRetry }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
    >
      <span className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        {error}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
        >
          Thử lại
        </button>
      )}
    </div>
  );
}

export function AdminModal({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-lg',
  footer = null,
  children,
}) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-sky-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hộp thoại"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-sky-50 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

            {footer && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-sky-100 bg-[#F8FBFF] px-6 py-4">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
