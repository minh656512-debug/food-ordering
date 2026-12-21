import React, { useCallback, useEffect, useState } from 'react';
import { Flag, Image as ImageIcon, MessageSquareReply, Star } from 'lucide-react';
import { reviewApi } from '../../api/reviewApi';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import StarRating from './StarRating';
import ReportReviewModal from './ReportReviewModal';
import { resolveAssetUrl } from '../../utils/apiUrl';

export default function DishReviewsSection({ dishId }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState('');
  const [hasImageOnly, setHasImageOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [reportTarget, setReportTarget] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await reviewApi.getDishReviews(dishId, {
        rating: ratingFilter || undefined,
        hasImage: hasImageOnly ? 'true' : undefined,
        sort,
        page: 1,
        limit: 20,
      });
      setData(res.data || null);
    } catch {
      if (!silent) setData(null);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dishId, ratingFilter, hasImageOnly, sort]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['reviews'], () => load({ silent: true }));

  const summary = data?.summary || {
    averageRating: 0,
    totalReviews: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };
  const items = data?.items || [];

  return (
    <section className="bg-white rounded-3xl border border-sky-100 p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Đánh giá món ăn</h2>
          <p className="text-xs text-slate-500">Tổng hợp nhận xét từ khách hàng đã mua món này</p>
        </div>

        <select
          aria-label="Sắp xếp đánh giá"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#0878DF] cursor-pointer"
        >
          <option value="newest">Mới nhất</option>
          <option value="highest">Điểm cao nhất</option>
          <option value="lowest">Điểm thấp nhất</option>
        </select>
      </div>

      {/* Tổng quan sao & biểu đồ phân bố */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center rounded-2xl bg-[#EAF6FF]/60 border border-sky-100 p-4 sm:p-5">
        <div className="md:col-span-4 text-center md:border-r md:border-sky-200/70 md:pr-4 space-y-1">
          <div className="text-4xl font-extrabold text-[#0878DF] tabular-nums">
            {Number(summary.averageRating || 0).toFixed(1)}
            <span className="text-base font-semibold text-slate-400"> / 5</span>
          </div>
          <StarRating value={summary.averageRating} readonly size="md" />
          <p className="text-xs text-slate-500 tabular-nums">{summary.totalReviews} lượt đánh giá</p>
        </div>

        <div className="md:col-span-8 space-y-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = summary.distribution?.[star] || 0;
            const pct = summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2 text-xs">
                <span className="w-10 inline-flex items-center gap-0.5 font-semibold text-slate-700 tabular-nums">
                  {star} <Star className="w-3 h-3 text-[#F59E0B] fill-[#F59E0B]" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-white border border-sky-100 overflow-hidden">
                  <div className="h-full bg-[#0878DF] rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-8 text-right text-slate-500 tabular-nums">{count}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Thanh lọc sao & hình ảnh */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setRatingFilter('');
            setHasImageOnly(false);
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
            !ratingFilter && !hasImageOnly
              ? 'bg-[#0878DF] border-[#0878DF] text-white'
              : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
          }`}
        >
          Tất cả
        </button>

        {[5, 4, 3, 2, 1].map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => setRatingFilter(String(s))}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
              ratingFilter === String(s)
                ? 'bg-[#0878DF] border-[#0878DF] text-white'
                : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
            }`}
          >
            {s} sao
          </button>
        ))}

        <button
          type="button"
          onClick={() => setHasImageOnly((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
            hasImageOnly
              ? 'bg-[#0878DF] border-[#0878DF] text-white'
              : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Có hình ảnh</span>
        </button>
      </div>

      {/* Danh sách đánh giá */}
      {loading ? (
        <div className="py-6 text-center text-xs text-slate-500">Đang tải đánh giá...</div>
      ) : items.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-sky-200 rounded-2xl">
          Chưa có đánh giá phù hợp cho bộ lọc hiện tại.
        </div>
      ) : (
        <div className="divide-y divide-sky-100">
          {items.map((r) => (
            <article key={r.id} className="py-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{r.customerName}</span>
                    <StarRating value={r.rating} readonly size="sm" />
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : ''}
                  </div>
                </div>

                {user && (user.role === 'CUSTOMER' || user.role === 'SELLER') && (
                  <button
                    type="button"
                    onClick={() => setReportTarget({ targetType: 'DISH', reviewId: r.id })}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Báo cáo</span>
                  </button>
                )}
              </div>

              {r.quickTags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {r.quickTags.map((t) => (
                    <span key={t} className="px-2.5 py-0.5 rounded-full bg-[#EAF6FF] text-[#0878DF] text-[11px] font-semibold">
                      {t}
                    </span>
                  ))}
                </div>
              )}

              {r.comment && <p className="text-sm text-slate-700 leading-relaxed">{r.comment}</p>}

              {r.images?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {r.images.map((img) => (
                    <img
                      key={img.id || img.imageUrl}
                      src={resolveAssetUrl(img.imageUrl)}
                      alt="Ảnh khách hàng đánh giá"
                      className="w-16 h-16 rounded-xl object-cover border border-sky-100"
                    />
                  ))}
                </div>
              )}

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
