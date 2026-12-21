import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Flag,
  History,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { REPORT_REASON_OPTIONS, reviewApi } from '../../api/reviewApi';
import { menuApi } from '../../api/menuApi';
import StarRating from '../../components/reviews/StarRating';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { resolveAssetUrl } from '../../utils/apiUrl';

const REASON_LABELS = Object.fromEntries(REPORT_REASON_OPTIONS.map((o) => [o.value, o.label]));

export default function AdminReviewManagePage() {
  const toast = useToast();
  const [tab, setTab] = useState('REVIEWS');
  const [groupBy, setGroupBy] = useState('day');
  const [stats, setStats] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reports, setReports] = useState([]);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);

  // Bộ lọc bảng đánh giá
  const [shopId, setShopId] = useState('');
  const [rating, setRating] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Modal chi tiết / kiểm duyệt / log
  const [detailReview, setDetailReview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [moderateTarget, setModerateTarget] = useState(null);
  const [moderateReason, setModerateReason] = useState('');
  const [submittingMod, setSubmittingMod] = useState(false);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [statRes, revRes, repRes, shopRes] = await Promise.all([
        reviewApi.adminGetStatistics({ groupBy, from: from || undefined, to: to || undefined }),
        reviewApi.adminGetReviews({
          shopId: shopId || undefined,
          rating: rating || undefined,
          status: statusFilter || undefined,
          reportedOnly: reportedOnly ? 'true' : undefined,
          from: from || undefined,
          to: to || undefined,
        }),
        reviewApi.adminGetReports({}),
        menuApi.getShops({ page: 1, limit: 100 }).catch(() => null),
      ]);
      setStats(statRes?.data || null);
      setReviews(revRes?.data?.items || []);
      setReports(repRes?.data?.items || []);
      const rawShops = shopRes?.data?.items || shopRes?.data || [];
      setShops(Array.isArray(rawShops) ? rawShops : []);
    } catch (err) {
      if (!silent) toast.error(err?.message || 'Không tải được dữ liệu quản lý đánh giá');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [groupBy, shopId, rating, statusFilter, reportedOnly, from, to, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeRefresh(['reviews', 'shops'], () => loadAll({ silent: true }));

  const openDetail = async (review) => {
    setDetailReview(review);
    try {
      const res = await reviewApi.adminGetModerationLogs(review.targetType, review.id);
      setLogs(res?.data || []);
    } catch {
      setLogs([]);
    }
  };

  const handleModerateSubmit = async (e) => {
    e.preventDefault();
    if (!moderateTarget || moderateReason.trim().length < 3) {
      toast.error('Vui lòng nhập lý do kiểm duyệt (tối thiểu 3 ký tự)');
      return;
    }
    setSubmittingMod(true);
    try {
      const action = moderateTarget.status === 'HIDDEN' ? 'RESTORE' : 'HIDE';
      await reviewApi.adminModerateReview(moderateTarget.id, {
        targetType: moderateTarget.targetType,
        action,
        reason: moderateReason.trim(),
      });
      toast.success(action === 'HIDE' ? 'Đã ẩn đánh giá vi phạm' : 'Đã khôi phục đánh giá');
      setModerateTarget(null);
      setModerateReason('');
      await loadAll();
    } catch (err) {
      toast.error(err?.message || 'Không thể kiểm duyệt đánh giá');
    } finally {
      setSubmittingMod(false);
    }
  };

  const handleResolveReport = async (report, status, hideReview = false) => {
    try {
      await reviewApi.adminResolveReport(report.id, {
        status,
        adminNote: hideReview ? 'Xác nhận vi phạm và ẩn đánh giá' : 'Đã kiểm tra báo cáo',
        hideReview,
      });
      toast.success('Đã xử lý báo cáo đánh giá');
      await loadAll();
    } catch (err) {
      toast.error(err?.message || 'Không thể xử lý báo cáo');
    }
  };

  const maxSeriesCount = Math.max(1, ...(stats?.series || []).map((s) => s.totalReviews || 0));

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-sky-100 p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý đánh giá</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Thống kê đánh giá toàn sàn, kiểm duyệt nội dung vi phạm và xử lý báo cáo
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('REVIEWS')}
            className={`px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
              tab === 'REVIEWS'
                ? 'bg-[#0878DF] border-[#0878DF] text-white'
                : 'bg-white border-sky-200 text-slate-600'
            }`}
          >
            Danh sách đánh giá
          </button>
          <button
            type="button"
            onClick={() => setTab('REPORTS')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
              tab === 'REPORTS'
                ? 'bg-[#0878DF] border-[#0878DF] text-white'
                : 'bg-white border-sky-200 text-slate-600'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Báo cáo vi phạm ({stats?.reportedCount || 0})</span>
          </button>
        </div>
      </div>

      {/* Dashboard thống kê */}
      {stats && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="rounded-2xl bg-white border border-sky-100 p-3.5 shadow-xs">
              <div className="text-[11px] text-slate-500">Tổng đánh giá</div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-1">{stats.totalReviews}</div>
            </div>
            <div className="rounded-2xl bg-white border border-sky-100 p-3.5 shadow-xs">
              <div className="text-[11px] text-slate-500">Điểm TB sàn</div>
              <div className="text-xl font-extrabold text-[#0878DF] tabular-nums mt-1">
                {Number(stats.averageRating || 0).toFixed(2)}
              </div>
            </div>
            {[5, 4, 3, 2, 1].map((s) => (
              <div key={s} className="rounded-2xl bg-white border border-sky-100 p-3.5 shadow-xs">
                <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  {s} <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                </div>
                <div className="text-xl font-extrabold text-slate-800 tabular-nums mt-1">
                  {stats[`rating${s}Count`] ?? 0}
                </div>
              </div>
            ))}
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 shadow-xs">
              <div className="text-[11px] text-rose-600 font-semibold">Đang bị báo cáo</div>
              <div className="text-xl font-extrabold text-rose-700 tabular-nums mt-1">{stats.reportedCount}</div>
            </div>
          </div>

          {/* Biểu đồ thống kê theo ngày / tuần / tháng */}
          <div className="rounded-3xl bg-white border border-sky-100 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Biểu đồ số lượng đánh giá</h2>
              <div className="flex items-center gap-1.5">
                {[
                  ['day', 'Ngày'],
                  ['week', 'Tuần'],
                  ['month', 'Tháng'],
                ].map(([val, lbl]) => (
                  <button
                    type="button"
                    key={val}
                    onClick={() => setGroupBy(val)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                      groupBy === val ? 'bg-[#0878DF] text-white' : 'bg-[#EAF6FF] text-[#0878DF]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {stats.series?.length > 0 ? (
              <div className="flex items-end gap-3 h-32 pt-2 overflow-x-auto">
                {stats.series.map((pt) => {
                  const heightPct = Math.max(12, Math.round((pt.totalReviews / maxSeriesCount) * 100));
                  return (
                    <div key={pt.period} className="flex flex-col items-center gap-1 min-w-[56px]">
                      <span className="text-[11px] font-bold text-[#0878DF] tabular-nums">{pt.totalReviews}</span>
                      <div className="w-8 bg-[#EAF6FF] rounded-t-lg h-20 flex items-end overflow-hidden">
                        <div className="w-full bg-[#0878DF] rounded-t-lg" style={{ height: `${heightPct}%` }} />
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums">{pt.period}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Chưa có dữ liệu biểu đồ trong khoảng thời gian này.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'REVIEWS' ? (
        <div className="space-y-4">
          {/* Bộ lọc */}
          <div className="rounded-2xl bg-white border border-sky-100 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <select
              aria-label="Lọc theo cửa hàng"
              value={shopId}
              onChange={(e) => setShopId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-sky-200 text-xs bg-white"
            >
              <option value="">Tất cả cửa hàng</option>
              {shops.map((sh) => (
                <option key={sh.id} value={sh.id}>{sh.name}</option>
              ))}
            </select>

            <select
              aria-label="Lọc theo sao"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="px-3 py-2 rounded-xl border border-sky-200 text-xs bg-white"
            >
              <option value="">Tất cả số sao</option>
              {[5, 4, 3, 2, 1].map((s) => (
                <option key={s} value={s}>{s} sao</option>
              ))}
            </select>

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-sky-200 text-xs bg-white"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="VISIBLE">Đang hiển thị</option>
              <option value="HIDDEN">Đã ẩn</option>
            </select>

            <input
              type="date"
              aria-label="Từ ngày"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="px-3 py-2 rounded-xl border border-sky-200 text-xs"
            />
            <input
              type="date"
              aria-label="Đến ngày"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="px-3 py-2 rounded-xl border border-sky-200 text-xs"
            />

            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={reportedOnly}
                onChange={(e) => setReportedOnly(e.target.checked)}
                className="accent-[#0878DF]"
              />
              <span>Chỉ bị báo cáo</span>
            </label>
          </div>

          {/* Bảng danh sách */}
          <div className="bg-white rounded-3xl border border-sky-100 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EAF6FF]/70 text-slate-700 border-b border-sky-100">
                  <tr>
                    <th className="px-4 py-3 font-bold">Mã</th>
                    <th className="px-4 py-3 font-bold">Khách hàng</th>
                    <th className="px-4 py-3 font-bold">Món ăn / Loại</th>
                    <th className="px-4 py-3 font-bold">Cửa hàng</th>
                    <th className="px-4 py-3 font-bold">Sao</th>
                    <th className="px-4 py-3 font-bold">Nội dung</th>
                    <th className="px-4 py-3 font-bold">Ngày</th>
                    <th className="px-4 py-3 font-bold">Trạng thái</th>
                    <th className="px-4 py-3 font-bold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-50">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Đang tải đánh giá...
                      </td>
                    </tr>
                  ) : reviews.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        Không có đánh giá phù hợp.
                      </td>
                    </tr>
                  ) : (
                    reviews.map((r) => (
                      <tr key={`${r.targetType}-${r.id}`} className="hover:bg-sky-50/40">
                        <td className="px-4 py-3 font-semibold tabular-nums">#{r.id}</td>
                        <td className="px-4 py-3">{r.customerName}</td>
                        <td className="px-4 py-3 font-medium">
                          {r.targetType === 'STORE' ? 'Đánh giá cửa hàng' : r.dishName}
                        </td>
                        <td className="px-4 py-3">{r.shopName}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 font-bold text-[#0878DF] tabular-nums">
                            {Number(r.rating).toFixed(1)}
                            <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-xs truncate">{r.comment || '—'}</td>
                        <td className="px-4 py-3 tabular-nums">
                          {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              r.status === 'HIDDEN'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {r.status === 'HIDDEN' ? 'Đã ẩn' : 'Hiển thị'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetail(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-200 text-[#0878DF] font-semibold hover:bg-sky-50 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Chi tiết</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModerateTarget(r);
                              setModerateReason('');
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                              r.status === 'HIDDEN'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : 'bg-amber-500 text-white hover:bg-amber-600'
                            }`}
                          >
                            {r.status === 'HIDDEN' ? (
                              <>
                                <RotateCcw className="w-3 h-3" />
                                <span>Khôi phục</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Ẩn</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-sky-100 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Danh sách báo cáo vi phạm</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Chưa có báo cáo đánh giá nào.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((rp) => (
                <div key={rp.id} className="rounded-2xl border border-sky-100 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500" />
                      <span className="font-bold text-slate-900">
                        Báo cáo #{rp.id} · {REASON_LABELS[rp.reason] || rp.reason}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0878DF] font-semibold">
                        {rp.status}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      Người báo cáo: {rp.reporterName} ({rp.reporterRole})
                      {rp.description ? ` · "${rp.description}"` : ''}
                    </p>
                  </div>

                  {rp.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rp, 'REJECTED', false)}
                        className="px-3 py-1.5 rounded-xl border border-sky-200 text-xs font-semibold text-slate-600 hover:bg-sky-50 cursor-pointer"
                      >
                        Từ chối báo cáo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rp, 'RESOLVED', true)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Xác nhận & Ẩn đánh giá
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal chi tiết + ảnh + lịch sử kiểm duyệt */}
      {detailReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết đánh giá"
        >
          <div className="w-full max-w-lg bg-white rounded-3xl border border-sky-100 p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Chi tiết đánh giá #{detailReview.id}</h3>
              <button
                type="button"
                onClick={() => setDetailReview(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full bg-sky-50 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <div><strong>Khách hàng:</strong> {detailReview.customerName}</div>
              <div><strong>Cửa hàng:</strong> {detailReview.shopName}</div>
              <div className="flex items-center gap-2">
                <strong>Số sao:</strong>
                <StarRating value={detailReview.rating} readonly size="sm" />
              </div>
              <div><strong>Nội dung:</strong> {detailReview.comment || 'Không có bình luận'}</div>
              {detailReview.images?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {detailReview.images.map((img) => (
                    <img
                      key={img.id || img.imageUrl}
                      src={resolveAssetUrl(img.imageUrl)}
                      alt="Ảnh minh chứng"
                      className="w-20 h-20 rounded-xl object-cover border border-sky-100"
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-sky-100 space-y-2">
              <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <History className="w-3.5 h-3.5 text-[#0878DF]" />
                <span>Lịch sử kiểm duyệt</span>
              </h4>
              {logs.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có thao tác kiểm duyệt nào.</p>
              ) : (
                <div className="space-y-1.5">
                  {logs.map((lg) => (
                    <div key={lg.id} className="rounded-xl bg-[#F4F8FC] p-2.5 text-xs">
                      <span className="font-bold text-[#0878DF]">{lg.action}</span> · {lg.reason} ({lg.adminUsername})
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Ẩn / Khôi phục bắt buộc nhập lý do */}
      {moderateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Kiểm duyệt đánh giá"
        >
          <form
            onSubmit={handleModerateSubmit}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {moderateTarget.status === 'HIDDEN' ? 'Khôi phục đánh giá' : 'Ẩn đánh giá vi phạm'} #{moderateTarget.id}
            </h3>
            <div className="space-y-1.5">
              <label htmlFor="mod-reason" className="block text-xs font-semibold text-slate-700">
                Lý do kiểm duyệt (bắt buộc)
              </label>
              <textarea
                id="mod-reason"
                rows={3}
                required
                value={moderateReason}
                onChange={(e) => setModerateReason(e.target.value)}
                placeholder="Ghi rõ lý do ẩn hoặc khôi phục đánh giá..."
                className="w-full px-3 py-2 rounded-2xl border border-sky-200 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModerateTarget(null)}
                className="px-4 py-2 rounded-full border border-sky-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submittingMod}
                className="px-5 py-2 rounded-full bg-[#0878DF] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingMod ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
