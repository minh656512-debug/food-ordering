import React, { useEffect, useRef } from 'react';

const MOTE_COLORS = ['#FDE047', '#FEF08A', '#FFFBEB'];

const rand = (min, max) => min + Math.random() * (max - min);

function createParticle(width, height, initial = true) {
  const cx = width / 2;
  const cy = height / 2;
  const angle = rand(0, Math.PI * 2);
  const maxDist = Math.hypot(cx, cy) * 1.1;
  const radius = initial ? rand(18, maxDist) : rand(6, 48);

  return {
    angle,
    radius,
    x: cx + Math.cos(angle) * radius,
    y: cy + Math.sin(angle) * radius,
    prevX: cx + Math.cos(angle) * radius,
    prevY: cy + Math.sin(angle) * radius,
    driftX: rand(-0.22, 0.22),
    driftY: rand(-0.55, -0.18),
    swayPhase: rand(0, Math.PI * 2),
    swaySpeed: rand(0.012, 0.03),
    size: rand(1.3, 3.2),
    color: MOTE_COLORS[Math.floor(Math.random() * MOTE_COLORS.length)],
    alpha: rand(0.42, 0.92),
    speedMul: rand(0.8, 1.55),
  };
}

function createRuneRing(maxRadius) {
  return {
    radius: rand(12, 26),
    maxRadius,
    rotA: rand(0, Math.PI * 2),
    rotB: rand(0, Math.PI * 2),
    speedA: rand(0.012, 0.024) * (Math.random() > 0.5 ? 1 : -1),
    speedB: rand(0.016, 0.03) * (Math.random() > 0.5 ? -1 : 1),
    spokes: Math.random() > 0.5 ? 12 : 8,
    color: Math.random() > 0.4 ? '#FDE047' : '#FEF08A',
  };
}

function drawRuneCircle(ctx, cx, cy, ring, warpFactor) {
  const progress = ring.radius / ring.maxRadius;
  if (progress >= 1) return;

  // Hiện rõ dần từ tâm và mờ dần khi lao sát viền màn hình
  const alpha = Math.sin(Math.min(1, progress) * Math.PI) * (0.42 + warpFactor * 0.4);
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;

  // Vòng phù văn ngoài (nét đứt xoay tròn)
  ctx.save();
  ctx.rotate(ring.rotA);
  ctx.strokeStyle = ring.color;
  ctx.lineWidth = 1.2 + progress * (1.2 + warpFactor * 1.4);
  ctx.shadowColor = '#FDE047';
  ctx.shadowBlur = 10 + warpFactor * 10;
  ctx.setLineDash([Math.max(8, ring.radius * 0.14), Math.max(6, ring.radius * 0.09)]);
  ctx.beginPath();
  ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
  ctx.stroke();

  // Các điểm phù văn đối xứng trên vành
  ctx.setLineDash([]);
  const step = (Math.PI * 2) / ring.spokes;
  for (let i = 0; i < ring.spokes; i += 1) {
    const a = i * step;
    const rx = Math.cos(a) * ring.radius;
    const ry = Math.sin(a) * ring.radius;
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(rx, ry, 1.5 + progress * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Vòng trận pháp trong xoay ngược chiều
  ctx.save();
  ctx.rotate(ring.rotB);
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 0.9 + progress * 0.8;
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, ring.radius * 0.74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

export default function SpiritTunnelCanvas({ active = false, warpSpeed = false }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ active, warpSpeed });

  useEffect(() => {
    stateRef.current = { active, warpSpeed };
  }, [active, warpSpeed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const isMobile = window.innerWidth < 768;
    const particleCount = isMobile ? 32 : 64;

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

    const particles = Array.from({ length: particleCount }, () =>
      createParticle(width, height, true)
    );
    const rings = [];
    let lastRingAt = 0;
    let warpFactor = 0;
    let rafId = 0;
    let hidden = document.hidden;

    const loop = (now) => {
      if (hidden) return;
      const { active: isActive, warpSpeed: isWarp } = stateRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const maxRadius = Math.hypot(cx, cy) * 1.18;

      const targetWarp = isWarp ? 1 : isActive ? 0.35 : 0;
      warpFactor += (targetWarp - warpFactor) * 0.07;

      ctx.clearRect(0, 0, width, height);

      // Sinh vòng tròn trận pháp khi cổng kích hoạt hoặc đang bay trong thông đạo
      if (isActive || isWarp) {
        const interval = isWarp ? 120 : 280;
        if (now - lastRingAt > interval && rings.length < 14) {
          rings.push(createRuneRing(maxRadius));
          lastRingAt = now;
        }
      }

      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.rotA += ring.speedA * (1 + warpFactor * 1.8);
        ring.rotB += ring.speedB * (1 + warpFactor * 1.8);
        const expansion = (isWarp ? 7.5 : 2.6) + ring.radius * (isWarp ? 0.048 : 0.018);
        ring.radius += expansion;
        if (ring.radius >= ring.maxRadius) {
          rings.splice(i, 1);
          continue;
        }
        drawRuneCircle(ctx, cx, cy, ring, warpFactor);
      }

      // Cập nhật & vẽ hạt linh khí (trôi nhẹ lúc idle, kéo vệt warp-speed lúc bay xuyên thông đạo)
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.swayPhase += p.swaySpeed;

        if (!isActive && !isWarp && warpFactor < 0.05) {
          p.x += p.driftX + Math.sin(p.swayPhase) * 0.28;
          p.y += p.driftY;

          if (p.y < -16) p.y = height + 16;
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;

          const twinkle = 0.72 + 0.28 * Math.sin(p.swayPhase * 1.6);
          ctx.save();
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.fillStyle = p.color;
          ctx.shadowColor = '#FDE047';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          p.prevX = p.x;
          p.prevY = p.y;

          const radialBoost = (isWarp ? 12 : 3.2) + (p.radius / maxRadius) * (isWarp ? 26 : 6.5);
          p.radius += radialBoost * p.speedMul * (0.45 + warpFactor);
          p.x = cx + Math.cos(p.angle) * p.radius;
          p.y = cy + Math.sin(p.angle) * p.radius;

          if (p.radius > maxRadius) {
            const fresh = createParticle(width, height, false);
            particles[i] = fresh;
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.min(1, p.alpha * (0.55 + (p.radius / maxRadius) * 0.55));
          ctx.strokeStyle = p.color;
          ctx.shadowColor = '#FDE047';
          ctx.shadowBlur = isWarp ? 12 : 8;
          ctx.lineCap = 'round';
          ctx.lineWidth = p.size * (isWarp ? 1.15 : 0.95);
          ctx.beginPath();
          ctx.moveTo(p.prevX, p.prevY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    const handleVisibility = () => {
      hidden = document.hidden;
      if (!hidden) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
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
