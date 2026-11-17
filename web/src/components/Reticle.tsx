/**
 * Targeting-reticle cursor (same as the HypedCoin website): four corner
 * brackets follow the pointer and lock onto buttons, links and cards, with a
 * small label ("BUY", "UPGRADE"…) from data-lock-label. Mouse only; off for
 * touch screens and reduced motion.
 */
import { useEffect, useRef } from 'react';
import { useEffects } from '../lib/effects';

const TARGETS = '[data-lock], a, button, summary, select, [role="button"], [role="tab"], [role="switch"]';

export function Reticle() {
  const ret = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const { enabled } = useEffects();

  useEffect(() => {
    if (!enabled) return;
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = ret.current!;
    const d = dot.current!;
    const l = label.current!;
    if (!fine || reduce) return;
    const root = document.documentElement;
    root.classList.add('hc-has-cursor');

    let mx = -100;
    let my = -100;
    const box = { x: -100, y: -100, w: 28, h: 28 };
    let lock: HTMLElement | null = null;
    let raf = 0;
    // The loop sleeps once the reticle has caught up with an idle mouse, and wakes on the next move.
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mx = e.clientX;
      my = e.clientY;
      if (box.x < -50) {
        box.x = mx - 14;
        box.y = my - 14;
      }
      d.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
      r.classList.remove('is-hidden');
      d.classList.remove('is-hidden');
      wake();
    };
    const over = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(TARGETS) ?? null;
      // Big containers (whole cards) lock only when they ask to.
      lock = el && (el.dataset.lock !== undefined || el.getBoundingClientRect().width < 520) ? el : null;
      r.classList.toggle('is-locked', Boolean(lock));
      r.classList.toggle('is-buy', lock?.dataset.lock === 'buy');
      l.textContent = lock ? lock.dataset.lockLabel ?? (lock.dataset.lock === 'buy' ? 'BUY' : '') : '';
      wake();
    };
    const leave = () => {
      r.classList.add('is-hidden');
      d.classList.add('is-hidden');
    };
    const down = () => r.classList.add('is-down');
    const up = () => r.classList.remove('is-down');

    function loop() {
      raf = 0;
      let tx = mx - 14;
      let ty = my - 14;
      let tw = 28;
      let th = 28;
      if (lock?.isConnected) {
        const b = lock.getBoundingClientRect();
        tx = b.left - 5;
        ty = b.top - 5;
        tw = b.width + 10;
        th = b.height + 10;
      }
      const k = lock ? 0.25 : 0.34;
      const moving = Math.abs(tx - box.x) + Math.abs(ty - box.y) + Math.abs(tw - box.w) + Math.abs(th - box.h) > 0.3;
      box.x += (tx - box.x) * k;
      box.y += (ty - box.y) * k;
      box.w += (tw - box.w) * k;
      box.h += (th - box.h) * k;
      r.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
      r.style.width = `${box.w}px`;
      r.style.height = `${box.h}px`;
      // Sleep once caught up; scrolling or moving the mouse wakes it.
      if (moving) raf = requestAnimationFrame(loop);
    }

    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerover', over);
    root.addEventListener('pointerleave', leave);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('scroll', wake, { passive: true });
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener('scroll', wake);
      cancelAnimationFrame(raf);
      root.classList.remove('hc-has-cursor');
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerover', over);
      root.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, [enabled]);

  return (
    <>
      <div ref={ret} className="hc-reticle is-hidden" aria-hidden>
        <i className="c tl" />
        <i className="c tr" />
        <i className="c bl" />
        <i className="c br" />
        <span ref={label} className="rl" />
      </div>
      <div ref={dot} className="hc-ret-dot is-hidden" aria-hidden />
    </>
  );
}
