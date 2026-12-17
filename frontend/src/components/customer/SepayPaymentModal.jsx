import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  X,
} from 'lucide-react';
import { orderApi } from '../../api/orderApi';
import { formatMoney } from '../../utils/formatMoney';
import { DEFAULT_QR_TIMEOUT_SECONDS, formatCountdown } from '../../utils/paymentHelper';

export default function SepayPaymentModal({
  payment,
  onClose,
  onPaid,
  onExpired,
  onViewOrder,
  timeoutSeconds = DEFAULT_QR_TIMEOUT_SECONDS,
  closeButtonLabel = 'Đóng và xem chi tiết đơn hàng',
  successButtonLabel = 'Xem chi tiết đơn hàng',
  autoAdvanceMessage = 'Tự động chuyển tiếp đến trang đơn hàng sau 2 giây...',
}) {
  const durationSec = Math.max(1, Math.floor(Number(timeoutSeconds) || DEFAULT_QR_TIMEOUT_SECONDS));

  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [copied, setCopied] = useState('');
  const [checkingNow, setCheckingNow] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(durationSec);

  const pollTimerRef = useRef(null);
  const countdownTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);
  const deadlineRef = useRef(null);
  const isCheckingRef = useRef(false);
  const paidHandledRef = useRef(false);
  const expiredHandledRef = useRef(false);
  const isMountedRef = useRef(true);
  const onPaidRef = useRef(onPaid);
  const onExpiredRef = useRef(onExpired);
  const onViewOrderRef = useRef(onViewOrder);

  onPaidRef.current = onPaid;
  onExpiredRef.current = onExpired;
  onViewOrderRef.current = onViewOrder;

  const clearTimers = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const handleCopy = (text, field) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopied(field);
      setTimeout(() => {
        if (isMountedRef.current) setCopied('');
      }, 2000);
    } catch {
      // Ignore clipboard errors in restricted environments
    }
  };

  const handleExpired = useCallback(
    (orderId, paymentId) => {
      if (expiredHandledRef.current || paidHandledRef.current || !isMountedRef.current) return;
      expiredHandledRef.current = true;
      clearTimers();
      onExpiredRef.current?.({ orderId, paymentId });
    },
    [clearTimers]
  );

  const handlePaidSuccess = useCallback(
    (orderId, paymentId) => {
      if (paidHandledRef.current || expiredHandledRef.current || !isMountedRef.current) return;
      paidHandledRef.current = true;
      clearTimers();
      setPaymentSuccess(true);
      setScanMessage('');
      window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: 0, pulse: false } }));
      onPaidRef.current?.({ orderId, paymentId });

      redirectTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          onViewOrderRef.current?.();
        }
      }, 2000);
    },
    [clearTimers]
  );

  const checkPaymentStatus = useCallback(
    async ({ manual = false } = {}) => {
      if (
        !payment?.orderId ||
        paidHandledRef.current ||
        expiredHandledRef.current ||
        isCheckingRef.current
      ) {
        return;
      }
      isCheckingRef.current = true;
      if (manual && isMountedRef.current) {
        setCheckingNow(true);
      }

      try {
        const res = await orderApi.getOrderDetail(payment.orderId);
        if (!isMountedRef.current || paidHandledRef.current || expiredHandledRef.current) return;
        const orderData = res?.data;
        const orderPaid =
          orderData?.paymentStatus === 'PAID' ||
          orderData?.payment?.status === 'PAID';

        if (orderPaid) {
          handlePaidSuccess(payment.orderId, payment.paymentId);
          return;
        }

        if (payment.paymentId) {
          const payRes = await orderApi.getPaymentStatus(payment.paymentId);
          if (!isMountedRef.current || paidHandledRef.current || expiredHandledRef.current) return;
          if (payRes?.data?.status === 'PAID') {
            handlePaidSuccess(payment.orderId, payment.paymentId);
            return;
          }
        }

        if (isMountedRef.current) {
          setScanMessage('');
        }
      } catch (err) {
        if (isMountedRef.current && !paidHandledRef.current && !expiredHandledRef.current) {
          setScanMessage(err?.message || 'Mất kết nối kiểm tra thanh toán, đang thử lại...');
        }
      } finally {
        isCheckingRef.current = false;
        if (manual && isMountedRef.current) {
          setCheckingNow(false);
        }
      }
    },
    [payment?.orderId, payment?.paymentId, handlePaidSuccess]
  );

  useEffect(() => {
    clearTimers();
    expiredHandledRef.current = false;
    paidHandledRef.current = false;
    isCheckingRef.current = false;
    setPaymentSuccess(false);
    setScanMessage('');
    setCopied('');
    setCheckingNow(false);
    setSecondsLeft(durationSec);

    if (!payment?.orderId) return undefined;

    deadlineRef.current = Date.now() + durationSec * 1000;

    pollTimerRef.current = setInterval(() => {
      checkPaymentStatus({ manual: false });
    }, 3000);

    countdownTimerRef.current = setInterval(() => {
      if (!isMountedRef.current || paidHandledRef.current || expiredHandledRef.current) return;
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        handleExpired(payment.orderId, payment.paymentId);
      }
    }, 1000);

    return () => {
      clearTimers();
    };
  }, [
    payment?.orderId,
    payment?.paymentId,
    payment?.sessionKey,
    durationSec,
    clearTimers,
    checkPaymentStatus,
    handleExpired,
  ]);

  const handleClose = useCallback(() => {
    clearTimers();
    onClose?.();
  }, [clearTimers, onClose]);

  const handleSuccessAction = useCallback(() => {
    clearTimers();
    onViewOrderRef.current?.();
  }, [clearTimers]);

  useEffect(() => {
    if (!payment) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (paymentSuccess) {
          handleSuccessAction();
        } else {
          handleClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [payment, paymentSuccess, handleClose, handleSuccessAction]);

  if (!payment) return null;

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / durationSec) * 100));
  const isUrgent = secondsLeft <= 60;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sepay-payment-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl max-w-md w-full border border-sky-100 shadow-2xl overflow-hidden max-h-[95vh] flex flex-col text-slate-900">
        {paymentSuccess ? (
          <div className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-semibold text-emerald-700">Đã thanh toán thành công</div>
              <h2 id="sepay-payment-modal-title" className="text-xl font-bold text-slate-900">
                Xác nhận nhận tiền thành công
              </h2>
              <p className="text-xs text-slate-500">
                Hệ thống đã tự động ghi nhận chuyển khoản cho đơn hàng <strong>#{payment.orderId}</strong>.
              </p>
            </div>

            <div className="bg-[#F4F8FC] rounded-2xl p-4 text-xs space-y-2.5 border border-sky-100 text-left">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Mã đơn hàng</span>
                <span className="font-mono font-semibold text-slate-900">#{payment.orderId}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Người thụ hưởng</span>
                <span className="font-semibold text-slate-900">{payment.accountName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Số tiền thanh toán</span>
                <span className="font-bold text-emerald-600 tabular-nums">
                  {formatMoney(payment.totalAmount)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Trạng thái</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Đã thanh toán (PAID)
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-400">{autoAdvanceMessage}</p>

            <button
              type="button"
              onClick={handleSuccessAction}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0B74E5] hover:bg-[#0284C7] rounded-full transition-colors cursor-pointer"
            >
              {successButtonLabel}
            </button>
          </div>
        ) : (
          <>
            <div className="p-4 sm:p-5 border-b border-sky-100 flex items-center justify-between">
              <div>
                <h3 id="sepay-payment-modal-title" className="text-sm font-bold text-slate-900">
                  Quét mã VietQR để thanh toán
                </h3>
                <p className="text-xs text-slate-500">Đơn hàng #{payment.orderId}</p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Đóng cửa sổ"
                className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-sky-50 flex items-center justify-center transition-colors cursor-pointer"
                title="Đóng cửa sổ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
              <div
                className={`rounded-2xl border px-3.5 py-2.5 space-y-2 transition-colors ${
                  isUrgent
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-sky-50/80 border-sky-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Clock className={`w-3.5 h-3.5 ${isUrgent ? 'text-rose-600' : 'text-[#0B74E5]'}`} />
                    <span>Mã QR hết hạn sau</span>
                  </span>
                  <span
                    data-testid="qr-countdown"
                    className={`font-mono font-bold text-sm tabular-nums ${
                      isUrgent ? 'text-rose-600' : 'text-[#0B74E5]'
                    }`}
                  >
                    {formatCountdown(secondsLeft)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      isUrgent ? 'bg-rose-500' : 'bg-[#0B74E5]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="bg-[#F4F8FC] rounded-2xl border border-sky-100 p-3 flex flex-col items-center justify-center">
                <div className="w-48 sm:w-52 bg-white rounded-xl p-2.5 border border-sky-100 shadow-xs">
                  <img
                    src={payment.qrUrl}
                    alt={`Mã VietQR đơn hàng DH${payment.orderId}`}
                    className="w-full h-auto object-contain block"
                  />
                </div>
                <p className="text-xs text-slate-500 text-center mt-2.5">
                  Quét bằng ứng dụng ngân hàng bất kỳ hoặc MoMo
                </p>
              </div>

              <div className="bg-[#F8FBFF] rounded-2xl border border-sky-100 divide-y divide-sky-100 text-xs">
                <div className="p-3 flex justify-between items-center">
                  <span className="text-slate-500">Số tiền</span>
                  <span className="font-bold text-[#0B74E5] text-sm tabular-nums">
                    {formatMoney(payment.totalAmount)}
                  </span>
                </div>

                <div className="p-3 flex justify-between items-center">
                  <span className="text-slate-500">Nội dung chuyển</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 bg-white border border-sky-100 px-2 py-0.5 rounded">
                      {payment.transferContent}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(payment.transferContent, 'content')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B74E5] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {copied === 'content' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copied === 'content' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>

                <div className="p-3 flex justify-between items-center">
                  <span className="text-slate-500">Ngân hàng</span>
                  <span className="font-semibold text-slate-900">{payment.bankDisplayName}</span>
                </div>

                <div className="p-3 flex justify-between items-center">
                  <span className="text-slate-500">Số tài khoản</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {payment.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(payment.accountNumber, 'acc')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {copied === 'acc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copied === 'acc' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>

                <div className="p-3 flex justify-between items-center">
                  <span className="text-slate-500">Chủ tài khoản</span>
                  <span className="font-semibold text-slate-900">{payment.accountName}</span>
                </div>
              </div>

              {scanMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{scanMessage}</span>
                </div>
              )}

              <div className="p-3 bg-sky-50/70 rounded-xl border border-sky-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span>Tự động xác nhận khi nhận được chuyển khoản</span>
                </div>
                <button
                  type="button"
                  onClick={() => checkPaymentStatus({ manual: true })}
                  disabled={checkingNow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-[11px] font-semibold text-[#0B74E5] transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${checkingNow ? 'animate-spin' : ''}`} />
                  <span>{checkingNow ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-t border-sky-100 bg-[#F8FBFF]">
              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 hover:text-[#0B74E5] bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors cursor-pointer text-center"
              >
                {closeButtonLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
