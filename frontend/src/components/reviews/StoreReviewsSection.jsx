import React, { useCallback, useEffect, useState } from 'react';
import { Flag, MessageSquareReply, Star } from 'lucide-react';
import { reviewApi } from '../../api/reviewApi';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import StarRating from './StarRating';
import ReportReviewModal from './ReportReviewModal';

export default function StoreReviewsSection({ shopId }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reportTarget, setReportTarget] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await reviewApi.getShopReviews(shopId, { page: 1, limit: 15 });
      setData(res.data || null);
    } catch {
      if (!silent) setData(null);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['reviews'], () => load({ silent: true }));

  const summary = data?.summary || {
    averageRating: 0,
    totalReviews: 0,
    foodQualityAvg: 0,
    serviceAvg: 0,
    preparationTimeAvg: 0,
    packagingAvg: 0,
  };
  const storeReviews = data?.storeReviews || [];
  const dishReviews = data?.dishReviews || [];

  const subMetrics = [
    { label: 'Chất lượng món ăn', val: summary.foodQualityAvg },
    { label: 'Thái độ phục vụ', val: summary.serviceAvg },
    { label: 'Thời gian chuẩn bị', val: summary.preparationTimeAvg },
    { label: 'Đóng gói món ăn', val: summary.packagingAvg },
  ];

  return (
    <section className="bg-white rounded-3xl border border-sky-100 p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Đánh giá cửa hàng</h2>
        <p className="text-xs text-slate-500">Tổng hợp điểm chất lượng và phản hồi từ khách hàng</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center rounded-2xl bg-[#EAF6FF]/60 border border-sky-100 p-4 sm:p-5">
        <div className="md:col-span-4 text-center md:border-r md:border-sky-200/70 md:pr-4 space-y-1">
          <div className="text-4xl font-extrabold text-[#0878DF] tabular-nums">
            {Number(summary.averageRating || 0).toFixed(1)}
            <span className="text-base font-semibold text-slate-400"> / 5</span>
          </div>
          <StarRating value={summary.averageRating} readonly size="md" />
          <p className="text-xs text-slate-500 tabular-nums">{summary.totalReviews} lượt đánh giá</p>
        </div>

        <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {subMetrics.map((m) => (
            <div key={m.label} className="rounded-xl bg-white border border-sky-100 p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">{m.label}</span>
              <span className="inline-flex items-center gap-1 font-bold text-sm text-[#0878DF] tabular-nums">
                {Number(m.val || 0).toFixed(1)}
                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
              </span>
            </div>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-500">Đang tải đánh giá cửa hàng...</div>
      ) : storeReviews.length === 0 && dishReviews.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-sky-200 rounded-2xl">
          Cửa hàng chưa có đánh giá nào.
        </div>
      ) : (
        <div className="space-y-4">
          {storeReviews.map((r) => (
            <article key={`sr-${r.id}`} className="rounded-2xl border border-sky-100 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-900">{r.customerName}</span>
                  <StarRating value={r.overallRating} readonly size="sm" />
                  <span className="text-xs font-bold text-[#0878DF] tabular-nums">
                    {Number(r.overallRating).toFixed(1)}
                  </span>
                </div>
                {user && (user.role === 'CUSTOMER' || user.role === 'SELLER') && (
                  <button
                    type="button"
                    onClick={() => setReportTarget({ targetType: 'STORE', reviewId: r.id })}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Báo cáo</span>
                  </button>
                )}
              </div>
              {r.comment && <p className="text-sm text-slate-700">{r.comment}</p>}
              {r.reply && (
                <div className="ml-4 rounded-2xl bg-[#F4F8FC] border border-sky-100 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0878DF]">
                    <MessageSquareReply className="w-3.5 h-3.5" />
                    <span>Phản hồi từ cửa hàng</span>
                  </div>
                  <p className="text-xs text-slate-700">{r.reply.content}</p>
                </div>
              )}
            </article>
          ))}

          {dishReviews.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Đánh giá món ăn tại quán
              </h3>
              <div className="divide-y divide-sky-100 border border-sky-100 rounded-2xl px-4">
                {dishReviews.map((dr) => (
                  <article key={`dr-${dr.id}`} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-xs text-slate-900">{dr.customerName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0878DF] text-[11px] font-semibold">
                          {dr.dishName}
                        </span>
                        <StarRating value={dr.rating} readonly size="sm" />
                      </div>
                      {user && (user.role === 'CUSTOMER' || user.role === 'SELLER') && (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ targetType: 'DISH', reviewId: dr.id })}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                          <span>Báo cáo</span>
                        </button>
                      )}
                    </div>
                    {dr.comment && <p className="text-xs text-slate-700">{dr.comment}</p>}
                    {dr.reply && (
                      <div className="ml-3 rounded-xl bg-[#F4F8FC] p-2.5 text-xs text-slate-700">
                        <span className="font-semibold text-[#0878DF]">Phản hồi từ cửa hàng: </span>
                        {dr.reply.content}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ReportReviewModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType}
        reviewId={reportTarget?.reviewId}
      />
    </section>
  );
}
