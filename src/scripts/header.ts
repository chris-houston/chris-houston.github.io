/**
 * The site header, drawn in points of light on one small 2D canvas:
 *  - the mark: an H of thirteen points, one per app
 *  - a stream of points that leaves the mark and runs under whichever link is hovered,
 *    focused, or belongs to the section on screen
 *  - the "All 13 apps" dial: thirteen points on a ring that fall into a 4-5-4 grid, in the
 *    apps' own colours, while the control is hovered
 *
 * The header is the same on every page: it never reads or reflects the app on the homepage
 * stage. Its light is the brand's fixed warm white. The loop only runs while something is
 * moving; without this script the header is plain links.
 */
import './tactile';
import { apps } from '../data/apps';
import { appStage, type Rgb } from '../data/app-stage';

type Vec = [number, number];
type Colour = [number, number, number];
type Box = { x: number; y: number; w: number; h: number };

const POINTS = 13;
const STREAM_POINTS = 40;
/** The canvas overhangs the header by this much so glows are not clipped. */
const OVERHANG = 26;
const BRAND_LIGHT: Colour = [245, 242, 237];
const BRAND_LIGHT_HOT: Colour = [255, 255, 255];
/** The H: five down each side, three across. */
const H_GRID: readonly Vec[] = [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [2, 2], [3, 2], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4]];
/** The stream leaves from the middle of the crossbar. */
const STREAM_SOURCE = 6;
/** The dial's hover grid: 4-5-4. */
const DIAL_GRID: readonly Vec[] = [
  ...[0, 1, 2, 3].map((k): Vec => [k - 1.5, -1]),
  ...[0, 1, 2, 3, 4].map((k): Vec => [k - 2, 0]),
  ...[0, 1, 2, 3].map((k): Vec => [k - 1.5, 1]),
];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** An app colour, lifted until it reads as light on the dark header. */
function lifted(rgb: Rgb): Colour {
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const t = lum < 0.55 ? (0.55 - lum) / (1 - lum) : 0;
  return [lerp(rgb[0], 255, t), lerp(rgb[1], 255, t), lerp(rgb[2], 255, t)];
}

class Dot {
  x = 0; y = 0; vx = 0; vy = 0;
  alpha = 0;
  colour: Colour = [...BRAND_LIGHT];
}

type StreamPoint = { x: number; y: number; vx: number; vy: number; alpha: number; along: number; lane: number; size: number; phase: number; locked: boolean; lockedTo: number; drive: number };

function initHeader(): void {
  const header = document.querySelector<HTMLElement>('[data-site-nav]');
  if (!header || apps.length !== POINTS) return;
  const markEl = header.querySelector<HTMLElement>('.wordmark-mark');
  const wordmark = header.querySelector<HTMLElement>('.wordmark');
  const dialEl = header.querySelector<HTMLElement>('.site-nav-dial');
  const allButton = header.querySelector<HTMLElement>('.site-nav-all');
  const links = Array.from(header.querySelectorAll<HTMLAnchorElement>('[data-section]'));
  if (!markEl || !wordmark || !dialEl || !allButton) return;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'site-nav-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  header.insertBefore(canvas, header.firstChild);
  header.classList.add('is-live');

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  motionQuery.addEventListener('change', () => { reducedMotion = motionQuery.matches; });

  // a tiny deterministic generator, so the header looks the same on every load
  let seed = 99;
  const random = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };

  const appColours = apps.map(app => lifted(appStage[app.slug]?.rgb ?? [200, 200, 200]));
  const mark = Array.from({ length: POINTS }, () => new Dot());
  const dial = Array.from({ length: POINTS }, () => new Dot());
  const stream: StreamPoint[] = Array.from({ length: STREAM_POINTS }, (_, i) => ({
    x: 0, y: 0, vx: 0, vy: 0, alpha: 0, along: i / STREAM_POINTS + random() * 0.02, lane: random() * 2 - 1,
    size: 0.55 + random() * 0.75, phase: random() * 6.28, locked: false, lockedTo: -1, drive: random(),
  }));

  let unit = 1, dpr = 1;
  let markBox: Box = { x: 0, y: 0, w: 0, h: 0 }, dialBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  let linkRails: { x0: number; w: number; y: number }[] = [];
  let hoveredLink = -1, currentLink = -1;
  let markHover = 0, markHoverTarget = 0, dialHover = 0, dialHoverTarget = 0;
  let now = 0, last = 0, frameId = 0, measureUntil = 0, placed = false, born = 0;

  function measure(): void {
    const rect = header!.getBoundingClientRect();
    unit = parseFloat(getComputedStyle(header!).fontSize) / 16 || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round((rect.width + OVERHANG * 2) * dpr), h = Math.round((rect.height + OVERHANG * 2) * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ox = rect.left - OVERHANG, oy = rect.top - OVERHANG;
    const box = (el: Element): Box => { const b = el.getBoundingClientRect(); return { x: b.left - ox, y: b.top - oy, w: b.width, h: b.height }; };
    markBox = box(markEl!);
    dialBox = box(dialEl!);
    linkRails = links.map(link => { const b = box(link); return { x0: b.x - 2 * unit, w: b.w + 4 * unit, y: b.y + b.h + 5.5 * unit }; });
  }

  const home: Vec = [0, 0];
  function markHome(k: number): void {
    const cell = markBox.w / 5, spread = 1 + 0.16 * markHover;
    home[0] = markBox.x + markBox.w / 2 + (H_GRID[k][0] - 2) * cell * 0.86 * spread;
    home[1] = markBox.y + markBox.h / 2 + (H_GRID[k][1] - 2) * cell * spread;
  }
  function dialHome(k: number): void {
    const cx = dialBox.x + dialBox.w / 2, cy = dialBox.y + dialBox.h / 2;
    const radius = dialBox.h * 0.41, angle = (k * Math.PI * 2) / POINTS - Math.PI / 2, pitch = dialBox.w / 5.2;
    home[0] = lerp(cx + Math.cos(angle) * radius, cx + DIAL_GRID[k][0] * pitch, dialHover);
    home[1] = lerp(cy + Math.sin(angle) * radius, cy + DIAL_GRID[k][1] * pitch * 0.92, dialHover);
  }
  const streamTarget = () => (hoveredLink >= 0 ? hoveredLink : currentLink);

  /** Advances everything by dt seconds; returns whether anything is still moving. */
  function step(dt: number): boolean {
    let busy = false;
    markHover += (markHoverTarget - markHover) * (1 - Math.exp(-dt * 10));
    dialHover += (dialHoverTarget - dialHover) * (1 - Math.exp(-dt * 11));
    if (Math.abs(markHover - markHoverTarget) > 0.002 || Math.abs(dialHover - dialHoverTarget) > 0.002) busy = true;
    const arrival = clamp((now - born - 0.35) / 0.9, 0, 1);

    for (const [set, isDial] of [[mark, false], [dial, true]] as const) {
      const stiffness = isDial ? 300 : 260, damping = 2 * Math.sqrt(stiffness) * (isDial ? 0.6 : 0.5);
      const hover = isDial ? dialHover : markHover;
      for (let k = 0; k < POINTS; k++) {
        const dot = set[k];
        if (isDial) dialHome(k); else markHome(k);
        dot.vx += (stiffness * (home[0] - dot.x) - damping * dot.vx) * dt;
        dot.vy += (stiffness * (home[1] - dot.y) - damping * dot.vy) * dt;
        dot.x += dot.vx * dt; dot.y += dot.vy * dt;
        if (Math.abs(home[0] - dot.x) + Math.abs(home[1] - dot.y) > 0.05 || Math.abs(dot.vx) + Math.abs(dot.vy) > 0.6) busy = true;
        else { dot.x = home[0]; dot.y = home[1]; dot.vx = dot.vy = 0; }
        for (let c = 0; c < 3; c++) dot.colour[c] = lerp(BRAND_LIGHT[c], appColours[k][c], hover);
        const targetAlpha = clamp(arrival * 1.6 - (k / POINTS) * 0.6, 0, 1);
        dot.alpha += (targetAlpha - dot.alpha) * (1 - Math.exp(-dt * 8));
        if (Math.abs(targetAlpha - dot.alpha) > 0.004) busy = true;
      }
    }

    const target = streamTarget(), rail = target >= 0 ? linkRails[target] : null;
    const source = mark[STREAM_SOURCE], flow = hoveredLink >= 0 ? 0.3 : 0;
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
    const markRadius = (markBox.w / 5) * 0.43, dialRadius = dialBox.h * 0.07;
    for (const dot of mark) {
      glow(dot.x, dot.y, markRadius * (3.2 + 1.4 * markHover), dot.colour, dot.alpha * (0.12 + 0.3 * markHover));
      disc(dot.x, dot.y, markRadius * (1 + 0.1 * markHover), dot.colour, dot.alpha * 0.94);
    }
    for (const dot of dial) {
      glow(dot.x, dot.y, dialRadius * (3 + 1.2 * dialHover), dot.colour, dot.alpha * (0.08 + 0.22 * dialHover));
      disc(dot.x, dot.y, dialRadius * (1 + 0.42 * dialHover), dot.colour, dot.alpha * (0.6 + 0.4 * dialHover));
    }
    stream.forEach((p, k) => {
      if (p.alpha < 0.01) return;
      const twinkle = 0.75 + 0.25 * Math.sin(now * 5 + p.phase * 3);
      glow(p.x, p.y, p.size * unit * 4.2, BRAND_LIGHT, p.alpha * 0.3 * twinkle);
      disc(p.x, p.y, p.size * unit * 1.05, k % 3 ? BRAND_LIGHT_HOT : BRAND_LIGHT, p.alpha * twinkle);
    });
    ctx!.globalCompositeOperation = 'source-over';
  }

  /** First frame: the points start scattered a little and gather into place. */
  function place(): void {
    const scatter = (range: number) => (reducedMotion ? 0 : (random() - 0.5) * range * unit);
    for (let k = 0; k < POINTS; k++) {
      markHome(k); mark[k].x = home[0] + scatter(46); mark[k].y = home[1] + scatter(46);
      dialHome(k); dial[k].x = home[0] + scatter(30); dial[k].y = home[1] + scatter(30);
      if (reducedMotion) mark[k].alpha = dial[k].alpha = 1;
    }
    for (const p of stream) { p.x = mark[STREAM_SOURCE].x; p.y = mark[STREAM_SOURCE].y; }
    placed = true;
  }

  function frame(time: number): void {
    frameId = 0;
    now = time / 1000;
    const dt = Math.min(0.034, Math.max(0.001, now - last));
    last = now;
    if (now < measureUntil || !placed) measure();
    if (!placed) { born = reducedMotion ? now - 5 : now; place(); }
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
  const scatter = (set: Dot[], min: number, range: number) => {
    if (reducedMotion) return;
    for (const dot of set) { const a = random() * 6.28, s = (min + random() * range) * unit; dot.vx += Math.cos(a) * s; dot.vy += Math.sin(a) * s; }
  };
  links.forEach((link, k) => {
    const on = () => { hoveredLink = k; wake(); };
    const off = () => { if (hoveredLink === k) hoveredLink = -1; wake(); };
    link.addEventListener('pointerenter', on); link.addEventListener('pointerleave', off);
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) on(); });
    link.addEventListener('blur', off);
  });
  const dialOn = () => { dialHoverTarget = 1; scatter(dial, 60, 110); wake(); };   // scatter, then gather
  const dialOff = () => { dialHoverTarget = 0; wake(); };
  allButton.addEventListener('pointerenter', dialOn); allButton.addEventListener('pointerleave', dialOff);
  allButton.addEventListener('focus', () => { if (allButton.matches(':focus-visible')) dialOn(); });
  allButton.addEventListener('blur', dialOff);
  wordmark.addEventListener('pointerenter', () => { markHoverTarget = 1; scatter(mark, 20, 60); wake(); });
  wordmark.addEventListener('pointerleave', () => { markHoverTarget = 0; wake(); });

  /* ---------- scroll: the condensed bar, and which section is on screen ---------- */
  const sections = links.map(link => document.getElementById(link.dataset.section ?? ''));
  const hasSections = sections.some(Boolean);
  function onScroll(): void {
    const y = window.scrollY, vh = window.innerHeight;
    const stuck = y > Math.min(64, vh * 0.08);
    if (stuck !== header!.classList.contains('is-stuck')) { header!.classList.toggle('is-stuck', stuck); wake(700); }
    if (!hasSections) return;
    let best = -1;
    sections.forEach((section, k) => { if (section && section.getBoundingClientRect().top < vh * 0.55) best = k; });
    if (best !== currentLink) {
      currentLink = best;
      links.forEach((link, k) => { if (k === best) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current'); });
      wake();
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => wake(400));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(100); });
  document.fonts?.ready.then(() => wake(300));
  onScroll();
  wake(1600);
}

/** The footer (also the same on every page) lights up as it comes into view, and dims again when it leaves. */
function initFooter(): void {
  const footer = document.querySelector<HTMLElement>('.site-footer');
  if (!footer || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  footer.classList.add('is-waiting');
  new IntersectionObserver(entries => footer.classList.toggle('is-lit', entries[entries.length - 1].isIntersecting), { threshold: 0.35 }).observe(footer);
}

initHeader();
initFooter();
