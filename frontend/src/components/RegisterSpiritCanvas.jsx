import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const MOTE_COLORS = ['#FDE047', '#FBBF24', '#FB923C', '#FEF08A'];
const LEAF_PALETTES = [
  ['#FED7AA', '#F97316', '#C2410C'],
  ['#FDE68A', '#F59E0B', '#B45309'],
  ['#FEF08A', '#FB923C', '#9A3412'],
];

const rand = (min, max) => min + Math.random() * (max - min);

function createMote(w, h) {
  return {
    x: rand(0, w),
    y: rand(0, h),
    vx: rand(-0.2, 0.25),
    vy: rand(-0.48, -0.14),
    size: rand(1.4, 3.2),
    phase: rand(0, Math.PI * 2),
    phaseSpeed: rand(0.015, 0.035),
    alpha: rand(0.35, 0.85),
    color: MOTE_COLORS[Math.floor(Math.random() * MOTE_COLORS.length)],
  };
}

function createLeaf(w, h, randomY = true) {
  return {
    x: rand(-20, w + 20),
    y: randomY ? rand(-20, h + 20) : rand(-50, -14),
    vx: rand(-0.18, 0.35),
    vy: rand(0.45, 0.95),
    size: rand(6.5, 11.5),
    rot: rand(0, Math.PI * 2),
    rotSpeed: rand(-0.025, 0.025),
    flip: rand(0, Math.PI * 2),
    flipSpeed: rand(0.025, 0.05),
    sway: rand(0, Math.PI * 2),
    swaySpeed: rand(0.015, 0.03),
    alpha: rand(0.55, 0.85),
    palette: LEAF_PALETTES[Math.floor(Math.random() * LEAF_PALETTES.length)],
  };
}

function drawLeaf(ctx, leaf) {
  const s = leaf.size;
  const scaleY = 0.35 + 0.65 * Math.abs(Math.cos(leaf.flip));
  ctx.save();
  ctx.translate(leaf.x, leaf.y);
  ctx.rotate(leaf.rot);
  ctx.scale(1, scaleY);
  ctx.globalAlpha = leaf.alpha;

  const grad = ctx.createLinearGradient(-s, -s * 0.5, s, s * 0.5);
  grad.addColorStop(0, leaf.palette[0]);
  grad.addColorStop(0.55, leaf.palette[1]);
  grad.addColorStop(1, leaf.palette[2]);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.bezierCurveTo(-s * 0.4, -s * 0.68, s * 0.4, -s * 0.55, s, 0);
  ctx.bezierCurveTo(s * 0.4, s * 0.55, -s * 0.4, s * 0.68, -s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const RegisterSpiritCanvas = forwardRef(function RegisterSpiritCanvas(_, ref) {
  const canvasRef = useRef(null);
  const burstsRef = useRef([]);

  useImperativeHandle(ref, () => ({
    burstAt(x, y) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) return;

      for (let i = 0; i < 42; i += 1) {
        const angle = (Math.PI * 2 * i) / 42 + rand(-0.18, 0.18);
        const speed = rand(2.2, 8.8);
        burstsRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: rand(2, 4.6),
          life: 0,
          maxLife: rand(36, 66),
          color: MOTE_COLORS[Math.floor(Math.random() * MOTE_COLORS.length)],
        });
      }
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const isMobile = window.innerWidth < 768;
    const moteCount = isMobile ? 20 : 42;
    const leafCount = isMobile ? 5 : 9;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const motes = Array.from({ length: moteCount }, () => createMote(width, height));
    const leaves = Array.from({ length: leafCount }, () => createLeaf(width, height, true));

    let mouse = null;
    let windX = 0;

    const onMouseMove = (e) => {
      if (mouse) {
        const dx = e.clientX - mouse.x;
        windX = Math.max(-1.8, Math.min(1.8, dx * 0.04));
      }
      mouse = { x: e.clientX, y: e.clientY };
    };

    let rafId = 0;
    let paused = document.hidden;

    const loop = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);
      windX *= 0.94;

      // Hạt linh khí vàng cam trôi nhẹ
      for (let i = 0; i < motes.length; i += 1) {
        const m = motes[i];
        m.phase += m.phaseSpeed;
        m.x += m.vx + Math.sin(m.phase) * 0.3 + windX * 0.35;
        m.y += m.vy;

        if (m.y < -12) m.y = height + 12;
        if (m.x < -12) m.x = width + 12;
        if (m.x > width + 12) m.x = -12;

        const alpha = m.alpha * (0.65 + 0.35 * Math.sin(m.phase * 1.4));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = m.color;
        ctx.shadowColor = '#F59E0B';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Lá vàng thu rơi nhẹ theo luồng gió chuột
      for (let i = 0; i < leaves.length; i += 1) {
        const l = leaves[i];
        l.rot += l.rotSpeed + windX * 0.015;
        l.flip += l.flipSpeed;
        l.sway += l.swaySpeed;
        l.x += l.vx + Math.sin(l.sway) * 0.55 + windX * 0.65;
        l.y += l.vy;

        if (l.y > height + 24 || l.x < -40 || l.x > width + 40) {
          leaves[i] = createLeaf(width, height, false);
        } else {
          drawLeaf(ctx, l);
        }
      }

      // Hạt nổ sáng khi click vào Quả cầu linh khí
      const bursts = burstsRef.current;
      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        const b = bursts[i];
        b.life += 1;
        b.vx *= 0.94;
        b.vy = b.vy * 0.94 + 0.04;
        b.x += b.vx;
        b.y += b.vy;

        const t = b.life / b.maxLife;
        if (t >= 1) {
          bursts.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.95;
        ctx.fillStyle = b.color;
        ctx.shadowColor = '#FDE047';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * (1 - t * 0.45), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-10"
      aria-hidden="true"
    />
  );
});

export default RegisterSpiritCanvas;
