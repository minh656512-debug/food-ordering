import React, { useEffect, useState } from 'react';
import { CheckCircle2, ImagePlus, Store, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { QUICK_REVIEW_TAGS, reviewApi } from '../../api/reviewApi';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../utils/formatMoney';
import { resolveAssetUrl } from '../../utils/apiUrl';
import StarRating from './StarRating';

const STORE_CRITERIA = [
  { key: 'foodQualityRating', label: 'Chất lượng món ăn' },
  { key: 'serviceRating', label: 'Thái độ phục vụ' },
  { key: 'preparationTimeRating', label: 'Thời gian chuẩn bị' },
  { key: 'packagingRating', label: 'Đóng gói món ăn' },
  { key: 'descriptionAccuracyRating', label: 'Mức độ đúng với mô tả' },
];

export default function OrderReviewModal({ open, onClose, order, reviewStatus, onCompleted }) {
  const toast = useToast();
  const [dishForms, setDishForms] = useState({});
  const [storeForm, setStoreForm] = useState({
    foodQualityRating: 5,
    serviceRating: 5,
    preparationTimeRating: 5,
    packagingRating: 5,
    descriptionAccuracyRating: 5,
    comment: '',
    includeStoreReview: true,
  });
  const [uploadingDishId, setUploadingDishId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const reviewedDishIds = new Set((reviewStatus?.reviewedDishIds || []).map(Number));
  const hasStoreReview = Boolean(reviewStatus?.hasStoreReview);

  useEffect(() => {
    if (!open || !order) return;
    const initDishes = {};
    (order.items || []).forEach((it) => {
      initDishes[it.dishId] = {
        rating: 5,
        comment: '',
        quickTags: [],
        images: [],
        enabled: !reviewedDishIds.has(Number(it.dishId)),
      };
    });
    setDishForms(initDishes);
    setStoreForm({
      foodQualityRating: 5,
      serviceRating: 5,
      preparationTimeRating: 5,
      packagingRating: 5,
      descriptionAccuracyRating: 5,
      comment: '',
      includeStoreReview: !hasStoreReview,
    });
  }, [open, order]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !order) return null;

  const toggleTag = (dishId, tag) => {
    setDishForms((prev) => {
      const cur = prev[dishId] || { rating: 5, comment: '', quickTags: [], images: [], enabled: true };
      const exists = cur.quickTags.includes(tag);
      return {
        ...prev,
        [dishId]: {
          ...cur,
          quickTags: exists ? cur.quickTags.filter((t) => t !== tag) : [...cur.quickTags, tag],
        },
      };
    });
  };

  const handleUploadFiles = async (dishId, files) => {
    if (!files || files.length === 0) return;
    setUploadingDishId(dishId);
    try {
      const res = await reviewApi.uploadImages(files);
      const urls = res?.data?.urls || [];
      setDishForms((prev) => {
        const cur = prev[dishId];
        return {
          ...prev,
          [dishId]: {
            ...cur,
            images: [...(cur.images || []), ...urls].slice(0, 5),
          },
        };
      });
    } catch (err) {
      toast.error(err?.message || 'Không thể tải ảnh lên');
    } finally {
      setUploadingDishId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const tasks = [];
      for (const item of order.items || []) {
        const form = dishForms[item.dishId];
        if (!reviewedDishIds.has(Number(item.dishId)) && form?.enabled) {
          tasks.push(
            reviewApi.createDishReview({
              orderId: order.id,
              dishId: item.dishId,
              rating: form.rating,
              comment: form.comment?.trim() || undefined,
              quickTags: form.quickTags,
              images: form.images,
            })
          );
        }
      }

      if (!hasStoreReview && storeForm.includeStoreReview && order.shop?.id) {
        tasks.push(
          reviewApi.createStoreReview({
            orderId: order.id,
            shopId: order.shop.id,
            foodQualityRating: storeForm.foodQualityRating,
            serviceRating: storeForm.serviceRating,
            preparationTimeRating: storeForm.preparationTimeRating,
            packagingRating: storeForm.packagingRating,
            descriptionAccuracyRating: storeForm.descriptionAccuracyRating,
            comment: storeForm.comment?.trim() || undefined,
          })
        );
      }

      if (tasks.length === 0) {
        toast.info('Không có mục đánh giá mới nào được chọn');
        return;
      }

      await Promise.all(tasks);
      toast.success('Cảm ơn bạn! Đã gửi đánh giá đơn hàng thành công');
      onCompleted?.();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Gửi đánh giá thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Đánh giá đơn hàng"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-3xl border border-sky-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-sky-100 bg-[#EAF6FF]/70">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Đánh giá đơn hàng #{order.id}</h2>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <Store className="w-3.5 h-3.5 text-[#0878DF]" />
              <span>{order.shop?.name || 'Cửa hàng'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-white border border-sky-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Đánh giá từng món */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900">1. Đánh giá từng món ăn đã mua</h3>
            {(order.items || []).map((item) => {
              const already = reviewedDishIds.has(Number(item.dishId));
              const form = dishForms[item.dishId] || { rating: 5, comment: '', quickTags: [], images: [], enabled: true };

              return (
                <div
                  key={item.id || item.dishId}
                  className="rounded-2xl border border-sky-100 bg-[#F9FCFF] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 overflow-hidden flex items-center justify-center shrink-0">
                        {item.image ? (
                          <img src={resolveAssetUrl(item.image)} alt={item.dishName} className="w-full h-full object-cover" />
                        ) : (
                          <UtensilsCrossed className="w-5 h-5 text-[#0878DF]" />
                        )}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">{item.dishName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          SL: {item.quantity} · Giá lúc đặt: {formatMoney(item.price)}
                        </div>
                      </div>
                    </div>

                    {already ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Đã đánh giá
                      </span>
                    ) : (
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0878DF] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.enabled}
                          onChange={(e) =>
                            setDishForms((prev) => ({
                              ...prev,
                              [item.dishId]: { ...curOrDefault(prev[item.dishId]), enabled: e.target.checked },
                            }))
                          }
                          className="accent-[#0878DF]"
                        />
                        <span>Đánh giá món này</span>
                      </label>
                    )}
                  </div>

                  {!already && form.enabled && (
                    <div className="space-y-3 pt-2 border-t border-sky-100">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs font-semibold text-slate-700">Mức độ hài lòng:</span>
                        <StarRating
                          value={form.rating}
                          onChange={(val) =>
                            setDishForms((prev) => ({
                              ...prev,
                              [item.dishId]: { ...prev[item.dishId], rating: val },
                            }))
                          }
                          size="lg"
                          label={`Đánh giá sao cho ${item.dishName}`}
                        />
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_REVIEW_TAGS.map((tag) => {
                          const active = form.quickTags.includes(tag);
                          return (
                            <button
                              type="button"
                              key={tag}
                              onClick={() => toggleTag(item.dishId, tag)}
                              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0878DF] border-[#0878DF] text-white'
                                  : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>

                      <textarea
                        rows={2}
                        maxLength={1000}
                        placeholder="Chia sẻ cảm nhận chi tiết về hương vị, khẩu phần..."
                        value={form.comment}
                        onChange={(e) =>
                          setDishForms((prev) => ({
                            ...prev,
                            [item.dishId]: { ...prev[item.dishId], comment: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs text-slate-800 focus:outline-none focus:border-[#0878DF]"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-[#0878DF] text-xs font-semibold cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>{uploadingDishId === item.dishId ? 'Đang tải ảnh...' : 'Thêm ảnh thực tế'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            multiple
                            className="hidden"
                            onChange={(e) => handleUploadFiles(item.dishId, e.target.files)}
                          />
                        </label>
                        {(form.images || []).map((url, idx) => (
                          <div key={url + idx} className="relative w-12 h-12 rounded-xl overflow-hidden border border-sky-200">
                            <img src={resolveAssetUrl(url)} alt="Ảnh đánh giá" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              aria-label="Xóa ảnh"
                              onClick={() =>
                                setDishForms((prev) => ({
                                  ...prev,
                                  [item.dishId]: {
                                    ...prev[item.dishId],
                                    images: prev[item.dishId].images.filter((_, i) => i !== idx),
                                  },
                                }))
                              }
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/70 text-white flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Đánh giá cửa hàng */}
          <div className="space-y-3 pt-4 border-t border-sky-100">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">2. Đánh giá cửa hàng</h3>
              {hasStoreReview ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã đánh giá cửa hàng
                </span>
              ) : (
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0878DF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={storeForm.includeStoreReview}
                    onChange={(e) => setStoreForm((p) => ({ ...p, includeStoreReview: e.target.checked }))}
                    className="accent-[#0878DF]"
                  />
                  <span>Gửi đánh giá cửa hàng</span>
                </label>
              )}
            </div>

            {!hasStoreReview && storeForm.includeStoreReview && (
              <div className="rounded-2xl border border-sky-100 bg-[#F9FCFF] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STORE_CRITERIA.map((c) => (
                    <div key={c.key} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 font-medium">{c.label}</span>
                      <StarRating
                        value={storeForm[c.key] || 0}
                        onChange={(val) => setStoreForm((p) => ({ ...p, [c.key]: val }))}
                        size="sm"
                        label={c.label}
                      />
                    </div>
                  ))}
                </div>

                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Nhận xét tổng quan về cửa hàng..."
                  value={storeForm.comment}
                  onChange={(e) => setStoreForm((p) => ({ ...p, comment: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs text-slate-800 focus:outline-none focus:border-[#0878DF]"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-sky-200 text-xs font-semibold text-slate-600 hover:bg-sky-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-full bg-[#0878DF] hover:bg-[#0668C2] text-white text-xs font-semibold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function curOrDefault(cur) {
  return cur || { rating: 5, comment: '', quickTags: [], images: [], enabled: true };
}
