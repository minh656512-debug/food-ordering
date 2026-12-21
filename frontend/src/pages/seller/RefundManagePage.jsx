import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  Eye,
  ImagePlus,
  Inbox,
  Loader2,
  QrCode,
  ReceiptText,
  Search,
  Send,
  Trash2,
  Undo2,
  XCircle,
} from 'lucide-react';
import { refundApi } from '../../api/refundApi';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import {
  formatDateTime,
  REFUND_ACTION_LABELS,
  REFUND_STATUS_META,
  resolveAssetUrl,
} from '../../utils/orderMeta';

const FILTER_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_STORE', label: 'Chờ cửa hàng xử lý' },
  { key: 'STORE_APPROVED', label: 'Đã chấp nhận (chờ chuyển)' },
  { key: 'ADMIN_NEEDS_EVIDENCE', label: 'Cần bổ sung bằng chứng' },
  { key: 'PENDING_ADMIN', label: 'Chờ Admin xác minh' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
  { key: 'STORE_REJECTED', label: 'Cửa hàng từ chối' },
  { key: 'ADMIN_REJECTED', label: 'Admin từ chối' },
];

const toLocalDatetimeInputValue = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export default function SellerRefundManagePage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [statusCounts, setStatusCounts] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState(null);
  const [approveNote, setApproveNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const [transferForm, setTransferForm] = useState({
    transferredAmount: '',
    transferBankName: '',
    transferTransactionCode: '',
    transferredAt: toLocalDatetimeInputValue(),
    transferReceiptImage: '',
    transferNote: '',
  });
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [acting, setActing] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [refRes, notiRes] = await Promise.all([
        refundApi.getSellerRefunds({
          page: 1,
          limit: 50,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        }),
        refundApi.getNotifications().catch(() => null),
      ]);
      setItems(refRes?.data?.items || []);
      setStatusCounts(refRes?.data?.statusCounts || {});
      setNotifications(notiRes?.data?.items || []);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải danh sách yêu cầu hoàn tiền.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  useRealtimeRefresh(['refunds', 'orders', 'payments'], () => load({ silent: true }));

  const openDetail = (rf) => {
    setSelected(rf);
    setModalError('');
    setApproveNote('');
    setRejectReason('');
    setShowRejectBox(false);
    setTransferForm({
      transferredAmount: String(rf.transferredAmount ?? rf.storeRefundAmount ?? rf.requestedAmount ?? ''),
      transferBankName: rf.transferBankName || '',
      transferTransactionCode: rf.transferTransactionCode || '',
      transferredAt: rf.transferredAt
        ? toLocalDatetimeInputValue(new Date(rf.transferredAt))
        : toLocalDatetimeInputValue(),
      transferReceiptImage: rf.transferReceiptImage || '',
      transferNote: rf.transferNote || '',
    });
  };

  const handleApprove = async () => {
    if (!selected || acting) return;
    setActing(true);
    setModalError('');
    try {
      const res = await refundApi.approveByStore(selected.id, approveNote.trim() || undefined);
      const updated = res?.data;
      if (updated) openDetail(updated);
      toast?.success?.('Đã chấp nhận yêu cầu hoàn tiền. Vui lòng chuyển khoản cho khách và gửi biên lai.');
      load();
    } catch (e) {
      const msg = e?.message || 'Không thể chấp nhận yêu cầu.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!selected || acting) return;
    if (rejectReason.trim().length < 5) {
      setModalError('Vui lòng nhập lý do từ chối tối thiểu 5 ký tự.');
      return;
    }
    setActing(true);
    setModalError('');
    try {
      const res = await refundApi.rejectByStore(selected.id, rejectReason.trim());
      if (res?.data) openDetail(res.data);
      toast?.success?.('Đã từ chối yêu cầu hoàn tiền');
      load();
    } catch (e) {
      const msg = e?.message || 'Không thể từ chối yêu cầu.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setActing(false);
    }
  };

  const handleUploadReceipt = async (files) => {
    if (!files || files.length === 0) return;
    setUploadingReceipt(true);
    setModalError('');
    try {
      const res = await refundApi.uploadImages([files[0]]);
      const url = res?.data?.urls?.[0] || '';
      if (url) setTransferForm((f) => ({ ...f, transferReceiptImage: url }));
    } catch (e) {
      const msg = e?.message || 'Không thể tải ảnh biên lai.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmitTransfer = async (e) => {
    e.preventDefault();
    if (!selected || acting) return;
    setModalError('');

    const amt = Math.round(Number(transferForm.transferredAmount) || 0);
    if (amt <= 0) {
      setModalError('Số tiền thực tế đã chuyển phải lớn hơn 0.');
      return;
    }
    if (!transferForm.transferBankName.trim()) {
      setModalError('Vui lòng nhập ngân hàng chuyển tiền.');
      return;
    }
    if (!transferForm.transferTransactionCode.trim()) {
      setModalError('Vui lòng nhập mã giao dịch chuyển khoản.');
      return;
    }
    if (!transferForm.transferredAt) {
      setModalError('Vui lòng chọn thời gian chuyển khoản.');
      return;
    }
    if (!transferForm.transferReceiptImage) {
      setModalError('Vui lòng tải ảnh biên lai chuyển khoản.');
      return;
    }

    setActing(true);
    try {
      const res = await refundApi.submitTransferProof(selected.id, {
        transferredAmount: amt,
        transferBankName: transferForm.transferBankName.trim(),
        transferTransactionCode: transferForm.transferTransactionCode.trim(),
        transferredAt: new Date(transferForm.transferredAt).toISOString(),
        transferReceiptImage: transferForm.transferReceiptImage,
        transferNote: transferForm.transferNote.trim() || undefined,
      });
      if (res?.data) openDetail(res.data);
      toast?.success?.('Đã gửi xác nhận chuyển tiền cho Admin xác minh');
      load();
    } catch (e) {
      const msg = e?.message || 'Không thể gửi xác nhận chuyển tiền.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setActing(false);
    }
  };

  const kpis = useMemo(() => {
    const pendingStore = statusCounts.PENDING_STORE ?? items.filter((i) => i.status === 'PENDING_STORE').length;
    const needTransfer =
      (statusCounts.STORE_APPROVED ?? items.filter((i) => i.status === 'STORE_APPROVED').length) +
      (statusCounts.ADMIN_NEEDS_EVIDENCE ?? items.filter((i) => i.status === 'ADMIN_NEEDS_EVIDENCE').length);
    const pendingAdmin = statusCounts.PENDING_ADMIN ?? items.filter((i) => i.status === 'PENDING_ADMIN').length;
    const refunded = statusCounts.REFUNDED ?? items.filter((i) => i.status === 'REFUNDED').length;
    return { pendingStore, needTransfer, pendingAdmin, refunded };
  }, [statusCounts, items]);

  const unreadNotis = notifications.filter((n) => !n.isRead);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý hoàn tiền"
        subtitle="Tiếp nhận yêu cầu hoàn tiền của khách, chuyển khoản thủ công và gửi biên lai để Admin xác minh."
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {unreadNotis.length > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-[#EAF6FF] p-4 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-[#0B74E5] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-900">
                Thông báo mới ({unreadNotis.length})
              </div>
              {unreadNotis.slice(0, 3).map((n) => (
                <div key={n.id} className="text-slate-700">
                  <strong>{n.title}:</strong> {n.message}
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => refundApi.markNotificationRead('all').then(load).catch(() => {})}
            className="shrink-0 px-3 py-1 rounded-lg bg-white border border-sky-200 text-[#0B74E5] font-semibold cursor-pointer"
          >
            Đánh dấu đã đọc
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard icon={Undo2} label="Chờ cửa hàng xử lý" value={kpis.pendingStore} accent="amber" />
        <AdminKpiCard icon={Send} label="Cần chuyển khoản / bổ sung" value={kpis.needTransfer} accent="sky" />
        <AdminKpiCard icon={ReceiptText} label="Chờ Admin xác minh" value={kpis.pendingAdmin} accent="orange" />
        <AdminKpiCard icon={CheckCircle2} label="Đã hoàn tiền" value={kpis.refunded} accent="emerald" />
      </div>

      {/* Tìm kiếm & Bộ lọc */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã yêu cầu, mã đơn, tên khách..."
            aria-label="Tìm kiếm yêu cầu hoàn tiền"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-[#0B74E5]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((t) => {
            const active = statusFilter === t.key;
            return (
              <button
                key={t.key || 'ALL'}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng danh sách */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Mã yêu cầu</th>
                <th className="px-4 py-3.5">Mã đơn hàng</th>
                <th className="px-4 py-3.5">Khách hàng</th>
                <th className="px-4 py-3.5">Ngày gửi</th>
                <th className="px-4 py-3.5 text-right">Số tiền yêu cầu</th>
                <th className="px-4 py-3.5">Lý do</th>
                <th className="px-4 py-3.5">Trạng thái</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading &&
                items.map((rf) => {
                  const st = REFUND_STATUS_META[rf.status] || {
                    label: rf.status,
                    badge: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={rf.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-4 py-3.5 font-bold text-slate-900">{rf.refundCode}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#0B74E5] tabular-nums">#{rf.orderId}</td>
                      <td className="px-4 py-3.5 text-slate-800">{rf.customer?.fullName || '—'}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums">
                        {formatDateTime(rf.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                        {formatMoney(rf.requestedAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-[200px] truncate">
                        {rf.reasonLabel || rf.reason}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.badge}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(rf)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xử lý / Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loading && items.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
            <Inbox className="h-9 w-9 text-sky-300" />
            <p className="text-sm font-medium text-slate-600">Chưa có yêu cầu hoàn tiền nào</p>
          </div>
        )}
      </div>

      {/* Modal chi tiết & xử lý hoàn tiền của cửa hàng */}
      <AdminModal
        open={Boolean(selected)}
        title={selected ? `Yêu cầu hoàn tiền ${selected.refundCode}` : ''}
        subtitle={selected ? `Đơn hàng #${selected.orderId} · Gửi lúc ${formatDateTime(selected.createdAt)}` : ''}
        onClose={() => setSelected(null)}
        maxWidth="max-w-3xl"
        footer={
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
        }
      >
        {selected && (
          <div className="space-y-5 text-sm">
            {/* Tóm tắt tài chính 97% / 3% */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-sky-100 bg-[#F8FBFF] p-3.5">
                <div className="text-xs text-slate-500">Khách đã thanh toán / Yêu cầu hoàn</div>
                <div className="mt-1 font-bold text-slate-900 tabular-nums">
                  {formatMoney(selected.payment?.amount ?? selected.order?.totalAmount ?? 0)} /{' '}
                  <span className="text-[#0B74E5]">{formatMoney(selected.requestedAmount)}</span>
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="text-xs text-amber-800 font-medium">Phần tiền cửa hàng phải hoàn</div>
                <div className="mt-1 text-base font-extrabold text-amber-900 tabular-nums">
                  {formatMoney(selected.storeRefundAmount)}
                </div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
                <div className="text-xs text-[#0878DF] font-medium">Hoa hồng 3% điều chỉnh</div>
                <div className="mt-1 text-base font-extrabold text-[#0B74E5] tabular-nums">
                  {formatMoney(selected.commissionAdjustment)}
                </div>
              </div>
            </div>

            {selected.settlementMode === 'PLATFORM_HELD' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Lưu ý đối soát: Đơn hàng này thanh toán qua cổng Sàn khi chưa hoàn tất giao hàng (tiền đang do Sàn giữ, chưa thu 3% hoa hồng). Nếu cửa hàng tự chuyển hoàn cho khách, hệ thống ghi nhận điều chỉnh công nợ sàn {formatMoney(selected.platformPayableAdjustment)} mà không trừ sai 3% hoa hồng.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Chi tiết yêu cầu & minh chứng */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Chi tiết yêu cầu</h3>
                <div>Khách hàng: <strong>{selected.customer?.fullName || '—'}</strong></div>
                <div>Lý do: <strong>{selected.reasonLabel || selected.reason}</strong></div>
                {selected.description && (
                  <div className="text-slate-700 bg-slate-50 rounded-lg p-2">
                    {selected.description}
                  </div>
                )}
                {Array.isArray(selected.evidenceImages) && selected.evidenceImages.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="font-semibold text-slate-700">Ảnh minh chứng của khách:</div>
                    <div className="flex flex-wrap gap-2">
                      {selected.evidenceImages.map((url, idx) => (
                        <a
                          key={url + idx}
                          href={resolveAssetUrl(url)}
                          target="_blank"
                          rel="noreferrer"
                          className="block w-16 h-16 rounded-lg overflow-hidden border border-sky-200"
                        >
                          <img src={resolveAssetUrl(url)} alt="Minh chứng" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Thông tin nhận tiền của khách */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Thông tin nhận tiền của khách</h3>
                {selected.bankInfo?.receiveMethod === 'BANK_QR' ? (
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 text-[#0B74E5] font-semibold">
                      <QrCode className="w-4 h-4" />
                      <span>Quét mã QR ngân hàng của khách</span>
                    </div>
                    {selected.bankInfo.receiveQrImage && (
                      <a
                        href={resolveAssetUrl(selected.bankInfo.receiveQrImage)}
                        target="_blank"
                        rel="noreferrer"
                        className="block w-36 h-36 rounded-xl border border-sky-200 p-1 bg-white"
                      >
                        <img
                          src={resolveAssetUrl(selected.bankInfo.receiveQrImage)}
                          alt="QR nhận tiền khách"
                          className="w-full h-full object-contain"
                        />
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[#0B74E5] font-semibold">
                      <Building2 className="w-4 h-4" />
                      <span>Chuyển khoản ngân hàng</span>
                    </div>
                    <div>Ngân hàng: <strong>{selected.bankInfo?.bankName || '—'}</strong></div>
                    <div>
                      Số tài khoản:{' '}
                      <strong className="font-mono text-sm text-slate-900">
                        {selected.bankInfo?.bankAccountNumber || '—'}
                      </strong>
                    </div>
                    <div>
                      Chủ tài khoản: <strong>{selected.bankInfo?.bankAccountHolder || '—'}</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Danh sách món ăn */}
            {selected.order?.items?.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left text-slate-500 font-semibold">
                    <tr>
                      <th className="px-3 py-2">Món ăn</th>
                      <th className="px-3 py-2 text-right">SL</th>
                      <th className="px-3 py-2 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selected.order.items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2 font-medium text-slate-800">{it.dishName}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{it.quantity}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {formatMoney(it.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Bước 2: Chấp nhận hoặc từ chối khi PENDING_STORE */}
            {selected.status === 'PENDING_STORE' && (
              <div className="rounded-2xl border border-sky-200 bg-[#F8FBFF] p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Xử lý yêu cầu hoàn tiền</h3>
                {!showRejectBox ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={approveNote}
                      onChange={(e) => setApproveNote(e.target.value)}
                      placeholder="Phản hồi cho khách (không bắt buộc)..."
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleApprove}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Chấp nhận yêu cầu hoàn tiền</span>
                      </button>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => setShowRejectBox(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Từ chối yêu cầu</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Nhập lý do từ chối yêu cầu hoàn tiền (bắt buộc)..."
                      className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleReject}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Xác nhận từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRejectBox(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bước 3: Form xác nhận đã chuyển tiền */}
            {(selected.status === 'STORE_APPROVED' || selected.status === 'ADMIN_NEEDS_EVIDENCE') && (
              <form
                onSubmit={handleSubmitTransfer}
                className="rounded-2xl border border-sky-200 bg-[#F8FBFF] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Xác nhận đã chuyển khoản cho khách
                  </h3>
                  <span className="text-xs font-semibold text-[#0B74E5]">
                    Cần chuyển: {formatMoney(selected.storeRefundAmount)}
                  </span>
                </div>

                {selected.status === 'ADMIN_NEEDS_EVIDENCE' && selected.adminNote && (
                  <div className="rounded-xl bg-orange-50 border border-orange-200 px-3 py-2 text-xs text-orange-800">
                    Admin yêu cầu bổ sung: <strong>{selected.adminNote}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Số tiền thực tế đã chuyển (VNĐ) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={transferForm.transferredAmount}
                      onChange={(e) =>
                        setTransferForm((f) => ({ ...f, transferredAmount: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ngân hàng chuyển tiền *
                    </label>
                    <input
                      type="text"
                      placeholder="Ví dụ: MBBank, Vietcombank..."
                      value={transferForm.transferBankName}
                      onChange={(e) =>
                        setTransferForm((f) => ({ ...f, transferBankName: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Mã giao dịch *
                    </label>
                    <input
                      type="text"
                      placeholder="FT2612..."
                      value={transferForm.transferTransactionCode}
                      onChange={(e) =>
                        setTransferForm((f) => ({ ...f, transferTransactionCode: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Thời gian chuyển khoản *
                    </label>
                    <input
                      type="datetime-local"
                      value={transferForm.transferredAt}
                      onChange={(e) =>
                        setTransferForm((f) => ({ ...f, transferredAt: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ảnh biên lai chuyển khoản *
                    </label>
                    {!transferForm.transferReceiptImage ? (
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-[#0B74E5] font-semibold cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        <span>{uploadingReceipt ? 'Đang tải...' : 'Tải ảnh biên lai'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => handleUploadReceipt(e.target.files)}
                        />
                      </label>
                    ) : (
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveAssetUrl(transferForm.transferReceiptImage)}
                          alt="Biên lai"
                          className="w-20 h-20 rounded-xl object-cover border border-sky-200 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setTransferForm((f) => ({ ...f, transferReceiptImage: '' }))
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Xóa ảnh
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Ghi chú</label>
                    <input
                      type="text"
                      placeholder="Ghi chú thêm cho Admin..."
                      value={transferForm.transferNote}
                      onChange={(e) =>
                        setTransferForm((f) => ({ ...f, transferNote: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={acting || uploadingReceipt}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {acting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Gửi xác nhận chuyển tiền cho Admin</span>
                  </button>
                </div>
              </form>
            )}

            {/* Hiển thị biên lai đã gửi (khóa chỉnh sửa sau khi đã gửi/xác minh) */}
            {(selected.status === 'PENDING_ADMIN' || selected.status === 'REFUNDED') &&
              selected.transferTransactionCode && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs space-y-1.5">
                  <div className="font-bold text-emerald-800">Thông tin chuyển khoản đã gửi Admin</div>
                  <div>Số tiền đã chuyển: <strong>{formatMoney(selected.transferredAmount)}</strong></div>
                  <div>Ngân hàng: <strong>{selected.transferBankName}</strong> · Mã GD: <strong className="font-mono">{selected.transferTransactionCode}</strong></div>
                  {selected.transferReceiptImage && (
                    <a
                      href={resolveAssetUrl(selected.transferReceiptImage)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-[#0B74E5] font-semibold hover:underline"
                    >
                      Xem ảnh biên lai đã gửi
                    </a>
                  )}
                </div>
              )}

            {/* Lịch sử */}
            {Array.isArray(selected.histories) && selected.histories.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Lịch sử xử lý</h3>
                {selected.histories.map((h) => (
                  <div key={h.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-b-0">
                    <div>
                      <span className="font-semibold text-slate-800">
                        {REFUND_ACTION_LABELS[h.action] || h.toStatus}
                      </span>
                      {h.note && <div className="text-slate-600">{h.note}</div>}
                    </div>
                    <span className="text-slate-400 tabular-nums shrink-0">{formatDateTime(h.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}

            {modalError && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}
