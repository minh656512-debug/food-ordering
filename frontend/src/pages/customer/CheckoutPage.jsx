import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  Loader2,
  MapPin,
  QrCode,
  ShoppingBag,
  Ticket,
  X,
} from 'lucide-react';
import { menuApi } from '../../api/menuApi';
import { orderApi } from '../../api/orderApi';
import {
  clearSelectedVoucherCode,
  getSelectedVouchers,
  promotionApi,
  setSelectedVouchers,
} from '../../api/promotionApi';
import { formatMoney } from '../../utils/formatMoney';
import { clearAllDishPreferences, formatCartPreferencesSummary } from '../../utils/cartPreferences';
import { useAuth } from '../../hooks/useAuth';

export default function CheckoutPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [loadingCart, setLoadingCart] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    receiverName: user?.fullName || 'Nguyễn Văn An',
    receiverPhone: user?.phone || '0901000001',
    deliveryAddress: user?.address || '12 Ngõ 45 Trần Cung, Cầu Giấy, Hà Nội',
    note: '',
    paymentMethod: 'SEPAY',
  });

  const [activePayment, setActivePayment] = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [copied, setCopied] = useState('');
  const pollTimerRef = useRef(null);

  // Tích hợp Voucher hai nguồn (tối đa 1 Voucher sàn + 1 Voucher cửa hàng)
  const [voucherInput, setVoucherInput] = useState('');
  const [savedVouchers, setSavedVouchers] = useState([]);
  const [showSavedList, setShowSavedList] = useState(false);
  const [applyingVoucher, setApplyingVoucher] = useState(false);
  const [platformVoucher, setPlatformVoucher] = useState(null);
  const [storeVoucher, setStoreVoucher] = useState(null);
  const [platformDiscount, setPlatformDiscount] = useState(0);
  const [storeDiscount, setStoreDiscount] = useState(0);
  const [voucherError, setVoucherError] = useState('');

  const syncCombinedVouchers = async (platformCode, storeCode, { clearOnEmpty = true } = {}) => {
    const cleanP = String(platformCode || '').trim().toUpperCase();
    const cleanS = String(storeCode || '').trim().toUpperCase();
    if (!cleanP && !cleanS) {
      if (clearOnEmpty) {
        setPlatformVoucher(null);
        setStoreVoucher(null);
        setPlatformDiscount(0);
        setStoreDiscount(0);
        clearSelectedVoucherCode();
      }
      return;
    }

    const res = await promotionApi.applyVouchers({
      platformVoucherCode: cleanP || undefined,
      storeVoucherCode: cleanS || undefined,
      shippingFee: 0,
    });
    const data = res?.data || {};
    setPlatformVoucher(data.platformVoucher || null);
    setStoreVoucher(data.storeVoucher || null);
    setPlatformDiscount(Number(data.platformDiscountAmount || 0));
    setStoreDiscount(Number(data.storeDiscountAmount || 0));
    setSelectedVouchers({
      platformCode: data.platformVoucher?.code || '',
      storeCode: data.storeVoucher?.code || '',
    });
  };

  const applyVoucherCode = async (rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean || applyingVoucher) return;
    setApplyingVoucher(true);
    setVoucherError('');
    try {
      const singleRes = await promotionApi.applyVouchers({ code: clean, shippingFee: 0 });
      const target = singleRes?.data?.voucher;
      const isStore = target?.fundingSource === 'STORE';
      const nextPlatform = isStore ? platformVoucher?.code || '' : clean;
      const nextStore = isStore ? clean : storeVoucher?.code || '';
      await syncCombinedVouchers(nextPlatform, nextStore);
      setVoucherInput('');
      setShowSavedList(false);
    } catch (err) {
      if (!platformVoucher && !storeVoucher) {
        setPlatformDiscount(0);
        setStoreDiscount(0);
      }
      setVoucherError(err?.message || 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện.');
    } finally {
      setApplyingVoucher(false);
    }
  };

  useEffect(() => {
    const fetchCartAndVouchers = async () => {
      try {
        const [cartRes, myVoucherRes] = await Promise.all([
          menuApi.getCart(),
          promotionApi.getMyVouchers({ status: 'UNUSED' }).catch(() => null),
        ]);
        setCart(cartRes.data);
        const prefSummary = formatCartPreferencesSummary(cartRes.data?.items || []);
        if (prefSummary) {
          setForm((prev) => (prev.note ? prev : { ...prev, note: prefSummary }));
        }
        if (Array.isArray(myVoucherRes?.data)) {
          setSavedVouchers(myVoucherRes.data);
        }
        const preselected = getSelectedVouchers();
        if ((preselected.platformCode || preselected.storeCode) && (cartRes.data?.items || []).length > 0) {
          try {
            await syncCombinedVouchers(preselected.platformCode, preselected.storeCode);
          } catch (err) {
            setVoucherError(err?.message || 'Mã bạn chọn chưa đủ điều kiện áp dụng cho giỏ hàng này.');
          }
        }
      } catch (err) {
        setError(err?.message || 'Không thể tải giỏ hàng.');
      } finally {
        setLoadingCart(false);
      }
    };
    fetchCartAndVouchers();

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  const items = cart?.items || [];
  const totalAmount = items.reduce((sum, item) => {
    const price = Number(item.dish?.price || item.price || 0);
    return sum + price * (item.quantity || 1);
  }, 0);
  const shippingFee = 0;
  const discountAmount = Number(platformDiscount || 0) + Number(storeDiscount || 0);
  const payableTotal = Math.max(0, totalAmount + shippingFee - discountAmount);

  const handleRemoveVoucher = async (fundingSource = null) => {
    setVoucherError('');
    if (!fundingSource) {
      setPlatformVoucher(null);
      setStoreVoucher(null);
      setPlatformDiscount(0);
      setStoreDiscount(0);
      setVoucherInput('');
      clearSelectedVoucherCode();
      return;
    }
    const nextPlatform = fundingSource === 'PLATFORM' ? '' : platformVoucher?.code || '';
    const nextStore = fundingSource === 'STORE' ? '' : storeVoucher?.code || '';
    try {
      await syncCombinedVouchers(nextPlatform, nextStore);
    } catch (err) {
      setVoucherError(err?.message || 'Không thể cập nhật lại voucher');
    }
  };

  const handleChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleCopy = (text, field) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopied(field);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      // Ignore clipboard errors in restricted environments
    }
  };

  const startPolling = (orderId, paymentId) => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await orderApi.getOrderDetail(orderId);
        const orderData = res.data;

        const isPaid =
          orderData?.paymentStatus === 'PAID' ||
          orderData?.payment?.status === 'PAID';

        if (isPaid) {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setPaymentSuccess(true);
          setScanMessage('');
          window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: 0, pulse: false } }));

          setTimeout(() => {
            navigate(`/orders/${orderId}`);
          }, 2000);
          return;
        }

        if (paymentId) {
          const payRes = await orderApi.getPaymentStatus(paymentId);
          if (payRes.data?.status === 'PAID') {
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            setPaymentSuccess(true);
            setScanMessage('');
            window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: 0, pulse: false } }));
            setTimeout(() => {
              navigate(`/orders/${orderId}`);
            }, 2000);
          }
        }
      } catch (err) {
        setScanMessage(err?.message || 'Mất kết nối kiểm tra thanh toán, đang thử lại...');
      }
    }, 3000);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!form.receiverName.trim() || !form.receiverPhone.trim() || !form.deliveryAddress.trim()) {
      setError('Vui lòng điền đầy đủ tên, số điện thoại và địa chỉ giao hàng.');
      return;
    }

    setPlacing(true);
    setError('');
    setScanMessage('');

    try {
      const orderRes = await orderApi.placeOrder({
        receiverName: form.receiverName.trim(),
        receiverPhone: form.receiverPhone.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        note: form.note.trim() || undefined,
        platformVoucherCode: platformVoucher?.code || undefined,
        storeVoucherCode: storeVoucher?.code || undefined,
        voucherCode: platformVoucher?.code || storeVoucher?.code || undefined,
        shippingFee,
        paymentMethod: form.paymentMethod === 'COD' ? 'COD' : 'SEPAY',
      });

      const orderData = orderRes.data;
      const orderId = orderData.id || orderData.orderId;
      clearAllDishPreferences();
      clearSelectedVoucherCode();

      if (form.paymentMethod === 'COD') {
        window.dispatchEvent(new CustomEvent('cart-sync', { detail: { count: 0, pulse: false } }));
        navigate(`/orders/${orderId}`);
        return;
      }

      const payRes = await orderApi.createPayment({
        orderId: Number(orderId),
        method: 'SEPAY',
      });

      const payData = payRes.data;
      const paymentId = payData?.payment?.id || orderData.payment?.id || orderId;
      const payTotal = Math.round(Number(orderData.totalAmount ?? payableTotal));

      const qrUrl =
        payData?.qrUrl ||
        payData?.qrCodeUrl ||
        orderData?.qrUrl ||
        `https://qr.sepay.vn/img?acc=0966517360&bank=MBBank&amount=${payTotal}&des=DH${orderId}`;

      setActivePayment({
        orderId,
        paymentId,
        totalAmount: payTotal,
        qrUrl,
        bankName: 'MBBank',
        accountNumber: '0966517360',
        accountName: 'PHAN HOAI NAM',
        transferContent: `DH${orderId}`,
      });

      startPolling(orderId, paymentId);
    } catch (err) {
      setError(err?.message || 'Không thể tạo đơn hàng. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setPlacing(false);
    }
  };

  const handleCloseModal = () => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    const orderId = activePayment?.orderId;
    setActivePayment(null);
    if (orderId) {
      navigate(`/orders/${orderId}`);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {loadingCart ? (
        <div className="bg-white border border-sky-100 rounded-3xl p-16 text-center shadow-[0_8px_24px_rgba(14,165,233,0.08)]">
          <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-[#0B74E5]" />
          <p className="text-sm text-slate-500 font-medium">Đang tải thông tin thanh toán...</p>
        </div>
      ) : items.length === 0 && !activePayment ? (
        <div className="max-w-md mx-auto bg-white border border-sky-100 rounded-3xl p-8 text-center space-y-4 shadow-[0_8px_24px_rgba(14,165,233,0.08)]">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0B74E5]">
            <ShoppingBag className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">Giỏ hàng đang trống</h2>
            <p className="text-xs text-slate-500">
              Bạn chưa có món ăn nào trong giỏ hàng để thanh toán.
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-[#0B74E5] hover:bg-[#0284C7] rounded-full transition-colors"
          >
            Xem thực đơn món ngon
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Thanh toán đơn hàng
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Kiểm tra thông tin nhận hàng và chọn phương thức thanh toán phù hợp
              </p>
            </div>

            <div className="self-start sm:self-auto px-4 py-2.5 rounded-2xl bg-white border border-sky-100 shadow-xs flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-sky-50 text-[#0B74E5] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </span>
              <div className="text-left">
                <div className="text-[11px] font-medium text-slate-500">Cổng thanh toán</div>
                <div className="text-xs font-bold text-slate-900">SePay · Napas 247</div>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 bg-white border border-sky-100 rounded-3xl p-6 sm:p-7 space-y-6 shadow-[0_8px_24px_rgba(14,165,233,0.08)]">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#0B74E5]" />
                    Thông tin người nhận
                  </h2>
                  <span className="text-xs text-slate-400">Bắt buộc *</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Họ tên người nhận *
                    </label>
                    <input
                      name="receiverName"
                      type="text"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-sky-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                      value={form.receiverName}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Số điện thoại *
                    </label>
                    <input
                      name="receiverPhone"
                      type="text"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-sky-200 text-sm text-slate-900 placeholder-slate-400 font-mono tabular-nums focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                      value={form.receiverPhone}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Địa chỉ giao hàng *
                  </label>
                  <input
                    name="deliveryAddress"
                    type="text"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-sky-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                    value={form.deliveryAddress}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ghi chú cho quán (không bắt buộc)
                  </label>
                  <input
                    name="note"
                    type="text"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-sky-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#0B74E5] focus:ring-2 focus:ring-sky-100 transition-colors"
                    placeholder="Ví dụ: Ít cay, giao trước 12h, gọi khi đến nơi..."
                    value={form.note}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-sky-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#0B74E5]" />
                  Phương thức thanh toán
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label
                    onClick={() => setForm((f) => ({ ...f, paymentMethod: 'SEPAY' }))}
                    className={`p-4 rounded-2xl border cursor-pointer transition-colors flex items-start gap-3 ${
                      form.paymentMethod === 'SEPAY'
                        ? 'border-[#0B74E5] bg-sky-50/70'
                        : 'border-sky-100 bg-white hover:border-sky-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="SEPAY"
                      checked={form.paymentMethod === 'SEPAY'}
                      onChange={handleChange}
                      className="mt-0.5 accent-[#0B74E5]"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">Chuyển khoản VietQR</span>
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-sky-100 text-[#0284C7]">
                          QR / MoMo
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Quét mã QR bằng ứng dụng ngân hàng hoặc MoMo. Tự động xác nhận khi nhận tiền.
                      </p>
                    </div>
                  </label>

                  <label
                    onClick={() => setForm((f) => ({ ...f, paymentMethod: 'COD' }))}
                    className={`p-4 rounded-2xl border cursor-pointer transition-colors flex items-start gap-3 ${
                      form.paymentMethod === 'COD'
                        ? 'border-[#0B74E5] bg-sky-50/70'
                        : 'border-sky-100 bg-white hover:border-sky-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="COD"
                      checked={form.paymentMethod === 'COD'}
                      onChange={handleChange}
                      className="mt-0.5 accent-[#0B74E5]"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tiền mặt khi nhận hàng (COD)</span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Thanh toán trực tiếp bằng tiền mặt cho shipper khi nhận được món ăn.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="bg-white border border-sky-100 rounded-3xl p-6 space-y-5 h-fit shadow-[0_8px_24px_rgba(14,165,233,0.08)] lg:sticky lg:top-24">
              <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">Đơn hàng ({items.length} món)</h2>
                <Link to="/cart" className="text-xs font-semibold text-[#0B74E5] hover:underline">
                  Sửa giỏ hàng
                </Link>
              </div>

              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-center text-xs py-1.5 border-b border-sky-50 last:border-b-0"
                  >
                    <span className="font-medium text-slate-700 truncate max-w-[170px]">
                      {item.dish?.name || item.name} × {item.quantity}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(Number(item.dish?.price || item.price || 0) * (item.quantity || 1))}
                    </span>
                  </div>
                ))}
              </div>

              {/* Khu vực Mã giảm giá / Voucher */}
              <div className="pt-3 border-t border-sky-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-[#0878DF]" />
                    Mã giảm giá / Voucher
                  </span>
                  {savedVouchers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSavedList((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0878DF] hover:underline cursor-pointer"
                    >
                      <span>Voucher đã lưu ({savedVouchers.length})</span>
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Ô nhập mã luôn sẵn sàng để khách có thể ghép cả Voucher sàn + Voucher cửa hàng */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                    aria-label="Nhập mã giảm giá"
                    placeholder="Nhập mã sàn hoặc cửa hàng..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-sky-200 text-xs font-mono uppercase text-slate-900 placeholder-slate-400 outline-none focus:border-[#0878DF]"
                  />
                  <button
                    type="button"
                    disabled={!voucherInput.trim() || applyingVoucher}
                    onClick={() => applyVoucherCode(voucherInput)}
                    className="shrink-0 px-3.5 py-2 rounded-xl bg-[#0878DF] hover:bg-[#0868C5] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {applyingVoucher ? 'Đang kiểm...' : 'Áp dụng'}
                  </button>
                </div>

                {(platformVoucher || storeVoucher) && (
                  <div className="space-y-1.5">
                    {platformVoucher && (
                      <div className="rounded-xl bg-[#EAF6FF] border border-[#E4EFF8] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#0868C5]">{platformVoucher.code}</span>
                            <span className="px-1.5 py-0.5 rounded bg-white text-[10px] font-semibold text-[#0878DF] border border-sky-200">
                              Voucher sàn
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">
                            Đã giảm {formatMoney(platformDiscount)} · Sàn FoodOrder VN tài trợ
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveVoucher('PLATFORM')}
                          aria-label={
                            storeVoucher
                              ? `Hủy voucher sàn ${platformVoucher.code}`
                              : 'Hủy voucher'
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E4EFF8] hover:bg-rose-50 hover:text-rose-600 text-[11px] font-semibold text-slate-600 cursor-pointer shrink-0"
                        >
                          {storeVoucher ? 'Gỡ' : 'Hủy voucher'}
                        </button>
                      </div>
                    )}

                    {storeVoucher && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-amber-800">{storeVoucher.code}</span>
                            <span className="px-1.5 py-0.5 rounded bg-white text-[10px] font-semibold text-amber-700 border border-amber-200">
                              Voucher cửa hàng
                            </span>
                          </div>
                          <div className="text-[11px] text-amber-800/80 truncate">
                            Đã giảm {formatMoney(storeDiscount)} · Cửa hàng tài trợ
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveVoucher('STORE')}
                          aria-label={
                            platformVoucher
                              ? `Hủy voucher cửa hàng ${storeVoucher.code}`
                              : 'Hủy voucher'
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 hover:bg-rose-50 hover:text-rose-600 text-[11px] font-semibold text-slate-600 cursor-pointer shrink-0"
                        >
                          {platformVoucher ? 'Gỡ' : 'Hủy voucher'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showSavedList && savedVouchers.length > 0 && (
                  <div className="rounded-xl border border-[#E4EFF8] bg-[#F4FAFF] p-2 space-y-1.5 max-h-44 overflow-y-auto">
                    {savedVouchers.map((sv) => {
                      const isStore = sv.fundingSource === 'STORE';
                      return (
                        <button
                          key={sv.id}
                          type="button"
                          onClick={() => applyVoucherCode(sv.code)}
                          className="w-full text-left px-2.5 py-2 rounded-lg bg-white border border-[#E4EFF8] hover:border-[#0878DF] flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[#0878DF]">{sv.code}</span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                  isStore
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-sky-50 text-[#0878DF]'
                                }`}
                              >
                                {isStore ? 'Voucher cửa hàng' : 'Voucher sàn'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#64748B] truncate">{sv.name}</div>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-[#0868C5]">Dùng</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {voucherError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700"
                  >
                    {voucherError}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-sky-100 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatMoney(totalAmount)}</span>
                </div>
                {platformDiscount > 0 && platformVoucher && (
                  <div className="flex justify-between text-[#0878DF]">
                    <span>
                      Voucher sàn {platformVoucher.code}{' '}
                      <span className="text-[11px] text-slate-500">(Sàn tài trợ)</span>
                    </span>
                    <span className="font-bold tabular-nums">-{formatMoney(platformDiscount)}</span>
                  </div>
                )}
                {storeDiscount > 0 && storeVoucher && (
                  <div className="flex justify-between text-amber-700">
                    <span>
                      Voucher cửa hàng {storeVoucher.code}{' '}
                      <span className="text-[11px] text-slate-500">(Cửa hàng tài trợ)</span>
                    </span>
                    <span className="font-bold tabular-nums">-{formatMoney(storeDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Phí giao hàng</span>
                  <span className="text-emerald-600 font-semibold tabular-nums">
                    {shippingFee > 0 ? formatMoney(shippingFee) : 'Miễn phí'}
                  </span>
                </div>
                <div className="pt-3 border-t border-sky-100 flex justify-between items-center">
                  <span className="text-sm font-bold text-slate-900">Tổng thanh toán</span>
                  <span className="text-xl font-extrabold text-[#0B74E5] tabular-nums">
                    {formatMoney(payableTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={placing || items.length === 0}
                className="w-full py-3.5 px-5 rounded-full bg-gradient-to-r from-[#0B74E5] to-[#0EA5E9] hover:from-[#0284C7] hover:to-[#0B74E5] text-white font-semibold text-sm shadow-[0_8px_20px_rgba(11,116,229,0.28)] transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {placing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{placing ? 'Đang tạo đơn hàng...' : 'Xác nhận đặt hàng'}</span>
                {!placing && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Thanh toán VietQR SePay */}
      {activePayment && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full border border-sky-100 shadow-2xl overflow-hidden max-h-[95vh] flex flex-col text-slate-900">
            {paymentSuccess ? (
              <div className="p-8 text-center space-y-5">
                <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-emerald-700">Đã thanh toán thành công</div>
                  <h2 className="text-xl font-bold text-slate-900">Xác nhận nhận tiền thành công</h2>
                  <p className="text-xs text-slate-500">
                    Hệ thống đã tự động ghi nhận chuyển khoản cho đơn hàng <strong>#{activePayment.orderId}</strong>.
                  </p>
                </div>

                <div className="bg-[#F4F8FC] rounded-2xl p-4 text-xs space-y-2.5 border border-sky-100 text-left">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Mã đơn hàng</span>
                    <span className="font-mono font-semibold text-slate-900">#{activePayment.orderId}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Người thụ hưởng</span>
                    <span className="font-semibold text-slate-900">PHAN HOAI NAM</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Số tiền thanh toán</span>
                    <span className="font-bold text-emerald-600 tabular-nums">
                      {formatMoney(activePayment.totalAmount)}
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

                <p className="text-xs text-slate-400">
                  Tự động chuyển tiếp đến trang đơn hàng sau 2 giây...
                </p>

                <button
                  type="button"
                  onClick={() => {
                    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
                    navigate(`/orders/${activePayment.orderId}`);
                  }}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#0B74E5] hover:bg-[#0284C7] rounded-full transition-colors cursor-pointer"
                >
                  Xem chi tiết đơn hàng
                </button>
              </div>
            ) : (
              <>
                <div className="p-4 sm:p-5 border-b border-sky-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Quét mã VietQR để thanh toán</h3>
                    <p className="text-xs text-slate-500">Đơn hàng #{activePayment.orderId}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-sky-50 flex items-center justify-center transition-colors cursor-pointer"
                    title="Đóng cửa sổ"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                  <div className="bg-[#F4F8FC] rounded-2xl border border-sky-100 p-4 flex flex-col items-center justify-center">
                    <div className="w-56 bg-white rounded-xl p-2.5 border border-sky-100 shadow-xs">
                      <img
                        src={activePayment.qrUrl}
                        alt={`Mã VietQR đơn hàng DH${activePayment.orderId}`}
                        className="w-full h-auto object-contain block"
                      />
                    </div>
                    <p className="text-xs text-slate-500 text-center mt-3">
                      Quét bằng ứng dụng ngân hàng bất kỳ hoặc MoMo
                    </p>
                  </div>

                  <div className="bg-[#F8FBFF] rounded-2xl border border-sky-100 divide-y divide-sky-100 text-xs">
                    <div className="p-3 flex justify-between items-center">
                      <span className="text-slate-500">Số tiền</span>
                      <span className="font-bold text-[#0B74E5] text-sm tabular-nums">
                        {formatMoney(activePayment.totalAmount)}
                      </span>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-slate-500">Nội dung chuyển</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 bg-white border border-sky-100 px-2 py-0.5 rounded">
                          {activePayment.transferContent}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activePayment.transferContent, 'content')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0B74E5] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors cursor-pointer"
                        >
                          {copied === 'content' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copied === 'content' ? 'Đã chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-slate-500">Ngân hàng</span>
                      <span className="font-semibold text-slate-900">MBBank (Quân Đội)</span>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-slate-500">Số tài khoản</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {activePayment.accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activePayment.accountNumber, 'acc')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors cursor-pointer"
                        >
                          {copied === 'acc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copied === 'acc' ? 'Đã chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-slate-500">Chủ tài khoản</span>
                      <span className="font-semibold text-slate-900">{activePayment.accountName}</span>
                    </div>
                  </div>

                  {scanMessage && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{scanMessage}</span>
                    </div>
                  )}

                  <div className="p-3 bg-sky-50/70 rounded-xl border border-sky-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-slate-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Tự động xác nhận khi nhận được chuyển khoản</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">3s/lần</span>
                  </div>
                </div>

                <div className="p-4 border-t border-sky-100 bg-[#F8FBFF]">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 hover:text-[#0B74E5] bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors cursor-pointer text-center"
                  >
                    Đóng và xem chi tiết đơn hàng
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
