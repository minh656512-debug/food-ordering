import React, { useEffect, useRef, useState } from 'react';

const TAU = Math.PI * 2;
const MOTE_COLORS = ['#FDE68A', '#FBBF24', '#FDE047', '#FED7AA', '#FEF9C3'];
const PETAL_PALETTES = [
  ['#FFFBEB', '#FDE68A', '#F59E0B', '#B45309'],
  ['#FFF7ED', '#FDBA74', '#EA580C', '#9A3412'],
  ['#FEFCE8', '#FDE047', '#D97706', '#92400E']
];

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function createMote(w, h) {
  return {
    x: rand(0, w),
    y: rand(0, h),
    baseVx: rand(-0.18, 0.22),
    baseVy: rand(-0.42, -0.14),
    windVx: 0,
    windVy: 0,
    size: rand(1.4, 3.4),
    phase: rand(0, TAU),
    phaseSpeed: rand(0.02, 0.045),
    alpha: rand(0.35, 0.88),
    color: MOTE_COLORS[Math.floor(Math.random() * MOTE_COLORS.length)]
  };
}

function createPetal(w, h, randomY = true) {
  return {
    x: rand(-20, w + 20),
    y: randomY ? rand(-20, h + 20) : rand(-55, -15),
    baseVx: rand(-0.15, 0.35),
    baseVy: rand(0.38, 0.78),
    windVx: 0,
    windVy: 0,
    size: rand(6, 11),
    rot: rand(0, TAU),
    rotSpeed: rand(-0.02, 0.02),
    flip: rand(0, TAU),
    flipSpeed: rand(0.024, 0.048),
    sway: rand(0, TAU),
    swaySpeed: rand(0.015, 0.03),
    alpha: rand(0.55, 0.88),
    palette: PETAL_PALETTES[Math.floor(Math.random() * PETAL_PALETTES.length)]
  };
}

function createLantern(w, h, randomY = true) {
  const depth = rand(0.55, 1.05);
  return {
    x: rand(w * 0.06, w * 0.94),
    y: randomY ? rand(h * 0.08, h + 40) : h + rand(30, 120),
    baseVy: -rand(0.24, 0.48) * depth,
    windVx: 0,
    depth,
    swayPhase: rand(0, TAU),
    swaySpeed: rand(0.01, 0.022),
    flickerPhase: rand(0, TAU),
    flickerSpeed: rand(0.07, 0.13),
    alpha: clamp(0.45 + (depth - 0.55) * 0.9, 0.45, 0.9)
  };
}

function drawPetal(ctx, p) {
  const s = p.size;
  const flipScale = 0.34 + 0.66 * Math.abs(Math.cos(p.flip));

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.scale(1, flipScale);
  ctx.globalAlpha = p.alpha;

  const grad = ctx.createLinearGradient(-s, -s * 0.5, s, s * 0.5);
  grad.addColorStop(0, p.palette[0]);
  grad.addColorStop(0.4, p.palette[1]);
  grad.addColorStop(0.75, p.palette[2]);
  grad.addColorStop(1, p.palette[3]);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.bezierCurveTo(-s * 0.45, -s * 0.72, s * 0.4, -s * 0.58, s, 0);
  ctx.bezierCurveTo(s * 0.4, s * 0.58, -s * 0.45, s * 0.72, -s, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 251, 235, 0.48)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-s * 0.72, 0);
  ctx.quadraticCurveTo(0, -s * 0.07, s * 0.72, 0);
  ctx.stroke();

  ctx.restore();
}

function drawLantern(ctx, l) {
  const w = 18 * l.depth;
  const h = 24 * l.depth;
  const flicker = 0.88 + 0.12 * Math.sin(l.flickerPhase);
  const tilt = Math.sin(l.swayPhase) * 0.065 + clamp(l.windVx * 0.08, -0.18, 0.18);

  ctx.save();
  ctx.translate(l.x, l.y);
  ctx.rotate(tilt);

  // Hào quang ấm tỏa quanh đèn trời
  const auraR = Math.max(w, h) * 1.95 * flicker;
  const aura = ctx.createRadialGradient(0, h * 0.1, 1, 0, h * 0.1, auraR);
  aura.addColorStop(0, `rgba(253, 224, 71, ${0.34 * l.alpha})`);
  aura.addColorStop(0.45, `rgba(249, 115, 22, ${0.16 * l.alpha})`);
  aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, h * 0.1, auraR, 0, TAU);
  ctx.fill();

  ctx.globalAlpha = l.alpha * flicker;

  // Thân đèn lồng (khung giấy dầu loang sáng từ tâm ngọn lửa dưới lên)
  const topW = w * 0.56;
  const midW = w * 0.62;
  const botW = w * 0.34;
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.5);
  bodyGrad.addColorStop(0, '#9A3412');
  bodyGrad.addColorStop(0.38, '#EA580C');
  bodyGrad.addColorStop(0.74, '#FBBF24');
  bodyGrad.addColorStop(1, '#FFFBEB');

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-topW, -h * 0.42);
  ctx.quadraticCurveTo(0, -h * 0.56, topW, -h * 0.42);
  ctx.quadraticCurveTo(midW, 0, botW, h * 0.46);
  ctx.lineTo(-botW, h * 0.46);
  ctx.quadraticCurveTo(-midW, 0, -topW, -h * 0.42);
  ctx.closePath();
  ctx.fill();

  // Viền nan tre dọc nhẹ tạo cảm giác 3D
  ctx.strokeStyle = 'rgba(124, 45, 18, 0.35)';
  ctx.lineWidth = Math.max(0.6, 0.9 * l.depth);
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.48);
  ctx.lineTo(0, h * 0.46);
  ctx.moveTo(-topW * 0.48, -h * 0.45);
  ctx.quadraticCurveTo(-midW * 0.45, 0, -botW * 0.45, h * 0.46);
  ctx.moveTo(topW * 0.48, -h * 0.45);
  ctx.quadraticCurveTo(midW * 0.45, 0, botW * 0.45, h * 0.46);
  ctx.stroke();

  // Vành đáy đèn & đốm lửa phát sáng
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)';
  ctx.lineWidth = Math.max(0.8, 1.1 * l.depth);
  ctx.beginPath();
  ctx.moveTo(-botW, h * 0.46);
  ctx.lineTo(botW, h * 0.46);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, h * 0.41, Math.max(1.3, 2 * l.depth), 0, TAU);
  ctx.fill();

  ctx.restore();
}

export default function OrdersSpiritCanvas() {
  const canvasRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const isMobile =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const moteCount = isMobile ? 18 : 40;
    const petalCount = isMobile ? 5 : 10;
    const lanternCount = isMobile ? 3 : 6;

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

    const motes = Array.from({ length: moteCount }, () => createMote(width, height));
    const petals = Array.from({ length: petalCount }, () => createPetal(width, height, true));
    const lanterns = Array.from({ length: lanternCount }, () =>
      createLantern(width, height, true)
    );

    const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
    let lastMouse = null;

    const handleMouseMove = (e) => {
      if (isMobile) return;
      const x = e.clientX;
      const y = e.clientY;
      if (lastMouse) {
        mouse.vx = clamp((x - lastMouse.x) * 0.14, -3.5, 3.5);
        mouse.vy = clamp((y - lastMouse.y) * 0.14, -3.5, 3.5);
      }
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;
      lastMouse = { x, y };
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.vx = 0;
      mouse.vy = 0;
      lastMouse = null;
    };

    const applyCursorWind = (item, radius, strength, step) => {
      if (!mouse.active) return;
      const dx = item.x - mouse.x;
      const dy = item.y - mouse.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > radius * radius || distSq < 1) return;

      const dist = Math.sqrt(distSq);
      const falloff = (1 - dist / radius) * strength * step;
      item.windVx += (dx / dist) * falloff + mouse.vx * falloff * 0.45;
      if ('windVy' in item) {
        item.windVy += (dy / dist) * falloff + mouse.vy * falloff * 0.45;
      }
    };

    let rafId = 0;
    let paused = document.hidden;
    let lastTs = performance.now();

    const loop = (now) => {
      if (paused) return;
      const step = Math.min(2.5, Math.max(0.4, (now - lastTs) / 16.67));
      lastTs = now;

      ctx.clearRect(0, 0, width, height);
      mouse.vx *= 0.9;
      mouse.vy *= 0.9;

      // 1. Đèn trời phát sáng trôi chậm từ dưới lên trên
      for (let i = 0; i < lanterns.length; i += 1) {
        const l = lanterns[i];
        l.swayPhase += l.swaySpeed * step;
        l.flickerPhase += l.flickerSpeed * step;
        applyCursorWind(l, 150, 0.12, step);

        l.windVx *= 0.95;
        l.x += (Math.sin(l.swayPhase) * 0.25 + l.windVx) * step;
        l.y += l.baseVy * step;

        if (l.y < -70) {
          lanterns[i] = createLantern(width, height, false);
        } else {
          drawLantern(ctx, l);
        }
      }

      // 2. Đốm linh khí vàng lơ lửng & dạt nhẹ theo gió con trỏ
      for (let i = 0; i < motes.length; i += 1) {
        const m = motes[i];
        m.phase += m.phaseSpeed * step;
        applyCursorWind(m, 140, 0.35, step);

        m.windVx *= 0.94;
        m.windVy *= 0.94;

        m.x += (m.baseVx + Math.sin(m.phase) * 0.26 + m.windVx) * step;
        m.y += (m.baseVy + m.windVy) * step;

        if (m.y < -14) m.y = height + 14;
        if (m.y > height + 14) m.y = -14;
        if (m.x < -14) m.x = width + 14;
        if (m.x > width + 14) m.x = -14;

        const alpha = m.alpha * (0.62 + 0.38 * Math.sin(m.phase * 1.3));
        const glowR = m.size * 3.1;
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, glowR);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.35, m.color);
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, glowR, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 3. Cánh hoa / lá mùa thu xoay nhẹ và bay theo quán tính gió
      for (let i = 0; i < petals.length; i += 1) {
        const p = petals[i];
        p.rot += (p.rotSpeed + p.windVx * 0.015) * step;
        p.flip += p.flipSpeed * step;
        p.sway += p.swaySpeed * step;
        applyCursorWind(p, 150, 0.42, step);

        p.windVx *= 0.94;
        p.windVy *= 0.94;

        p.x += (p.baseVx + Math.sin(p.sway) * 0.55 + p.windVx) * step;
        p.y += (p.baseVy + p.windVy) * step;

        if (p.y > height + 26 || p.x < -40 || p.x > width + 40) {
          petals[i] = createPetal(width, height, false);
        } else {
          drawPetal(ctx, p);
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        lastTs = performance.now();
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('visibilitychange', handleVisibility);

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-10"
      aria-hidden="true"
    />
  );
}
