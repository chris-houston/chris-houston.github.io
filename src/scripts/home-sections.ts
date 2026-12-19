/**
 * The homepage sections below the stage: scroll-driven choreography, the light that follows the pointer
 * along the shelves, and shelf items that put their app on the stage. All of it is optional:
 * without this script the sections are complete and every item is a plain link.
 */
import { onFrame, oncePerFrame } from './frame-loop';
import { Sparks } from './sparks';

/* ---------- scroll choreography ----------
   Each tracked element's place on the page is measured once (and again when the layout changes), so a scroll
   costs a few subtractions: no layout is read while scrolling, and the DOM is written only when a value
   actually changes. The scroll position decides how far along each element is, so everything runs backward
   as readily as forward; nothing here ever moves the page itself. */
type Track = { el: HTMLElement; kind: 'lit' | 'reveal' | 'shelf' | 'fan' | 'score'; top: number; last: number; items?: HTMLElement[]; row?: HTMLElement | null; target?: HTMLElement };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function initScroll(page: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;   // the sections are simply complete
  const compact = window.matchMedia('(max-width: 760px)');
  const tracks: Track[] = [];
  const add = (selector: string, kind: Track['kind']) => {
    for (const el of page.querySelectorAll<HTMLElement>(selector)) tracks.push({ el, kind, top: 0, last: -1 });
  };
  add('[data-lit]', 'lit'); add('[data-reveal], [data-assemble]', 'reveal'); add('[data-shelf]', 'shelf'); add('[data-fan]', 'fan'); add('[data-score]', 'score');

  // siblings that arrive together are staggered a little
  const siblings = new Map<ParentNode | null, number>();
  for (const track of tracks) {
    if (track.kind === 'reveal') {
      const order = siblings.get(track.el.parentNode) ?? 0;
      siblings.set(track.el.parentNode, order + 1);
      track.el.style.setProperty('--order', String(order));
      Array.from(track.el.children).forEach((child, k) => (child as HTMLElement).style.setProperty('--k', String(k)));
    }
    if (track.kind === 'shelf') { track.items = Array.from(track.el.querySelectorAll<HTMLElement>('.shelf-item')); track.row = track.el.querySelector<HTMLElement>('.app-shelf-row'); }
    if (track.kind === 'fan') track.target = track.el.closest<HTMLElement>('.lead-app') ?? track.el;
  }
  // the about block's icons start scattered above their places (the same scatter on every visit)
  let seed = 41;
  const random = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };
  for (const li of page.querySelectorAll<HTMLElement>('[data-assemble] > li')) {
    li.style.setProperty('--sx', `${Math.round((random() - 0.5) * 260)}px`);
    li.style.setProperty('--sy', `${Math.round(-60 - random() * 150)}px`);
    li.style.setProperty('--sr', `${Math.round((random() - 0.5) * 120)}deg`);
  }

  let viewport = window.innerHeight || 800;
  function measure(): void {
    viewport = window.innerHeight || 800;
    // offsets are read from untransformed boxes (offsetTop chain), so waiting states do not skew them
    for (const track of tracks) {
      let top = 0;
      for (let node: HTMLElement | null = track.el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
      track.top = top;
    }
  }

  const score = initScore(page);
  function update(): void {
    const y = window.scrollY, small = compact.matches;
    for (const track of tracks) {
      const rel = (track.top - y) / viewport;            // 1: at the bottom edge of the window, 0: at its top
      if (track.kind === 'lit') {
        const lit = Math.round(clamp01((0.97 - rel) / 0.4) * 200) / 200;
        if (lit === track.last) continue;
        track.last = lit;
        track.el.style.setProperty('--lit', String(lit));
        track.el.classList.toggle('is-lit', lit === 1);
      } else if (track.kind === 'reveal' || track.kind === 'score') {
        const shown = track.last === 1 ? (rel < 1.02 ? 1 : 0) : rel < 0.9 ? 1 : 0;   // in by the bottom edge, out again only once it has left
        if (shown === track.last) continue;
        track.last = shown;
        track.el.classList.toggle('is-shown', shown === 1);
        if (track.kind === 'score') score(shown === 1);
      } else if (track.kind === 'shelf') {
        const items = track.items ?? [], progress = clamp01((0.93 - rel) / (small ? 0.2 : 0.42));
        const count = small ? (progress > 0.3 ? items.length : 0) : Math.floor(progress * (items.length + 0.999));
        const key = count + (progress > 0 ? 100 : 0) + Math.round(progress * 100) * 1000;
        if (key === track.last) continue;
        track.last = key;
        track.el.classList.toggle('is-on', progress > 0);
        items.forEach((item, k) => item.classList.toggle('is-lit', k < count));
        track.row?.style.setProperty('--p', progress.toFixed(2));
      } else {
        const fan = Math.round(clamp01((0.95 - rel) / 0.5) * 50) / 50;
        if (fan === track.last) continue;
        track.last = fan;
        track.target?.style.setProperty('--fan', String(fan));
      }
    }
  }

  measure();
  page.classList.add('is-live');
  update();
  const onScroll = oncePerFrame(update);
  window.addEventListener('scroll', onScroll, { passive: true });
  const relayout = () => { measure(); update(); };
  window.addEventListener('resize', oncePerFrame(relayout));
  window.addEventListener('load', relayout);
  document.fonts?.ready.then(relayout);
  if ('ResizeObserver' in window) new ResizeObserver(oncePerFrame(relayout)).observe(page);
}

/* ---------- the rating counts up, and lands with a few sparks ---------- */
function initScore(page: HTMLElement): (shown: boolean) => void {
  const box = page.querySelector<HTMLElement>('[data-score]'), number = box?.querySelector<HTMLElement>('[data-score-value]');
  const final = number?.textContent ?? '', value = parseFloat(final);
  if (!box || !number || !Number.isFinite(value)) return () => { /* nothing to count */ };
  const decimals = (final.split('.')[1] ?? '').length;
  let sparks: Sparks | null = null, host: HTMLElement | null = null, run = 0;
  return shown => {
    const mine = ++run;
    box.classList.remove('is-counted');
    if (!shown) { number.textContent = final; return; }
    number.style.minWidth = `${number.offsetWidth}px`;     // the digits change; the layout does not
    let t = 0;
    onFrame(dt => {
      if (mine !== run) return false;
      t += dt / 1.05;
      const eased = 1 - Math.pow(1 - Math.min(t, 1), 4);
      if (t < 1) { number.textContent = (value * eased).toFixed(decimals); return true; }
      number.textContent = final;
      box.classList.add('is-counted');
      const fx = Number(document.querySelector<HTMLElement>('[data-stage]')?.dataset.fx ?? 0);
      if (fx >= 1) {
        if (!host) { host = document.createElement('i'); host.className = 'score-sparks'; host.setAttribute('aria-hidden', 'true'); box.appendChild(host); sparks = new Sparks(host, ''); }
        const rgb = getComputedStyle(number).color.match(/\d+/g)?.slice(0, 3).map(Number) ?? [255, 255, 255];
        const pad = host.offsetLeft, unit = number.offsetHeight / 118;
        sparks!.burst(number.offsetLeft - pad + number.offsetWidth / 2, number.offsetTop - host.offsetTop + number.offsetHeight / 2, fx >= 2 ? 26 : 12, 300 * unit, rgb, 2.2 * unit, 0.7);
        onFrame(step => { sparks!.frame(step); return sparks!.alive; });
      }
      return false;
    });
  };
}

/* ---------- shelves ---------- */
function initShelves(section: HTMLElement): void {
  const glow = section.querySelector<HTMLElement>('.all-apps-glow');
  let offTimer = 0;
  for (const item of section.querySelectorAll<HTMLAnchorElement>('.shelf-item')) {
    const on = () => {
      clearTimeout(offTimer);
      section.classList.add('is-hovering');
      const art = item.querySelector('.shelf-item-art');
      if (!glow || !art) return;
      const r = art.getBoundingClientRect(), s = section.getBoundingClientRect();
      glow.style.transform = `translate3d(${(r.left + r.width / 2 - s.left).toFixed(1)}px,${(r.bottom - s.top).toFixed(1)}px,0)`;
      glow.style.setProperty('--glow-colour', `rgb(${item.style.getPropertyValue('--c')})`);
      glow.classList.add('is-on');
    };
    const off = () => { offTimer = window.setTimeout(() => { section.classList.remove('is-hovering'); glow?.classList.remove('is-on'); }, 90); };
    item.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') on(); });
    item.addEventListener('pointerleave', off);
    item.addEventListener('focus', () => { if (item.matches(':focus-visible')) on(); });
    item.addEventListener('blur', off);
    item.addEventListener('click', event => {
      // a plain click shows the app on the stage; modified clicks and a stage that never
      // started keep the link's own behaviour and open the app's page
      const stageReady = document.querySelector<HTMLElement>('[data-stage]')?.dataset.ready === 'true';
      if (!stageReady || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      item.blur();
      document.dispatchEvent(new CustomEvent('stage:show', { detail: { index: Number(item.dataset.index) } }));
    });
  }
}

const page = document.querySelector<HTMLElement>('.home-sections');
if (page) {
  initScroll(page);
  const shelves = page.querySelector<HTMLElement>('[data-all-apps]');
  if (shelves) initShelves(shelves);
}
