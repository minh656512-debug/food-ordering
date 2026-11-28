import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { menuApi } from '../../api/menuApi';
import { orderApi } from '../../api/orderApi';
import { formatMoney } from '../../utils/formatMoney';
import { useAuth } from '../../hooks/useAuth';

export default function CheckoutPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [loadingCart, setLoadingCart] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');

  // Thông tin giao hàng (giữ nguyên toàn bộ logic & trường dữ liệu)
  const [form, setForm] = useState({
    receiverName: user?.fullName || 'Nguyễn Văn An',
    receiverPhone: '0901000001',
    deliveryAddress: '12 Ngõ 45 Trần Cung, Cầu Giấy, Hà Nội',
    note: '',
    paymentMethod: 'SEPAY'
  });

  // State thanh toán SePay / VietQR (giữ nguyên logic)
  const [activePayment, setActivePayment] = useState(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [copied, setCopied] = useState('');
  const pollTimerRef = useRef(null);

  // Refs cho hiệu ứng 3D Parallax, Card Tilt & Sakura Canvas
  const canvasRef = useRef(null);
  const bgLayerRef = useRef(null);
  const midGlowRef = useRef(null);
  const mainCardRef = useRef(null);
  const summaryCardRef = useRef(null);
  const floatingBadgeRef = useRef(null);
  const cardGlareRef = useRef(null);

  // Tọa độ chuột/con quay hồi chuyển chuẩn hóa [-1, 1] và vận tốc chuột
  const pointerRef = useRef({
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    rawX: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    rawY: typeof window !== 'undefined' ? window.innerHeight / 2 : 400,
    prevRawX: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    prevRawY: typeof window !== 'undefined' ? window.innerHeight / 2 : 400,
    vx: 0,
    vy: 0
  });

  // Góc nghiêng 3D riêng cho thẻ form và thẻ tóm tắt đơn
  const tiltRef = useRef({
    main: { targetRx: 0, targetRy: 0, rx: 0, ry: 0, glareX: 50, glareY: 50, hovering: false },
    summary: { targetRx: 0, targetRy: 0, rx: 0, ry: 0, hovering: false }
  });

  useEffect(() => {
    const fetchCart = async () => {
      try {
        const res = await menuApi.getCart();
        setCart(res.data);
      } catch (err) {
        setError(err?.message || 'Không thể tải giỏ hàng.');
      } finally {
        setLoadingCart(false);
      }
    };
    fetchCart();

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  // ---------------------------------------------------------------------------
  // HIỆU ỨNG 3D PARALLAX MÀN HÌNH + SAKURA PARTICLES + CURSOR TRAIL + 3D TILT
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let animationFrameId;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Khởi tạo cánh hoa anh đào rơi ở 3 lớp chiều sâu (depth: 0.4 -> 1.3)
    const PETAL_COUNT = Math.min(65, Math.floor((width * height) / 22000) + 28);
    const petals = Array.from({ length: PETAL_COUNT }, () => createPetal(width, height, true));
    const trailParticles = [];

    function createPetal(w, h, randomY = false) {
      const depth = 0.45 + Math.random() * 0.9; // Lớp xa -> gần
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : -30 - Math.random() * 80,
        size: (6 + Math.random() * 8) * depth,
        depth,
        speedY: (0.65 + Math.random() * 0.95) * depth,
        speedX: (-0.4 + Math.random() * 0.8) * depth,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        spin: (-0.025 + Math.random() * 0.05) * depth,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 0.015 + Math.random() * 0.03,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.012 + Math.random() * 0.02,
        alpha: 0.45 + Math.random() * 0.45,
        hueShift: Math.floor(Math.random() * 15)
      };
    }

    function spawnTrail(x, y, vx, vy) {
      const speed = Math.hypot(vx, vy);
      const count = speed > 18 ? 3 : speed > 5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        if (trailParticles.length > 90) trailParticles.shift();
        const isPetal = Math.random() > 0.38;
        trailParticles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: vx * 0.12 + (Math.random() - 0.5) * 1.4,
          vy: vy * 0.12 + (Math.random() - 0.5) * 1.4 + 0.35,
          size: isPetal ? 3.5 + Math.random() * 4 : 1.8 + Math.random() * 2.4,
          isPetal,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.12,
          life: 1,
          decay: 0.022 + Math.random() * 0.018
        });
      }
    }

    const handleMouseMove = (e) => {
      const p = pointerRef.current;
      p.prevRawX = p.rawX;
      p.prevRawY = p.rawY;
      p.rawX = e.clientX;
      p.rawY = e.clientY;
      p.vx = p.rawX - p.prevRawX;
      p.vy = p.rawY - p.prevRawY;

      // Chuẩn hóa [-1, 1] cho Parallax toàn màn hình
      p.targetX = (e.clientX / width - 0.5) * 2;
      p.targetY = (e.clientY / height - 0.5) * 2;

      if (Math.hypot(p.vx, p.vy) > 1.5) {
        spawnTrail(e.clientX, e.clientY, p.vx, p.vy);
      }
    };

    // Hỗ trợ cảm biến nghiêng thiết bị (DeviceOrientation) trên Mobile
    const handleOrientation = (e) => {
      if (e.gamma === null || e.beta === null) return;
      const p = pointerRef.current;
      const gx = Math.max(-35, Math.min(35, e.gamma)) / 35;
      const by = Math.max(-35, Math.min(35, e.beta - 45)) / 35;
      p.targetX = gx;
      p.targetY = by;
      tiltRef.current.main.targetRy = gx * 7;
      tiltRef.current.main.targetRx = -by * 7;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });

    // Vẽ 1 cánh hoa anh đào mềm mại có khía chữ V ở đầu cánh
    function drawSakuraPetal(ctx, size, flipVal, alpha, hueShift) {
      const scaleY = Math.max(0.22, Math.abs(Math.cos(flipVal)));
      ctx.save();
      ctx.scale(1, scaleY);

      const grad = ctx.createRadialGradient(0, -size * 0.2, size * 0.1, 0, 0, size * 1.2);
      grad.addColorStop(0, `hsla(${345 + hueShift}, 100%, 95%, ${alpha})`);
      grad.addColorStop(0.55, `hsla(${342 + hueShift}, 92%, 85%, ${alpha})`);
      grad.addColorStop(1, `hsla(${338 + hueShift}, 85%, 74%, ${alpha * 0.85})`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, size);
      ctx.bezierCurveTo(-size * 0.9, size * 0.5, -size * 1.05, -size * 0.5, -size * 0.3, -size);
      ctx.lineTo(0, -size * 0.72);
      ctx.lineTo(size * 0.3, -size);
      ctx.bezierCurveTo(size * 1.05, -size * 0.5, size * 0.9, size * 0.5, 0, size);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const renderLoop = () => {
      const p = pointerRef.current;
      p.currentX += (p.targetX - p.currentX) * 0.075;
      p.currentY += (p.targetY - p.currentY) * 0.075;
      p.vx *= 0.88;
      p.vy *= 0.88;

      // 1. Parallax 3D ngược hướng chuột cho Background tòa tháp & lớp ánh sáng
      if (bgLayerRef.current) {
        const bx = -p.currentX * 24;
        const by = -p.currentY * 16;
        bgLayerRef.current.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0) scale(1.08)`;
      }
      if (midGlowRef.current) {
        const gx = -p.currentX * 42;
        const gy = -p.currentY * 28;
        midGlowRef.current.style.transform = `translate3d(${gx.toFixed(2)}px, ${gy.toFixed(2)}px, 0)`;
      }

      // 2. Nội suy 3D Card Tilt cho khung thanh toán & thẻ ngân hàng 3D nổi
      const mainT = tiltRef.current.main;
      mainT.rx += (mainT.targetRx - mainT.rx) * 0.1;
      mainT.ry += (mainT.targetRy - mainT.ry) * 0.1;
      if (mainCardRef.current) {
        mainCardRef.current.style.transform = `perspective(1200px) rotateX(${mainT.rx.toFixed(2)}deg) rotateY(${mainT.ry.toFixed(2)}deg) translateZ(0)`;
      }
      if (floatingBadgeRef.current) {
        const fx = mainT.ry * 2.2 - p.currentX * 10;
        const fy = -mainT.rx * 2.2 - p.currentY * 8;
        floatingBadgeRef.current.style.transform = `translate3d(${fx.toFixed(2)}px, ${fy.toFixed(2)}px, 32px) rotateX(${(mainT.rx * 0.6).toFixed(2)}deg) rotateY(${(mainT.ry * 0.6).toFixed(2)}deg)`;
      }
      if (cardGlareRef.current) {
        cardGlareRef.current.style.opacity = mainT.hovering ? '1' : '0';
        cardGlareRef.current.style.background = `radial-gradient(480px circle at ${mainT.glareX}% ${mainT.glareY}%, rgba(255,235,230,0.22), transparent 65%)`;
      }

      const sumT = tiltRef.current.summary;
      sumT.rx += (sumT.targetRx - sumT.rx) * 0.1;
      sumT.ry += (sumT.targetRy - sumT.ry) * 0.1;
      if (summaryCardRef.current) {
        summaryCardRef.current.style.transform = `perspective(1100px) rotateX(${sumT.rx.toFixed(2)}deg) rotateY(${sumT.ry.toFixed(2)}deg) translateZ(0)`;
      }

      // 3. Vẽ & cập nhật vật lý Cánh hoa anh đào rơi + gió từ chuột + vệt lấp lánh
      ctx.clearRect(0, 0, width, height);

      const mouseSpeed = Math.hypot(p.vx, p.vy);
      const interactionRadius = 145;

      for (let i = 0; i < petals.length; i++) {
        const pt = petals[i];
        pt.swayPhase += pt.swaySpeed;
        pt.angle += pt.spin;
        pt.flip += pt.flipSpeed;

        // Tương tác đẩy & cuốn xoáy khi chuột di chuyển gần cánh hoa
        const drawX = pt.x - p.currentX * 28 * pt.depth;
        const drawY = pt.y - p.currentY * 18 * pt.depth;
        const dx = drawX - p.rawX;
        const dy = drawY - p.rawY;
        const dist = Math.hypot(dx, dy);

        if (dist < interactionRadius && dist > 0.1) {
          const force = (1 - dist / interactionRadius) * pt.depth;
          const nx = dx / dist;
          const ny = dy / dist;
          // Lực đẩy gió từ đường đi của chuột + xoáy nhẹ vuông góc
          pt.vx += (nx * 0.45 + p.vx * 0.055 - ny * mouseSpeed * 0.025) * force;
          pt.vy += (ny * 0.35 + p.vy * 0.055 + nx * mouseSpeed * 0.025) * force;
          pt.spin += (Math.random() - 0.5) * 0.004 * force;
        }

        pt.vx *= 0.96;
        pt.vy *= 0.96;

        pt.x += pt.speedX + Math.sin(pt.swayPhase) * 0.55 * pt.depth + pt.vx;
        pt.y += pt.speedY + Math.cos(pt.swayPhase * 0.7) * 0.2 * pt.depth + pt.vy;

        // Tuần hoàn khi cánh hoa rơi khỏi màn hình
        if (pt.y > height + 40) {
          Object.assign(pt, createPetal(width, height, false));
        }
        if (pt.x < -50) pt.x = width + 40;
        if (pt.x > width + 50) pt.x = -40;

        ctx.save();
        ctx.translate(pt.x - p.currentX * 28 * pt.depth, pt.y - p.currentY * 18 * pt.depth);
        ctx.rotate(pt.angle);
        drawSakuraPetal(ctx, pt.size, pt.flip, pt.alpha, pt.hueShift);
        ctx.restore();
      }

      // Vẽ vệt hoa anh đào nhỏ & hạt sáng lấp lánh theo con trỏ chuột (Particle Trail)
      for (let i = trailParticles.length - 1; i >= 0; i--) {
        const tp = trailParticles[i];
        tp.x += tp.vx;
        tp.y += tp.vy;
        tp.angle += tp.spin;
        tp.life -= tp.decay;

        if (tp.life <= 0) {
          trailParticles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(tp.x, tp.y);
        ctx.rotate(tp.angle);
        if (tp.isPetal) {
          drawSakuraPetal(ctx, tp.size * tp.life, tp.angle * 1.5, tp.life * 0.85, 5);
        } else {
          // Hạt lấp lánh ánh vàng hồng
          const r = tp.size * tp.life;
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
          g.addColorStop(0, `rgba(255, 248, 235, ${tp.life})`);
          g.addColorStop(0.5, `rgba(255, 182, 193, ${tp.life * 0.75})`);
          g.addColorStop(1, 'rgba(255, 182, 193, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(renderLoop);
    };

    animationFrameId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, []);

  // Xử lý nghiêng 3D (Card Tilting) khi di chuột trên khung thanh toán
  const handleCardMouseMove = useCallback((e, cardKey) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const maxTilt = cardKey === 'main' ? 5.5 : 6.5;

    tiltRef.current[cardKey].targetRy = (relX - 0.5) * 2 * maxTilt;
    tiltRef.current[cardKey].targetRx = -(relY - 0.5) * 2 * maxTilt;
    tiltRef.current[cardKey].hovering = true;
    if (cardKey === 'main') {
      tiltRef.current.main.glareX = (relX * 100).toFixed(1);
      tiltRef.current.main.glareY = (relY * 100).toFixed(1);
    }
  }, []);

  const handleCardMouseLeave = useCallback((cardKey) => {
    tiltRef.current[cardKey].targetRx = 0;
    tiltRef.current[cardKey].targetRy = 0;
    tiltRef.current[cardKey].hovering = false;
  }, []);

  // ---------------------------------------------------------------------------
  // LOGIC ĐẶT HÀNG & THANH TOÁN (GIỮ NGUYÊN 100%)
  // ---------------------------------------------------------------------------
  const items = cart?.items || [];
  const totalAmount = items.reduce((sum, item) => {
    const price = Number(item.dish?.price || item.price || 0);
    return sum + price * (item.quantity || 1);
  }, 0);

  const handleChange = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  const handleCopy = (text, field) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopied(field);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      // Fallback
    }
  };

  // Tự động kiểm tra trạng thái thanh toán từ server mỗi 3 giây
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
      // 1. Tạo đơn hàng
      const orderRes = await orderApi.placeOrder({
        receiverName: form.receiverName.trim(),
        receiverPhone: form.receiverPhone.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        note: form.note.trim() || undefined,
        paymentMethod: form.paymentMethod === 'COD' ? 'COD' : 'SEPAY'
      });

      const orderData = orderRes.data;
      const orderId = orderData.id || orderData.orderId;

      if (form.paymentMethod === 'COD') {
        navigate(`/orders/${orderId}`);
        return;
      }

      // 2. Tạo phiên thanh toán SePay VietQR
      const payRes = await orderApi.createPayment({
        orderId: Number(orderId),
        method: 'SEPAY'
      });

      const payData = payRes.data;
      const paymentId = payData?.payment?.id || orderData.payment?.id || orderId;
      const payTotal = Math.round(Number(orderData.totalAmount || totalAmount));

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
        transferContent: `DH${orderId}`
      });

      // 3. Khởi động polling 3 giây/lần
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
    <div className="relative min-h-[calc(100vh-4rem)] w-full overflow-hidden flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 select-none">
      {/* LỚP 1: Ảnh nền 3D tòa tháp & hoa anh đào (Parallax ngược hướng chuột, nằm trong khung main để không che Footer) */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div
          ref={bgLayerRef}
          className="w-full h-full bg-cover bg-center bg-no-repeat will-change-transform"
          style={{
            backgroundImage: "url('/payment.png')",
            transform: 'translate3d(0, 0, 0) scale(1.08)'
          }}
        />
        {/* Lớp ánh sáng hoàng hôn Sakura tầm trung tạo chiều sâu đa lớp */}
        <div
          ref={midGlowRef}
          className="absolute -inset-20 pointer-events-none will-change-transform"
          style={{
            background:
              'radial-gradient(circle at 25% 30%, rgba(255, 182, 193, 0.22), transparent 45%), radial-gradient(circle at 78% 65%, rgba(251, 146, 60, 0.2), transparent 50%)'
          }}
        />
        {/* Lớp phủ Gradient đảm bảo độ tương phản cao khi đọc chữ trên thẻ kính mờ */}
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/70 via-slate-900/50 to-pink-950/65" />
      </div>

      {/* LỚP 2: Canvas Cánh hoa anh đào rơi 3D & Vệt lấp lánh theo con trỏ chuột */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-10 pointer-events-none"
      />

      {/* LỚP 3: Nội dung trang Thanh toán */}
      <div className="relative z-20 max-w-5xl w-full mx-auto">
        {loadingCart ? (
          <div className="backdrop-blur-md bg-white/15 border border-white/25 rounded-3xl p-16 text-center shadow-2xl">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full border-2 border-pink-300 border-t-transparent animate-spin" />
            <p className="text-sm text-pink-100 font-medium">Đang chuẩn bị không gian thanh toán...</p>
          </div>
        ) : items.length === 0 && !activePayment ? (
          <div className="max-w-md mx-auto backdrop-blur-md bg-white/15 border border-white/25 rounded-3xl p-8 text-center space-y-4 shadow-2xl text-white">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-pink-200">
              <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Giỏ hàng đang trống</h2>
              <p className="text-xs text-pink-100/80">
                Bạn chưa có món ăn nào trong giỏ hàng để thanh toán.
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-orange-500 to-pink-500 rounded-xl shadow-lg hover:scale-105 transition-transform"
            >
              Xem thực đơn món ngon
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tiêu đề & Thẻ 3D Floating Mini Card */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 backdrop-blur-md text-[11px] font-medium text-pink-200 mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-pulse" />
                  Không gian thanh toán bảo mật 3D
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight drop-shadow-md">
                  Thanh toán đơn hàng
                </h1>
                <p className="text-xs text-pink-100/85 mt-0.5">
                  Kiểm tra thông tin nhận hàng và hoàn tất thanh toán nhanh chóng.
                </p>
              </div>

              {/* Yếu tố 3D lơ lửng lệch góc (Internal 3D Parallax Floating Card) */}
              <div
                ref={floatingBadgeRef}
                className="self-start sm:self-auto px-4 py-2.5 rounded-2xl backdrop-blur-md bg-gradient-to-br from-white/25 via-pink-200/15 to-orange-400/20 border border-white/35 shadow-[0_14px_32px_rgba(0,0,0,0.35)] flex items-center gap-3 will-change-transform"
              >
                <div className="w-9 h-6 rounded-md bg-gradient-to-br from-amber-300 to-orange-500 p-1 flex flex-col justify-between shadow-inner">
                  <div className="w-2.5 h-1.5 rounded-xs bg-amber-100/80" />
                  <div className="text-[7px] font-mono font-bold text-slate-900 tracking-tighter">VIETQR</div>
                </div>
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-wider text-pink-200 font-semibold">
                    Cổng thanh toán
                  </div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>SePay • Napas 247</span>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="p-3.5 backdrop-blur-md bg-rose-500/25 border border-rose-300/40 rounded-2xl text-xs text-rose-100 flex items-start gap-2.5 shadow-lg">
                <svg className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            {/* FORM CHECKOUT GLASSMORPHISM VỚI HIỆU ỨNG NGHIÊNG 3D (CARD TILTING) */}
            <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Cột trái: Thông tin người nhận & Phương thức thanh toán (3D Tilt Card) */}
              <div
                ref={mainCardRef}
                onMouseMove={(e) => handleCardMouseMove(e, 'main')}
                onMouseLeave={() => handleCardMouseLeave('main')}
                className="lg:col-span-2 relative overflow-hidden backdrop-blur-md bg-white/15 border border-white/25 rounded-3xl p-6 sm:p-7 space-y-6 shadow-2xl will-change-transform transition-shadow duration-300 hover:shadow-[0_25px_60px_-15px_rgba(244,114,182,0.3)]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {/* Ánh sáng phản chiếu động theo góc chuột */}
                <div
                  ref={cardGlareRef}
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
                />

                {/* Phần 1: Thông tin người nhận */}
                <div className="relative z-10 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/15 pb-3">
                    <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
                      <svg className="w-4 h-4 text-orange-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                      Thông tin người nhận
                    </h2>
                    <span className="text-[11px] text-pink-200/80">Bắt buộc *</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-pink-100 mb-1.5">
                        Họ tên người nhận *
                      </label>
                      <input
                        name="receiverName"
                        type="text"
                        className="w-full px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-sm text-white placeholder-white/50 focus:outline-none focus:bg-white/25 focus:border-orange-300 focus:ring-2 focus:ring-orange-400/30 transition-all"
                        value={form.receiverName}
                        onChange={handleChange}
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-pink-100 mb-1.5">
                        Số điện thoại *
                      </label>
                      <input
                        name="receiverPhone"
                        type="text"
                        className="w-full px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-sm text-white placeholder-white/50 font-mono focus:outline-none focus:bg-white/25 focus:border-orange-300 focus:ring-2 focus:ring-orange-400/30 transition-all"
                        value={form.receiverPhone}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-pink-100 mb-1.5">
                      Địa chỉ giao hàng *
                    </label>
                    <input
                      name="deliveryAddress"
                      type="text"
                      className="w-full px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-sm text-white placeholder-white/50 focus:outline-none focus:bg-white/25 focus:border-orange-300 focus:ring-2 focus:ring-orange-400/30 transition-all"
                      value={form.deliveryAddress}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-pink-100 mb-1.5">
                      Ghi chú cho quán (không bắt buộc)
                    </label>
                    <input
                      name="note"
                      type="text"
                      className="w-full px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-sm text-white placeholder-white/50 focus:outline-none focus:bg-white/25 focus:border-orange-300 focus:ring-2 focus:ring-orange-400/30 transition-all"
                      placeholder="Ví dụ: Ít cay, giao trước 12h, gọi khi đến nơi..."
                      value={form.note}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                {/* Phần 2: Phương thức thanh toán (Viền sáng lên & đổi màu nhẹ khi hover) */}
                <div className="relative z-10 space-y-3 pt-2 border-t border-white/15">
                  <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
                    <svg className="w-4 h-4 text-orange-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                      <line x1="1" y1="10" x2="23" y2="10" />
                    </svg>
                    Phương thức thanh toán
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Phương thức 1: Chuyển khoản VietQR (SePay) */}
                    <label
                      onClick={() => setForm((f) => ({ ...f, paymentMethod: 'SEPAY' }))}
                      className={`group relative p-4 rounded-2xl border cursor-pointer transition-all duration-300 flex items-start gap-3 ${
                        form.paymentMethod === 'SEPAY'
                          ? 'border-orange-300 bg-gradient-to-br from-orange-500/30 to-pink-500/25 shadow-[0_0_24px_rgba(249,115,22,0.35)]'
                          : 'border-white/20 bg-white/10 hover:border-pink-300/75 hover:bg-white/20 hover:shadow-[0_0_18px_rgba(244,114,182,0.25)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="SEPAY"
                        checked={form.paymentMethod === 'SEPAY'}
                        onChange={handleChange}
                        className="mt-0.5 accent-orange-500"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white group-hover:text-orange-200 transition-colors">
                            Chuyển khoản VietQR
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-orange-500/40 border border-orange-300/50 text-orange-100">
                            QR / MoMo
                          </span>
                        </div>
                        <p className="text-[11px] text-pink-100/80 leading-relaxed">
                          Quét mã QR tự điền thông tin bằng mọi ứng dụng ngân hàng hoặc MoMo. Tự động xác nhận khi nhận tiền.
                        </p>
                      </div>
                    </label>

                    {/* Phương thức 2: Tiền mặt khi nhận hàng (COD) */}
                    <label
                      onClick={() => setForm((f) => ({ ...f, paymentMethod: 'COD' }))}
                      className={`group relative p-4 rounded-2xl border cursor-pointer transition-all duration-300 flex items-start gap-3 ${
                        form.paymentMethod === 'COD'
                          ? 'border-orange-300 bg-gradient-to-br from-orange-500/30 to-pink-500/25 shadow-[0_0_24px_rgba(249,115,22,0.35)]'
                          : 'border-white/20 bg-white/10 hover:border-pink-300/75 hover:bg-white/20 hover:shadow-[0_0_18px_rgba(244,114,182,0.25)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="COD"
                        checked={form.paymentMethod === 'COD'}
                        onChange={handleChange}
                        className="mt-0.5 accent-orange-500"
                      />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-white group-hover:text-orange-200 transition-colors">
                          Tiền mặt khi nhận hàng (COD)
                        </div>
                        <p className="text-[11px] text-pink-100/80 leading-relaxed">
                          Thanh toán trực tiếp bằng tiền mặt cho shipper khi nhận được món ăn.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Cột phải: Tóm tắt đơn hàng & Nút Thanh toán Gradient Cam-Hồng + Shimmer */}
              <div
                ref={summaryCardRef}
                onMouseMove={(e) => handleCardMouseMove(e, 'summary')}
                onMouseLeave={() => handleCardMouseLeave('summary')}
                className="backdrop-blur-md bg-white/15 border border-white/25 rounded-3xl p-6 space-y-5 h-fit shadow-2xl will-change-transform transition-shadow duration-300 hover:shadow-[0_25px_60px_-15px_rgba(251,146,60,0.35)]"
                style={{ transformStyle: 'preserve-3d' }}
              >
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <h2 className="text-sm font-bold text-white">Đơn hàng ({items.length} món)</h2>
                  <Link to="/cart" className="text-[11px] font-medium text-orange-300 hover:text-orange-200 hover:underline">
                    Sửa giỏ hàng
                  </Link>
                </div>

                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between items-center text-xs py-1.5 border-b border-white/10"
                    >
                      <span className="font-medium text-pink-50 truncate max-w-[165px]">
                        {item.dish?.name || item.name} × {item.quantity}
                      </span>
                      <span className="font-mono text-white font-semibold tabular-nums">
                        {formatMoney(Number(item.dish?.price || item.price || 0) * (item.quantity || 1))}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-white/15 space-y-2 text-xs">
                  <div className="flex justify-between text-pink-100/85">
                    <span>Tạm tính</span>
                    <span className="font-mono font-medium text-white tabular-nums">{formatMoney(totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-pink-100/85">
                    <span>Phí giao hàng</span>
                    <span className="font-mono text-emerald-300 font-semibold">0đ</span>
                  </div>
                  <div className="pt-3 border-t border-white/15 flex justify-between items-center">
                    <span className="text-xs font-bold text-white">Tổng thanh toán</span>
                    <span className="text-lg font-extrabold text-orange-300 font-mono tabular-nums drop-shadow-xs">
                      {formatMoney(totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Nút Thanh toán: Gradient Cam-Hồng, Hover scale-105, Glow & Shimmer Reflection */}
                <button
                  type="submit"
                  disabled={placing || items.length === 0}
                  className="group relative w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 text-white font-bold text-sm shadow-[0_8px_24px_rgba(249,115,22,0.45)] hover:shadow-[0_0_32px_rgba(244,114,182,0.8)] hover:scale-105 active:scale-100 transition-all duration-300 overflow-hidden disabled:opacity-50 cursor-pointer"
                >
                  {/* Vệt sáng chạy qua (Shimmer / Reflection effect) */}
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-[200%] transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-12" />
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    <span>{placing ? 'Đang tạo đơn hàng...' : 'Xác nhận đặt hàng'}</span>
                    <svg className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* MODAL THANH TOÁN VIETQR SEPAY (GIỮ NGUYÊN LOGIC QUÉT QR & POLLING TỰ ĐỘNG) */}
      {activePayment && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="backdrop-blur-xl bg-slate-900/85 rounded-3xl max-w-md w-full border border-white/25 shadow-[0_25px_70px_rgba(0,0,0,0.65)] overflow-hidden max-h-[95vh] flex flex-col text-white">
            {paymentSuccess ? (
              /* MÀN HÌNH XÁC NHẬN THANH TOÁN THÀNH CÔNG */
              <div className="p-8 text-center space-y-6">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center mx-auto border border-emerald-400/40 shadow-[0_0_25px_rgba(16,185,129,0.35)]">
                  <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-emerald-300 tracking-wide uppercase">
                    Đã thanh toán thành công
                  </div>
                  <h2 className="text-xl font-bold text-white">
                    Xác nhận nhận tiền thành công
                  </h2>
                  <p className="text-xs text-pink-100/80">
                    Hệ thống đã tự động ghi nhận chuyển khoản cho đơn hàng <strong>#{activePayment.orderId}</strong>.
                  </p>
                </div>

                <div className="bg-white/10 rounded-2xl p-4 text-xs space-y-2.5 border border-white/15 text-left">
                  <div className="flex justify-between items-center">
                    <span className="text-pink-100/70">Mã đơn hàng</span>
                    <span className="font-mono font-semibold text-white">#{activePayment.orderId}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-pink-100/70">Người thụ hưởng</span>
                    <span className="font-semibold text-white">PHAN HOAI NAM</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-pink-100/70">Số tiền thanh toán</span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
                      {formatMoney(activePayment.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-pink-100/70">Trạng thái</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      Đã thanh toán (PAID)
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-pink-200/70">
                  Tự động chuyển tiếp đến trang đơn hàng sau 2 giây...
                </p>

                <button
                  type="button"
                  onClick={() => {
                    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
                    navigate(`/orders/${activePayment.orderId}`);
                  }}
                  className="w-full py-3 px-4 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-pink-500 hover:scale-[1.02] rounded-xl transition-transform cursor-pointer shadow-lg"
                >
                  Xem chi tiết đơn hàng
                </button>
              </div>
            ) : (
              /* MÀN HÌNH QUÉT MÃ VIETQR */
              <>
                <div className="p-4 sm:p-5 border-b border-white/15 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Quét mã VietQR để thanh toán
                    </h3>
                    <p className="text-[11px] text-pink-200/80">
                      Đơn hàng #{activePayment.orderId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="w-8 h-8 rounded-xl text-pink-200 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors cursor-pointer"
                    title="Đóng cửa sổ"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                  <div className="bg-white/10 rounded-2xl border border-white/20 p-4 flex flex-col items-center justify-center">
                    <div className="w-56 h-auto bg-white rounded-xl p-2.5 shadow-lg">
                      <img
                        src={activePayment.qrUrl}
                        alt={`Mã VietQR đơn hàng DH${activePayment.orderId}`}
                        className="w-full h-auto object-contain block"
                      />
                    </div>
                    <p className="text-[11px] text-pink-100/85 text-center mt-3">
                      Quét bằng ứng dụng ngân hàng bất kỳ hoặc MoMo
                    </p>
                  </div>

                  <div className="bg-white/10 rounded-2xl border border-white/20 divide-y divide-white/10 text-xs">
                    <div className="p-3 flex justify-between items-center">
                      <span className="text-pink-100/75">Số tiền</span>
                      <span className="font-mono font-bold text-orange-300 text-sm tabular-nums">
                        {formatMoney(activePayment.totalAmount)}
                      </span>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-pink-100/75">Nội dung chuyển</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white bg-white/15 px-2 py-0.5 rounded">
                          {activePayment.transferContent}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activePayment.transferContent, 'content')}
                          className="px-2 py-1 text-[11px] font-medium text-white bg-orange-500/40 hover:bg-orange-500/60 border border-orange-300/40 rounded-lg transition-colors cursor-pointer"
                        >
                          {copied === 'content' ? 'Đã sao chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-pink-100/75">Ngân hàng</span>
                      <span className="font-semibold text-white">MBBank (Quân Đội)</span>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-pink-100/75">Số tài khoản</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-white">
                          {activePayment.accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activePayment.accountNumber, 'acc')}
                          className="px-2 py-1 text-[11px] font-medium text-white bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
                        >
                          {copied === 'acc' ? 'Đã sao chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 flex justify-between items-center">
                      <span className="text-pink-100/75">Chủ tài khoản</span>
                      <span className="font-semibold text-white">{activePayment.accountName}</span>
                    </div>
                  </div>

                  {scanMessage && (
                    <div className="p-3 bg-rose-500/25 border border-rose-300/40 rounded-xl text-xs text-rose-100 flex items-start gap-2">
                      <svg className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                      <span>{scanMessage}</span>
                    </div>
                  )}

                  <div className="p-3 bg-white/10 rounded-xl border border-white/15 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-pink-100">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Hệ thống tự động xác nhận sau khi nhận được chuyển khoản</span>
                    </div>
                    <span className="text-[10px] text-pink-200/70 font-mono">3s/lần</span>
                  </div>
                </div>

                <div className="p-4 border-t border-white/15 bg-black/20">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="w-full py-2.5 px-4 text-xs font-medium text-pink-100 hover:text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors cursor-pointer text-center"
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
