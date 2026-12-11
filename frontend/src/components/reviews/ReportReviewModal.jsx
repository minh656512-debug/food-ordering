import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { REPORT_REASON_OPTIONS, reviewApi } from '../../api/reviewApi';
import { useToast } from '../../hooks/useToast';

export default function ReportReviewModal({ open, onClose, targetType = 'DISH', reviewId, onSubmitted }) {
  const toast = useToast();
  const [reason, setReason] = useState(REPORT_REASON_OPTIONS[0].value);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open || !reviewId) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await reviewApi.reportReview({
        targetType,
        reviewId,
        reason,
        description: description.trim() || undefined,
      });
      toast.success('Đã gửi báo cáo đánh giá tới quản trị viên');
      setDescription('');
      onSubmitted?.();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Không thể gửi báo cáo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Báo cáo đánh giá vi phạm"
    >
      <div className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-100 bg-[#EAF6FF]/60">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-rose-500" />
            <h3 className="text-base font-bold text-slate-900">Báo cáo đánh giá vi phạm</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-white border border-sky-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Lý do báo cáo</label>
            <div className="space-y-1.5">
              {REPORT_REASON_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                    reason === opt.value
                      ? 'bg-[#EAF6FF] border-[#0878DF]/40 text-[#0878DF] font-semibold'
                      : 'bg-white border-sky-100 text-slate-700 hover:bg-sky-50/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={opt.value}
                    checked={reason === opt.value}
                    onChange={() => setReason(opt.value)}
                    className="accent-[#0878DF]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-description" className="block text-xs font-semibold text-slate-700">
              Mô tả chi tiết (không bắt buộc)
            </label>
            <textarea
              id="report-description"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cung cấp thêm thông tin để Admin kiểm duyệt chính xác..."
              className="w-full px-3 py-2 rounded-2xl border border-sky-200 text-xs text-slate-800 focus:outline-none focus:border-[#0878DF]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-sky-200 text-xs font-semibold text-slate-600 hover:bg-sky-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-full bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Đang gửi...' : 'Gửi báo cáo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
