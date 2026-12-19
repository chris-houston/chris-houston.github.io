/**
 * The app name, made of light.
 *
 * The name is thousands of points drawn as WebGL points. On load they fall through the beam,
 * gather into the app's icon, then into its name; on every switch they burst, whirl and re-form;
 * and they move away from the pointer. All per-point motion runs in the vertex shader
 * (motion.ts), so a frame costs the CPU a few uniforms.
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
import { appStage } from '../../data/app-stage';
import { FrameGovernor } from './governor';
import { captureInto, COLOUR_STRIDE, MOTION_STRIDE, settleTime, type Journey } from './motion';
import { LightRenderer } from './renderer';
import { displayFontReady, Sampler, type Targets } from './sampler';
import { forcedTier, higherTier, initialTier, lowerTier, recallTier, rememberTier, tierRank, TIERS, type LiveTierName, type TierName } from './tiers';

export interface LightName {
  /** True while the canvas is showing the name (false while loading, after a lost context, or once shut down). */
  readonly active: boolean;
  /** Load sequence: dust starts to fall in the beam and rise out of the floor. */
  fall(): void;
  /** Load sequence: the dust becomes the name. Unless `direct`, it gathers into the icon for a moment first. */
  form(direct?: boolean): void;
  /** How far the hero has scrolled away, 0 to 1: the points let go of the name and pour down the page. */
  scroll(amount: number): void;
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
  /** The phones: their centre is where the beam falls. */
  rig: HTMLElement;
  /** The canvas is inserted before this element. */
  before: HTMLElement;
  initialIndex: number;
  /** Called whenever `active` changes or the name's height becomes known. */
  onChange(): void;
  /** Called with the quality tier at the start and whenever the governor changes it. */
  onTier?(tier: TierName): void;
}

type Mode = 'pre' | 'fall' | 'icon' | 'name';
type RetargetOptions = { energy?: number; fly?: number; ramp?: number; stagger?: number; burst?: boolean };

const SWEEP_EVERY = 8.5, SWEEP_DURATION = 1.5;
const IDLE_ICON_AFTER = 18;          // left alone this long, the name gathers into the icon once
const MAX_AGE = 30;                  // seconds; journeys are long settled by then
const FALLBACK_RGB = [200, 200, 200] as const;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createLightName(options: LightOptions): LightName | null {
  const { stage, title, rig } = options;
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
  const gauss = () => (random() + random() + random() + random() - 2) * 0.87;

  let sampler: Sampler | null = null;
  let count = 0;
  let motion = new Float32Array(0), colour = new Uint8Array(0), seeds = new Float32Array(0);
  let targets: Targets | null = null;
  let journey: Journey = { mode: 0, startedAt: 0, fly: 0, ramp: 0.3, energy: 1, direction: 1, burst: 0, centre: [0, 0], burstCentre: [0, 0], settlesAfter: 0 };
  let mode: Mode = 'pre';
  let want = options.initialIndex;
  let ready = false, destroyed = false, contextLost = false, active = false;
  let pending: 'fall' | 'form' | 'finish' | null = null, pendingAt = 0;
  let rebuildPending = false;         // the tier changed the point count; applied at the next switch or cross-fade
  let scrollAmount = 0, scrollDrawn = 0;
  let fade = 0, fadeTarget = 0, bloom = tier.bloom ? 1 : 0, reflection = tier.reflection ? 1 : 0;
  let lastSwitch = -10, iconUntil = 0, iconExit: RetargetOptions | undefined, introIconShown = false;
  let settledAt = -1, nextSweep = Infinity, sweepStart = -10;
  const idleIconShown = new Set<number>();
  const pointer = { x: 0, y: 0, trailX: 0, trailY: 0, vx: 0, vy: 0, strength: 0, inside: false, movedAt: -10, seenAt: -10 };

  // geometry, read back from the layout
  let width = 1, height = 1, dpr = 1, originX = 0, originY = 0, unit = 1, beamX = 800;
  function geometry(): void {
    width = stage.clientWidth || 1; height = stage.clientHeight || 1;
    unit = title.offsetWidth / 700 || 1;
    originX = title.offsetLeft; originY = title.offsetTop + title.offsetHeight;
    beamX = (rig.offsetLeft + rig.offsetWidth / 2 - originX) / unit;
    dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, tier.maxDpr, Math.sqrt(tier.maxPixels / (width * height))));
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  /* ---------- buffers ---------- */
  const buffers = () => ({ motion, colour, seeds });
  function allocate(n: number): void {
    count = n;
    motion = new Float32Array(n * MOTION_STRIDE); colour = new Uint8Array(n * COLOUR_STRIDE); seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) seeds[i] = random();
  }
  function writeTarget(t: Targets, i: number, delay: number): void {
    const o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
    motion[o + 4] = t.x[i]; motion[o + 5] = t.y[i]; motion[o + 6] = t.size[i]; motion[o + 7] = t.alpha[i];
    motion[o + 10] = delay; motion[o + 11] = t.dust[i] === 2 ? 1 : 0;
    colour[c + 4] = t.colour[i * 3]; colour[c + 5] = t.colour[i * 3 + 1]; colour[c + 6] = t.colour[i * 3 + 2]; colour[c + 7] = t.wander[i] * 255;
  }
  /** Makes the current target the starting state too, so the points simply stand there. */
  function restAtTarget(i: number): void {
    const o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
    motion[o] = motion[o + 4] + motion[o + 11] * beamX; motion[o + 1] = motion[o + 5]; motion[o + 2] = motion[o + 6]; motion[o + 3] = motion[o + 7];
    motion[o + 8] = motion[o + 9] = 0;
    colour.copyWithin(c, c + 4, c + 8);
  }
  function commit(): void {
    if (contextLost) return;
    renderer.upload(motion, colour, seeds);
    renderer.setJourney(journey);
  }

  /** The sampler for the current tier; a new one whenever the point count or dust changes. */
  function useSampler(): Sampler {
    if (!sampler || sampler.count !== tier.particles || rebuildPending) {
      sampler = new Sampler(apps, tier.particles, tier.dust);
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
  /** Spawn: most points hang high in the beam, the rest lie in the floor under where the name will stand. */
  function spawn(): void {
    const key = appStage[apps[want].slug]?.rgb ?? FALLBACK_RGB;
    for (let i = 0; i < count; i++) {
      const o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
      if (seeds[i] <= 0.62) { const d = random(); motion[o] = beamX + gauss() * (16 + d * 90); motion[o + 1] = -lerp(760, 250, d * d); motion[o + 8] = gauss() * 20; motion[o + 9] = 120 + random() * 260; }
      else { motion[o] = lerp(-40, 600, random()); motion[o + 1] = -random() * 6; motion[o + 8] = gauss() * 30; motion[o + 9] = -(60 + random() * 420); }
      motion[o + 4] = motion[o]; motion[o + 5] = motion[o + 1];
      motion[o + 2] = motion[o + 6] = 1.3 + random() * 1.6;
      motion[o + 3] = 0; motion[o + 7] = 0.25 + random() * 0.6;
      motion[o + 10] = motion[o + 11] = 0;
      const m = 0.3 + random() * 0.6;
      for (let k = 0; k < 3; k++) colour[c + k] = colour[c + 4 + k] = lerp(key[k], 255, m);
      colour[c + 3] = colour[c + 7] = 128;
    }
    journey = { ...journey, mode: 0, startedAt: clock(), settlesAfter: Infinity };
    commit();
  }

  /** Sends every point from wherever it is right now toward a new set of targets. */
  function retarget(next: Targets, direction: number, opts: RetargetOptions = {}): void {
    const now = clock(), age = Math.min(now - journey.startedAt, MAX_AGE);
    const quick = now - lastSwitch < 0.34;       // stepping fast: gentler, shorter journeys
    lastSwitch = now;
    if (next.x.length !== count) {
      // the tier changed the number of points: new buffers, each new point starting where an old one is
      const old = buffers(), oldCount = count;
      allocate(next.x.length);
      for (let i = 0; i < count; i++) captureInto(old, i % oldCount, buffers(), i, journey, age, now, beamX);
    } else {
      const self = buffers();
      for (let i = 0; i < count; i++) captureInto(self, i, self, i, journey, age, now, beamX);
    }
    const stagger = opts.stagger ?? 0.2;
    let maxDelay = 0;
    for (let i = 0; i < count; i++) {
      const delay = next.dust[i] ? 0.1 + seeds[i] * 0.3 : stagger * (0.72 * (1 - clamp(next.x[i] / 560, 0, 1)) + 0.28 * seeds[i]);
      if (delay > maxDelay) maxDelay = delay;
      writeTarget(next, i, delay);
    }
    const fly = opts.fly ?? (quick ? 0.2 : 0.3), ramp = opts.ramp ?? 0.3;
    journey = {
      mode: 1, startedAt: now, fly, ramp,
      energy: opts.energy ?? (quick ? 0.4 : 1),
      direction: direction < 0 ? -1 : 1,
      burst: opts.burst === false ? 0 : 1,
      centre: [next.width * 0.62, -next.height * 0.56],
      burstCentre: [next.width / 2, -next.height / 2],
      settlesAfter: settleTime(fly, ramp, maxDelay),
    };
    targets = next;
    settledAt = -1; nextSweep = Infinity;
    commit();
    requestFrame();
  }

  /** Puts the points straight onto a set of targets, with no journey. */
  function settleOn(next: Targets): void {
    if (next.x.length !== count) allocate(next.x.length);
    for (let i = 0; i < count; i++) { writeTarget(next, i, 0); restAtTarget(i); }
    journey = { ...journey, mode: 1, startedAt: clock() - MAX_AGE, settlesAfter: 0, burst: 0 };
    targets = next;
    commit();
  }

  function toName(direction: number, opts?: RetargetOptions): void {
    mode = 'name'; fadeTarget = 1;
    retarget(useSampler().name(apps[want]), direction, opts);
  }

  /* ---------- tiers ---------- */
  function setTier(name: TierName): void {
    options.onTier?.(name);
    if (name === 'static') { shutDown(); return; }
    const previous = tier;
    tierName = name; tier = TIERS[name];
    rebuildPending = rebuildPending || tier.particles !== previous.particles || tier.dust !== previous.dust;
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

    const age = Math.min(now - journey.startedAt, MAX_AGE);
    const moving = age < journey.settlesAfter;

    // the icon gives way to the name
    if (mode === 'icon' && now > iconUntil) { toName(1, iconExit); return; }   // toName schedules the next frame

    if (!moving && mode !== 'pre' && mode !== 'fall') {
      if (settledAt < 0) { settledAt = now; if (mode === 'name') nextSweep = now + 0.05; }
      // a pending point-count change is made behind a quick fade when nothing is moving
      if (rebuildPending && mode === 'name') {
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
      // left alone for a while, the name gathers into the app's icon once, then comes back
      if (mode === 'name' && tier.idleFps > 0 && !rebuildPending && !idleIconShown.has(want) && now - settledAt > IDLE_ICON_AFTER && now - pointer.seenAt > 4) {
        const icon = useSampler().icon(apps[want]);
        idleIconShown.add(want);
        if (icon) {
          mode = 'icon'; lastSwitch = -10; iconExit = { energy: 0.55, fly: 0.22 }; iconUntil = now + 2;
          retarget(icon, 1, { energy: 0.5, fly: 0.2, ramp: 0.34, stagger: 0.14 });
        }
      }
    }

    // eases that live on the CPU: a handful of numbers per frame
    const fadeRate = fadeTarget < fade || (mode === 'name' && settledAt >= 0) ? 12 : 4;   // the opening fade is slow, cross-fades are quick
    fade += (fadeTarget - fade) * (1 - Math.exp(-dt * fadeRate));
    if (Math.abs(fadeTarget - fade) < 0.004) fade = fadeTarget;
    const bloomTarget = tier.bloom ? 1 : 0, reflectionTarget = tier.reflection ? 1 : 0;
    bloom += (bloomTarget - bloom) * (1 - Math.exp(-dt * 5)); if (Math.abs(bloomTarget - bloom) < 0.01) bloom = bloomTarget;
    reflection += (reflectionTarget - reflection) * (1 - Math.exp(-dt * 5)); if (Math.abs(reflectionTarget - reflection) < 0.01) reflection = reflectionTarget;
    const pointerOn = pointer.inside && tier.pointerRadius > 0 ? 1 : 0;
    pointer.strength += (pointerOn - pointer.strength) * (1 - Math.exp(-dt * 12));
    pointer.trailX += (pointer.x - pointer.trailX) * (1 - Math.exp(-dt * 7)); pointer.trailY += (pointer.y - pointer.trailY) * (1 - Math.exp(-dt * 7));
    pointer.vx *= Math.exp(-dt * 7); pointer.vy *= Math.exp(-dt * 7);
    const pointerBusy = Math.abs(pointerOn - pointer.strength) > 0.01
      || (pointer.strength > 0.01 && (Math.abs(pointer.x - pointer.trailX) + Math.abs(pointer.y - pointer.trailY) > 0.4 || Math.abs(pointer.vx) + Math.abs(pointer.vy) > 2));

    let sweep = -9999, sweeping = false;
    if (mode === 'name' && !moving) {
      if (now >= nextSweep) { sweepStart = now; nextSweep = now + SWEEP_EVERY; }
      const s = (now - sweepStart) / SWEEP_DURATION;
      if (s >= 0 && s < 1) { sweeping = true; sweep = lerp(-240, 820, s * s * (3 - 2 * s)); }
    }

    renderer.draw({
      width: canvas.width, height: canvas.height, originX: originX * dpr, originY: originY * dpr, unit: unit * dpr, beamX,
      time: now, age, moving, fade, sweep, bloom, reflection, scroll: scrollAmount,
      pointer: { x: pointer.x, y: pointer.y, strength: pointer.strength, trailX: pointer.trailX, trailY: pointer.trailY, vx: pointer.vx, vy: pointer.vy, radius: tier.pointerRadius },
    });
    framesDrawn++;
    cpuMs += (performance.now() - started - cpuMs) * 0.1;

    const scrolling = scrollDrawn !== scrollAmount; scrollDrawn = scrollAmount;
    const busy = moving || mode === 'fall' || sweeping || pointerBusy || scrolling || fade !== fadeTarget || bloom !== bloomTarget || reflection !== reflectionTarget || (rebuildPending && mode === 'name');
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
    let wait = Math.max(0, nextSweep - now) * 1000;
    if (tier.idleFps > 0) wait = Math.min(wait, 1000 / tier.idleFps);
    if (mode === 'icon') wait = Math.min(wait, Math.max(0, iconUntil - now) * 1000);
    if (Number.isFinite(wait)) idleTimer = window.setTimeout(() => { idleTimer = 0; requestFrame(); }, wait);
  }

  /* ---------- pointer ---------- */
  function onPointerMove(event: PointerEvent): void {
    if (!ready || !active || event.pointerType === 'touch' || !targets || tier.pointerRadius <= 0) return;
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left - originX) / unit, y = (event.clientY - rect.top - originY) / unit, now = clock();
    const dt = Math.max(0.008, now - pointer.movedAt);
    if (dt < 0.2) { pointer.vx = lerp(pointer.vx, clamp((x - pointer.x) / dt, -2600, 2600), 0.5); pointer.vy = lerp(pointer.vy, clamp((y - pointer.y) / dt, -2600, 2600), 0.5); }
    const reach = tier.pointerRadius;
    const inside = x > -reach && x < Math.max(targets.width, 240) + reach && y > -targets.height - reach && y < reach * 0.6;
    if (inside && !pointer.inside && pointer.strength < 0.05) { pointer.trailX = x; pointer.trailY = y; }
    pointer.x = x; pointer.y = y; pointer.movedAt = now; pointer.seenAt = now; pointer.inside = inside;
    if (inside || pointer.strength > 0.01) requestFrame();
  }
  function onPointerLeave(): void { pointer.inside = false; if (pointer.strength > 0.01) requestFrame(); }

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
    stage.removeEventListener('pointermove', onPointerMove); stage.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('resize', onResize);
    motionQuery.removeEventListener('change', onMotionPreference);
    canvas.removeEventListener('webglcontextlost', onContextLost); canvas.removeEventListener('webglcontextrestored', onContextRestored);
    setActive(false);
    window.setTimeout(() => canvas.remove(), 500);         // after the cross-fade back to text
  }

  stage.insertBefore(canvas, options.before);
  stage.addEventListener('pointermove', onPointerMove); stage.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', onVisibility); window.addEventListener('resize', onResize);
  motionQuery.addEventListener('change', onMotionPreference);
  canvas.addEventListener('webglcontextlost', onContextLost); canvas.addEventListener('webglcontextrestored', onContextRestored);
  observer.observe(stage);

  /* ---------- public sequence ---------- */
  const api: LightName = {
    get active() { return active; },
    fall() {
      if (!ready) { pending = pending ?? 'fall'; return; }
      if (mode !== 'pre') return;
      mode = 'fall'; fadeTarget = 1;
      journey = { ...journey, startedAt: clock() };
      requestFrame();
    },
    form(direct = false) {
      if (direct) introIconShown = true;
      if (!ready) { if (pending !== 'finish') { pending = 'form'; pendingAt = clock(); } return; }
      if (mode === 'name' || mode === 'icon') return;
      const icon = introIconShown ? null : useSampler().icon(apps[want]);
      if (icon) {
        introIconShown = true; mode = 'icon'; fadeTarget = 1; lastSwitch = -10; iconExit = undefined; iconUntil = clock() + 0.86;
        retarget(icon, 1, { burst: false, fly: 0, ramp: 0.42, stagger: 0.16 });
      } else toName(1, { burst: false, fly: 0, ramp: 0.45, stagger: 0.3 });
    },
    set(index, direction) {
      want = index;
      if (!ready || destroyed) return;
      void useSampler().loadIcon(apps[index]).then(() => { if (want === index && !destroyed) toName(direction); });
    },
    finish() {
      if (!ready) { pending = 'finish'; return; }
      if (mode !== 'name') toName(1, mode === 'icon' ? {} : { burst: false, fly: 0, ramp: 0.4, stagger: 0.25 });
    },
    scroll(amount) {
      const next = tier.pointerRadius > 84 ? clamp(amount, 0, 1) : 0;   // the lowest tier simply scrolls away
      if (next === scrollAmount) return;
      scrollAmount = next;
      requestFrame();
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
      spawn();
      ready = true;
      const late = pending === 'finish' || (pending === 'form' && clock() - pendingAt > 0.35);
      if (late) {
        // the text title is already up: appear in place and cross-fade with it
        mode = 'name'; fade = fadeTarget = 1; introIconShown = true;
        settleOn(first.name(apps[want]));
      }
      setActive(true);
      if (!late && pending === 'form') { mode = 'fall'; api.form(); }
      else if (!late && pending === 'fall') api.fall();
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
