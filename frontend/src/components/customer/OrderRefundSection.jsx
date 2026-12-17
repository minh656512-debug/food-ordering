import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  ReceiptText,
  Undo2,
  XCircle,
} from 'lucide-react';
import { refundApi } from '../../api/refundApi';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import {
  formatDateTime,
  REFUND_ACTION_LABELS,
  REFUND_STATUS_META,
  resolveAssetUrl,
} from '../../utils/orderMeta';

export default function OrderRefundSection({ refunds = [], onChanged }) {
  const toast = useToast();
  const [cancellingId, setCancellingId] = useState(null);

  if (!Array.isArray(refunds) || refunds.length === 0) return null;

  const handleCancelRefund = async (refund) => {
    if (!window.confirm(`Bạn muốn hủy yêu cầu hoàn tiền ${refund.refundCode || `#${refund.id}`}?`)) {
      return;
    }
    setCancellingId(refund.id);
    try {
      await refundApi.cancelRefund(refund.id, 'Khách hàng chủ động hủy yêu cầu');
      toast?.success?.('Đã hủy yêu cầu hoàn tiền');
      onChanged?.();
    } catch (err) {
      toast?.error?.(err?.message || 'Không thể hủy yêu cầu hoàn tiền');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section
      aria-label="Thông tin yêu cầu hoàn tiền"
      className="bg-white rounded-2xl border border-sky-100 p-6 space-y-4 shadow-[0_8px_24px_rgba(14,165,233,0.06)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <Undo2 className="w-4 h-4" />
          </span>
          <h2 className="font-bold text-slate-900 text-sm">Thông tin yêu cầu hoàn tiền</h2>
        </div>
        <span className="text-xs text-slate-500">{refunds.length} yêu cầu</span>
      </div>

      <div className="space-y-4">
        {refunds.map((rf) => {
          const st = REFUND_STATUS_META[rf.status] || {
            label: rf.status,
            badge: 'bg-slate-100 text-slate-700 border-slate-200',
          };
          return (
            <div
              key={rf.id}
              className="rounded-2xl border border-sky-100 bg-[#F8FBFF]/60 p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">
                    {rf.refundCode || `RF-${rf.id}`}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.badge}`}>
                    {rf.status === 'REFUNDED' ? 'Hoàn tiền thành công' : st.label}
                  </span>
                  {rf.shopName && (
                    <span className="text-slate-500">· {rf.shopName}</span>
                  )}
                </div>
                <span className="text-base font-extrabold text-[#0B74E5] tabular-nums">
                  {formatMoney(rf.requestedAmount ?? rf.amount)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
                <div>
                  Ngày gửi: <strong className="text-slate-800">{formatDateTime(rf.createdAt)}</strong>
                </div>
                <div>
                  Lý do: <strong className="text-slate-800">{rf.reasonLabel || rf.reason}</strong>
                </div>
                {rf.description && (
                  <div className="sm:col-span-2 text-slate-700">
                    Mô tả: <span>{rf.description}</span>
                  </div>
                )}
                {rf.storeNote && (
                  <div className="sm:col-span-2 rounded-xl bg-white border border-sky-100 px-3 py-2">
                    <span className="text-slate-500">Phản hồi cửa hàng: </span>
                    <strong className="text-slate-900">{rf.storeNote}</strong>
                  </div>
                )}
                {rf.adminNote && (
                  <div className="sm:col-span-2 rounded-xl bg-white border border-sky-100 px-3 py-2">
                    <span className="text-slate-500">Ghi chú từ Admin: </span>
                    <strong className="text-slate-900">{rf.adminNote}</strong>
                  </div>
                )}
              </div>

              {/* Thông tin hoàn tiền sau khi được xác minh */}
              {rf.status === 'REFUNDED' && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1.5 text-emerald-900">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Đã hoàn tiền thành công</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    <div>
                      Số tiền xác minh: <strong>{formatMoney(rf.approvedAmount ?? rf.amount)}</strong>
                    </div>
                    {rf.refundedAt && (
                      <div>
                        Thời gian hoàn tất: <strong>{formatDateTime(rf.refundedAt)}</strong>
                      </div>
                    )}
                    {rf.transferTransactionCode && (
                      <div>
                        Mã giao dịch: <strong className="font-mono">{rf.transferTransactionCode}</strong>
                      </div>
                    )}
                    {rf.transferBankName && (
                      <div>
                        Ngân hàng chuyển: <strong>{rf.transferBankName}</strong>
                      </div>
                    )}
                  </div>
                  {rf.transferReceiptImage && (
                    <a
                      href={resolveAssetUrl(rf.transferReceiptImage)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline mt-1"
                    >
                      <ReceiptText className="w-3.5 h-3.5" />
                      <span>Xem biên lai chuyển khoản</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              {/* Lịch sử thay đổi trạng thái */}
              {Array.isArray(rf.histories) && rf.histories.length > 0 && (
                <div className="pt-2 border-t border-sky-100">
                  <div className="text-[11px] font-bold text-slate-600 mb-2">
                    Lịch sử xử lý yêu cầu
                  </div>
                  <ol className="space-y-2">
                    {rf.histories.map((h) => (
                      <li key={h.id} className="flex items-start gap-2 text-xs">
                        <Clock className="w-3.5 h-3.5 text-[#0B74E5] shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-800">
                            {REFUND_ACTION_LABELS[h.action] || h.toStatus}
                          </span>
                          {h.actorName && (
                            <span className="text-slate-500"> · {h.actorName}</span>
                          )}
                          {h.note && <div className="text-slate-600">{h.note}</div>}
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Chỉ cho khách hủy khi cửa hàng chưa xử lý; không cho tự đổi trạng thái */}
              {rf.status === 'PENDING_STORE' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={cancellingId === rf.id}
                    onClick={() => handleCancelRefund(rf)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{cancellingId === rf.id ? 'Đang hủy...' : 'Hủy yêu cầu hoàn tiền'}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
