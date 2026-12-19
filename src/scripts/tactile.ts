/**
 * Tactile controls: buttons and badges lean a few pixels toward a fine pointer, as if lightly
 * magnetic, and let go with a spring. The script only writes two custom properties on the one
 * control under the pointer; the stylesheet turns them into a transform and eases it. Controls
 * are found by delegation, so ones the stage rebuilds on every app switch need no wiring.
 */
import { oncePerFrame } from './frame-loop';

const SELECTOR = '.store-badge, .site-nav-all, .contact-support, .dock-keys button';
const REACH = 6;   // most a control moves, in pixels

function initTactile(): void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let active: HTMLElement | null = null;
  let box = { x: 0, y: 0, w: 1, h: 1 }, px = 0, py = 0;

  const release = () => {
    if (!active) return;
    active.style.removeProperty('--mx'); active.style.removeProperty('--my');
    active = null;
  };
  const apply = oncePerFrame(() => {
    if (!active) return;
    const dx = Math.max(-1, Math.min(1, (px - box.x) / (box.w / 2))), dy = Math.max(-1, Math.min(1, (py - box.y) / (box.h / 2)));
    active.style.setProperty('--mx', `${(dx * Math.min(REACH, box.w * 0.05)).toFixed(2)}px`);
    active.style.setProperty('--my', `${(dy * Math.min(REACH * 0.6, box.h * 0.1)).toFixed(2)}px`);
  });

  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || motionQuery.matches) { release(); return; }
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null;
    if (target !== active) {
      release();
      active = target;
      if (active) { const r = active.getBoundingClientRect(); box = { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }   // read once, on the way in
    }
    if (active) { px = event.clientX; py = event.clientY; apply(); }
  }, { passive: true });
  document.addEventListener('pointerleave', release);
  window.addEventListener('scroll', release, { passive: true });
  window.addEventListener('blur', release);
}

initTactile();
