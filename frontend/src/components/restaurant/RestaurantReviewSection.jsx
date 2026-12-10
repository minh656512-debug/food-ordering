import React, { useEffect, useState } from 'react';
import { Loader2, MessageSquare, Send, ShieldCheck, Star } from 'lucide-react';
import { getDishImageFallback } from '../../api/menuApi';

const getInitials = (name) => {
  const words = String(name || 'KH').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[words.length - 2][0] + words[words.length - 1][0]).toUpperCase();
  return String(name || 'KH').slice(0, 2).toUpperCase();
};

export default function RestaurantReviewSection({
  reviewsData,
  loading = false,
  user,
  onSubmitReview,
}) {
  const summary = reviewsData?.summary || {
    averageRating: 0,
    totalReviews: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };
  const items = reviewsData?.items || [];
  const eligibility = reviewsData?.eligibility || { canReview: false, eligibleItems: [] };

  const [selectedKey, setSelectedKey] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (eligibility.eligibleItems.length > 0) {
      const first = eligibility.eligibleItems[0];
      setSelectedKey(`${first.orderId}:${first.dishId}`);
    } else {
      setSelectedKey('');
    }
  }, [eligibility.eligibleItems]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedKey || submitting) return;
    const [orderIdStr, dishIdStr] = selectedKey.split(':');
    setSubmitting(true);
    try {
      await onSubmitReview?.({
        orderId: Number(orderIdStr),
        dishId: Number(dishIdStr),
        rating,
        comment: comment.trim(),
      });
      setComment('');
      setRating(5);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="restaurant-reviews"
      className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-5 sm:p-7 space-y-6 scroll-mt-24"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Đánh giá từ khách hàng</h2>
            <p className="text-xs text-slate-500">
              Chỉ hiển thị đánh giá từ các đơn hàng đã hoàn tất tại nhà hàng
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-400">Đang tải đánh giá...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Cột trái: Điểm trung bình & Phân bố sao */}
          <div className="lg:col-span-4 rounded-2xl bg-[#F8FBFF] border border-sky-100 p-5 space-y-4">
            <div className="text-center space-y-1.5">
              <div className="text-4xl font-extrabold text-slate-900 tabular-nums">
                {summary.totalReviews > 0 ? summary.averageRating : '0.0'}
              </div>
              <div className="flex items-center justify-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(summary.averageRating)
                        ? 'text-[#F97316] fill-[#F97316]'
                        : 'text-slate-200 fill-slate-200'
                    }`}
                  />
                ))}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {summary.totalReviews} lượt đánh giá
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-sky-100">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution?.[star] || 0;
                const pct =
                  summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-7 text-slate-600 font-medium tabular-nums flex items-center gap-0.5">
                      {star}
                      <Star className="w-3 h-3 text-[#F97316] fill-[#F97316]" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-sky-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F97316]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-slate-500 tabular-nums">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cột phải: Form đánh giá (nếu đủ điều kiện) + danh sách bình luận */}
          <div className="lg:col-span-8 space-y-5">
            {eligibility.canReview && eligibility.eligibleItems.length > 0 ? (
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#0284C7]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Gửi đánh giá cho món ăn bạn đã mua</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Chọn món từ đơn đã hoàn tất
                    </label>
                    <select
                      value={selectedKey}
                      onChange={(e) => setSelectedKey(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-medium text-slate-800 outline-none focus:border-[#0B74E5]"
                    >
                      {eligibility.eligibleItems.map((it) => (
                        <option
                          key={`${it.orderId}:${it.dishId}`}
                          value={`${it.orderId}:${it.dishId}`}
                        >
                          {it.dishName} (Đơn #{it.orderId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số sao đánh giá
                    </label>
                    <div className="flex items-center gap-1.5 py-1.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setRating(s)}
                          aria-label={`${s} sao`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`w-6 h-6 transition-colors ${
                              s <= rating
                                ? 'text-[#F97316] fill-[#F97316]'
                                : 'text-slate-300 hover:text-[#FB923C]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Chia sẻ cảm nhận của bạn về hương vị, phần ăn và tốc độ giao hàng..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-[#0B74E5]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Gửi đánh giá</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-2xl border border-sky-100 bg-[#F8FBFF] px-4 py-3 text-xs text-slate-500">
                {user?.role === 'CUSTOMER'
                  ? 'Chỉ khách hàng có đơn hàng đã hoàn tất (chưa đánh giá) tại nhà hàng này mới có thể gửi đánh giá.'
                  : 'Đăng nhập bằng tài khoản khách hàng đã hoàn thành đơn tại quán để gửi đánh giá.'}
              </div>
            )}

            {items.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400 border border-dashed border-sky-100 rounded-2xl">
                Chưa có đánh giá nào cho nhà hàng này.
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((rv) => {
                  const dishImg = rv.dish ? getDishImageFallback(rv.dish.id, rv.dish.image) : null;
                  return (
                    <article
                      key={rv.id}
                      className="rounded-2xl border border-sky-100 bg-white p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-full bg-sky-50 border border-sky-100 text-[#0B74E5] text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(rv.customer?.fullName)}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {rv.customer?.fullName || 'Khách hàng'}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= rv.rating
                                      ? 'text-[#F97316] fill-[#F97316]'
                                      : 'text-slate-200 fill-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        <span className="text-xs text-slate-400 tabular-nums">
                          {rv.createdAt
                            ? new Date(rv.createdAt).toLocaleDateString('vi-VN')
                            : ''}
                        </span>
                      </div>

                      {rv.comment && (
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                          {rv.comment}
                        </p>
                      )}

                      {rv.dish && (
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#F4F8FC] border border-sky-100 text-xs text-slate-600">
                          {dishImg && (
                            <img
                              src={dishImg}
                              alt={rv.dish.name}
                              className="w-5 h-5 rounded-md object-cover"
                            />
                          )}
                          <span className="font-medium text-slate-700">{rv.dish.name}</span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
