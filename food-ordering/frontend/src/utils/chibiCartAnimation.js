// Helper chuẩn hóa tiếng Việt không dấu, chữ thường để nhận diện nhóm món chính xác
const normalizeText = (str = '') =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

/**
 * 1. Trả về đường dẫn ảnh Chibi PNG theo danh mục hoặc tên món ăn:
 * - com.png: nhóm cơm, cơm tấm, cơm gà, cơm rang...
 * - pho.png: nhóm phở, bún, mì, hủ tiếu...
 * - trasua.png: nhóm trà sữa, đồ uống, cà phê, nước ép, chè, bánh flan...
 * - banhmi.png: nhóm bánh mì, đồ ăn nhanh, ăn vặt, nem rán, khoai tây, gỏi cuốn...
 * - default.png: mặc định nếu không khớp nhóm nào
 */
export function getChibiByCategory(categoryName = '', productName = '') {
  const cat = normalizeText(categoryName);
  const prod = normalizeText(productName);
  const combined = `${prod} ${cat}`;

  // Ưu tiên kiểm tra tên món ăn cụ thể trước, sau đó kiểm tra tên danh mục
  if (
    /tra sua|tra dao|ca phe|nuoc|sinh to|do uong|che|flan|matcha|socola|cacao|sua da|ep/.test(
      combined
    )
  ) {
    return '/chibi/trasua.png';
  }

  if (
    /banh mi|burger|pizza|khoai tay|nem|goi cuon|an vat|sandwich|xuc xich|ga ran/.test(
      combined
    )
  ) {
    return '/chibi/banhmi.png';
  }

  if (/pho|bun|mi xao|mi |hu tieu|mien|chao/.test(combined)) {
    return '/chibi/pho.png';
  }

  if (/com/.test(combined)) {
    return '/chibi/com.png';
  }

  return '/chibi/default.png';
}

// Chèn CSS keyframes cho hiệu ứng nảy giỏ hàng & vòng sáng biến hình (chỉ chèn 1 lần)
function ensureChibiStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('chibi-cart-motion-styles')) return;

  const style = document.createElement('style');
  style.id = 'chibi-cart-motion-styles';
  style.textContent = `
    @keyframes chibiCartBounce {
      0%   { transform: scale(1); }
      30%  { transform: scale(1.32) rotate(-6deg); }
      60%  { transform: scale(0.9) rotate(4deg); }
      80%  { transform: scale(1.08); }
      100% { transform: scale(1) rotate(0deg); }
    }
    @keyframes chibiMorphBurst {
      0%   { transform: translate(-50%, -50%) scale(0.3); opacity: 0.95; }
      100% { transform: translate(-50%, -50%) scale(2.1); opacity: 0; }
    }
    .chibi-cart-target-hit {
      animation: chibiCartBounce 460ms cubic-bezier(0.34, 1.56, 0.64, 1);
      color: #ea580c !important;
      filter: drop-shadow(0 0 10px rgba(249, 115, 22, 0.55));
    }
  `;
  document.head.appendChild(style);
}

/**
 * 2-4. Hiệu ứng biến hình Chibi & bay theo quỹ đạo Parabol vào icon Giỏ hàng (#cart-icon-target)
 * Hỗ trợ bấm liên tục nhiều món cùng lúc (mỗi lần bấm tạo một phần tử DOM độc lập).
 */
export function triggerChibiFlyToCart(sourceElOrEvent, dish = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  ensureChibiStyles();

  // Lấy phần tử nguồn (nút bấm hoặc thẻ ảnh món ăn)
  const sourceEl =
    sourceElOrEvent?.currentTarget ||
    sourceElOrEvent?.target ||
    (sourceElOrEvent instanceof HTMLElement ? sourceElOrEvent : null);

  const targetEl = document.getElementById('cart-icon-target');
  if (!targetEl) return;

  const targetRect = targetEl.getBoundingClientRect();
  const startRect = sourceEl
    ? sourceEl.getBoundingClientRect()
    : {
        left: window.innerWidth / 2 - 32,
        top: window.innerHeight / 2 - 32,
        width: 64,
        height: 64
      };

  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top + targetRect.height / 2;

  const categoryName =
    dish?.category?.name || dish?.categoryName || dish?.TenDanhMuc || '';
  const productName = dish?.name || dish?.TenMonAn || '';
  const chibiSrc = getChibiByCategory(categoryName, productName);

  // Vòng sáng biến hình (Morphing burst) tại vị trí nút bấm
  const burst = document.createElement('div');
  Object.assign(burst.style, {
    position: 'fixed',
    left: `${startX}px`,
    top: `${startY}px`,
    width: '54px',
    height: '54px',
    borderRadius: '9999px',
    background:
      'radial-gradient(circle, rgba(251,146,60,0.65) 0%, rgba(244,114,182,0.35) 60%, transparent 100%)',
    border: '2px solid rgba(251, 146, 60, 0.85)',
    zIndex: '9998',
    pointerEvents: 'none',
    animation: 'chibiMorphBurst 320ms ease-out forwards'
  });
  document.body.appendChild(burst);
  setTimeout(() => burst.remove(), 340);

  // Phần tử ảnh Chibi 64x64
  const flyer = document.createElement('img');
  flyer.src = chibiSrc;
  flyer.alt = productName || 'Chibi Dish';
  Object.assign(flyer.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    width: '64px',
    height: '64px',
    objectFit: 'contain',
    zIndex: '9999',
    pointerEvents: 'none',
    filter: 'drop-shadow(0 10px 16px rgba(234, 88, 12, 0.38))',
    willChange: 'transform, opacity',
    transform: `translate3d(${startX - 32}px, ${startY - 32}px, 0) scale(0.3)`
  });
  document.body.appendChild(flyer);

  // Thời gian: 150ms đầu nảy biến hình (Morphing Pop), 700ms sau bay Parabol vào giỏ
  const MORPH_MS = 150;
  const FLIGHT_MS = 700;
  const TOTAL_MS = MORPH_MS + FLIGHT_MS;

  // Đỉnh parabol nằm cao hơn cả điểm đầu và điểm đích để tạo cú nhảy vồng đẹp mắt
  const distanceX = Math.abs(endX - startX);
  const arcHeight = Math.max(135, Math.min(280, distanceX * 0.32 + 95));
  const controlX = (startX + endX) / 2;
  const controlY = Math.min(startY, endY) - arcHeight;
  const rotationDirection = endX >= startX ? 1 : -1;

  const startTime = performance.now();

  function step(now) {
    const elapsed = now - startTime;

    if (elapsed < MORPH_MS) {
      // Pha 1 (0 -> 150ms): Nảy xuất hiện scale 0.3 -> 1.25 -> 1 kèm xoay lắc nhẹ
      const p = elapsed / MORPH_MS;
      let scale;
      let tilt;
      if (p < 0.65) {
        const k = p / 0.65;
        scale = 0.3 + (1.25 - 0.3) * Math.sin((k * Math.PI) / 2);
        tilt = -14 * Math.sin(k * Math.PI);
      } else {
        const k = (p - 0.65) / 0.35;
        scale = 1.25 - (1.25 - 1.0) * k;
        tilt = 10 * Math.sin(k * Math.PI);
      }
      const liftY = -12 * Math.sin((p * Math.PI) / 2);
      flyer.style.transform = `translate3d(${(startX - 32).toFixed(1)}px, ${(
        startY -
        32 +
        liftY
      ).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${tilt.toFixed(1)}deg)`;
      requestAnimationFrame(step);
      return;
    }

    const flightElapsed = elapsed - MORPH_MS;
    const rawT = Math.min(1, flightElapsed / FLIGHT_MS);
    // Ease-in-out nhẹ cho chuyển động bay mượt mà
    const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

    // Công thức đường cong Parabol (Quadratic Bezier): B(t) = (1-t)^2 * P0 + 2(1-t)t * P1 + t^2 * P2
    const inv = 1 - t;
    const curX = inv * inv * startX + 2 * inv * t * controlX + t * t * endX;
    const curY = inv * inv * (startY - 12) + 2 * inv * t * controlY + t * t * endY;

    // Thu nhỏ dần từ 1.05 -> 0.25 và xoay vòng cung khi bay về giỏ
    const scale = t < 0.2 ? 1 + 0.08 * (t / 0.2) : 1.08 - (1.08 - 0.25) * ((t - 0.2) / 0.8);
    const rotate = rotationDirection * (t * 360);
    const opacity = t > 0.82 ? Math.max(0.2, 1 - (t - 0.82) / 0.22) : 1;

    flyer.style.opacity = opacity.toFixed(2);
    flyer.style.transform = `translate3d(${(curX - 32).toFixed(1)}px, ${(
      curY - 32
    ).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(1)}deg)`;

    if (elapsed < TOTAL_MS) {
      requestAnimationFrame(step);
    } else {
      // Pha 3: Chạm giỏ hàng -> Xóa phần tử bay & kích hoạt rung/sáng icon giỏ hàng
      flyer.remove();
      const cartIcon = document.getElementById('cart-icon-target');
      if (cartIcon) {
        cartIcon.classList.remove('chibi-cart-target-hit');
        // Force reflow để bấm liên tục nhiều món vẫn nảy lại mỗi lần chạm
        void cartIcon.offsetWidth;
        cartIcon.classList.add('chibi-cart-target-hit');
        setTimeout(() => cartIcon.classList.remove('chibi-cart-target-hit'), 480);
      }
      window.dispatchEvent(new CustomEvent('chibi-cart-hit'));
    }
  }

  requestAnimationFrame(step);
}
