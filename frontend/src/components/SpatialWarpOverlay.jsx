import React, { useEffect, useRef, useState } from 'react';

const TAU = Math.PI * 2;

export default function SpatialWarpOverlay({ phase = 'idle' }) {
  const canvasRef = useRef(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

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
    if (phase === 'idle' || reducedMotion) return undefined;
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
    window.addEventListener('resize', handleResize);

    // Tâm vòng xoáy bắt đầu gần tay ông đạo sĩ (bên trái trên desktop) rồi dịch vào giữa màn hình
    const initialX = width >= 640 ? width * 0.34 : width * 0.5;
    const initialY = width >= 640 ? height * 0.44 : height * 0.42;
    let centerX = initialX;
    let centerY = initialY;

    // Trạng thái nội suy mượt giữa các pha
    let summonStrength = 0;
    let portalScale = 0;
    let portalAlpha = 0;
    let warpStrength = 0;
    let time = 0;

    // 1. Hạt linh khí hội tụ về tâm (pha summoning & portal)
    const spiritMotes = Array.from({ length: 92 }, (_, idx) => {
      const dist = 120 + Math.random() * Math.max(width, height) * 0.45;
      return {
        angle: (idx / 92) * TAU + Math.random() * 0.4,
        dist,
        prevDist: dist,
        prevAngle: 0,
        speed: 140 + Math.random() * 210,
        spin: (1.5 + Math.random() * 2.1) * (idx % 2 === 0 ? 1 : 0.7),
        size: 1.5 + Math.random() * 2.6,
        hue: idx % 5 === 0 ? '#fef9c3' : idx % 3 === 0 ? '#fb923c' : '#fbbf24'
      };
    });

    // 2. Tia vệt sao/linh khí cho đường hầm siêu tốc (pha warping)
    const warpStreaks = Array.from({ length: 150 }, (_, idx) => {
      const palette = ['#ffffff', '#fef08a', '#fbbf24', '#fb923c', '#d1fae5'];
      return {
        angle: Math.random() * TAU,
        radius: 10 + Math.random() * 240,
        prevRadius: 10,
        speed: 420 + Math.random() * 980,
        width: 1.1 + Math.random() * 2.3,
        color: palette[idx % palette.length],
        alpha: 0.45 + Math.random() * 0.55
      };
    });

    // 3. Vòng xung kích tunnel nở rộng khi warping
    const tunnelRings = Array.from({ length: 7 }, (_, i) => ({
      progress: i / 7
    }));

    let rafId = 0;
    let lastTs = performance.now();

    const drawGlowingRing = (
      cx,
      cy,
      radius,
      rotation,
      strokeColor,
      glowColor,
      lineWidth,
      dash,
      alpha,
      tickCount
    ) => {
      if (radius <= 2 || alpha <= 0.01) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);
      ctx.globalAlpha = alpha;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 16;

      // Vòng chính
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();

      // Vạch cổ văn tiên giới dọc theo vòng
      if (tickCount > 0) {
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(1.2, lineWidth * 0.65);
        for (let i = 0; i < tickCount; i += 1) {
          const a = (i / tickCount) * TAU;
          const inner = radius - (i % 3 === 0 ? 11 : 6);
          const outer = radius + (i % 3 === 0 ? 7 : 3);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const render = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      time += dt;

      const currentPhase = phaseRef.current;

      const targetX =
        currentPhase === 'summoning'
          ? width >= 640
            ? width * 0.34
            : width * 0.5
          : width * 0.5;
      const targetY =
        currentPhase === 'summoning'
          ? width >= 640
            ? height * 0.44
            : height * 0.42
          : height * 0.5;

      centerX += (targetX - centerX) * Math.min(1, dt * 5.2);
      centerY += (targetY - centerY) * Math.min(1, dt * 5.2);

      const targetSummon =
        currentPhase === 'summoning' ? 1 : currentPhase === 'portal' ? 0.8 : 0.15;
      const targetPortalScale =
        currentPhase === 'summoning'
          ? 0.28
          : currentPhase === 'portal'
            ? 1
            : currentPhase === 'warping' || currentPhase === 'flash'
              ? 1.9
              : 0;
      const targetPortalAlpha =
        currentPhase === 'summoning'
          ? 0.55
          : currentPhase === 'portal'
            ? 1
            : currentPhase === 'warping'
              ? 0.68
              : 0.25;
      const targetWarp =
        currentPhase === 'warping' || currentPhase === 'flash' ? 1 : 0;

      summonStrength += (targetSummon - summonStrength) * Math.min(1, dt * 5);
      portalScale += (targetPortalScale - portalScale) * Math.min(1, dt * 4.5);
      portalAlpha += (targetPortalAlpha - portalAlpha) * Math.min(1, dt * 5);
      warpStrength += (targetWarp - warpStrength) * Math.min(1, dt * 6);

      ctx.clearRect(0, 0, width, height);

      const maxDim = Math.hypot(width, height) * 0.56;
      const basePortalRadius = Math.min(width, height) * 0.27;

      // Vùng tối nhẹ tập trung ánh nhìn khi cổng mở & warp
      const backdropAlpha =
        currentPhase === 'warping' || currentPhase === 'flash'
          ? 0.52 * warpStrength
          : currentPhase === 'portal'
            ? 0.28 * portalAlpha
            : 0.12 * summonStrength;

      if (backdropAlpha > 0.01) {
        const vignette = ctx.createRadialGradient(
          centerX,
          centerY,
          basePortalRadius * 0.2,
          centerX,
          centerY,
          maxDim
        );
        vignette.addColorStop(0, `rgba(255, 237, 213, ${backdropAlpha * 0.18})`);
        vignette.addColorStop(0.45, `rgba(120, 53, 15, ${backdropAlpha * 0.45})`);
        vignette.addColorStop(1, `rgba(17, 7, 2, ${backdropAlpha})`);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);
      }

      // 1. Vẽ quầng sáng lõi không gian tại tâm vòng xoáy
      const coreRadius =
        (basePortalRadius * (0.45 + portalScale * 0.72)) *
        (1 + Math.sin(time * 7) * 0.04);
      if (coreRadius > 4) {
        const coreGrad = ctx.createRadialGradient(
          centerX,
          centerY,
          0,
          centerX,
          centerY,
          coreRadius * 1.45
        );
        const coreBoost = currentPhase === 'warping' || currentPhase === 'flash' ? 0.95 : 0.75;
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${coreBoost * portalAlpha})`);
        coreGrad.addColorStop(0.22, `rgba(254, 240, 138, ${0.85 * portalAlpha})`);
        coreGrad.addColorStop(0.5, `rgba(249, 115, 22, ${0.42 * portalAlpha})`);
        coreGrad.addColorStop(0.78, `rgba(209, 250, 229, ${0.18 * portalAlpha})`);
        coreGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius * 1.45, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 2. Tia sáng tỏa ra xung quanh cổng (pha portal & warping)
      if (portalAlpha > 0.05) {
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.globalCompositeOperation = 'lighter';
        const rayCount = 18;
        for (let i = 0; i < rayCount; i += 1) {
          const rayAngle = (i / rayCount) * TAU + time * 0.45;
          const rayLen =
            basePortalRadius *
            portalScale *
            (1.35 + 0.45 * Math.sin(time * 4.5 + i * 1.7));
          const spread = 0.055;
          const rayGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, rayLen);
          rayGrad.addColorStop(0, `rgba(254, 249, 195, ${0.38 * portalAlpha})`);
          rayGrad.addColorStop(0.55, `rgba(251, 146, 60, ${0.16 * portalAlpha})`);
          rayGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rayLen, rayAngle - spread, rayAngle + spread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Các vòng sáng không gian đồng tâm xoay ngược chiều (vàng / cam / trắng ngọc)
      if (portalAlpha > 0.04) {
        const r = basePortalRadius * portalScale;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        drawGlowingRing(
          centerX,
          centerY,
          r * 1.12,
          time * 0.85,
          '#fb923c',
          '#f97316',
          3,
          [24, 14, 8, 14],
          0.78 * portalAlpha,
          24
        );
        drawGlowingRing(
          centerX,
          centerY,
          r * 0.92,
          -time * 1.35,
          '#fef08a',
          '#fbbf24',
          2.6,
          [38, 12],
          0.9 * portalAlpha,
          36
        );
        drawGlowingRing(
          centerX,
          centerY,
          r * 0.72,
          time * 1.9,
          '#ecfdf5',
          '#a7f3d0',
          2.2,
          [18, 10, 4, 10],
          0.85 * portalAlpha,
          16
        );
        drawGlowingRing(
          centerX,
          centerY,
          r * 0.52,
          -time * 2.45,
          '#fbbf24',
          '#f59e0b',
          2.5,
          [14, 8],
          0.92 * portalAlpha,
          12
        );
        drawGlowingRing(
          centerX,
          centerY,
          r * 0.3,
          time * 3.1,
          '#ffffff',
          '#fde68a',
          2,
          [],
          0.95 * portalAlpha,
          0
        );

        ctx.restore();
      }

      // 4. Hạt linh khí vàng xoắn ốc hội tụ về tâm (summoning & portal)
      if (summonStrength > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < spiritMotes.length; i += 1) {
          const m = spiritMotes[i];
          m.prevDist = m.dist;
          m.prevAngle = m.angle;

          const pullRate = currentPhase === 'portal' ? 1.55 : 1.0;
          m.dist -= m.speed * pullRate * dt;
          m.angle += (m.spin + 160 / Math.max(40, m.dist)) * dt;

          if (m.dist <= 12) {
            m.dist = 170 + Math.random() * Math.max(width, height) * 0.42;
            m.prevDist = m.dist;
            m.angle = Math.random() * TAU;
            m.prevAngle = m.angle;
          }

          const x1 = centerX + Math.cos(m.prevAngle) * m.prevDist;
          const y1 = centerY + Math.sin(m.prevAngle) * m.prevDist;
          const x2 = centerX + Math.cos(m.angle) * m.dist;
          const y2 = centerY + Math.sin(m.angle) * m.dist;

          const fadeNearEdge = Math.min(1, m.dist / 36);
          const alpha = summonStrength * fadeNearEdge * 0.85;

          ctx.strokeStyle = m.hue;
          ctx.globalAlpha = alpha * 0.72;
          ctx.lineWidth = m.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(x2, y2, m.size * 0.65, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Đường hầm siêu tốc (Warp Speed Tunnel) phóng từ tâm ra 4 góc (pha warping & flash)
      if (warpStrength > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Vòng hầm không gian lao về phía người xem
        for (let i = 0; i < tunnelRings.length; i += 1) {
          const ring = tunnelRings[i];
          ring.progress = (ring.progress + dt * 1.45) % 1;
          const ease = ring.progress * ring.progress * ring.progress;
          const ringR = 14 + ease * maxDim * 1.15;
          const ringAlpha =
            Math.sin(ring.progress * Math.PI) * 0.55 * warpStrength;
          ctx.strokeStyle = i % 2 === 0 ? '#fde68a' : '#fb923c';
          ctx.globalAlpha = ringAlpha;
          ctx.lineWidth = 1.5 + ease * 5.5;
          ctx.beginPath();
          ctx.arc(centerX, centerY, ringR, 0, TAU);
          ctx.stroke();
        }

        // Các vệt sao / linh khí kéo dài phóng ra 4 góc
        for (let i = 0; i < warpStreaks.length; i += 1) {
          const s = warpStreaks[i];
          s.prevRadius = s.radius;
          const accel = 1 + (s.radius / maxDim) * 5.2;
          s.radius += s.speed * accel * dt;

          if (s.radius > maxDim * 1.15) {
            s.angle = Math.random() * TAU;
            s.radius = 6 + Math.random() * 45;
            s.prevRadius = s.radius;
          }

          const tailLen = Math.max(18, (s.radius - s.prevRadius) * 2.2 + s.radius * 0.14);
          const innerR = Math.max(0, s.radius - tailLen);
          const xStart = centerX + Math.cos(s.angle) * innerR;
          const yStart = centerY + Math.sin(s.angle) * innerR;
          const xEnd = centerX + Math.cos(s.angle) * s.radius;
          const yEnd = centerY + Math.sin(s.angle) * s.radius;

          const grad = ctx.createLinearGradient(xStart, yStart, xEnd, yEnd);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(0.65, s.color);
          grad.addColorStop(1, '#ffffff');

          ctx.globalAlpha = s.alpha * warpStrength;
          ctx.strokeStyle = grad;
          ctx.lineWidth = s.width * (0.8 + (s.radius / maxDim) * 1.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(xStart, yStart);
          ctx.lineTo(xEnd, yEnd);
          ctx.stroke();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [phase !== 'idle', reducedMotion]);

  if (phase === 'idle') return null;

  const showDialogue = phase === 'summoning' || phase === 'portal';
  const isFlash = phase === 'flash';

  return (
    <>
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 z-30 pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Thoại tiên hiệp phát sáng nhẹ phía trên tâm cổng trong pha summoning và portal */}
      <div
        className={`fixed inset-x-0 top-20 sm:top-24 z-[36] flex justify-center px-4 pointer-events-none transition-all duration-500 ease-out ${
          showDialogue
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-3 scale-95'
        }`}
        aria-live="polite"
      >
        <div className="relative px-6 py-3 rounded-full bg-amber-950/55 backdrop-blur-md border border-amber-300/45 shadow-[0_0_32px_rgba(251,191,36,0.45)]">
          <p className="text-center text-sm sm:text-base md:text-lg font-bold tracking-wide text-amber-100 drop-shadow-[0_0_14px_rgba(251,191,36,0.95)]">
            &ldquo;Đăng ký thành công! Theo lão phu xuyên không đến Sơn Môn...&rdquo;
          </p>
        </div>
      </div>

      {/* Pha flash: lớp phủ radial-gradient trắng vàng lóe sáng toàn màn hình */}
      <div
        className={`fixed inset-0 z-50 pointer-events-none transition-opacity duration-[300ms] ease-in ${
          isFlash ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at center, #ffffff 0%, #fef9c3 38%, #fde68a 72%, #fb923c 100%)'
        }}
        aria-hidden="true"
      />
    </>
  );
}
