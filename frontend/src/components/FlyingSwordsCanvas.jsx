import React, { useEffect, useRef, useState } from 'react';

const TAU = Math.PI * 2;
const IDLE_DELAY_MS = 600;
const MAX_SPARKS = 52;

const SWORD_SPECS = [
  {
    scale: 1.08,
    lerp: 0.14,
    alpha: 0.98,
    orbitRx: 44,
    orbitRy: 32,
    orbitTilt: 0.25,
    orbitSpeed: 1.75,
    orbitPhase: 0,
    followDist: 18,
    weaveAmp: 12,
    weaveFreq: 3.1,
    trailLen: 18,
    trailWidth: 4.2
  },
  {
    scale: 0.92,
    lerp: 0.105,
    alpha: 0.88,
    orbitRx: 60,
    orbitRy: 44,
    orbitTilt: -0.32,
    orbitSpeed: -1.45,
    orbitPhase: Math.PI * 0.55,
    followDist: 42,
    weaveAmp: 18,
    weaveFreq: 2.6,
    trailLen: 16,
    trailWidth: 3.4
  },
  {
    scale: 0.82,
    lerp: 0.082,
    alpha: 0.78,
    orbitRx: 72,
    orbitRy: 52,
    orbitTilt: 0.48,
    orbitSpeed: 1.25,
    orbitPhase: Math.PI * 1.15,
    followDist: 58,
    weaveAmp: 22,
    weaveFreq: 2.2,
    trailLen: 15,
    trailWidth: 2.8
  },
  {
    scale: 0.68,
    lerp: 0.06,
    alpha: 0.62,
    orbitRx: 86,
    orbitRy: 62,
    orbitTilt: -0.5,
    orbitSpeed: -1.05,
    orbitPhase: Math.PI * 1.7,
    followDist: 74,
    weaveAmp: 26,
    weaveFreq: 1.85,
    trailLen: 14,
    trailWidth: 2.2
  }
];

function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI * 3) % TAU) - Math.PI;
  if (diff < -Math.PI) diff += TAU;
  return current + diff * factor;
}

function drawSwordTrail(ctx, sword, globalAlpha) {
  const pts = sword.trail;
  if (pts.length < 2) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < pts.length; i += 1) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const t = i / (pts.length - 1); // 0 ở đuôi mờ -> 1 ở sát kiếm
    const width = Math.max(0.5, sword.trailWidth * t * t);
    const alpha = t * t * 0.52 * sword.alpha * globalAlpha;

    if (alpha <= 0.008) continue;

    const grad = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
    grad.addColorStop(0, `rgba(245, 158, 11, ${alpha * 0.65})`);
    grad.addColorStop(0.55, `rgba(253, 224, 71, ${alpha})`);
    grad.addColorStop(1, `rgba(255, 251, 235, ${alpha * 0.95})`);

    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFlyingSword(ctx, sword, globalAlpha) {
  const s = sword.scale;
  ctx.save();
  ctx.translate(sword.x, sword.y);
  ctx.rotate(sword.angle);
  ctx.scale(s, s);
  ctx.globalAlpha = sword.alpha * globalAlpha;

  // Hào quang vàng ấm bao quanh thân phi kiếm
  ctx.shadowColor = '#F59E0B';
  ctx.shadowBlur = 12 * s;

  // 1. Lưỡi kiếm thuôn nhọn 2 cạnh sắc sảo (trắng ngọc -> vàng nhạt)
  const bladeGrad = ctx.createLinearGradient(-4, -3, 28, 3);
  bladeGrad.addColorStop(0, '#FEF08A');
  bladeGrad.addColorStop(0.38, '#FFFBEB');
  bladeGrad.addColorStop(0.75, '#FFFFFF');
  bladeGrad.addColorStop(1, '#FEF08A');

  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-4, -2.5);
  ctx.lineTo(18.5, -2.1);
  ctx.lineTo(28.5, 0);
  ctx.lineTo(18.5, 2.1);
  ctx.lineTo(-4, 2.5);
  ctx.closePath();
  ctx.fill();

  // Cạnh sáng mảnh của lưỡi kiếm
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Đường sống kiếm giữa thân
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-3.2, 0);
  ctx.lineTo(24.5, 0);
  ctx.stroke();

  // Ánh bóng phản chiếu nửa trên sống kiếm
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.beginPath();
  ctx.moveTo(-3.2, 0);
  ctx.lineTo(24.5, 0);
  ctx.lineTo(18.5, -1.9);
  ctx.lineTo(-3.5, -2.2);
  ctx.closePath();
  ctx.fill();

  // 2. Chắn kiếm (hilt guard) dáng cánh cổ trang màu vàng đồng - cam
  ctx.shadowColor = '#EA580C';
  ctx.shadowBlur = 6 * s;
  const guardGrad = ctx.createLinearGradient(-7, -8, -2, 8);
  guardGrad.addColorStop(0, '#FDE68A');
  guardGrad.addColorStop(0.45, '#F59E0B');
  guardGrad.addColorStop(0.8, '#EA580C');
  guardGrad.addColorStop(1, '#9A3412');

  ctx.fillStyle = guardGrad;
  ctx.beginPath();
  ctx.moveTo(-2.5, -7.2);
  ctx.quadraticCurveTo(-5.2, -3.2, -3.6, 0);
  ctx.quadraticCurveTo(-5.2, 3.2, -2.5, 7.2);
  ctx.lineTo(-6.2, 4.4);
  ctx.quadraticCurveTo(-7.6, 0, -6.2, -4.4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 0.55;
  ctx.stroke();

  // 3. Chuôi kiếm màu vàng đồng cổ trang
  ctx.shadowBlur = 0;
  const hiltGrad = ctx.createLinearGradient(-14.5, 0, -6.2, 0);
  hiltGrad.addColorStop(0, '#9A3412');
  hiltGrad.addColorStop(0.5, '#D97706');
  hiltGrad.addColorStop(1, '#F59E0B');

  ctx.fillStyle = hiltGrad;
  ctx.beginPath();
  ctx.moveTo(-6.2, -1.55);
  ctx.lineTo(-14.2, -1.25);
  ctx.lineTo(-14.2, 1.25);
  ctx.lineTo(-6.2, 1.55);
  ctx.closePath();
  ctx.fill();

  // Vòng quấn chuôi mảnh
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.72)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-8.8, -1.45);
  ctx.lineTo(-8.8, 1.45);
  ctx.moveTo(-11.6, -1.35);
  ctx.lineTo(-11.6, 1.35);
  ctx.stroke();

  // 4. Linh châu phát sáng ở đuôi kiếm
  const gemX = -16.2;
  const gemAura = ctx.createRadialGradient(gemX, 0, 0.3, gemX, 0, 5.2);
  gemAura.addColorStop(0, '#FFFFFF');
  gemAura.addColorStop(0.32, '#FDE047');
  gemAura.addColorStop(0.68, 'rgba(249, 115, 22, 0.55)');
  gemAura.addColorStop(1, 'rgba(245, 158, 11, 0)');

  ctx.fillStyle = gemAura;
  ctx.beginPath();
  ctx.arc(gemX, 0, 5.2, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.arc(gemX, 0, 1.65, 0, TAU);
  ctx.fill();

  ctx.restore();
}

export default function FlyingSwordsCanvas() {
  const canvasRef = useRef(null);

  const [disabled, setDisabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return coarse || reduced;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mqCoarse = window.matchMedia('(pointer: coarse)');
    const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setDisabled(mqCoarse.matches || mqReduced.matches);
    mqCoarse.addEventListener?.('change', update);
    mqReduced.addEventListener?.('change', update);
    return () => {
      mqCoarse.removeEventListener?.('change', update);
      mqReduced.removeEventListener?.('change', update);
    };
  }, []);

  useEffect(() => {
    if (disabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();

    const startX = width * 0.5;
    const startY = height * 0.45;

    const pointer = {
      x: startX,
      y: startY,
      hasMoved: false,
      inWindow: false,
      lastMoveTime: 0
    };

    const swords = SWORD_SPECS.map((spec, idx) => {
      const a = spec.orbitPhase;
      const sx = startX + Math.cos(a) * spec.orbitRx;
      const sy = startY + Math.sin(a) * spec.orbitRy;
      return {
        ...spec,
        id: idx,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        angle: a + Math.PI * 0.5,
        trail: [],
        sparkCooldown: Math.random() * 0.08
      };
    });

    const sparks = [];

    const handleMouseMove = (e) => {
      const now = performance.now();
      if (!pointer.hasMoved) {
        // Khởi tạo đàn kiếm tỏa nhẹ quanh điểm chuột đầu tiên để tránh giật từ xa
        for (let i = 0; i < swords.length; i += 1) {
          const sw = swords[i];
          const initAngle = sw.orbitPhase;
          sw.x = e.clientX + Math.cos(initAngle) * sw.orbitRx * 1.15;
          sw.y = e.clientY + Math.sin(initAngle) * sw.orbitRy * 1.15;
          sw.trail = [];
        }
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.hasMoved = true;
      pointer.inWindow = true;
      pointer.lastMoveTime = now;
    };

    const handleMouseLeave = () => {
      pointer.inWindow = false;
    };

    let rafId = 0;
    let paused = document.hidden;
    let lastTs = performance.now();
    let elapsed = 0;
    let globalAlpha = 0;
    let orbitBlend = 0;

    const render = (now) => {
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      const frameScale = dt * 60;
      lastTs = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // Mờ dần vào khi chuột lần đầu vào màn hình và giảm nhẹ khi rời cửa sổ
      const targetVisibility = pointer.hasMoved ? (pointer.inWindow ? 1 : 0.35) : 0;
      globalAlpha += (targetVisibility - globalAlpha) * Math.min(1, dt * 5.5);

      if (globalAlpha > 0.01) {
        const isIdle = now - pointer.lastMoveTime > IDLE_DELAY_MS;
        const targetOrbit = isIdle ? 1 : 0;
        orbitBlend += (targetOrbit - orbitBlend) * Math.min(1, dt * 3.8);

        // Cập nhật và vẽ 4 thanh phi kiếm (vẽ từ xa -> gần để kiếm gần nổi lên trước)
        for (let i = swords.length - 1; i >= 0; i -= 1) {
          const sw = swords[i];

          // Vị trí lượn vòng tròn (orbit) khi dừng chuột
          const theta = sw.orbitPhase + elapsed * sw.orbitSpeed;
          const ox = Math.cos(theta) * sw.orbitRx;
          const oy = Math.sin(theta) * sw.orbitRy;
          const cosT = Math.cos(sw.orbitTilt);
          const sinT = Math.sin(sw.orbitTilt);
          const orbitTargetX = pointer.x + (ox * cosT - oy * sinT);
          const orbitTargetY = pointer.y + (ox * sinT + oy * cosT);

          // Vị trí bám đuổi uyển chuyển khi di chuyển chuột
          const weavePhase = elapsed * sw.weaveFreq + sw.orbitPhase;
          const followTargetX =
            pointer.x + Math.cos(weavePhase) * sw.followDist * 0.55 + Math.sin(weavePhase * 1.4) * sw.weaveAmp;
          const followTargetY =
            pointer.y + Math.sin(weavePhase) * sw.followDist * 0.55 + Math.cos(weavePhase * 1.1) * sw.weaveAmp;

          const targetX = followTargetX * (1 - orbitBlend) + orbitTargetX * orbitBlend;
          const targetY = followTargetY * (1 - orbitBlend) + orbitTargetY * orbitBlend;

          // Nội suy mượt độc lập tần số quét màn hình
          const factor = 1 - Math.pow(1 - sw.lerp, frameScale);
          const prevX = sw.x;
          const prevY = sw.y;

          sw.x += (targetX - sw.x) * factor;
          sw.y += (targetY - sw.y) * factor;

          const vx = sw.x - prevX;
          const vy = sw.y - prevY;
          sw.vx = vx;
          sw.vy = vy;

          const speed = Math.hypot(vx, vy);
          if (speed > 0.08) {
            const desiredAngle = Math.atan2(vy, vx);
            sw.angle = lerpAngle(sw.angle, desiredAngle, Math.min(1, dt * 16));
          }

          // Ghi điểm đuôi kiếm để vẽ dải lụa kiếm khí uốn lượn
          const tailOffset = 14 * sw.scale;
          const tailX = sw.x - Math.cos(sw.angle) * tailOffset;
          const tailY = sw.y - Math.sin(sw.angle) * tailOffset;

          sw.trail.push({ x: tailX, y: tailY });
          if (sw.trail.length > sw.trailLen) {
            sw.trail.shift();
          }

          // Tỏa các hạt linh khí nhỏ li ti dọc đường kiếm bay
          sw.sparkCooldown -= dt;
          if (sw.sparkCooldown <= 0 && speed > 0.45 && sparks.length < MAX_SPARKS) {
            sw.sparkCooldown = 0.045 + Math.random() * 0.065;
            const spread = (Math.random() - 0.5) * 7 * sw.scale;
            const perpAngle = sw.angle + Math.PI * 0.5;
            sparks.push({
              x: tailX + Math.cos(perpAngle) * spread,
              y: tailY + Math.sin(perpAngle) * spread,
              vx: -vx * 0.14 + (Math.random() - 0.5) * 0.7,
              vy: -vy * 0.14 + (Math.random() - 0.5) * 0.7 - 0.25,
              size: (0.9 + Math.random() * 1.5) * sw.scale,
              life: 0,
              maxLife: 0.42 + Math.random() * 0.36,
              color: Math.random() > 0.4 ? '#FEF08A' : '#F59E0B'
            });
          }

          drawSwordTrail(ctx, sw, globalAlpha);
          drawFlyingSword(ctx, sw, globalAlpha);
        }

        // Vẽ và cập nhật hạt linh khí nhỏ li ti mờ dần
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * frameScale;
          sp.y += sp.vy * frameScale;
          sp.vx *= 0.96;
          sp.vy *= 0.96;

          const p = 1 - sp.life / sp.maxLife;
          ctx.globalAlpha = p * p * 0.85 * globalAlpha;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * (0.45 + p * 0.55), 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTs = performance.now();
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(render);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('visibilitychange', handleVisibility);

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-40"
      aria-hidden="true"
    />
  );
}
