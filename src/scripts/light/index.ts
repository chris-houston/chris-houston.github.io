/**
 * The app name, made of light.
 *
 * The name is thousands of points drawn as WebGL points, each standing where its letter needs
 * it. Nothing flies: on load the light comes on across the name from left to right, and on a
 * switch the old name goes dark under a passing edge and the new one comes on behind it. The
 * switching runs in the vertex shader (reveal.ts), so a frame costs the CPU a few uniforms.
 * The name takes no notice of the pointer.
 *
 * It adapts to the device: a quality tier is chosen from cheap hints (tiers.ts) and a governor
 * watching real frame times moves between tiers (governor.ts). It draws only when something is
 * changing: full rate during motion, a slow shimmer when idle, nothing off screen or in a
 * hidden tab. Where it cannot run at all, `createLightName` returns null and the
 * server-rendered text title simply stays.
 *
 *   ?tier=ultra|high|medium|low|static   force a tier (the governor is switched off)
 *   ?perf                                show a small overlay with the tier and frame times
 */
import { apps } from '../../data/apps';
import { FrameGovernor } from './governor';
import { captureInto, COLOUR_STRIDE, MOTION_STRIDE, settleTime, type Change } from './reveal';
import { LightRenderer } from './renderer';
import { displayFontReady, Sampler, type Targets } from './sampler';
import { forcedTier, higherTier, initialTier, lowerTier, recallTier, rememberTier, tierRank, TIERS, type LiveTierName, type TierName } from './tiers';

export interface LightName {
  /** True while the canvas is showing the name (false while loading, after a lost context, or once shut down). */
  readonly active: boolean;
  /** Load sequence: the name's light comes on. */
  form(): void;
  /** An app was chosen. */
  set(index: number, direction: number): void;
  /** Skip whatever is left of the load sequence and show the name. */
  finish(): void;
  /** Height of an app's name in design units, or 0 if unknown. */
  height(slug: string): number;
  destroy(): void;
}

export interface LightOptions {
  stage: HTMLElement;
  /** The text title: the canvas takes its left edge and bottom (the floor line) as the origin. */
  title: HTMLElement;
  /** The canvas is inserted before this element. */
  before: HTMLElement;
  initialIndex: number;
  /** Called whenever `active` changes or the name's height becomes known. */
  onChange(): void;
  /** Called with the quality tier at the start and whenever the governor changes it. */
  onTier?(tier: TierName): void;
}

type Mode = 'pre' | 'name';
/**
 * Seconds. The old light goes over `offSweep` (each point taking `offFade`); the new light starts
 * at `onAt`, by when every old point is dark, and comes on over `onSweep` (each point `onFade`).
 */
const ARRIVE = { offSweep: 0, offFade: 0.1, onAt: 0, onSweep: 0.75, onFade: 0.2 };
// On a switch the page's new tagline and buttons begin to appear 190ms in (COPY_DELAY in
// stage/index.ts): the old name is all dark well before then (offSweep + offFade = 130ms), and the
// new one is fully on 630ms after the click.
const SWITCH = { offSweep: 0.05, offFade: 0.08, onAt: 0.17, onSweep: 0.28, onFade: 0.18 };

const SWEEP_EVERY = 8.5, SWEEP_DURATION = 1.5;
const MAX_AGE = 30;                  // seconds; any change is long settled by then
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createLightName(options: LightOptions): LightName | null {
  const { stage, title } = options;
  const forced = forcedTier();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (forced === 'static' || motionQuery.matches) return null;

  /* ---------- context ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'light-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const contextOptions: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
  let gl: WebGLRenderingContext | null = null;
  let softwareRendering = false;
  try {
    gl = canvas.getContext('webgl', { ...contextOptions, failIfMajorPerformanceCaveat: true });
    if (!gl) { softwareRendering = true; gl = canvas.getContext('webgl', contextOptions); }
  } catch { gl = null; }
  if (!gl) return null;
  let renderer: LightRenderer;
  try { renderer = new LightRenderer(gl); } catch { return null; }

  /* ---------- tier ---------- */
  const remembered = forced ? null : recallTier();
  let tierName = (forced ?? remembered?.tier ?? initialTier(softwareRendering)) as TierName;
  if (tierName === 'static') return null;
  let ceiling: TierName = remembered?.ceiling ?? 'ultra';
  let tier = TIERS[tierName as LiveTierName];

  /* ---------- state ---------- */
  const epoch = performance.now();
  const clock = () => (performance.now() - epoch) / 1000;
  let seed = 7654321;
  const random = () => { seed = (seed * 1664525 + 1013904223) | 0; return ((seed >>> 8) & 0xffff) / 65536; };

  let sampler: Sampler | null = null;
  let count = 0;
  let motion = new Float32Array(0), colour = new Uint8Array(0), seeds = new Float32Array(0);
  let targets: Targets | null = null;
  let change: Change = { startedAt: 0, offFade: ARRIVE.offFade, onFade: ARRIVE.onFade, settlesAfter: 0 };
  let mode: Mode = 'pre';
  let want = options.initialIndex;
  let ready = false, destroyed = false, contextLost = false, active = false;
  let pending: 'form' | 'finish' | null = null, pendingAt = 0;
  let rebuildPending = false;         // the tier changed the point count; applied at the next switch or cross-fade
  let fade = 1, fadeTarget = 1, bloom = tier.bloom ? 1 : 0, reflection = tier.reflection ? 1 : 0;
  let lastSwitch = -10;
  let settledAt = -1, nextSweep = Infinity, sweepStart = -10;

  // geometry, read back from the layout
  let width = 1, height = 1, dpr = 1, originX = 0, originY = 0, unit = 1;
  function geometry(): void {
    width = stage.clientWidth || 1; height = stage.clientHeight || 1;
    unit = title.offsetWidth / 700 || 1;
    originX = title.offsetLeft; originY = title.offsetTop + title.offsetHeight;
    dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, tier.maxDpr, Math.sqrt(tier.maxPixels / (width * height))));
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  /* ---------- buffers ---------- */
  const buffers = () => ({ motion, colour });
  function allocate(n: number): void {
    count = n;
    motion = new Float32Array(n * MOTION_STRIDE); colour = new Uint8Array(n * COLOUR_STRIDE); seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) seeds[i] = random();
  }
  function writeTarget(t: Targets, i: number): void {
    const o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
    motion[o + 4] = t.x[i]; motion[o + 5] = t.y[i]; motion[o + 6] = t.size[i]; motion[o + 7] = t.alpha[i];
    colour[c + 4] = t.colour[i * 3]; colour[c + 5] = t.colour[i * 3 + 1]; colour[c + 6] = t.colour[i * 3 + 2];
  }
  function commit(): void {
    if (contextLost) return;
    renderer.upload(motion, colour, seeds);
    renderer.setChange(change);
  }

  /** The sampler for the current tier; a new one whenever the point count changes. */
  function useSampler(): Sampler {
    if (!sampler || sampler.count !== tier.particles || rebuildPending) {
      sampler = new Sampler(apps, tier.particles);
      rebuildPending = false;
      queuePrebuild();
    }
    return sampler;
  }
  // the other names are prepared one at a time while nothing else is happening
  let prebuildToken = 0;
  function queuePrebuild(): void {
    const token = ++prebuildToken, queue = apps.map((_, i) => i), mine = sampler;
    const idle = (task: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(task, { timeout: 2000 }) : setTimeout(task, 80));
    const next = () => {
      if (destroyed || token !== prebuildToken || !mine) return;
      const index = queue.shift();
      if (index === undefined) return;
      void mine.loadIcon(apps[index]).then(() => { try { mine.name(apps[index]); } catch { /* built on demand instead */ } idle(next); });
    };
    idle(next);
  }

  /* ---------- choreography ---------- */
  /**
   * Switches the light over to a new set of targets, from whatever is showing right now: that
   * goes dark under one passing edge, and the new name comes on behind the next. `arrive` is
   * the load sequence, where nothing is showing yet and the light simply comes on.
   */
  function retarget(next: Targets, direction: number, arrive = false): void {
    const now = clock(), age = Math.min(now - change.startedAt, MAX_AGE);
    const pace = !arrive && now - lastSwitch < 0.34 ? 0.6 : 1;       // stepping fast: shorter changes
    lastSwitch = now;
    if (next.x.length !== count) {
      // the tier changed the number of points: new buffers, each new point starting as an old one looks
      const old = buffers(), oldCount = count;
      allocate(next.x.length);
      if (oldCount) for (let i = 0; i < count; i++) captureInto(old, i % oldCount, buffers(), i, change, age);
    } else {
      const self = buffers();
      for (let i = 0; i < count; i++) captureInto(self, i, self, i, change, age);
    }
    const timing = arrive ? ARRIVE : SWITCH, shown = targets ?? next, forward = direction >= 0;
    // how far along the passing edge a place is, 0 to 1; the edge leans the way the idle sweep does
    const along = (x: number, y: number, of: Targets): number => {
      const a = clamp((x + 0.5 * y + 0.5 * of.height) / (of.width + 0.5 * of.height), 0, 1);
      return forward ? a : 1 - a;
    };
    let lastOn = 0;
    for (let i = 0; i < count; i++) {
      const o = i * MOTION_STRIDE, ragged = seeds[i];               // each point is a little early or late, so the edge is not a ruled line
      motion[o + 8] = (along(motion[o], motion[o + 1], shown) * 0.9 + ragged * 0.1) * timing.offSweep * pace;
      const on = (timing.onAt + (along(next.x[i], next.y[i], next) * 0.95 + ragged * 0.05) * timing.onSweep) * pace;
      motion[o + 9] = on;
      if (on > lastOn) lastOn = on;
      writeTarget(next, i);
    }
    const onFade = timing.onFade * pace;
    change = { startedAt: now, offFade: timing.offFade * pace, onFade, settlesAfter: settleTime(lastOn, onFade) };
    targets = next;
    settledAt = -1; nextSweep = Infinity;
    commit();
    requestFrame();
  }

  /** Shows a set of targets at once, fully lit. */
  function settleOn(next: Targets): void {
    if (next.x.length !== count) allocate(next.x.length);
    for (let i = 0; i < count; i++) { motion[i * MOTION_STRIDE + 8] = motion[i * MOTION_STRIDE + 9] = 0; writeTarget(next, i); }
    change = { ...change, startedAt: clock() - MAX_AGE, settlesAfter: 0 };
    targets = next;
    commit();
  }

  function toName(direction: number, arrive = false): void {
    mode = 'name';
    retarget(useSampler().name(apps[want]), direction, arrive);
  }

  /* ---------- tiers ---------- */
  function setTier(name: TierName): void {
    options.onTier?.(name);
    if (name === 'static') { shutDown(); return; }
    const previous = tier;
    tierName = name; tier = TIERS[name];
    rebuildPending = rebuildPending || tier.particles !== previous.particles;
    geometry();           // the pixel ratio applies at once; the optional passes fade (see frame)
    requestFrame();
  }
  const governor = new FrameGovernor({
    onSlow(unusable) {
      if (tierName === 'low') { if (unusable) { ceiling = 'static'; rememberTier({ tier: 'static', ceiling }); setTier('static'); } return; }
      const next = lowerTier(tierName);
      ceiling = next;                                   // what just proved too slow is never tried again
      rememberTier({ tier: next, ceiling });
      setTier(next);
    },
    onSmooth() {
      if (tierRank(tierName) < tierRank(ceiling)) setTier(higherTier(tierName));
      rememberTier({ tier: tierName, ceiling });
    },
  });

  /* ---------- loop ---------- */
  let frameId = 0, idleTimer = 0, lastFrame = 0, visible = true;
  let cpuMs = 0, framesDrawn = 0, loopState: 'animating' | 'idle' | 'asleep' = 'asleep';
  const canRun = () => ready && !destroyed && !contextLost && visible && !document.hidden;

  function requestFrame(): void {
    if (frameId || !canRun()) return;
    clearTimeout(idleTimer); idleTimer = 0;
    frameId = requestAnimationFrame(frame);
  }
  function sleep(): void {
    if (frameId) cancelAnimationFrame(frameId);
    clearTimeout(idleTimer);
    frameId = idleTimer = 0; lastFrame = 0;
    governor.pause();
    loopState = 'asleep';
  }

  function frame(timestamp: number): void {
    frameId = 0;
    if (!canRun()) { sleep(); return; }
    const started = performance.now();
    const now = clock(), dt = lastFrame ? Math.min(0.05, Math.max(0.001, now - lastFrame)) : 0.016;
    lastFrame = now;

    const age = Math.min(now - change.startedAt, MAX_AGE);
    const moving = age < change.settlesAfter;

    if (!moving && mode === 'name') {
      if (settledAt < 0) { settledAt = now; nextSweep = now + SWEEP_EVERY; }
      // a pending point-count change is made behind a quick fade when nothing is moving
      if (rebuildPending) {
        if (fadeTarget !== 0) fadeTarget = 0;
        else if (fade < 0.03) {
          const fresh = useSampler(), index = want;
          void fresh.loadIcon(apps[index]).then(() => {
            if (destroyed || want !== index || fresh !== sampler || mode !== 'name') return;
            settleOn(fresh.name(apps[index])); fadeTarget = 1; settledAt = -1;
            options.onChange(); requestFrame();
          });
        }
      }
    }

    // eases that live on the CPU: a handful of numbers per frame
    fade += (fadeTarget - fade) * (1 - Math.exp(-dt * 12));
    if (Math.abs(fadeTarget - fade) < 0.004) fade = fadeTarget;
    const bloomTarget = tier.bloom ? 1 : 0, reflectionTarget = tier.reflection ? 1 : 0;
    bloom += (bloomTarget - bloom) * (1 - Math.exp(-dt * 5)); if (Math.abs(bloomTarget - bloom) < 0.01) bloom = bloomTarget;
    reflection += (reflectionTarget - reflection) * (1 - Math.exp(-dt * 5)); if (Math.abs(reflectionTarget - reflection) < 0.01) reflection = reflectionTarget;
    let sweep = -9999, sweeping = false;
    if (mode === 'name' && !moving) {
      if (now >= nextSweep) { sweepStart = now; nextSweep = now + SWEEP_EVERY; }
      const s = (now - sweepStart) / SWEEP_DURATION;
      if (s >= 0 && s < 1) { sweeping = true; sweep = lerp(-240, 820, s * s * (3 - 2 * s)); }
    }

    renderer.draw({
      width: canvas.width, height: canvas.height, originX: originX * dpr, originY: originY * dpr, unit: unit * dpr,
      time: now, age, fade, sweep, bloom, reflection,
    });
    framesDrawn++;
    cpuMs += (performance.now() - started - cpuMs) * 0.1;

    const busy = moving || sweeping || fade !== fadeTarget || bloom !== bloomTarget || reflection !== reflectionTarget || (rebuildPending && mode === 'name');
    if (busy) {
      loopState = 'animating';
      if (!forced) governor.frame(timestamp);
      frameId = requestAnimationFrame(frame);
      return;
    }
    // idle: nothing is moving. Draw the shimmer slowly, or nothing at all until the next sweep.
    loopState = 'idle';
    governor.pause();
    lastFrame = 0;
    if (mode === 'pre') return;                              // nothing is lit yet: the load sequence wakes it
    let wait = Math.max(0, nextSweep - now) * 1000;
    if (tier.idleFps > 0) wait = Math.min(wait, 1000 / tier.idleFps);
    if (Number.isFinite(wait)) idleTimer = window.setTimeout(() => { idleTimer = 0; requestFrame(); }, wait);
  }

  /* ---------- lifecycle ---------- */
  function setActive(value: boolean): void { if (active !== value) { active = value; options.onChange(); } }
  function onVisibility(): void { if (document.hidden) sleep(); else requestFrame(); }
  let resizeTimer = 0;
  function onResize(): void {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => { if (ready && !destroyed) { geometry(); requestFrame(); } }, 150);
  }
  function onContextLost(event: Event): void {
    event.preventDefault();                               // ask the browser to restore it
    contextLost = true; sleep(); setActive(false);        // the text title shows meanwhile
  }
  function onContextRestored(): void {
    try {
      renderer.init();
      contextLost = false;
      mode = 'name';
      settleOn(useSampler().name(apps[want]));
      fade = fadeTarget = 1; settledAt = -1;
      setActive(true); requestFrame();
    } catch { shutDown(); }
  }
  const onMotionPreference = () => { if (motionQuery.matches) shutDown(); };
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) requestFrame(); else sleep();
  }, { threshold: 0 });

  /** Stops for good and hands the title back to the text. */
  function shutDown(): void {
    if (destroyed) return;
    destroyed = true;
    sleep(); clearTimeout(resizeTimer);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('resize', onResize);
    motionQuery.removeEventListener('change', onMotionPreference);
    canvas.removeEventListener('webglcontextlost', onContextLost); canvas.removeEventListener('webglcontextrestored', onContextRestored);
    setActive(false);
    window.setTimeout(() => canvas.remove(), 500);         // after the cross-fade back to text
  }

  stage.insertBefore(canvas, options.before);
  document.addEventListener('visibilitychange', onVisibility); window.addEventListener('resize', onResize);
  motionQuery.addEventListener('change', onMotionPreference);
  canvas.addEventListener('webglcontextlost', onContextLost); canvas.addEventListener('webglcontextrestored', onContextRestored);
  observer.observe(stage);

  /* ---------- public sequence ---------- */
  const api: LightName = {
    get active() { return active; },
    form() {
      if (!ready) { if (pending !== 'finish') { pending = 'form'; pendingAt = clock(); } return; }
      if (mode !== 'name') toName(1, true);
    },
    set(index, direction) {
      want = index;
      if (!ready || destroyed) return;
      void useSampler().loadIcon(apps[index]).then(() => { if (want === index && !destroyed) toName(direction); });
    },
    finish() {
      if (!ready) { pending = 'finish'; return; }
      if (mode !== 'name') toName(1, true);
    },

    height: slug => sampler?.height(slug) ?? 0,
    destroy: shutDown,
  };

  /* ---------- go: wait for the display face and the first icon, then take over from the text ---------- */
  options.onTier?.(tierName);
  geometry();
  void displayFontReady().then(async fontReady => {
    if (!fontReady || destroyed) { shutDown(); return; }
    try {
      const first = useSampler();
      await first.loadIcon(apps[want]);
      if (destroyed) return;
      allocate(tier.particles);
      first.name(apps[want]);
      geometry();
      ready = true;
      if (pending === 'finish' || (pending === 'form' && clock() - pendingAt > 0.35)) {
        // the text title is already up: appear in place, lit, and cross-fade with it
        mode = 'name';
        settleOn(first.name(apps[want]));
      } else if (pending === 'form') api.form();
      setActive(true);
      pending = null;
      requestFrame();
    } catch { shutDown(); }
  });

  if (new URLSearchParams(location.search).has('perf')) {
    const stats = () => ({
      tier: tierName, forced: !!forced, ceiling, particles: count, shapePoints: targets?.shapePoints ?? 0, dpr: Math.round(dpr * 100) / 100,
      canvas: `${canvas.width}x${canvas.height}`, bloom: tier.bloom, reflection: tier.reflection, state: destroyed ? 'static' : contextLost ? 'context lost' : loopState,
      mode, cpuMs: Math.round(cpuMs * 100) / 100, framesDrawn, softwareRendering, ...governor.stats(),
    });
    window.__houstonLight = { stats, setTier: name => { if (name in TIERS || name === 'static') setTier(name as TierName); } };
    void import('./perf-overlay').then(({ mountPerfOverlay }) => mountPerfOverlay(stats, gl));
  }

  return api;
}
