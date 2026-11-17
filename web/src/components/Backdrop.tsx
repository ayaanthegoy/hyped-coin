/**
 * Ambient background matching the HypedCoin website: drifting particles on a
 * canvas, a slow radar sweep, a faint grid, film grain and scanlines.
 *
 * Each dot's glow is pre-rendered once (same look as a canvas blur, much cheaper
 * to draw). The canvas pauses when the tab is hidden; the Effects button in the
 * header turns everything moving off.
 */
import { useEffect, useRef } from 'react';
import { useEffects } from '../lib/effects';

const COLORS = ['198,255,61', '198,255,61', '61,240,255', '61,240,255', '255,61,203'];
/** Glow reach around each dot (the old shadowBlur of 8). */
const GLOW = 8;

/** A dot of radius `r` with its glow baked in (drawn at 2× for sharp edges). */
function sprite(rgb: string, r: number): HTMLCanvasElement {
  const half = (r + GLOW) * 2;
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(half * 2);
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  g.shadowBlur = GLOW * 2;
  g.shadowColor = `rgba(${rgb},1)`;
  g.fillStyle = `rgba(${rgb},1)`;
  g.beginPath();
  g.arc(r + GLOW, r + GLOW, r, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { enabled } = useEffects();

  useEffect(() => {
    if (!enabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = canvas.current!;
    const ctx = c.getContext('2d', { alpha: true });
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const count = window.innerWidth < 700 ? 60 : 130;
    const pts = Array.from({ length: count }, () => {
      const r = 0.6 + Math.random() * 1.6;
      const c = COLORS[Math.floor(Math.random() * COLORS.length)];
      return {
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.00012,
        vy: -0.00004 - Math.random() * 0.00012,
        r,
        a: 0.15 + Math.random() * 0.5,
        img: sprite(c, r),
      };
    });
    let mx = -1;
    let my = -1;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const move = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
    };

    let last = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(now - last, 50);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -0.02) (p.y = 1.02), (p.x = Math.random());
        if (p.x < -0.02) p.x = 1.02;
        if (p.x > 1.02) p.x = -0.02;
        let x = p.x * w;
        let y = p.y * h;
        if (mx >= 0) {
          const dx = x - mx;
          const dy = y - my;
          const d2 = dx * dx + dy * dy;
          if (d2 < 19_600) {
            const d = Math.sqrt(d2) || 1;
            const f = (1 - d / 140) * 26;
            x += (dx / d) * f;
            y += (dy / d) * f;
          }
        }
        const size = (p.r + GLOW) * 2;
        ctx.globalAlpha = p.a;
        ctx.drawImage(p.img, x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('visibilitychange', vis);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [enabled]);

  return (
    <div className="hc-backdrop" aria-hidden>
      <div className="hc-grid" />
      <div className="hc-glow-a" />
      <div className="hc-glow-b" />
      {enabled && <div className="hc-sweep" />}
      {enabled && <canvas ref={canvas} className="hc-particles" />}
      {enabled && <div className="hc-grain" />}
      <div className="hc-scanlines" />
    </div>
  );
}
