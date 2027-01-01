import React, { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  colors: readonly string[];
  durationMs?: number;
  onComplete?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  shape: 'ribbon' | 'dot';
  alpha: number;
  life: number;
  maxLife: number;
}

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({
  colors,
  durationMs = 5000,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onCompleteRef.current?.();
      return;
    }

    const palette = colors.length > 0 ? colors : ['#4F46E5', '#FACC15', '#10B981', '#F8FAFC'];
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const isCompactViewport = width < 640;
    const particles: Particle[] = [];

    const spawnBurst = (
      originX: number,
      originY: number,
      angleMin: number,
      angleMax: number,
      count: number,
      speedScale = 1,
      lifeMs = 2600,
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = angleMin + Math.random() * (angleMax - angleMin);
        const baseSpeed = isCompactViewport ? 5.2 : 7.2;
        const speed = (baseSpeed + Math.random() * (isCompactViewport ? 6.2 : 8.4)) * speedScale;
        const isDot = Math.random() < 0.24;
        particles.push({
          x: originX + (Math.random() - 0.5) * 28,
          y: originY + (Math.random() - 0.5) * 16,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: isDot ? 4.5 + Math.random() * 2.5 : 5.5 + Math.random() * 5,
          h: isDot ? 4.5 + Math.random() * 2.5 : 10 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.16,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.08 + Math.random() * 0.1,
          shape: isDot ? 'dot' : 'ribbon',
          alpha: 1,
          life: 0,
          maxLife: lifeMs + Math.random() * 900,
        });
      }
    };

    const spawnTopShower = (count: number, lifeMs = 2400) => {
      for (let i = 0; i < count; i++) {
        const isDot = Math.random() < 0.28;
        particles.push({
          x: Math.random() * width,
          y: -12 - Math.random() * 36,
          vx: (Math.random() - 0.5) * 2.4,
          vy: 2.2 + Math.random() * 3.4,
          w: isDot ? 4 + Math.random() * 2.5 : 5 + Math.random() * 4.5,
          h: isDot ? 4 + Math.random() * 2.5 : 9 + Math.random() * 5,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.14,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.07 + Math.random() * 0.09,
          shape: isDot ? 'dot' : 'ribbon',
          alpha: 1,
          life: 0,
          maxLife: lifeMs + Math.random() * 700,
        });
      }
    };

    // Wave 1 (0ms): Opening dual cannons + center burst
    const side1 = isCompactViewport ? 24 : 38;
    const center1 = isCompactViewport ? 14 : 22;
    spawnBurst(width * 0.04, 56, -0.35, 0.62, side1, 1.0, 2600);
    spawnBurst(width * 0.96, 56, Math.PI - 0.62, Math.PI + 0.35, side1, 1.0, 2600);
    spawnBurst(width * 0.5, 28, Math.PI * 0.18, Math.PI * 0.82, center1, 0.82, 2400);

    let wave2Fired = false;
    let wave3Fired = false;
    let rafId = 0;
    const startTime = performance.now();
    let prevTime = startTime;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(now - prevTime, 34);
      prevTime = now;
      const stepScale = dt / 16.667;

      // Wave 2 (~1.15s): Secondary celebratory burst
      if (!wave2Fired && elapsed >= 1150) {
        wave2Fired = true;
        const side2 = isCompactViewport ? 18 : 28;
        spawnBurst(width * 0.16, 48, -0.25, 0.72, side2, 0.9, 2400);
        spawnBurst(width * 0.84, 48, Math.PI - 0.72, Math.PI + 0.25, side2, 0.9, 2400);
      }

      // Wave 3 (~2.3s): Gentle golden/indigo closing shower that settles neatly by 5s
      if (!wave3Fired && elapsed >= 2300) {
        wave3Fired = true;
        spawnTopShower(isCompactViewport ? 24 : 40, 2100);
      }

      ctx.clearRect(0, 0, width, height);

      // Smooth global fade-out in the final 700ms so the canvas vanishes cleanly at durationMs
      const globalFade =
        elapsed > durationMs - 700 ? Math.max(0, (durationMs - elapsed) / 700) : 1;

      let aliveCount = 0;
      for (const p of particles) {
        p.life += dt;
        if (p.life >= p.maxLife || p.y > height + 36) continue;

        p.vx *= Math.pow(0.986, stepScale);
        p.vy = p.vy * Math.pow(0.988, stepScale) + 0.19 * stepScale;
        p.x += p.vx * stepScale + Math.sin(p.tilt) * 0.5 * stepScale;
        p.y += p.vy * stepScale;
        p.rotation += p.rotationSpeed * stepScale;
        p.tilt += p.tiltSpeed * stepScale;

        const fadeStart = p.maxLife * 0.68;
        const particleAlpha =
          p.life > fadeStart
            ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart))
            : 1;
        p.alpha = particleAlpha * globalFade;

        if (p.alpha <= 0.01) continue;
        aliveCount += 1;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flutterScale = Math.max(0.2, Math.abs(Math.cos(p.tilt)));
          ctx.scale(1, flutterScale);
          ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
        }
        ctx.restore();
      }

      if (elapsed < durationMs && (aliveCount > 0 || !wave3Fired)) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
        onCompleteRef.current?.();
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [colors, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 w-full h-full"
    />
  );
};
