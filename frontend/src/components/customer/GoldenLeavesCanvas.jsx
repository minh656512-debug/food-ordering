import React, { useEffect, useRef } from 'react';

const MAX_LEAVES = 20;

const GOLD_PALETTES = [
  ['#fffbeb', '#fde68a', '#f59e0b', '#b45309'],
  ['#fef9c3', '#fcd34d', '#d97706', '#92400e'],
  ['#fff7ed', '#fed7aa', '#fbbf24', '#b45309']
];

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

function createAmbientLeaf(w, h, randomY = true) {
  const palette = GOLD_PALETTES[Math.floor(Math.random() * GOLD_PALETTES.length)];
  return {
    kind: 'ambient',
    x: rand(-20, w + 20),
    y: randomY ? rand(-20, h + 20) : rand(-60, -14),
    vx: rand(-0.28, 0.42),
    vy: rand(0.38, 0.82),
    size: rand(7.5, 13.5),
    rotation: rand(0, Math.PI * 2),
    rotSpeed: rand(-0.022, 0.022),
    flipPhase: rand(0, Math.PI * 2),
    flipSpeed: rand(0.025, 0.052),
    swayPhase: rand(0, Math.PI * 2),
    swaySpeed: rand(0.012, 0.026),
    swayAmp: rand(0.25, 0.65),
    alpha: rand(0.55, 0.88),
    palette
  };
}

function createTrailLeaf(x, y, dx, dy) {
  const palette = GOLD_PALETTES[Math.floor(Math.random() * GOLD_PALETTES.length)];
  return {
    kind: 'trail',
    x: x + rand(-6, 6),
    y: y + rand(-6, 6),
    vx: clamp(dx * 0.13, -3.2, 3.2) + rand(-0.65, 0.65),
    vy: clamp(dy * 0.09, -2.2, 1.8) + rand(-0.35, 0.45),
    size: rand(6, 10.5),
    rotation: rand(0, Math.PI * 2),
    rotSpeed: rand(-0.065, 0.065),
    flipPhase: rand(0, Math.PI * 2),
    flipSpeed: rand(0.055, 0.11),
    swayPhase: rand(0, Math.PI * 2),
    swaySpeed: rand(0.03, 0.055),
    swayAmp: rand(0.25, 0.55),
    age: 0,
    maxAge: rand(120, 195), // ~2.0 - 3.2 giây ở 60fps
    baseAlpha: rand(0.75, 0.96),
    palette
  };
}

function drawGoldenLeaf(ctx, leaf, opacity) {
  if (opacity <= 0.01) return;
  const s = leaf.size;
  const flipScale = 0.34 + 0.66 * Math.abs(Math.cos(leaf.flipPhase));

  ctx.save();
  ctx.translate(leaf.x, leaf.y);
  ctx.rotate(leaf.rotation);
  ctx.scale(1, flipScale);
  ctx.globalAlpha = opacity;

  // Metallic gold gradient dọc thân lá
  const grad = ctx.createLinearGradient(-s, -s * 0.6, s, s * 0.6);
  grad.addColorStop(0, leaf.palette[0]);
  grad.addColorStop(0.32, leaf.palette[1]);
  grad.addColorStop(0.72, leaf.palette[2]);
  grad.addColorStop(1, leaf.palette[3]);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  ctx.bezierCurveTo(-s * 0.45, -s * 0.72, s * 0.42, -s * 0.62, s, 0);
  ctx.bezierCurveTo(s * 0.42, s * 0.62, -s * 0.45, s * 0.72, -s, 0);
  ctx.closePath();
  ctx.fill();

  // Gân lá ánh sáng tinh tế tạo độ bóng kim loại
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.62)';
  ctx.lineWidth = Math.max(0.6, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(-s * 0.78, 0);
  ctx.quadraticCurveTo(0, -s * 0.08, s * 0.78, 0);
  ctx.stroke();

  // Chấm lấp lánh nhẹ ở cạnh lá khi nghiêng bắt sáng
  if (flipScale > 0.78) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(-s * 0.2, -s * 0.14, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export default function GoldenLeavesCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const isCoarsePointer =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const ambientCount = isCoarsePointer ? 5 : 7;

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

    const leaves = Array.from({ length: ambientCount }, () =>
      createAmbientLeaf(width, height, true)
    );

    let lastMouse = null;
    let lastSpawnTime = 0;

    const handleMouseMove = (e) => {
      if (isCoarsePointer) return;
      const now = performance.now();
      const x = e.clientX;
      const y = e.clientY;

      if (!lastMouse) {
        lastMouse = { x, y };
        return;
      }

      const dx = x - lastMouse.x;
      const dy = y - lastMouse.y;
      const dist = Math.hypot(dx, dy);
      lastMouse = { x, y };

      if (dist < 6 || now - lastSpawnTime < 65) return;
      lastSpawnTime = now;

      const spawnCount = dist > 28 ? 2 : 1;
      for (let i = 0; i < spawnCount; i += 1) {
        if (leaves.length >= MAX_LEAVES) {
          const oldestTrailIdx = leaves.findIndex((l) => l.kind === 'trail');
          if (oldestTrailIdx !== -1) {
            leaves.splice(oldestTrailIdx, 1);
          } else {
            break;
          }
        }
        leaves.push(createTrailLeaf(x, y, dx, dy));
      }
    };

    let rafId = 0;
    let paused = document.hidden;

    const tick = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = leaves.length - 1; i >= 0; i -= 1) {
        const leaf = leaves[i];
        leaf.rotation += leaf.rotSpeed;
        leaf.flipPhase += leaf.flipSpeed;
        leaf.swayPhase += leaf.swaySpeed;

        if (leaf.kind === 'ambient') {
          leaf.x += leaf.vx + Math.sin(leaf.swayPhase) * leaf.swayAmp;
          leaf.y += leaf.vy;

          if (leaf.y > height + 26 || leaf.x < -45 || leaf.x > width + 45) {
            leaves[i] = createAmbientLeaf(width, height, false);
          }

          drawGoldenLeaf(ctx, leaf, leaf.alpha);
        } else {
          leaf.age += 1;
          leaf.vx *= 0.978;
          leaf.vy = Math.min(leaf.vy + 0.022, 1.35);
          leaf.x += leaf.vx + Math.sin(leaf.swayPhase) * leaf.swayAmp;
          leaf.y += leaf.vy;

          const progress = leaf.age / leaf.maxAge;
          if (progress >= 1 || leaf.y > height + 30) {
            leaves.splice(i, 1);
            continue;
          }

          const fadeIn = Math.min(1, progress / 0.12);
          const fadeOut = progress > 0.35 ? 1 - (progress - 0.35) / 0.65 : 1;
          const opacity = Math.max(0, leaf.baseAlpha * fadeIn * fadeOut);
          drawGoldenLeaf(ctx, leaf, opacity);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-20"
      aria-hidden="true"
    />
  );
}
