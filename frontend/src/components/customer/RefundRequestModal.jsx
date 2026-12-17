import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ImagePlus,
  Loader2,
  QrCode,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { refundApi } from '../../api/refundApi';
import { useToast } from '../../hooks/useToast';
import { REFUND_REASON_OPTIONS } from '../../utils/constants';
import { formatMoney } from '../../utils/formatMoney';
import { resolveAssetUrl } from '../../utils/orderMeta';

export default function RefundRequestModal({ open, onClose, orderId, initialOrder, onSubmitted }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loadError, setLoadError] = useState('');

  const [selectedShopId, setSelectedShopId] = useState(null);
  const [refundMode, setRefundMode] = useState('FULL'); // 'FULL' | 'PARTIAL'
  const [selectedDishes, setSelectedDishes] = useState({}); // { dishId: quantity }
  const [requestedAmount, setRequestedAmount] = useState('');
  const [reasonCode, setReasonCode] = useState('QUALITY_ISSUE');
  const [description, setDescription] = useState('');
  const [evidenceImages, setEvidenceImages] = useState([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const [receiveMethod, setReceiveMethod] = useState('BANK_ACCOUNT'); // 'BANK_ACCOUNT' | 'BANK_QR'
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [receiveQrImage, setReceiveQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open || !orderId) return;
    let active = true;
    setLoading(true);
    setLoadError('');
    setFormError('');
    setDescription('');
    setEvidenceImages([]);
    setReceiveMethod('BANK_ACCOUNT');
    setBankName('');
    setBankAccountNumber('');
    setBankAccountHolder('');
    setReceiveQrImage('');
    setReasonCode('QUALITY_ISSUE');

    refundApi
      .getOrderRefundPreview(orderId)
      .then((res) => {
        if (!active) return;
        const data = res?.data || null;
        setPreview(data);
        const firstEligible =
          (data?.stores || []).find((s) => s.remainingPayableAmount > 0 && !s.hasActiveRequest) ||
          data?.stores?.[0] ||
          null;
        if (firstEligible) {
          setSelectedShopId(firstEligible.shopId);
          setRefundMode('FULL');
          setRequestedAmount(String(firstEligible.remainingPayableAmount || 0));
          const map = {};
          (firstEligible.items || []).forEach((it) => {
            map[it.dishId] = it.quantity;
          });
          setSelectedDishes(map);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Không thể tải thông tin hoàn tiền của đơn hàng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, orderId]);

  const activeStore = useMemo(() => {
    const stores = preview?.stores || [];
    return stores.find((s) => Number(s.shopId) === Number(selectedShopId)) || stores[0] || null;
  }, [preview, selectedShopId]);

  useEffect(() => {
    if (!activeStore) return;
    if (refundMode === 'FULL') {
      setRequestedAmount(String(activeStore.remainingPayableAmount || 0));
    }
  }, [activeStore, refundMode]);

  if (!open) return null;

  const handleSelectStore = (shopId) => {
    setSelectedShopId(shopId);
    const st = (preview?.stores || []).find((s) => Number(s.shopId) === Number(shopId));
    if (st) {
      setRefundMode('FULL');
      setRequestedAmount(String(st.remainingPayableAmount || 0));
      const map = {};
      (st.items || []).forEach((it) => {
        map[it.dishId] = it.quantity;
      });
      setSelectedDishes(map);
    }
  };

  const recomputePartialFromItems = (nextMap) => {
    if (!activeStore || activeStore.foodSubtotal <= 0) return;
    let sum = 0;
    (activeStore.items || []).forEach((it) => {
      const qty = Number(nextMap[it.dishId] || 0);
      if (qty > 0) sum += Number(it.price || 0) * qty;
    });
    const ratio = Math.min(1, sum / activeStore.foodSubtotal);
    const est = Math.min(
      activeStore.remainingPayableAmount,
      Math.round((activeStore.customerPayableAmount - activeStore.shippingFee) * ratio)
    );
    if (est > 0) setRequestedAmount(String(est));
  };

  const handleToggleDish = (item) => {
    setSelectedDishes((prev) => {
      const next = { ...prev };
      if (next[item.dishId]) delete next[item.dishId];
      else next[item.dishId] = item.quantity;
      if (refundMode === 'PARTIAL') recomputePartialFromItems(next);
      return next;
    });
  };

  const handleChangeDishQty = (item, qtyVal) => {
    const qty = Math.max(1, Math.min(item.quantity, Number(qtyVal) || 1));
    setSelectedDishes((prev) => {
      const next = { ...prev, [item.dishId]: qty };
      if (refundMode === 'PARTIAL') recomputePartialFromItems(next);
      return next;
    });
  };

  const handleUploadEvidence = async (files) => {
    if (!files || files.length === 0) return;
    setUploadingEvidence(true);
    setFormError('');
    try {
      const res = await refundApi.uploadImages(files);
      const urls = res?.data?.urls || [];
      setEvidenceImages((prev) => [...prev, ...urls].slice(0, 5));
    } catch (err) {
      const msg = err?.message || 'Không thể tải ảnh minh chứng.';
      setFormError(msg);
      toast?.error?.(msg);
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleUploadQr = async (files) => {
    if (!files || files.length === 0) return;
    setUploadingQr(true);
    setFormError('');
    try {
      const res = await refundApi.uploadImages([files[0]]);
      const url = res?.data?.urls?.[0] || '';
      if (url) setReceiveQrImage(url);
    } catch (err) {
      const msg = err?.message || 'Không thể tải ảnh QR ngân hàng.';
      setFormError(msg);
      toast?.error?.(msg);
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!activeStore) {
      setFormError('Không tìm thấy thông tin cửa hàng để hoàn tiền.');
      return;
    }

    const amountNum = Math.round(Number(requestedAmount) || 0);
    if (amountNum <= 0) {
      setFormError('Số tiền yêu cầu hoàn phải lớn hơn 0đ.');
      return;
    }
    if (amountNum > activeStore.remainingPayableAmount) {
      setFormError(
        `Số tiền yêu cầu không được vượt quá ${formatMoney(activeStore.remainingPayableAmount)}.`
      );
      return;
    }
    if (reasonCode === 'OTHER' && description.trim().length < 5) {
      setFormError('Vui lòng nhập mô tả chi tiết (tối thiểu 5 ký tự) khi chọn Lý do khác.');
      return;
    }
    if (receiveMethod === 'BANK_ACCOUNT') {
      if (!bankName.trim()) {
        setFormError('Vui lòng nhập tên ngân hàng nhận tiền.');
        return;
      }
      if (!/^[A-Za-z0-9]{4,34}$/.test(bankAccountNumber.replace(/\s+/g, ''))) {
        setFormError('Số tài khoản ngân hàng không hợp lệ (4–34 ký tự).');
        return;
      }
      if (bankAccountHolder.trim().length < 2) {
        setFormError('Vui lòng nhập tên chủ tài khoản.');
        return;
      }
    } else if (!receiveQrImage) {
      setFormError('Vui lòng tải lên ảnh QR nhận tiền ngân hàng.');
      return;
    }

    const refundItems =
      refundMode === 'PARTIAL'
        ? (activeStore.items || [])
            .filter((it) => Number(selectedDishes[it.dishId] || 0) > 0)
            .map((it) => ({
              dishId: it.dishId,
              shopId: activeStore.shopId,
              quantity: Number(selectedDishes[it.dishId]),
            }))
        : undefined;

    setSubmitting(true);
    try {
      const res = await refundApi.createRefund(orderId, {
        shopId: activeStore.shopId,
        requestedAmount: amountNum,
        refundScope: refundMode,
        ...(refundItems && refundItems.length > 0 ? { refundItems } : {}),
        reasonCode,
        description: description.trim() || undefined,
        evidenceImages,
        receiveMethod,
        ...(receiveMethod === 'BANK_ACCOUNT'
          ? {
              bankName: bankName.trim(),
              bankAccountNumber: bankAccountNumber.replace(/\s+/g, ''),
              bankAccountHolder: bankAccountHolder.trim(),
            }
          : {
              receiveQrImage,
            }),
      });
      toast?.success?.('Đã gửi yêu cầu hoàn tiền thành công tới cửa hàng');
      onSubmitted?.(res?.data);
      onClose?.();
    } catch (err) {
      const msg = err?.message || 'Không thể gửi yêu cầu hoàn tiền.';
      setFormError(msg);
      toast?.error?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const displayOrder = preview || initialOrder;
  const maxRefund = activeStore?.remainingPayableAmount ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Yêu cầu hoàn tiền"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-sky-100 bg-[#F8FBFF] px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Yêu cầu hoàn tiền đơn hàng #{orderId}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Yêu cầu sẽ được gửi đến cửa hàng xem xét và Admin xác minh sau khi chuyển khoản.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại hoàn tiền"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-sky-50 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B74E5]" />
              <span>Đang tải thông tin hoàn tiền...</span>
            </div>
          ) : loadError ? (
            <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          ) : (
            <form id="refund-request-form" onSubmit={handleSubmit} className="space-y-5">
              {preview?.requiresStoreReview && preview?.orderStatus !== 'COMPLETED' && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 leading-relaxed">
                  Đơn hàng đang ở trạng thái <strong>{preview.orderStatus}</strong>. Yêu cầu hoàn tiền sẽ được cửa hàng kiểm tra và xét duyệt, hệ thống không tự động hủy đơn hàng của bạn.
                </div>
              )}

              {/* Chọn cửa hàng nếu đơn nhiều cửa hàng */}
              {(preview?.stores || []).length > 1 && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    Chọn cửa hàng cần hoàn tiền
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {preview.stores.map((st) => {
                      const active = Number(activeStore?.shopId) === Number(st.shopId);
                      return (
                        <button
                          key={st.shopId}
                          type="button"
                          disabled={st.hasActiveRequest || st.remainingPayableAmount <= 0}
                          onClick={() => handleSelectStore(st.shopId)}
                          className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer disabled:opacity-50 ${
                            active
                              ? 'border-[#0B74E5] bg-sky-50'
                              : 'border-sky-100 bg-white hover:border-sky-300'
                          }`}
                        >
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-[#0B74E5]" />
                            <span>{st.shopName}</span>
                          </div>
                          <div className="text-slate-500 mt-1 tabular-nums">
                            Có thể hoàn: <strong>{formatMoney(st.remainingPayableAmount)}</strong>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Thông tin đơn hàng */}
              <div className="rounded-2xl border border-sky-100 bg-[#F8FBFF] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="text-slate-500">
                      Mã đơn hàng: <strong className="text-slate-900">#{orderId}</strong>
                    </div>
                    <div className="text-slate-500 flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>Cửa hàng:</span>
                      <strong className="text-slate-900">
                        {activeStore?.shopName || initialOrder?.shop?.name || 'Cửa hàng'}
                      </strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Tổng tiền đã thanh toán</div>
                    <div className="text-base font-extrabold text-[#0B74E5] tabular-nums">
                      {formatMoney(displayOrder?.totalPaidAmount ?? initialOrder?.totalAmount ?? 0)}
                    </div>
                  </div>
                </div>

                {/* Phạm vi hoàn & danh sách món */}
                <div className="pt-2 border-t border-sky-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">Danh sách món ăn</span>
                    <div className="inline-flex rounded-xl border border-sky-200 bg-white p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setRefundMode('FULL')}
                        className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                          refundMode === 'FULL' ? 'bg-[#0B74E5] text-white' : 'text-slate-600'
                        }`}
                      >
                        Hoàn toàn bộ
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundMode('PARTIAL')}
                        className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                          refundMode === 'PARTIAL' ? 'bg-[#0B74E5] text-white' : 'text-slate-600'
                        }`}
                      >
                        Hoàn một phần
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-sky-100 rounded-xl bg-white border border-sky-100 px-3">
                    {(activeStore?.items || initialOrder?.items || []).map((item) => {
                      const checked = Boolean(selectedDishes[item.dishId]);
                      return (
                        <div key={item.id || item.dishId} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <label className="flex items-center gap-2 cursor-pointer min-w-0">
                            {refundMode === 'PARTIAL' && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleDish(item)}
                                className="accent-[#0B74E5]"
                              />
                            )}
                            <span className="font-medium text-slate-800 truncate">
                              {item.dishName || 'Món ăn'} × {item.quantity}
                            </span>
                          </label>
                          <div className="flex items-center gap-2 shrink-0">
                            {refundMode === 'PARTIAL' && checked && item.quantity > 1 && (
                              <input
                                type="number"
                                min={1}
                                max={item.quantity}
                                value={selectedDishes[item.dishId] || 1}
                                onChange={(e) => handleChangeDishQty(item, e.target.value)}
                                className="w-14 px-2 py-0.5 rounded-lg border border-sky-200 text-center tabular-nums"
                                aria-label={`Số lượng hoàn ${item.dishName}`}
                              />
                            )}
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {formatMoney(item.subtotal ?? item.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Số tiền muốn yêu cầu hoàn */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="refund-requested-amount" className="text-xs font-bold text-slate-800">
                      Số tiền muốn yêu cầu hoàn (VNĐ) *
                    </label>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Tối đa: <strong>{formatMoney(maxRefund)}</strong>
                    </span>
                  </div>
                  <input
                    id="refund-requested-amount"
                    type="number"
                    min={1}
                    max={maxRefund || undefined}
                    readOnly={refundMode === 'FULL'}
                    value={requestedAmount}
                    onChange={(e) => setRequestedAmount(e.target.value)}
                    className={`w-full px-3.5 py-2 rounded-xl border border-sky-200 text-sm font-bold tabular-nums focus:outline-none focus:border-[#0B74E5] ${
                      refundMode === 'FULL' ? 'bg-slate-50 text-slate-700' : 'bg-white text-[#0B74E5]'
                    }`}
                  />
                </div>
              </div>

              {/* Lý do hoàn tiền & minh chứng */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="refund-reason-code" className="block text-xs font-bold text-slate-800 mb-1.5">
                    Lý do hoàn tiền *
                  </label>
                  <select
                    id="refund-reason-code"
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#0B74E5] cursor-pointer"
                  >
                    {REFUND_REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="refund-description" className="block text-xs font-bold text-slate-800 mb-1.5">
                    Mô tả chi tiết {reasonCode === 'OTHER' ? '*' : '(không bắt buộc)'}
                  </label>
                  <textarea
                    id="refund-description"
                    rows={3}
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Mô tả cụ thể vấn đề gặp phải để cửa hàng và Admin xử lý nhanh hơn..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#0B74E5]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Ảnh minh chứng (tối đa 5 ảnh)
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-[#0B74E5] text-xs font-semibold cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{uploadingEvidence ? 'Đang tải...' : 'Tải ảnh minh chứng'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={(e) => handleUploadEvidence(e.target.files)}
                      />
                    </label>
                  </div>
                  {evidenceImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {evidenceImages.map((url, idx) => (
                        <div key={url + idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-sky-200">
                          <img
                            src={resolveAssetUrl(url)}
                            alt={`Minh chứng ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label={`Xóa ảnh minh chứng ${idx + 1}`}
                            onClick={() =>
                              setEvidenceImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Thông tin nhận tiền hoàn */}
              <div className="rounded-2xl border border-sky-100 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Thông tin nhận tiền hoàn *
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Không bao giờ yêu cầu mật khẩu, mã OTP hay mã PIN
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReceiveMethod('BANK_ACCOUNT')}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-colors ${
                      receiveMethod === 'BANK_ACCOUNT'
                        ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                        : 'border-sky-100 bg-white text-slate-700 hover:border-sky-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>Nhập thông tin ngân hàng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiveMethod('BANK_QR')}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-colors ${
                      receiveMethod === 'BANK_QR'
                        ? 'border-[#0B74E5] bg-sky-50 text-[#0B74E5]'
                        : 'border-sky-100 bg-white text-slate-700 hover:border-sky-300'
                    }`}
                  >
                    <QrCode className="w-4 h-4 shrink-0" />
                    <span>Tải ảnh QR ngân hàng</span>
                  </button>
                </div>

                {receiveMethod === 'BANK_ACCOUNT' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="sm:col-span-2">
                      <label htmlFor="refund-bank-name" className="block text-xs font-medium text-slate-700 mb-1">
                        Tên ngân hàng *
                      </label>
                      <input
                        id="refund-bank-name"
                        type="text"
                        placeholder="Ví dụ: Vietcombank, MBBank, Techcombank..."
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 text-sm text-slate-900 focus:outline-none focus:border-[#0B74E5]"
                      />
                    </div>
                    <div>
                      <label htmlFor="refund-bank-acc" className="block text-xs font-medium text-slate-700 mb-1">
                        Số tài khoản *
                      </label>
                      <input
                        id="refund-bank-acc"
                        type="text"
                        placeholder="Nhập số tài khoản nhận tiền"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 text-sm font-mono text-slate-900 focus:outline-none focus:border-[#0B74E5]"
                      />
                    </div>
                    <div>
                      <label htmlFor="refund-bank-holder" className="block text-xs font-medium text-slate-700 mb-1">
                        Tên chủ tài khoản *
                      </label>
                      <input
                        id="refund-bank-holder"
                        type="text"
                        placeholder="NGUYEN VAN AN"
                        value={bankAccountHolder}
                        onChange={(e) => setBankAccountHolder(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-sky-200 text-sm uppercase text-slate-900 focus:outline-none focus:border-[#0B74E5]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    {!receiveQrImage ? (
                      <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-[#F8FBFF] py-6 px-4 text-center cursor-pointer hover:border-[#0B74E5]">
                        <Upload className="w-6 h-6 text-[#0B74E5]" />
                        <span className="text-xs font-semibold text-slate-700">
                          {uploadingQr ? 'Đang tải ảnh QR...' : 'Chọn ảnh mã QR nhận tiền của bạn (JPG, PNG, WEBP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          aria-label="Tải ảnh QR ngân hàng"
                          onChange={(e) => handleUploadQr(e.target.files)}
                        />
                      </label>
                    ) : (
                      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-sky-200 bg-[#F8FBFF] p-3">
                        <img
                          src={resolveAssetUrl(receiveQrImage)}
                          alt="QR nhận tiền hoàn"
                          className="w-28 h-28 rounded-xl object-contain bg-white border border-sky-100 p-1"
                        />
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Đã tải ảnh QR nhận tiền</span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <label className="px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-[#0B74E5] cursor-pointer">
                              Đổi ảnh
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => handleUploadQr(e.target.files)}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => setReceiveQrImage('')}
                              className="px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 cursor-pointer"
                            >
                              Xóa ảnh
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-sky-100 bg-[#F8FBFF] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
          {!loading && !loadError && (
            <button
              type="submit"
              form="refund-request-form"
              disabled={submitting || uploadingEvidence || uploadingQr || !preview?.canRequest}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Đang gửi...' : 'Gửi yêu cầu hoàn tiền'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
