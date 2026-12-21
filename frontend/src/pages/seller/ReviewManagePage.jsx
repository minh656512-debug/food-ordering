import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Flag, MessageSquareReply, Search, Star, Trash2 } from 'lucide-react';
import { reviewApi } from '../../api/reviewApi';
import StarRating from '../../components/reviews/StarRating';
import ReportReviewModal from '../../components/reviews/ReportReviewModal';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { resolveAssetUrl } from '../../utils/apiUrl';

export default function SellerReviewManagePage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState('ALL');
  const [rating, setRating] = useState('');
  const [keyword, setKeyword] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [replyDrafts, setReplyDrafts] = useState({});
  const [editingReplyId, setEditingReplyId] = useState(null);
  const [editingContent, setEditingContent] = useState('');
  const [reportTarget, setReportTarget] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await reviewApi.getSellerReviews({
        type,
        rating: rating || undefined,
        keyword: keyword.trim() || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      setData(res.data || null);
    } catch (err) {
      if (!silent) toast.error(err?.message || 'Không tải được đánh giá cửa hàng');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [type, rating, keyword, from, to, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['reviews'], () => load({ silent: true }));

  const handleSendReply = async (review) => {
    const key = `${review.targetType}-${review.id}`;
    const content = (replyDrafts[key] || '').trim();
    if (!content) {
      toast.error('Vui lòng nhập nội dung phản hồi');
      return;
    }
    try {
      await reviewApi.replyToReview(review.id, { targetType: review.targetType, content });
      toast.success('Đã gửi phản hồi');
      setReplyDrafts((prev) => ({ ...prev, [key]: '' }));
      await load();
    } catch (err) {
      toast.error(err?.message || 'Không thể gửi phản hồi');
    }
  };

  const handleSaveReply = async (replyId) => {
    if (!editingContent.trim()) return;
    try {
      await reviewApi.updateReply(replyId, editingContent.trim());
      toast.success('Đã cập nhật phản hồi');
      setEditingReplyId(null);
      setEditingContent('');
      await load();
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật phản hồi');
    }
  };

  const handleDeleteReply = async (replyId) => {
    try {
      await reviewApi.deleteReply(replyId);
      toast.success('Đã xóa phản hồi');
      await load();
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa phản hồi');
    }
  };

  const summary = data?.summary || { averageRating: 0, totalReviews: 0, totalDishReviews: 0, totalStoreReviews: 0 };
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-sky-100 p-6 shadow-[0_8px_24px_rgba(8,120,223,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý đánh giá</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Theo dõi nhận xét và phản hồi khách hàng tại {data?.shop?.name || 'cửa hàng của bạn'}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-[#EAF6FF] px-4 py-2.5 text-center">
            <div className="text-xs text-slate-500">Điểm trung bình</div>
            <div className="text-xl font-extrabold text-[#0878DF] inline-flex items-center gap-1 tabular-nums">
              {Number(summary.averageRating || 0).toFixed(1)}
              <Star className="w-4 h-4 text-[#F59E0B] fill-[#F59E0B]" />
            </div>
          </div>
          <div className="rounded-2xl bg-[#EAF6FF] px-4 py-2.5 text-center">
            <div className="text-xs text-slate-500">Tổng đánh giá</div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums">
              {(summary.totalDishReviews || 0) + (summary.totalStoreReviews || 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="rounded-2xl bg-white border border-sky-100 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select
          aria-label="Loại đánh giá"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="px-3 py-2 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 bg-white"
        >
          <option value="ALL">Tất cả (Món ăn & Cửa hàng)</option>
          <option value="DISH">Đánh giá món ăn</option>
          <option value="STORE">Đánh giá tổng thể cửa hàng</option>
        </select>

        <select
          aria-label="Lọc số sao"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
          className="px-3 py-2 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 bg-white"
        >
          <option value="">Tất cả số sao</option>
          {[5, 4, 3, 2, 1].map((s) => (
            <option key={s} value={s}>{s} sao</option>
          ))}
        </select>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm theo tên món ăn..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-sky-200 text-xs"
          />
        </div>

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
      </div>

      {/* Danh sách đánh giá */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-sky-100 p-10 text-center text-sm text-slate-500">
          Đang tải danh sách đánh giá...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-sky-100 p-10 text-center text-sm text-slate-500">
          Chưa có đánh giá nào khớp điều kiện lọc.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((r) => {
            const key = `${r.targetType}-${r.id}`;
            return (
              <article
                key={key}
                className="bg-white rounded-2xl border border-sky-100 p-5 shadow-[0_8px_24px_rgba(8,120,223,0.05)] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{r.customerName}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EAF6FF] text-[#0878DF] text-[11px] font-semibold">
                        {r.targetType === 'STORE' ? 'Đánh giá cửa hàng' : r.dishName}
                      </span>
                      <StarRating value={r.rating} readonly size="sm" />
                      {r.status === 'HIDDEN' && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
                          Đang ẩn bởi Admin
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      Đơn #{r.orderId} · {new Date(r.createdAt).toLocaleString('vi-VN')}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setReportTarget({ targetType: r.targetType, reviewId: r.id })}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Báo cáo vi phạm</span>
                  </button>
                </div>

                {r.comment && <p className="text-sm text-slate-700">{r.comment}</p>}

                {r.images?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {r.images.map((img) => (
                      <img
                        key={img.id || img.imageUrl}
                        src={resolveAssetUrl(img.imageUrl)}
                        alt="Ảnh khách hàng"
                        className="w-16 h-16 rounded-xl object-cover border border-sky-100"
                      />
                    ))}
                  </div>
                )}

                {r.reply ? (
                  <div className="rounded-2xl bg-[#EAF6FF]/60 border border-sky-100 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0878DF]">
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>Phản hồi của bạn</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReplyId(r.reply.id);
                            setEditingContent(r.reply.content);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0878DF] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReply(r.reply.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>

                    {editingReplyId === r.reply.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveReply(r.reply.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#0878DF] text-white text-xs font-semibold cursor-pointer"
                        >
                          Lưu
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-700">{r.reply.content}</p>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[key] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [key]: e.target.value }))}
                      placeholder="Nhập phản hồi cho khách hàng..."
                      className="flex-1 px-3 py-2 rounded-xl border border-sky-200 text-xs focus:outline-none focus:border-[#0878DF]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendReply(r)}
                      className="px-4 py-2 rounded-xl bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Gửi phản hồi
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ReportReviewModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.targetType}
        reviewId={reportTarget?.reviewId}
      />
    </div>
  );
}
