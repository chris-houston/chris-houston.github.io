/**
 * The site header. The mark (an H of thirteen points, one per app) is plain CSS and is there on
 * first paint on every page. This script adds two things:
 *  - a stream of points of light, drawn on one small 2D canvas, that leaves the mark and runs
 *    under whichever link is hovered or focused
 *  - the condensed bar once the page has scrolled
 *
 * The header is the same on every page: it never reads or reflects the app on the homepage
 * stage. Its light is the brand's fixed warm white. The loop only runs while something is
 * moving; without this script the header is plain links.
 */
type Colour = [number, number, number];
type Box = { x: number; y: number; w: number; h: number };

const STREAM_POINTS = 40;
/** The canvas overhangs the header by this much so glows are not clipped. */
const OVERHANG = 26;
const BRAND_LIGHT: Colour = [245, 242, 237];
const BRAND_LIGHT_HOT: Colour = [255, 255, 255];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

type StreamPoint = { x: number; y: number; vx: number; vy: number; alpha: number; along: number; lane: number; size: number; phase: number; locked: boolean; lockedTo: number; drive: number };

function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-site-nav]');
  if (!header) return;
  const markEl = header.querySelector<HTMLElement>('.wordmark-mark');
  const links = Array.from(header.querySelectorAll<HTMLAnchorElement>('.site-nav-link'));
  if (!markEl) return;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'site-nav-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  header.insertBefore(canvas, header.firstChild);
  header.classList.add('is-live');

  // a tiny deterministic generator, so the header looks the same on every load
  let seed = 99;
  const random = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };

  const stream: StreamPoint[] = Array.from({ length: STREAM_POINTS }, (_, i) => ({
    x: 0, y: 0, vx: 0, vy: 0, alpha: 0, along: i / STREAM_POINTS + random() * 0.02, lane: random() * 2 - 1,
    size: 0.55 + random() * 0.75, phase: random() * 6.28, locked: false, lockedTo: -1, drive: random(),
  }));

  let unit = 1, dpr = 1;
  let markBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  let linkRails: { x0: number; w: number; y: number }[] = [];
  let hoveredLink = -1;
  let now = 0, last = 0, frameId = 0, measureUntil = 0, placed = false;
  /** The stream leaves from the middle of the mark's crossbar. */
  const source = { x: 0, y: 0 };

  function measure(): void {
    const rect = header!.getBoundingClientRect();
    unit = parseFloat(getComputedStyle(header!).fontSize) / 16 || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round((rect.width + OVERHANG * 2) * dpr), h = Math.round((rect.height + OVERHANG * 2) * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ox = rect.left - OVERHANG, oy = rect.top - OVERHANG;
    const box = (el: Element): Box => { const b = el.getBoundingClientRect(); return { x: b.left - ox, y: b.top - oy, w: b.width, h: b.height }; };
    markBox = box(markEl!);
    source.x = markBox.x + markBox.w / 2; source.y = markBox.y + markBox.h / 2;
    linkRails = links.map(link => { const b = box(link); return { x0: b.x - 2 * unit, w: b.w + 4 * unit, y: b.y + b.h + 5.5 * unit }; });
  }

  const streamTarget = () => hoveredLink;

  /** Advances everything by dt seconds; returns whether anything is still moving. */
  function step(dt: number): boolean {
    let busy = false;
    const target = streamTarget(), rail = target >= 0 ? linkRails[target] : null;
    const flow = hoveredLink >= 0 ? 0.3 : 0;
    let anyVisible = false;
    for (const p of stream) {
      let tx: number, ty: number, targetAlpha: number;
      if (rail) {
        p.along += dt * flow * (0.75 + 0.5 * p.drive);
        if (p.along >= 1) { p.along -= 1; if (!p.locked) p.along = 0.02; }
        tx = rail.x0 + p.along * rail.w;
        ty = rail.y + p.lane * 1.25 * unit + Math.sin(p.along * 9 + now * 2.2 + p.phase) * 0.8 * unit;
        targetAlpha = Math.pow(Math.sin(Math.PI * clamp(p.along, 0, 1)), 0.55) * (hoveredLink >= 0 ? 1 : 0.6);
      } else { tx = source.x; ty = source.y; targetAlpha = 0; }
      if (p.locked && rail && p.lockedTo === target) { p.x = tx; p.y = ty; p.vx = p.vy = 0; }
      else {
        p.locked = false;
        const k = 90 + 150 * p.drive, dx = tx - p.x, dy = ty - p.y;
        p.vx += (k * dx - 2 * Math.sqrt(k) * 0.82 * p.vx) * dt;
        p.vy += (k * dy - 2 * Math.sqrt(k) * 0.82 * p.vy) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const distance = Math.abs(dx) + Math.abs(dy);
        if (rail && distance < 1.2) { p.locked = true; p.lockedTo = target; }
        if (!rail) targetAlpha = distance < 14 * unit ? 0 : Math.min(p.alpha, 0.9);   // swallowed by the mark
        else if (distance > 4) targetAlpha = Math.max(targetAlpha, 0.75);
      }
      p.alpha += (targetAlpha - p.alpha) * (1 - Math.exp(-dt * (rail ? 9 : 14)));
      if (p.alpha > 0.012 || rail) anyVisible = true;
    }
    if (hoveredLink >= 0 || (anyVisible && !rail)) busy = true;
    if (rail && hoveredLink < 0) {
      for (const p of stream) if (!p.locked || Math.abs(p.alpha - 0.6 * Math.pow(Math.sin(Math.PI * p.along), 0.55)) > 0.02) busy = true;
    }
    return busy;
  }

  const rgba = (c: Colour, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  function disc(x: number, y: number, r: number, c: Colour, a: number): void {
    if (a <= 0.004 || r <= 0.05) return;
    ctx!.fillStyle = rgba(c, a);
    ctx!.beginPath(); ctx!.arc(x, y, r, 0, 6.2832); ctx!.fill();
  }
  function glow(x: number, y: number, r: number, c: Colour, a: number): void {
    if (a <= 0.004) return;
    const gradient = ctx!.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, rgba(c, a)); gradient.addColorStop(0.4, rgba(c, a * 0.32)); gradient.addColorStop(1, rgba(c, 0));
    ctx!.fillStyle = gradient;
    ctx!.beginPath(); ctx!.arc(x, y, r, 0, 6.2832); ctx!.fill();
  }
  function draw(): void {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    ctx!.globalCompositeOperation = 'lighter';
    stream.forEach((p, k) => {
      if (p.alpha < 0.01) return;
      const twinkle = 0.75 + 0.25 * Math.sin(now * 5 + p.phase * 3);
      glow(p.x, p.y, p.size * unit * 4.2, BRAND_LIGHT, p.alpha * 0.3 * twinkle);
      disc(p.x, p.y, p.size * unit * 1.05, k % 3 ? BRAND_LIGHT_HOT : BRAND_LIGHT, p.alpha * twinkle);
    });
    ctx!.globalCompositeOperation = 'source-over';
  }

  /** First frame: the stream waits inside the mark. */
  function place(): void {
    for (const p of stream) { p.x = source.x; p.y = source.y; }
    placed = true;
  }

  function frame(time: number): void {
    frameId = 0;
    now = time / 1000;
    const dt = Math.min(0.034, Math.max(0.001, now - last));
    last = now;
    if (now < measureUntil || !placed) measure();
    if (!placed) place();
    const busy = step(dt);
    draw();
    if (busy || now < measureUntil) schedule();
  }
  function schedule(): void { if (!frameId && !document.hidden) frameId = requestAnimationFrame(frame); }
  /** Starts the loop; `remeasureFor` keeps re-reading the layout while the header is resizing. */
  function wake(remeasureFor = 0): void {
    const t = performance.now() / 1000;
    if (remeasureFor) measureUntil = Math.max(measureUntil, t + remeasureFor / 1000);
    if (!frameId) { last = t; schedule(); }
  }

  /* ---------- behaviour ---------- */
  links.forEach((link, k) => {
    const on = () => { hoveredLink = k; wake(); };
    const off = () => { if (hoveredLink === k) hoveredLink = -1; wake(); };
    link.addEventListener('pointerenter', on); link.addEventListener('pointerleave', off);
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) on(); });
    link.addEventListener('blur', off);
  });

  /* ---------- scroll: the condensed bar ---------- */
  function onScroll(): void {
    const y = window.scrollY, vh = window.innerHeight;
    const stuck = y > Math.min(64, vh * 0.08);
    if (stuck !== header!.classList.contains('is-stuck')) { header!.classList.toggle('is-stuck', stuck); wake(700); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => wake(400));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(100); });
  document.fonts?.ready.then(() => wake(300));
  onScroll();
  wake(1600);
}

initHeader();
