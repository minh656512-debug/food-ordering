import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Edit3,
  MessageSquareReply,
  Store,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { QUICK_REVIEW_TAGS, reviewApi } from '../../api/reviewApi';
import StarRating from '../../components/reviews/StarRating';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';
import { useToast } from '../../hooks/useToast';
import { resolveAssetUrl } from '../../utils/apiUrl';

const STATUS_BADGE = {
  VISIBLE: { text: 'Đang hiển thị', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  HIDDEN: { text: 'Đã ẩn kiểm duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  DELETED: { text: 'Đã xóa', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export default function MyReviewsPage() {
  const toast = useToast();
  const [data, setData] = useState({ dishReviews: [], storeReviews: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('DISH');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await reviewApi.getMyReviews();
      setData(res.data || { dishReviews: [], storeReviews: [] });
    } catch (err) {
      if (!silent) toast.error(err?.message || 'Không tải được danh sách đánh giá của bạn');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeRefresh(['reviews'], () => load({ silent: true }));

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.targetType === 'DISH') {
        await reviewApi.updateDishReview(editing.id, {
          rating: editing.rating,
          comment: editing.comment,
          quickTags: editing.quickTags || [],
        });
      } else {
        await reviewApi.updateStoreReview(editing.id, {
          foodQualityRating: editing.foodQualityRating,
          serviceRating: editing.serviceRating,
          preparationTimeRating: editing.preparationTimeRating,
          packagingRating: editing.packagingRating,
          descriptionAccuracyRating: editing.descriptionAccuracyRating,
          comment: editing.comment,
        });
      }
      toast.success('Đã cập nhật đánh giá');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật đánh giá');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (review) => {
    try {
      if (review.targetType === 'STORE') {
        await reviewApi.deleteStoreReview(review.id);
      } else {
        await reviewApi.deleteDishReview(review.id);
      }
      toast.success('Đã xóa đánh giá');
      await load();
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa đánh giá');
    }
  };

  const activeList = tab === 'STORE' ? data.storeReviews || [] : data.dishReviews || [];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Đánh giá của tôi
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Xem, chỉnh sửa (trong vòng 7 ngày) hoặc xóa các đánh giá bạn đã gửi
          </p>
        </div>

        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-[#0878DF] text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Về lịch sử đơn hàng</span>
        </Link>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('DISH')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
            tab === 'DISH'
              ? 'bg-[#0878DF] border-[#0878DF] text-white'
              : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
          }`}
        >
          <UtensilsCrossed className="w-3.5 h-3.5" />
          <span>Đánh giá món ăn ({data.dishReviews?.length || 0})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('STORE')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
            tab === 'STORE'
              ? 'bg-[#0878DF] border-[#0878DF] text-white'
              : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
          }`}
        >
          <Store className="w-3.5 h-3.5" />
          <span>Đánh giá cửa hàng ({data.storeReviews?.length || 0})</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-sky-100 p-10 text-center text-sm text-slate-500">
          Đang tải đánh giá của bạn...
        </div>
      ) : activeList.length === 0 ? (
        <div className="bg-white rounded-3xl border border-sky-100 p-10 text-center space-y-2">
          <p className="font-semibold text-slate-800">Bạn chưa gửi đánh giá nào ở mục này</p>
          <p className="text-xs text-slate-500">
            Hãy đặt món và hoàn tất đơn hàng để chia sẻ cảm nhận của bạn.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((r) => {
            const st = STATUS_BADGE[r.status] || STATUS_BADGE.VISIBLE;
            const isEditing = editing && editing.id === r.id && editing.targetType === r.targetType;

            return (
              <article
                key={`${r.targetType}-${r.id}`}
                className="bg-white rounded-2xl border border-sky-100 p-5 shadow-[0_8px_24px_rgba(8,120,223,0.06)] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {r.targetType === 'DISH' ? r.dishName : r.shopName}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${st.cls}`}>
                        {st.text}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3 mt-1">
                      <span>Đơn #{r.orderId}</span>
                      {r.shopName && r.targetType === 'DISH' && <span>{r.shopName}</span>}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3" />
                        {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {r.canEdit && !isEditing && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...r })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-sky-200 text-xs font-semibold text-[#0878DF] hover:bg-sky-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa</span>
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3 rounded-2xl bg-[#EAF6FF]/60 p-4 border border-sky-100">
                    {editing.targetType === 'DISH' ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700">Số sao:</span>
                          <StarRating
                            value={editing.rating}
                            onChange={(val) => setEditing((p) => ({ ...p, rating: val }))}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_REVIEW_TAGS.map((tag) => {
                            const active = (editing.quickTags || []).includes(tag);
                            return (
                              <button
                                type="button"
                                key={tag}
                                onClick={() =>
                                  setEditing((p) => ({
                                    ...p,
                                    quickTags: active
                                      ? p.quickTags.filter((x) => x !== tag)
                                      : [...(p.quickTags || []), tag],
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-full text-xs border cursor-pointer ${
                                  active
                                    ? 'bg-[#0878DF] border-[#0878DF] text-white'
                                    : 'bg-white border-sky-200 text-slate-600'
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {[
                          ['foodQualityRating', 'Chất lượng món ăn'],
                          ['serviceRating', 'Thái độ phục vụ'],
                          ['preparationTimeRating', 'Thời gian chuẩn bị'],
                          ['packagingRating', 'Đóng gói món ăn'],
                        ].map(([k, lbl]) => (
                          <div key={k} className="flex items-center justify-between gap-2">
                            <span>{lbl}</span>
                            <StarRating
                              size="sm"
                              value={editing[k] || 5}
                              onChange={(val) => setEditing((p) => ({ ...p, [k]: val }))}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={editing.comment || ''}
                      onChange={(e) => setEditing((p) => ({ ...p, comment: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs text-slate-800"
                    />

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="px-3.5 py-1.5 rounded-full border border-sky-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-1.5 rounded-full bg-[#0878DF] text-white text-xs font-semibold cursor-pointer"
                      >
                        {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <StarRating value={r.rating} readonly size="sm" />
                      <span className="text-xs font-bold text-[#0878DF] tabular-nums">{Number(r.rating).toFixed(1)}</span>
                      {!r.canEdit && (
                        <span className="text-[11px] text-slate-400">(Đã quá hạn 7 ngày chỉnh sửa)</span>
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
                    {r.comment && <p className="text-sm text-slate-700">{r.comment}</p>}
                    {r.images?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {r.images.map((img) => (
                          <img
                            key={img.id || img.imageUrl}
                            src={resolveAssetUrl(img.imageUrl)}
                            alt="Ảnh đánh giá"
                            className="w-16 h-16 rounded-xl object-cover border border-sky-100"
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}

                {r.hideReason && r.status === 'HIDDEN' && (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2 border border-amber-200">
                    Lý do ẩn từ Admin: {r.hideReason}
                  </p>
                )}

                {r.reply && (
                  <div className="rounded-2xl bg-[#F4F8FC] border border-sky-100 p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0878DF]">
                      <MessageSquareReply className="w-3.5 h-3.5" />
                      <span>Phản hồi từ cửa hàng</span>
                    </div>
                    <p className="text-xs text-slate-700">{r.reply.content}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
