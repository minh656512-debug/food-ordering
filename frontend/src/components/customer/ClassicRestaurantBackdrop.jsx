import React, { useEffect, useRef } from 'react';

/**
 * Không gian nền nhà hàng cổ điển 3D (Parallax theo chuột)
 * + Lớp Canvas lá vàng ánh kim bay theo đường di chuyển chuột (Golden Leaves Trail).
 * Đặt ở z-0 (background) và z-[1] (lá vàng), luôn nằm dưới các thẻ UI (z-10+).
 */
export default function ClassicRestaurantBackdrop() {
  const bgRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let animId = null;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let isMobile = width < 768;

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      isMobile = width < 768;
    };
    window.addEventListener('resize', handleResize);

    // Tọa độ chuột cho Parallax nhẹ và vận tốc cho lá vàng
    const mouse = {
      targetX: 0,
      targetY: 0,
      curX: 0,
      curY: 0,
      lastRawX: width / 2,
      lastRawY: height / 2,
      lastSpawnTime: 0
    };

    const MAX_LEAVES = 18;
    const leaves = [];

    function spawnGoldenLeaf(x, y, vx, vy) {
      if (isMobile) return;
      if (leaves.length >= MAX_LEAVES) {
        leaves.shift();
      }
      const durationMs = 1500 + Math.random() * 1000; // 1.5s - 2.5s
      leaves.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.max(-3.2, Math.min(3.2, vx * 0.14)) + (Math.random() - 0.5) * 0.9,
        vy: Math.max(-2.2, Math.min(2.2, vy * 0.1)) + 0.35 + Math.random() * 0.45,
        size: 7 + Math.random() * 6.5,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.075,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 0.045 + Math.random() * 0.055,
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: 0.04 + Math.random() * 0.03,
        bornAt: performance.now(),
        lifeMs: durationMs,
        tone: Math.random()
      });
    }

    const handleMouseMove = (e) => {
      if (isMobile) return;
      const vx = e.clientX - mouse.lastRawX;
      const vy = e.clientY - mouse.lastRawY;
      mouse.lastRawX = e.clientX;
      mouse.lastRawY = e.clientY;

      mouse.targetX = (e.clientX / width - 0.5) * 2;
      mouse.targetY = (e.clientY / height - 0.5) * 2;

      const speed = Math.hypot(vx, vy);
      const now = performance.now();
      // Giới hạn tần suất sinh lá (~85ms) để tinh tế và giữ tối đa 15-18 lá trên màn hình
      if (speed > 4 && now - mouse.lastSpawnTime > 85) {
        mouse.lastSpawnTime = now;
        spawnGoldenLeaf(e.clientX, e.clientY, vx, vy);
        if (speed > 28 && leaves.length < MAX_LEAVES - 1) {
          spawnGoldenLeaf(e.clientX, e.clientY, vx * 0.7, vy * 0.7);
        }
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // Vẽ 1 chiếc lá vàng ánh kim mềm mại có sống lá
    function drawGoldenLeaf(c, size, flipVal, alpha, tone) {
      const scaleY = Math.max(0.24, Math.abs(Math.cos(flipVal)));
      c.save();
      c.scale(1, scaleY);

      const grad = c.createLinearGradient(-size, -size * 0.5, size, size * 0.5);
      if (tone > 0.5) {
        grad.addColorStop(0, `rgba(254, 240, 138, ${alpha})`); // Vàng sáng ánh kim
        grad.addColorStop(0.5, `rgba(245, 158, 11, ${alpha})`); // Vàng hổ phách
        grad.addColorStop(1, `rgba(180, 83, 9, ${alpha * 0.9})`); // Đồng trầm ấm
      } else {
        grad.addColorStop(0, `rgba(255, 251, 200, ${alpha})`);
        grad.addColorStop(0.45, `rgba(251, 191, 36, ${alpha})`);
        grad.addColorStop(1, `rgba(217, 119, 6, ${alpha * 0.9})`);
      }

      c.fillStyle = grad;
      c.shadowColor = `rgba(251, 191, 36, ${alpha * 0.45})`;
      c.shadowBlur = 6;

      c.beginPath();
      c.moveTo(-size, 0);
      c.quadraticCurveTo(-size * 0.15, -size * 0.72, size, 0);
      c.quadraticCurveTo(-size * 0.15, size * 0.72, -size, 0);
      c.closePath();
      c.fill();

      // Đường gân lá vàng sáng ở giữa
      c.shadowBlur = 0;
      c.strokeStyle = `rgba(255, 251, 235, ${alpha * 0.65})`;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-size * 0.82, 0);
      c.lineTo(size * 0.78, 0);
      c.stroke();

      c.restore();
    }

    const tick = (now) => {
      // 1. Parallax nhẹ cho ảnh nền nhà hàng cổ điển
      mouse.curX += (mouse.targetX - mouse.curX) * 0.06;
      mouse.curY += (mouse.targetY - mouse.curY) * 0.06;

      if (bgRef.current && !isMobile) {
        const px = -mouse.curX * 16;
        const py = -mouse.curY * 11;
        bgRef.current.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(1.06)`;
      }

      // 2. Cập nhật & vẽ lá vàng bay theo chuột
      ctx.clearRect(0, 0, width, height);

      for (let i = leaves.length - 1; i >= 0; i--) {
        const lf = leaves[i];
        const age = now - lf.bornAt;
        if (age >= lf.lifeMs) {
          leaves.splice(i, 1);
          continue;
        }

        const progress = age / lf.lifeMs;
        // Xuất hiện mượt trong 12% đầu, mờ dần trong 55% cuối
        const alpha =
          progress < 0.12
            ? progress / 0.12
            : progress > 0.45
              ? Math.max(0, 1 - (progress - 0.45) / 0.55)
              : 1;

        lf.swayPhase += lf.swaySpeed;
        lf.vx *= 0.975;
        lf.vy = lf.vy * 0.985 + 0.028; // Trọng lực rơi chầm chậm như lá gặp gió
        lf.x += lf.vx + Math.sin(lf.swayPhase) * 0.55;
        lf.y += lf.vy;
        lf.angle += lf.spin;
        lf.flip += lf.flipSpeed;

        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.angle);
        drawGoldenLeaf(ctx, lf.size, lf.flip, alpha * 0.92, lf.tone);
        ctx.restore();
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <>
      {/* Lớp 0: Ảnh nền nhà hàng cổ điển ấm cúng (fixed, object-cover) + lớp phủ tối nhẹ */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none bg-[#18100c]">
        <img
          ref={bgRef}
          src="/restaurant-bg.jpg"
          onError={(e) => {
            e.currentTarget.src = '/trangchu.png';
          }}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-center will-change-transform"
          style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
        />
        {/* Lớp phủ tối nhẹ bg-black/45 + ánh ấm cổ điển giúp chữ và tủ kính nổi bật */}
        <div className="absolute inset-0 bg-black/45" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 18%, rgba(251, 191, 36, 0.12), transparent 55%), linear-gradient(180deg, rgba(20, 12, 8, 0.35) 0%, rgba(18, 11, 8, 0.25) 50%, rgba(15, 10, 8, 0.65) 100%)'
          }}
        />
      </div>

      {/* Lớp 1: Canvas lá vàng ánh kim bay theo chuột (trên background, dưới nội dung) */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-[1] pointer-events-none"
        aria-hidden="true"
      />
    </>
  );
}
