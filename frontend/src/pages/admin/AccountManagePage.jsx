import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Eye,
  Inbox,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Store,
  Unlock,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { formatDateTime } from '../../utils/orderMeta';
import { matchesQuery } from '../../utils/searchUtils';
import {
  AdminErrorBanner,
  AdminKpiCard,
  AdminModal,
  AdminPageHeader,
} from '../../components/admin/AdminUi';

const ROLE_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'CUSTOMER', label: 'Khách hàng' },
  { key: 'SELLER', label: 'Người bán' },
  { key: 'ADMIN', label: 'Admin' },
];

const STATUS_FILTERS = [
  { key: 'ALL', label: 'Mọi trạng thái' },
  { key: 'ACTIVE', label: 'Hoạt động' },
  { key: 'LOCKED', label: 'Bị khóa' },
];

const ROLE_BADGE = {
  ADMIN: { label: 'Admin', cls: 'bg-slate-900 text-amber-300 border-slate-800', avatar: 'bg-slate-900 text-amber-300' },
  SELLER: { label: 'Người bán', cls: 'bg-sky-50 text-[#0B74E5] border-sky-200', avatar: 'bg-sky-100 text-[#0B74E5]' },
  CUSTOMER: { label: 'Khách hàng', cls: 'bg-sky-50 text-sky-700 border-sky-200', avatar: 'bg-sky-100 text-sky-700' },
};

const STATUS_BADGE = {
  ACTIVE: { label: 'Hoạt động', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  LOCKED: { label: 'Bị khóa', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const getInitials = (name, username) => {
  const src = name || username || 'U';
  const words = String(src).trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[words.length - 2][0] + words[words.length - 1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
};

export default function AccountManagePage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fromMock, setFromMock] = useState(false);

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [detailAcc, setDetailAcc] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null); // { account, action: 'lock' | 'unlock' }
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await adminApi.getAccounts();
      setAccounts(res?.data?.items || []);
      setFromMock(!!res?.fromMock);
    } catch (e) {
      if (!silent) setError(e?.message || 'Không thể tải danh sách tài khoản.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['accounts', 'sellers'], () => load({ silent: true }));

  const roleCounts = useMemo(
    () => ({
      ALL: accounts.length,
      CUSTOMER: accounts.filter((a) => a.role === 'CUSTOMER').length,
      SELLER: accounts.filter((a) => a.role === 'SELLER').length,
      ADMIN: accounts.filter((a) => a.role === 'ADMIN').length,
    }),
    [accounts]
  );

  const activeCount = useMemo(() => accounts.filter((a) => a.status === 'ACTIVE').length, [accounts]);
  const lockedCount = useMemo(() => accounts.filter((a) => a.status === 'LOCKED').length, [accounts]);

  const filtered = useMemo(() => {
    return accounts.filter((acc) => {
      if (roleFilter !== 'ALL' && acc.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (!query.trim()) return true;
      return (
        matchesQuery(acc.fullName, query) ||
        matchesQuery(acc.username, query) ||
        matchesQuery(acc.email, query) ||
        matchesQuery(acc.phone, query) ||
        matchesQuery(acc.shopName, query)
      );
    });
  }, [accounts, roleFilter, statusFilter, query]);

  const executeLockToggle = async () => {
    if (!confirmTarget || busyId) return;
    const { account, action } = confirmTarget;
    setBusyId(account.id);
    try {
      if (action === 'lock') {
        await adminApi.lockAccount(account.id);
      } else {
        await adminApi.unlockAccount(account.id);
      }
      const nextStatus = action === 'lock' ? 'LOCKED' : 'ACTIVE';
      setAccounts((prev) =>
        prev.map((a) => (a.id === account.id ? { ...a, status: nextStatus } : a))
      );
      if (detailAcc?.id === account.id) {
        setDetailAcc((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      }
      toast?.success?.(
        action === 'lock'
          ? `Đã khóa tài khoản @${account.username}`
          : `Đã mở khóa tài khoản @${account.username}`
      );
      setConfirmTarget(null);
    } catch (e) {
      toast?.error?.(e?.message || 'Cập nhật trạng thái tài khoản thất bại');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Quản lý tài khoản hệ thống"
        subtitle="Theo dõi thông tin người dùng, điểm tích lũy khách hàng và khóa hoặc mở khóa tài khoản."
        fromMock={fromMock}
        loading={loading}
        onRefresh={load}
      />

      <AdminErrorBanner error={error} onRetry={load} />

      {/* Thống kê tổng quan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          icon={Users}
          label="Tổng tài khoản"
          value={accounts.length}
          hint={`${roleCounts.CUSTOMER} khách hàng · ${roleCounts.SELLER} người bán`}
          accent="orange"
          delay={0}
        />
        <AdminKpiCard
          icon={UserCheck}
          label="Đang hoạt động"
          value={activeCount}
          hint="Tài khoản được phép đăng nhập"
          accent="emerald"
          delay={0.04}
        />
        <AdminKpiCard
          icon={UserX}
          label="Đang bị khóa"
          value={lockedCount}
          hint="Bị chặn truy cập hệ thống"
          accent="amber"
          delay={0.08}
        />
        <AdminKpiCard
          icon={ShieldCheck}
          label="Quản trị viên"
          value={roleCounts.ADMIN}
          hint="Tài khoản vận hành hệ thống"
          accent="sky"
          delay={0.12}
        />
      </div>

      {/* Thanh tìm kiếm & bộ lọc vai trò / trạng thái */}
      <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full md:w-96">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo họ tên, @username, email hoặc SĐT..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-[#0B74E5] focus:bg-white focus:ring-2 focus:ring-sky-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((st) => {
              const active = statusFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-slate-800 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
          {ROLE_TABS.map((rt) => {
            const active = roleFilter === rt.key;
            return (
              <button
                key={rt.key}
                type="button"
                onClick={() => setRoleFilter(rt.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B74E5] bg-[#0B74E5] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50'
                }`}
              >
                <span>{rt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? 'bg-white/25 text-white' : 'bg-sky-100 text-[#0B74E5]'
                  }`}
                >
                  {roleCounts[rt.key]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bảng danh sách tài khoản */}
      <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-[#F8FBFF] text-left text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-3 py-3">Tài khoản</th>
                <th className="px-3 py-3">Liên hệ</th>
                <th className="px-3 py-3">Vai trò</th>
                <th className="px-3 py-3">Điểm / Trạng thái</th>
                <th className="px-3 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="px-3 py-3.5">
                        <div className="h-4 animate-pulse rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}

              {!loading &&
                filtered.map((acc) => {
                  const roleMeta = ROLE_BADGE[acc.role] || ROLE_BADGE.CUSTOMER;
                  const statusMeta = STATUS_BADGE[acc.status] || STATUS_BADGE.ACTIVE;
                  const isSelf = currentUser?.accountId === acc.id || currentUser?.username === acc.username;
                  const canLock = acc.status === 'ACTIVE' && !isSelf;
                  const canUnlock = acc.status === 'LOCKED';
                  const avatarSrc = resolveAssetUrl(acc.avatar || '');

                  return (
                    <tr key={acc.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={acc.fullName || acc.username}
                              className="h-9 w-9 shrink-0 rounded-full object-cover border border-sky-200"
                            />
                          ) : (
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${roleMeta.avatar}`}
                            >
                              {getInitials(acc.fullName, acc.username)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                              <span className="truncate max-w-[160px]">{acc.fullName || acc.username}</span>
                              {isSelf && (
                                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-[#0B74E5]">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400">@{acc.username}</div>
                            {acc.role === 'SELLER' && acc.shopName && (
                              <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#0B74E5] truncate max-w-[190px]">
                                <Store className="h-3 w-3 shrink-0" />
                                <span className="truncate">{acc.shopName}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="text-slate-700 truncate max-w-[180px]">{acc.email || '—'}</div>
                        <div className="text-slate-500 tabular-nums mt-0.5">{acc.phone || '—'}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleMeta.cls}`}>
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {acc.role === 'CUSTOMER' && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-[#0B74E5] tabular-nums whitespace-nowrap">
                              <Award className="h-3 w-3" />
                              {acc.loyaltyPoints ?? 0} điểm
                            </span>
                          )}
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusMeta.cls}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailAcc(acc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#0B74E5]" />
                            Chi tiết
                          </button>

                          {acc.status === 'ACTIVE' && (
                            <button
                              type="button"
                              disabled={!canLock}
                              title={isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : 'Khóa tài khoản'}
                              onClick={() => setConfirmTarget({ account: acc, action: 'lock' })}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              Khóa
                            </button>
                          )}

                          {canUnlock && (
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ account: acc, action: 'unlock' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Mở khóa
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length === 0 && !error && (
          <div className="flex flex-col items-center gap-2 py-14 text-slate-400">
            <Inbox className="h-9 w-9 text-sky-300" />
            <p className="text-sm font-medium text-slate-600">Không tìm thấy tài khoản phù hợp</p>
          </div>
        )}
      </div>

      {/* Modal Xem chi tiết tài khoản */}
      <AdminModal
        open={!!detailAcc}
        title="Chi tiết tài khoản"
        subtitle={detailAcc ? `ID #${detailAcc.id} · @${detailAcc.username}` : ''}
        onClose={() => setDetailAcc(null)}
        maxWidth="max-w-lg"
        footer={
          detailAcc && (
            <>
              <button
                type="button"
                onClick={() => setDetailAcc(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              {detailAcc.status === 'ACTIVE' &&
                currentUser?.accountId !== detailAcc.id &&
                currentUser?.username !== detailAcc.username && (
                  <button
                    type="button"
                    onClick={() => setConfirmTarget({ account: detailAcc, action: 'lock' })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Lock className="h-4 w-4" /> Khóa tài khoản
                  </button>
                )}
              {detailAcc.status === 'LOCKED' && (
                <button
                  type="button"
                  onClick={() => setConfirmTarget({ account: detailAcc, action: 'unlock' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Unlock className="h-4 w-4" /> Mở khóa tài khoản
                </button>
              )}
            </>
          )
        }
      >
        {detailAcc && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-4 rounded-xl border border-sky-100 bg-sky-50/50 p-4">
              <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-base font-bold ${
                  (ROLE_BADGE[detailAcc.role] || ROLE_BADGE.CUSTOMER).avatar
                }`}
              >
                {getInitials(detailAcc.fullName, detailAcc.username)}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {detailAcc.fullName || detailAcc.username}
                </h3>
                <p className="text-xs text-slate-500">@{detailAcc.username}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      (ROLE_BADGE[detailAcc.role] || ROLE_BADGE.CUSTOMER).cls
                    }`}
                  >
                    {(ROLE_BADGE[detailAcc.role] || ROLE_BADGE.CUSTOMER).label}
                  </span>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      (STATUS_BADGE[detailAcc.status] || STATUS_BADGE.ACTIVE).cls
                    }`}
                  >
                    {(STATUS_BADGE[detailAcc.status] || STATUS_BADGE.ACTIVE).label}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 text-slate-700">
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#0B74E5]" />
                <span>Email: {detailAcc.email || 'Chưa cập nhật'}</span>
              </p>
              <p className="flex items-center gap-2 tabular-nums">
                <Phone className="h-4 w-4 text-[#0B74E5]" />
                <span>Điện thoại: {detailAcc.phone || 'Chưa cập nhật'}</span>
              </p>
              {detailAcc.address && (
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B74E5]" />
                  <span>Địa chỉ: {detailAcc.address}</span>
                </p>
              )}
              {detailAcc.shopName && (
                <p className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#0B74E5]" />
                  <span>Cửa hàng: <strong>{detailAcc.shopName}</strong></span>
                </p>
              )}
              {detailAcc.role === 'CUSTOMER' && (
                <p className="flex items-center gap-2 tabular-nums">
                  <Award className="h-4 w-4 text-[#0B74E5]" />
                  <span>Điểm tích lũy: <strong>{detailAcc.loyaltyPoints ?? 0} điểm</strong></span>
                </p>
              )}
              <p className="flex items-center gap-2 tabular-nums">
                <Calendar className="h-4 w-4 text-[#0B74E5]" />
                <span>Ngày tạo: {formatDateTime(detailAcc.createdAt)}</span>
              </p>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Modal Xác nhận Khóa / Mở khóa */}
      <AdminModal
        open={!!confirmTarget}
        title={confirmTarget?.action === 'lock' ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản'}
        subtitle={
          confirmTarget
            ? `${confirmTarget.account.fullName || confirmTarget.account.username} (@${confirmTarget.account.username})`
            : ''
        }
        onClose={() => setConfirmTarget(null)}
        maxWidth="max-w-md"
        footer={
          confirmTarget && (
            <>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyId === confirmTarget.account.id}
                onClick={executeLockToggle}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer ${
                  confirmTarget.action === 'lock'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {busyId === confirmTarget.account.id && <Loader2 className="h-4 w-4 animate-spin" />}
                {confirmTarget.action === 'lock' ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </button>
            </>
          )
        }
      >
        {confirmTarget && (
          <p className="text-sm leading-relaxed text-slate-600">
            {confirmTarget.action === 'lock' ? (
              <>
                Sau khi khóa, tài khoản <strong>@{confirmTarget.account.username}</strong> sẽ bị đăng xuất và không thể đăng nhập hay thực hiện giao dịch cho đến khi được mở khóa lại.
              </>
            ) : (
              <>
                Bạn có muốn khôi phục quyền đăng nhập và hoạt động bình thường cho tài khoản{' '}
                <strong>@{confirmTarget.account.username}</strong> không?
              </>
            )}
          </p>
        )}
      </AdminModal>
    </div>
  );
}
