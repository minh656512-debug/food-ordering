import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Eye,
  FileWarning,
  Inbox,
  Loader2,
  ReceiptText,
  Search,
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

const ADMIN_FILTER_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_STORE', label: 'Chờ cửa hàng xử lý' },
  { key: 'STORE_APPROVED', label: 'Cửa hàng đã chấp nhận' },
  { key: 'STORE_REJECTED', label: 'Cửa hàng từ chối' },
  { key: 'PENDING_ADMIN', label: 'Chờ Admin xác minh' },
  { key: 'ADMIN_NEEDS_EVIDENCE', label: 'Admin yêu cầu bổ sung' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
  { key: 'ADMIN_REJECTED', label: 'Admin từ chối' },
];

export default function AdminRefundManagePage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [statusCounts, setStatusCounts] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [actionMode, setActionMode] = useState(''); // '' | 'EVIDENCE' | 'REJECT'
  const [actionText, setActionText] = useState('');
  const [acting, setActing] = useState(false);
  const [modalError, setModalError] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [refRes, notiRes] = await Promise.all([
        refundApi.getAdminRefunds({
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
    setVerifyNote('');
    setActionMode('');
    setActionText('');
    setModalError('');
  };

  const handleVerify = async () => {
    if (!selected || acting) return;
    setActing(true);
    setModalError('');
    try {
      const res = await refundApi.verifyByAdmin(selected.id, verifyNote.trim() || undefined);
      if (res?.data) openDetail(res.data);
      toast?.success?.('Đã xác minh hoàn tiền thành công & cập nhật đối soát doanh thu');
      load();
    } catch (e) {
      const msg = e?.message || 'Không thể xác minh giao dịch hoàn tiền.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setActing(false);
    }
  };

  const handleSecondaryAction = async () => {
    if (!selected || acting) return;
    if (actionText.trim().length < 5) {
      setModalError('Vui lòng nhập nội dung tối thiểu 5 ký tự.');
      return;
    }
    setActing(true);
    setModalError('');
    try {
      const res =
        actionMode === 'EVIDENCE'
          ? await refundApi.requestEvidenceByAdmin(selected.id, actionText.trim())
          : await refundApi.rejectByAdmin(selected.id, actionText.trim());
      if (res?.data) openDetail(res.data);
      toast?.success?.(
        actionMode === 'EVIDENCE'
          ? 'Đã gửi yêu cầu bổ sung bằng chứng tới cửa hàng'
          : 'Đã từ chối xác minh giao dịch hoàn tiền'
      );
      load();
    } catch (e) {
      const msg = e?.message || 'Thao tác thất bại.';
      setModalError(msg);
      toast?.error?.(msg);
    } finally {
      setActing(false);
    }
  };

  const kpis = useMemo(() => {
    const pendingAdmin = statusCounts.PENDING_ADMIN ?? items.filter((i) => i.status === 'PENDING_ADMIN').length;
    const pendingStore =
      (statusCounts.PENDING_STORE ?? items.filter((i) => i.status === 'PENDING_STORE').length) +
      (statusCounts.STORE_APPROVED ?? items.filter((i) => i.status === 'STORE_APPROVED').length);
    const needEvidence = statusCounts.ADMIN_NEEDS_EVIDENCE ?? items.filter((i) => i.status === 'ADMIN_NEEDS_EVIDENCE').length;
    const refunded = statusCounts.REFUNDED ?? items.filter((i) => i.status === 'REFUNDED').length;
    return { pendingAdmin, pendingStore, needEvidence, refunded };
  }, [statusCounts, items]);

  const unreadNotis = notifications.filter((n) => !n.isRead);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý hoàn tiền"
        subtitle="Kiểm tra biên lai chuyển khoản từ cửa hàng, đối soát hoa hồng 3% và xác minh hoàn tiền."
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {unreadNotis.length > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-[#EAF6FF] p-4 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Bell className="w-4 h-4 text-[#0B74E5] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-900">Thông báo mới ({unreadNotis.length})</div>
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
        <AdminKpiCard icon={ReceiptText} label="Chờ Admin xác minh" value={kpis.pendingAdmin} accent="amber" />
        <AdminKpiCard icon={Undo2} label="Đang ở phía cửa hàng" value={kpis.pendingStore} accent="sky" />
        <AdminKpiCard icon={FileWarning} label="Yêu cầu bổ sung" value={kpis.needEvidence} accent="orange" />
        <AdminKpiCard icon={CheckCircle2} label="Đã hoàn tiền" value={kpis.refunded} accent="emerald" />
      </div>

      {/* Tìm kiếm & 7+ bộ lọc */}
      <div className="space-y-3">
        <div className="relative w-full sm:w-96">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã yêu cầu, mã đơn, mã GD, khách hàng, cửa hàng..."
            aria-label="Tìm kiếm yêu cầu hoàn tiền Admin"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-[#0B74E5]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ADMIN_FILTER_TABS.map((t) => {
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

      {/* Bảng 9 cột theo mục 4.1 */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-3.5 py-3.5">Mã yêu cầu</th>
                <th className="px-3.5 py-3.5">Mã đơn hàng</th>
                <th className="px-3.5 py-3.5">Khách hàng</th>
                <th className="px-3.5 py-3.5">Cửa hàng</th>
                <th className="px-3.5 py-3.5 text-right">Số tiền yêu cầu</th>
                <th className="px-3.5 py-3.5 text-right">Cửa hàng đã chuyển</th>
                <th className="px-3.5 py-3.5 text-right">Hoa hồng 3% điều chỉnh</th>
                <th className="px-3.5 py-3.5">Trạng thái</th>
                <th className="px-3.5 py-3.5">Ngày gửi</th>
                <th className="px-3.5 py-3.5 text-right">Thao tác</th>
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
                      <td className="px-3.5 py-3.5 font-bold text-slate-900">{rf.refundCode}</td>
                      <td className="px-3.5 py-3.5 font-semibold text-[#0B74E5] tabular-nums">#{rf.orderId}</td>
                      <td className="px-3.5 py-3.5 text-slate-800">{rf.customer?.fullName || '—'}</td>
                      <td className="px-3.5 py-3.5 text-slate-700">{rf.shop?.name || '—'}</td>
                      <td className="px-3.5 py-3.5 text-right font-bold text-slate-900 tabular-nums">
                        {formatMoney(rf.requestedAmount)}
                      </td>
                      <td className="px-3.5 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                        {rf.transferredAmount !== null && rf.transferredAmount !== undefined
                          ? formatMoney(rf.transferredAmount)
                          : '—'}
                      </td>
                      <td className="px-3.5 py-3.5 text-right font-semibold text-[#0878DF] tabular-nums">
                        {formatMoney(rf.commissionAdjustment)}
                      </td>
                      <td className="px-3.5 py-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.badge}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5 text-xs text-slate-500 tabular-nums">
                        {formatDateTime(rf.createdAt)}
                      </td>
                      <td className="px-3.5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(rf)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B74E5] hover:bg-sky-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Kiểm tra</span>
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
            <p className="text-sm font-medium text-slate-600">Không có yêu cầu hoàn tiền phù hợp</p>
          </div>
        )}
      </div>

      {/* Modal chi tiết & xác minh của Admin */}
      <AdminModal
        open={Boolean(selected)}
        title={selected ? `Xác minh hoàn tiền ${selected.refundCode}` : ''}
        subtitle={
          selected
            ? `Đơn #${selected.orderId} · ${selected.shop?.name || 'Cửa hàng'} · Khách ${selected.customer?.fullName || '—'}`
            : ''
        }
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
            {/* Đối chiếu số liệu */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-sky-100 bg-[#F8FBFF] p-3">
                <div className="text-xs text-slate-500">Yêu cầu hoàn</div>
                <div className="mt-1 font-bold text-slate-900 tabular-nums">
                  {formatMoney(selected.requestedAmount)}
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <div className="text-xs text-amber-800">Cửa hàng phải hoàn</div>
                <div className="mt-1 font-extrabold text-amber-900 tabular-nums">
                  {formatMoney(selected.storeRefundAmount)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="text-xs text-emerald-800">Thực tế đã chuyển</div>
                <div className="mt-1 font-extrabold text-emerald-700 tabular-nums">
                  {selected.transferredAmount !== null && selected.transferredAmount !== undefined
                    ? formatMoney(selected.transferredAmount)
                    : 'Chưa chuyển'}
                </div>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                <div className="text-xs text-[#0878DF]">Hoa hồng 3% điều chỉnh</div>
                <div className="mt-1 font-extrabold text-[#0B74E5] tabular-nums">
                  {formatMoney(selected.commissionAdjustment)}
                </div>
              </div>
            </div>

            {selected.settlementMode === 'PLATFORM_HELD' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Chế độ đối soát: <strong>PLATFORM_HELD</strong> (đơn chưa hoàn tất nên Sàn chưa thu 3% hoa hồng; công nợ đối soát Sàn ↔ Cửa hàng: {formatMoney(selected.platformPayableAdjustment)}).
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900">Thông tin yêu cầu & nhận tiền</h3>
                <div>Lý do: <strong>{selected.reasonLabel || selected.reason}</strong></div>
                {selected.description && <div className="text-slate-600">{selected.description}</div>}
                <div>Phương thức nhận: <strong>{selected.bankInfo?.receiveMethod === 'BANK_QR' ? 'Ảnh QR ngân hàng' : 'Tài khoản ngân hàng'}</strong></div>
                {selected.bankInfo?.receiveMethod === 'BANK_QR' && selected.bankInfo?.receiveQrImage ? (
                  <a
                    href={resolveAssetUrl(selected.bankInfo.receiveQrImage)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block mt-1"
                  >
                    <img
                      src={resolveAssetUrl(selected.bankInfo.receiveQrImage)}
                      alt="QR nhận tiền khách"
                      className="w-24 h-24 rounded-lg border border-sky-200 object-contain"
                    />
                  </a>
                ) : (
                  <div>
                    <strong>{selected.bankInfo?.bankName || '—'}</strong> ·{' '}
                    <span className="font-mono">{selected.bankInfo?.bankAccountNumber || '—'}</span> ·{' '}
                    {selected.bankInfo?.bankAccountHolder || '—'}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900">Giao dịch chuyển khoản của cửa hàng</h3>
                <div>Ngân hàng chuyển: <strong>{selected.transferBankName || '—'}</strong></div>
                <div>
                  Mã giao dịch:{' '}
                  <strong className="font-mono text-[#0B74E5]">
                    {selected.transferTransactionCode || '—'}
                  </strong>
                </div>
                <div>Thời gian chuyển: <strong>{formatDateTime(selected.transferredAt)}</strong></div>
                {selected.transferNote && <div>Ghi chú: {selected.transferNote}</div>}
                {selected.transferReceiptImage && (
                  <div className="pt-1">
                    <a
                      href={resolveAssetUrl(selected.transferReceiptImage)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block"
                    >
                      <img
                        src={resolveAssetUrl(selected.transferReceiptImage)}
                        alt="Biên lai chuyển khoản"
                        className="w-28 h-28 rounded-xl border border-sky-200 object-cover"
                      />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Thao tác Admin */}
            {(selected.status === 'PENDING_ADMIN' || selected.status === 'ADMIN_NEEDS_EVIDENCE') && (
              <div className="rounded-2xl border border-sky-200 bg-[#F8FBFF] p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Xác minh của Admin</h3>
                {!actionMode ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Ghi chú xác minh của Admin (không bắt buộc)..."
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {selected.status === 'PENDING_ADMIN' && (
                        <>
                          <button
                            type="button"
                            disabled={acting}
                            onClick={handleVerify}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {acting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            <span>Xác nhận hoàn tiền thành công</span>
                          </button>
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => {
                              setActionMode('EVIDENCE');
                              setActionText('');
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold cursor-pointer"
                          >
                            <FileWarning className="w-4 h-4" />
                            <span>Yêu cầu bổ sung bằng chứng</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => {
                          setActionMode('REJECT');
                          setActionText('');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Từ chối xác minh</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={actionText}
                      onChange={(e) => setActionText(e.target.value)}
                      placeholder={
                        actionMode === 'EVIDENCE'
                          ? 'Nhập nội dung bằng chứng cửa hàng cần bổ sung (bắt buộc)...'
                          : 'Nhập lý do từ chối xác minh giao dịch (bắt buộc)...'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleSecondaryAction}
                        className={`px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          actionMode === 'EVIDENCE' ? 'bg-orange-600 hover:bg-orange-700' : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        {actionMode === 'EVIDENCE' ? 'Gửi yêu cầu bổ sung' : 'Xác nhận từ chối'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionMode('')}
                        className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Lịch sử */}
            {Array.isArray(selected.histories) && selected.histories.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Lịch sử audit hoàn tiền</h3>
                {selected.histories.map((h) => (
                  <div key={h.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-b-0">
                    <div>
                      <span className="font-semibold text-slate-800">
                        {REFUND_ACTION_LABELS[h.action] || h.toStatus}
                      </span>
                      {h.actorName && <span className="text-slate-500"> · {h.actorName}</span>}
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
