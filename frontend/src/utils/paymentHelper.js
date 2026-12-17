export const ONLINE_PAYMENT_METHODS = ['SEPAY', 'VIETQR', 'MOMO', 'VNPAY', 'MOCK'];
export const DEFAULT_QR_TIMEOUT_SECONDS = 5 * 60;

export const formatCountdown = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const getOrderPaymentMethod = (order) =>
  order?.payment?.method || order?.paymentMethod || null;

export const getOrderPaymentStatus = (order) =>
  order?.payment?.status || order?.paymentStatus || null;

export const canPayOrder = (order) => {
  if (!order || order.status !== 'PENDING') return false;
  const method = getOrderPaymentMethod(order);
  const status = getOrderPaymentStatus(order);
  if (!method || method === 'COD') return false;
  return status === 'UNPAID' || status === 'FAILED' || !status;
};

export const getPaymentMethodLabel = (method) => {
  switch (method) {
    case 'MOMO':
      return 'MoMo / VietQR Napas 247';
    case 'SEPAY':
    case 'VIETQR':
      return 'Chuyển khoản SePay VietQR';
    case 'VNPAY':
      return 'VNPay';
    case 'MOCK':
      return 'Thanh toán trực tuyến (Mock)';
    case 'COD':
      return 'Tiền mặt (COD)';
    default:
      return method || 'Tiền mặt (COD)';
  }
};

export const getPaymentStatusMeta = (status) => {
  switch (status) {
    case 'PAID':
      return {
        key: 'PAID',
        text: 'Đã thanh toán',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'REFUNDED':
      return {
        key: 'REFUNDED',
        text: 'Đã hoàn tiền',
        className: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'FAILED':
      return {
        key: 'FAILED',
        text: 'Thanh toán thất bại',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    default:
      return {
        key: 'UNPAID',
        text: 'Chưa thanh toán',
        className: 'bg-amber-50 text-amber-700 border-amber-200',
      };
  }
};

export const buildActivePaymentSession = ({ order, paymentResponse }) => {
  const orderId = order?.id ?? order?.orderId ?? paymentResponse?.order?.id ?? null;
  const paymentId =
    paymentResponse?.payment?.id ??
    order?.payment?.id ??
    orderId;
  const method =
    paymentResponse?.payment?.method ||
    getOrderPaymentMethod(order) ||
    'SEPAY';
  const totalAmount = Math.round(
    Number(
      paymentResponse?.payment?.amount ??
        order?.totalAmount ??
        0
    )
  );
  const transferContentDefault = orderId ? `DH${orderId}` : '';
  const fallbackQrUrl = orderId
    ? `https://qr.sepay.vn/img?acc=0966517360&bank=MBBank&amount=${totalAmount}&des=${transferContentDefault}`
    : '';
  const qrUrl =
    paymentResponse?.qrUrl ||
    paymentResponse?.qrCodeUrl ||
    order?.qrUrl ||
    fallbackQrUrl;

  let parsedAcc = '';
  let parsedBank = '';
  let parsedDes = '';
  if (qrUrl) {
    try {
      const parsed = new URL(qrUrl);
      parsedAcc = parsed.searchParams.get('acc') || '';
      parsedBank = parsed.searchParams.get('bank') || '';
      parsedDes = parsed.searchParams.get('des') || '';
    } catch {
      // Ignore malformed URLs
    }
  }

  const bankName = paymentResponse?.bankInfo?.bankName || parsedBank || 'MBBank';
  const bankDisplayName = bankName === 'MBBank' ? 'MBBank (Quân Đội)' : bankName;
  const accountNumber = paymentResponse?.bankInfo?.accountNumber || parsedAcc || '0966517360';
  const accountName = paymentResponse?.bankInfo?.accountName || 'PHAN HOAI NAM';
  const transferContent =
    paymentResponse?.bankInfo?.transferContent || parsedDes || transferContentDefault;

  return {
    orderId,
    paymentId,
    method,
    totalAmount,
    qrUrl,
    paymentUrl: paymentResponse?.paymentUrl || null,
    expiresAt: paymentResponse?.expiresAt || null,
    sessionKey: paymentResponse?.payment?.transactionId || `${orderId || 'order'}-${Date.now()}`,
    bankName,
    bankDisplayName,
    accountNumber,
    accountName,
    transferContent,
  };
};
