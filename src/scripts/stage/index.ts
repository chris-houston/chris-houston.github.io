/**
 * The homepage stage: motion engine.
 *
 * Everything that moves is a damped spring stepped in one requestAnimationFrame loop, so any
 * interaction simply moves a target and the scene retargets from wherever it is. The loop runs
 * only while something is moving and sleeps when the hero is off screen.
 *
 * The server has already rendered the default app; this script takes that markup over. The
 * name made of light (scripts/light) is loaded after first paint and is optional: the text
 * title in the markup is what shows until it is ready, and wherever it cannot run.
 */
import { apps } from '../../data/apps';
import { appStage, drawsStatus, stageSides, type Rgb } from '../../data/app-stage';
import { metaHtml, shotHtml } from '../../lib/stage-markup';
import type { LightName } from '../light';
import { forcedTier, initialTier, recallTier, type TierName } from '../light/tiers';
import { clamp, lerp, SpringSet } from './spring';
import { TextTitle } from './text-title';

const COUNT = apps.length;
const FALLBACK_RGB: Rgb = [200, 200, 200];
/** How far a side phone stands in the centre one's shadow when the fan is open (1 would be unlit glass). */
const SIDE_DIM = 0.5;
const rgbOf = (index: number): Rgb => appStage[apps[index].slug]?.rgb ?? FALLBACK_RGB;
/** Wraps a carousel position into (-1.5, 1.5]. */
const wrap = (v: number): number => ((v + 1.5) % 3 + 3) % 3 - 1.5;
const fixed2 = (v: number): string => v.toFixed(2);
const smooth = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
/** Whether the optional pointer-following motion runs at full strength (1) or is held back (0). Follows the light's quality tier. */
const fxOf = (tier: TierName | null | undefined): number => (tier === 'ultra' || tier === 'high' || tier === 'medium' ? 1 : 0);
/** Seconds an app icon takes to fly from the shelf to the centre phone. */
const FLIGHT_TIME = 0.5;
/** The splash icon's width as a share of the screen's. */
const SPLASH_ICON = 0.3;

type SwapLayer = HTMLElement & { bornAt?: number };

function initStage(): void {
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => root.querySelector<T>(selector);
  const $$ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => Array.from(root.querySelectorAll<T>(selector));

  const rig = $('[data-rig]'), copy = $('[data-copy]'), title = $('[data-title]'), titleMirror = $('[data-title-mirror]');
  const shelf = $('[data-shelf]'), keys = $('[data-keys]'), rigLink = $<HTMLAnchorElement>('[data-rig-link]');
  const spot = $('.dock-spot'), tip = $('.dock-tip'), lightsEl = $('.stage-lights'), poolsEl = $('.stage-pools'), contact = $('.stage-contact');
  const world = rig && $('.rig-world', rig);
  const phoneEls = [0, 1, 2].map(j => rig && $(`[data-phone="${j}"]`, rig));
  const icons = shelf ? $$<HTMLAnchorElement>('.dock-icon', shelf) : [];
  if (!rig || !world || !copy || !title || !titleMirror || !shelf || !keys || !rigLink || !spot || !tip || !lightsEl || !poolsEl || !contact) return;
  if (phoneEls.some(el => !el) || icons.length !== COUNT) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactQuery = window.matchMedia('(max-width: 900px)');
  let reducedMotion = motionQuery.matches;
  let compact = compactQuery.matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  let fx = reducedMotion ? 0 : fxOf(forcedTier() ?? recallTier()?.tier ?? initialTier(false));
  const setFx = (level: number) => { fx = reducedMotion ? 0 : level; stage!.dataset.fx = String(fx); };
  setFx(fx);
  const lightSets = { a: $$('.light-set.a'), b: $$('.light-set.b') };
  const root = document.documentElement;

  /* ---------- the phones, and a lighter copy of them for the floor reflection ---------- */
  const mirror = rig.cloneNode(true) as HTMLElement;
  mirror.removeAttribute('data-rig');
  mirror.classList.add('is-mirror');
  mirror.setAttribute('aria-hidden', 'true');
  $$('.phone-button, .phone-back, .phone-flank', mirror).forEach(el => el.remove());
  $$('.phone', mirror).forEach(phone => $$('.phone-edge', phone).slice(1).forEach(el => el.remove()));
  $$<HTMLImageElement>('img', mirror).forEach(img => { img.alt = ''; });
  stage.insertBefore(mirror, contact);
  const mirrorWorld = $('.rig-world', mirror)!;

  // layers made and driven by the script only: the icon in flight and each screen's splash
  const layer = (className: string, html = ''): HTMLElement => {
    const el = document.createElement('i');
    el.className = className; el.setAttribute('aria-hidden', 'true'); el.innerHTML = html;
    return el;
  };
  const flyer = layer('stage-flyer', '<img alt="" draggable="false">');
  const flyerImage = flyer.firstElementChild as HTMLImageElement;
  stage.appendChild(flyer);

  const springs = new SpringSet();
  const phones = phoneEls.map((el, j) => {
    const mirrored = $(`[data-phone="${j}"]`, mirror)!;
    // each screen can show a splash (dark glass and the app's icon) that the app then launches out of
    const screen = $('.phone-screen', el!)!, shotEl = $('.phone-shot', el!)!;
    const splash = layer('phone-splash'), launcher = layer('phone-launch', '<img alt="" draggable="false">');
    screen.insertBefore(splash, shotEl);
    screen.insertBefore(launcher, shotEl.nextSibling);
    return {
      el: el!, mirrored, screen, splash, launcher, launcherIcon: launcher.firstElementChild as HTMLImageElement, glare: $('.phone-glare', el!)!,
      rise: springs.add(1, 64, 0.62),         // 0 below the floor, 1 standing on it
      pop: springs.add(1, 250, 0.5),          // the splash icon arriving on the glass
      launch: springs.add(1, 185, 0.9),      // 0 the splash, 1 the app filling the screen
      launchValue: '', clipValue: '', splashValue: '', glareValue: '',
      shot: shotEl, mirrorShot: $('.phone-shot', mirrored)!,
      dim: $('.phone-dim', el!)!, mirrorDim: $('.phone-dim', mirrored)!,
      off: $('.phone-off', el!)!, mirrorOff: $('.phone-off', mirrored)!,
      place: springs.add(j - 1, 105, 0.74),   // place on the carousel: -1 left, 0 centre, 1 right
      fan: springs.add(1, 120, 0.5),          // 0 stacked behind the centre phone, 1 fanned out
      lit: springs.add(1, 80, 1),             // screen on
      hover: springs.add(0, 210, 0.72),
      // last values written to the DOM, so unchanged styles are not written again
      side: 9, isSide: null as boolean | null, dimValue: '', offValue: '',
    };
  });

  /* ---------- state ---------- */
  let current = 0;        // the app the page is about (copy, shelf, light)
  let shown = 0;          // the app whose screens are on the phones right now
  // the side phones standing: an app with fewer than three honest screens leaves one or both away
  let hasLeft = phones[0].el.classList.contains('is-absent') ? 0 : 1, hasRight = phones[2].el.classList.contains('is-absent') ? 0 : 1;
  const spin = springs.add(0, 125, 0.68);    // half-turns; the screens swap at each x.5
  let spinGoal = 0, lastHalfTurn = 0;
  const beam = springs.add(1, 44, 1), pool = springs.add(1, 40, 1), mix = springs.add(0, 36, 1);
  const tiltX = springs.add(0, 26, 1), tiltY = springs.add(0, 26, 1);
  const indicator = springs.add(0, 190, 0.66), tipX = springs.add(0, 420, 1), magnify = springs.add(0, 300, 1);
  const iconScale = icons.map(() => springs.add(1, 430, 0.85));
  const arrival = icons.map(() => springs.add(1, 210, 0.58));   // each icon landing on the floor at load
  const hop = icons.map(() => springs.add(0, 300, 0.42));      // a small jump when the pointer reaches an icon
  const lifted = springs.add(0, 160, 1);                         // the chosen icon has left its slot and is in the air
  const swing = springs.add(0, 52, 0.6);                        // the beam swinging onto a new app, like a moving head
  const reflections = icons.map(icon => $('.dock-icon-reflection', icon)!), arts = icons.map(icon => $('.dock-icon-art', icon)!);
  let fanOpen = true, intro = false, introStart = 0, introStep = 0;
  let swingDir = 1, awayIndex = -1, awayValue = '', flicker = 1, lastSelect = -1e4, frameNow = performance.now();
  // launching: after a swap the screens wait as splashes until their pictures are decoded and the phones face front
  let armed = false, launchHold = false, decoded = true, decodeToken = 0, gateOpenAt = 0;
  let screenW = 247, screenH = 538, screenRadius = 33;
  let flight: { index: number; startedAt: number; x0: number; y0: number; size0: number } | null = null;
  let hoveredPhone = -1, pointerInDock = false, dockX = 0, tipIndex = -1, tipPlaced = false;
  let colourA: number[] = [...rgbOf(0)], colourB: number[] = [...colourA];
  let unit = 1, rigUnit = 1, iconSize = 56, iconPitch = 76, iconBase: number[] = [];
  let scrolled = 0, heroVisible = true;
  let light: LightName | null = null;

  const textTitle = new TextTitle(apps, [title, titleMirror]);
  const nameHeight = (index: number): number => {
    const slug = apps[index].slug;
    return Math.round((light?.active && light.height(slug)) || textTitle.height(slug));
  };
  const setNameHeight = () => copy.style.setProperty('--name-height', String(nameHeight(current)));

  /* ---------- sizing: the stylesheet lays the board out; these read its units back ---------- */
  function measure(): void {
    unit = parseFloat(getComputedStyle(stage!).fontSize) / 16 || 1;
    rigUnit = rig!.offsetWidth / 800 || unit;
    iconSize = icons[0].offsetWidth || 56 * unit;
    iconBase = icons.map(icon => icon.offsetLeft + iconSize / 2);
    iconPitch = iconBase.length > 1 ? iconBase[1] - iconBase[0] : iconSize * 1.36;
    screenW = phones[1].screen.offsetWidth || 247 * rigUnit; screenH = phones[1].screen.offsetHeight || 538 * rigUnit;
    screenRadius = parseFloat(getComputedStyle(phones[1].screen).borderTopLeftRadius) || screenW * 0.134;
  }

  /* ---------- screens ---------- */
  function setScreens(index: number): void {
    const app = apps[index], entry = appStage[app.slug], screens = entry?.screens;
    phones.forEach((phone, j) => {
      const screen = screens?.[j] ?? null;
      phone.shot.innerHTML = screen ? shotHtml(app, screen) : '';
      phone.mirrorShot.innerHTML = screen ? shotHtml(app, screen, true) : '';
      // a phone the app has no screen for is put away; this runs while the phones are edge-on (or under a fade), so none is seen to go
      for (const el of [phone.el, phone.mirrored]) {
        el.classList.toggle('is-absent', !screen);
        $('.phone-screen', el)!.classList.toggle('has-own-status', !!screen && !drawsStatus(screen.status));
      }
      phone.place.set(j - 1);
    });
    hasLeft = screens?.[0] ? 1 : 0; hasRight = screens?.[2] ? 1 : 0;
    if (entry) stage!.dataset.phones = stageSides(entry);
  }
  /** Puts the screens just set into their splash state; they launch once decoded and facing front (see advance). */
  function armLaunch(index: number, centreWaitsForFlyer: boolean): void {
    const icon = apps[index].icon, token = ++decodeToken;
    armed = true; decoded = false; gateOpenAt = 0;
    phones.forEach((phone, j) => {
      if (phone.launcherIcon.getAttribute('src') !== icon) phone.launcherIcon.src = icon;
      phone.launch.set(0);
      phone.pop.value = 0; phone.pop.velocity = 0; phone.pop.target = j === 1 && centreWaitsForFlyer ? 0 : 1;
    });
    const pictures = phones.flatMap(phone => $$<HTMLImageElement>('img', phone.shot));
    const done = () => { if (token === decodeToken && !decoded) { decoded = true; wake(); } };
    Promise.all(pictures.map(img => (img.decode ? img.decode() : Promise.resolve()).catch(() => { /* a broken picture must not hold the screen */ }))).then(done);
    setTimeout(done, 4000);
  }
  const preloaded = new Set<number>();
  function preload(index: number): void {
    const i = ((index % COUNT) + COUNT) % COUNT;
    if (preloaded.has(i)) return;
    preloaded.add(i);
    for (const screen of appStage[apps[i].slug]?.screens ?? []) {
      if (!screen) continue;
      const image = new Image();
      image.src = screen.src;
      image.decode?.().catch(() => { /* a missing picture only leaves that screen blank */ });
    }
  }
  /** The apps a visitor is most likely to reach next; everything once they touch the shelf. */
  const preloadNeighbours = (reach = 2) => { for (let d = 1; d <= reach; d++) { preload(current + d); preload(current - d); } };
  const preloadAll = () => { for (let i = 0; i < COUNT; i++) preload(i); };

  /* ---------- light ---------- */
  function paintSets(which: 'a' | 'b', rgb: readonly number[]): void {
    const value = rgb.map(Math.round).join(',');
    lightSets[which].forEach(set => set.style.setProperty('--rgb', value));
  }
  function setLight(rgb: Rgb): void {
    // whatever mixture is on stage right now becomes layer A; the new colour fades in as layer B
    const m = clamp(mix.value, 0, 1);
    colourA = colourA.map((v, i) => lerp(v, colourB[i], m));
    colourB = [...rgb];
    paintSets('a', colourA); paintSets('b', colourB);
    mix.value = 0; mix.velocity = 0; mix.target = 1;
    stage!.style.setProperty('--rgb', rgb.join(','));
  }
  /** The new light swings in from the side it came from while the old one swings away. */
  function swingLight(direction: number): void {
    if (reducedMotion) return;
    swingDir = direction < 0 ? -1 : 1;
    swing.value = -swingDir; swing.velocity = 0; swing.target = 0;
  }

  /* ---------- the chosen icon flies from the shelf to the centre phone ---------- */
  function startFlight(index: number): boolean {
    cancelFlight();
    if (reducedMotion || compact || coarse || !heroVisible || scrolled > 0.04) return false;
    const art = arts[index].getBoundingClientRect(), box = stage!.getBoundingClientRect();   // one read per switch, never per frame
    flight = { index, startedAt: frameNow, x0: art.left + art.width / 2 - box.left, y0: art.top + art.height / 2 - box.top, size0: art.width };
    flyerImage.src = apps[index].icon;
    flyer.style.setProperty('--c', rgbOf(index).join(','));
    if (awayIndex >= 0 && awayIndex !== index) arts[awayIndex].style.opacity = '';
    awayIndex = index; awayValue = ''; lifted.set(1);
    return true;
  }
  function cancelFlight(): void {
    if (flight) { flight = null; flyer.style.opacity = '0'; }
    lifted.target = 0;
    if (armed) phones[1].pop.target = 1;     // nothing is on its way any more: the splash shows its own icon
  }
  /** Where the flyer is `now`, written straight to its transform. Lands it when the time is up. */
  function renderFlight(now: number): void {
    if (!flight) return;
    const a = clamp((now - flight.startedAt) / (FLIGHT_TIME * 1000), 0, 1), ru = rigUnit;
    const k = 2600 / (2600 - 40);                                   // the centre phone stands a little toward the viewer
    const x1 = rig!.offsetLeft + rig!.offsetWidth / 2, y1 = rig!.offsetTop + rig!.offsetHeight - 278 * ru * k, size1 = screenW * SPLASH_ICON * k;
    const crouch = a < 0.14 ? Math.sin((Math.PI * a) / 0.14) : 0;   // a beat of anticipation before it leaves
    const b = clamp((a - 0.14) / 0.86, 0, 1), ex = smooth(b), ey = 1 - Math.pow(1 - b, 2.6);
    const x = lerp(flight.x0, x1, ex), y = lerp(flight.y0, y1, ey) + crouch * 5 * unit;
    const size = lerp(flight.size0, size1, b) * (1 + 0.42 * Math.sin(Math.PI * b)) * (1 - 0.1 * crouch);
    const lean = Math.sin(Math.PI * b) * 16 * (x1 > flight.x0 ? 1 : -1);
    flyer.style.transform = `translate3d(${fixed2(x)}px,${fixed2(y)}px,0) rotate(${fixed2(lean)}deg) scale(${(size / 100).toFixed(4)})`;
    flyer.style.opacity = '1';
    if (a >= 1) land();
  }
  function land(): void {
    if (!flight) return;
    const index = flight.index;
    flight = null;
    flyer.style.opacity = '0';
    lifted.target = 0;
    hop[index].velocity += 16;                                       // the shelf icon settles back into its slot
    const centre = phones[1];
    if (armed && centre.launch.target === 0) { centre.pop.value = 1; centre.pop.target = 1; centre.pop.velocity = 7; }   // it is the splash icon now
  }


  /* ---------- text swaps ---------- */
  // first paint and font changes: redraw the current name in place, without motion
  function placeTitle(): void {
    const slug = apps[current].slug;
    for (const box of [title!, titleMirror!]) {
      const layer = $('.swap-layer:not(.is-out)', box);
      if (!layer) continue;
      layer.innerHTML = textTitle.html(slug);
      textTitle.dress(layer, slug);
    }
    setNameHeight();
  }
  function swap(box: HTMLElement, html: string, dress?: (layer: HTMLElement) => void): void {
    $$('.swap-layer.is-out', box).forEach(layer => layer.remove());
    const outgoing = $$<SwapLayer>('.swap-layer', box);
    // freeze letters where they are, so a swap mid-animation leaves from the current pose
    const frozen = outgoing.flatMap(layer => $$('.swap-inner, .glyph', layer).map(el => [el, getComputedStyle(el).transform] as const));
    frozen.forEach(([el, transform]) => { el.style.transform = transform === 'none' ? '' : transform; });
    const now = performance.now();
    let rapid = false;
    outgoing.forEach(layer => {
      // a layer that is still arriving is dropped on the spot, so fast stepping never piles text up
      if (layer.bornAt && now - layer.bornAt < 300) { rapid = true; layer.remove(); return; }
      layer.classList.remove('is-in'); layer.classList.add('is-out');
      setTimeout(() => layer.remove(), 420);
    });
    const layer: SwapLayer = document.createElement('span');
    layer.className = 'swap-layer is-in';
    layer.bornAt = now;
    layer.setAttribute('aria-hidden', 'true');
    if (rapid) layer.style.setProperty('--delay', '0ms');
    dress?.(layer);
    layer.innerHTML = html;
    box.appendChild(layer);
  }
  function swapMeta(index: number): void {
    $$('.stage-meta.is-out', copy!).forEach(el => el.remove());
    const now = performance.now();
    let rapid = false;
    $$<SwapLayer>('.stage-meta', copy!).forEach(old => {
      if (old.bornAt && now - old.bornAt < 300) { rapid = true; old.remove(); return; }
      old.classList.remove('is-in'); old.classList.add('is-out');
      setTimeout(() => old.remove(), 240);
    });
    const meta: SwapLayer = document.createElement('div');
    meta.className = 'stage-meta is-in';
    meta.bornAt = now;
    // the new copy waits until the old name's light is out (light/index.ts, SWITCH), so the two never overlap
    meta.style.setProperty('--delay', rapid ? '0ms' : '190ms');
    meta.style.setProperty('--meta-rgb', rgbOf(index).join(','));
    meta.innerHTML = metaHtml(apps[index]);
    copy!.appendChild(meta);
  }
  function updateCopy(): void {
    const app = apps[current];
    const html = textTitle.html(app.slug), dress = (layer: HTMLElement) => textTitle.dress(layer, app.slug);
    swap(title!, html, dress); swap(titleMirror!, html, dress);
    title!.setAttribute('aria-label', app.name);
    setNameHeight();
    swapMeta(current);
    rigLink!.href = `/apps/${app.slug}/`;
    rigLink!.setAttribute('aria-label', `View app: ${app.name}`);
  }
  /** The name over an icon: only for an icon under the pointer or the keyboard, and never for the app already on stage. */
  function syncTip(): void {
    const on = tipIndex >= 0 && tipIndex !== current;
    if (on && !tip!.classList.contains('is-on')) tipPlaced = false;   // it appears over its icon rather than sliding in from the last one
    tip!.classList.toggle('is-on', on);
  }
  function updateShelf(): void {
    icons.forEach((icon, i) => {
      icon.classList.toggle('is-current', i === current);
      if (i === current) icon.setAttribute('aria-current', 'true'); else icon.removeAttribute('aria-current');
    });
    indicator.target = current;
    syncTip();
    if (compact) {
      const icon = icons[current];
      shelf!.scrollTo({ left: icon.offsetLeft - (shelf!.clientWidth - icon.offsetWidth) / 2, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  /* ---------- choosing an app ---------- */
  function select(index: number, direction = 0): void {
    const i = ((index % COUNT) + COUNT) % COUNT;
    endIntro();
    if (i === current) return;
    const dir = direction || (i > current ? 1 : -1);
    const now = performance.now(), rapid = now - lastSelect < 420;   // stepping fast: no flight, just the turn
    lastSelect = now; frameNow = frameId ? frameNow : now;
    current = i;
    updateShelf();
    updateCopy();
    light?.set(current, dir);
    setLight(rgbOf(current));
    swingLight(dir);
    preloadNeighbours();
    preload(current);
    if (reducedMotion) {
      shown = current; setScreens(current);
      stage!.classList.remove('is-fading'); void stage!.offsetWidth; stage!.classList.add('is-fading');
    } else if (shown === current) {
      spinGoal = Math.round(spin.value);                       // came back before the swap: just unwind
      cancelFlight();
    } else {
      if (Math.round(spinGoal) === Math.round(spin.value)) spinGoal += dir;   // one more half-turn; otherwise a swap is already on its way
      if (rapid) { cancelFlight(); if (armed) phones[1].pop.target = 1; } else startFlight(current);
    }
    wake();
  }
  /* ---------- frame ---------- */
  function advance(dt: number): void {
    const swapping = shown !== current;
    const sideFan = Math.max(phones[0].fan.value, phones[2].fan.value);
    const fanTarget = fanOpen && !swapping && Math.abs(spin.value - spinGoal) < 0.32 ? 1 : 0;
    phones.forEach((phone, j) => {
      phone.fan.target = fanTarget;
      if (fanTarget) { phone.fan.stiffness = j === 0 ? 96 : j === 2 ? 116 : 135; phone.fan.damping = 0.55; }
      else { phone.fan.stiffness = 520; phone.fan.damping = 1; }
      const side = Math.abs(wrap(phone.place.target)) > 0.5;
      phone.hover.target = hoveredPhone === j && side && !swapping && fanTarget ? 1 : 0;
    });
    // the turn waits a beat for the fan to close
    const waiting = swapping && sideFan > 0.55 && Math.round(spin.value) !== Math.round(spinGoal) && Math.abs(spin.velocity) < 0.5;
    spin.target = waiting ? Math.round(spin.value) : spinGoal;
    springs.step(dt);
    const halfTurn = Math.round(spin.value);
    if (halfTurn !== lastHalfTurn) {
      lastHalfTurn = halfTurn;
      // the phones are edge-on: the new screens go in as splashes, and launch once they face front
      if (shown !== current) { shown = current; setScreens(current); armLaunch(current, flight?.index === current); }
    }
    if (armed) {
      const facing = shown === current && Math.abs(spin.value - spinGoal) < 0.14;
      if (!gateOpenAt && facing && decoded && !launchHold && !flight && phones[1].pop.target === 1) gateOpenAt = frameNow;
      if (gateOpenAt) {
        let waiting = false;
        phones.forEach((phone, j) => {
          if (phone.launch.target === 1) return;
          if (frameNow - gateOpenAt >= (j === 1 ? 0 : j === 0 ? 100 : 170)) phone.launch.target = 1;
          else waiting = true;
        });
        if (!waiting && phones.every(phone => phone.launch.value > 0.995)) armed = false;
      }
    }
  }

  let lastCopyOpacity = '';
  function render(): void {
    const u = unit, ru = rigUnit;
    const spread = 244 * ru, away = reducedMotion || compact ? 0 : scrolled;
    const turn = spin.value - Math.round(spin.value), lift = Math.sin(Math.PI * Math.abs(turn));
    const dark = 1 - clamp(beam.value, 0, 1);
    let sideFan = 0;
    renderFlight(frameNow);     // first: a landing hands the icon to the centre screen within this same frame
    phones.forEach((phone, j) => {
      const c = wrap(phone.place.value), a = Math.abs(c), s = c < 0 ? -1 : 1, a1 = Math.min(a, 1), behind = Math.max(0, a - 1) * 2;
      const fan = phone.fan.value, fanC = clamp(fan, 0, 1);
      const out = a <= 1 ? a : 1 - behind;
      let x = s * spread * out, z = a <= 1 ? lerp(40, -260, a) : -260 - 230 * behind, rotateY = -s * 31 * out, dim = a1 * SIDE_DIM;
      // scrolling away: the fan opens flat and steps back
      rotateY *= 1 - 0.92 * away; x *= 1 + 0.2 * away; z = lerp(z, 40, away); dim *= 1 - 0.55 * away;
      const h = phone.hover.value * a1 * fanC;
      z += 125 * h; dim *= 1 - 0.92 * h; rotateY *= 1 - 0.22 * h; x += s * 14 * ru * h;
      const tx = lerp(s * 12 * ru * a1, x, fan);
      const tz = lerp(40 - 80 * a1, z, fan) * ru;
      const ty = -18 * ru * lift - 6 * ru * h + (1 - phone.rise.value) * 572 * ru;
      const transform = `translate3d(${fixed2(tx)}px,${fixed2(ty)}px,${fixed2(tz)}px) rotateY(${fixed2(rotateY * fan + turn * 180)}deg) scale(${(1 - 0.045 * lift).toFixed(4)})`;
      phone.el.style.transform = transform; phone.mirrored.style.transform = transform;
      const dimValue = clamp(lerp(a1 * 0.96, dim, fanC) + dark * 0.85 * (1 - a1), 0, 1).toFixed(3);
      if (phone.dimValue !== dimValue) { phone.dimValue = dimValue; phone.dim.style.opacity = dimValue; phone.mirrorDim.style.opacity = dimValue; }
      // the screen: off, then a splash (dark glass, the icon), then the app opening out of the icon
      const power = clamp(phone.lit.value, 0, 1), open = clamp(phone.launch.value, 0, 1);
      const offValue = (1 - power).toFixed(3);
      if (phone.offValue !== offValue) {
        phone.offValue = offValue; phone.off.style.opacity = offValue;
        phone.mirrorOff.style.opacity = (1 - power * open).toFixed(3);
      }
      let clipValue = '', launchValue = '', splashValue = '0';
      if (open < 0.999) {
        const iconSize = screenW * SPLASH_ICON, w = lerp(iconSize, screenW, open), hh = lerp(iconSize, screenH, open);
        // a true launch zoom: the picture itself grows out of the icon while its window opens from a square to the whole screen
        const zoom = w / screenW;
        clipValue = open < 0.002 ? 'inset(50%)' : `inset(${((screenH - hh / zoom) / 2).toFixed(1)}px 0px round ${(lerp(iconSize * 0.23, screenRadius, open) / zoom).toFixed(1)}px)|scale(${zoom.toFixed(4)})`;
        const arrived = phone.pop.value;
        launchValue = `${(clamp(arrived * 1.6, 0, 1) * (1 - smooth(open / 0.5))).toFixed(3)}|scale(${((w / iconSize) * lerp(0.55, 1, arrived)).toFixed(4)})`;
        splashValue = '1';
      }
      if (phone.clipValue !== clipValue) {
        phone.clipValue = clipValue;
        const cut = clipValue.indexOf('|');
        phone.shot.style.clipPath = cut < 0 ? clipValue : clipValue.slice(0, cut);
        phone.shot.style.transform = cut < 0 ? '' : clipValue.slice(cut + 1);
        phone.mirrorOff.style.opacity = (1 - power * open).toFixed(3);
      }
      if (phone.launchValue !== launchValue) {
        phone.launchValue = launchValue;
        const cut = launchValue.indexOf('|');
        phone.launcher.style.opacity = cut < 0 ? '0' : launchValue.slice(0, cut);
        if (cut >= 0) phone.launcher.style.transform = launchValue.slice(cut + 1);
      }
      if (phone.splashValue !== splashValue) { phone.splashValue = splashValue; phone.splash.style.opacity = splashValue; phone.splash.style.display = splashValue === '0' ? 'none' : ''; }   // gone entirely when unused, so its waiting pulse costs nothing
      // the highlight on the glass leans with the light
      const glareValue = fx >= 1 ? fixed2((tiltX.value * 6 + swing.value * 3) * (1 - a1 * 0.5)) : '0.00';
      if (phone.glareValue !== glareValue) { phone.glareValue = glareValue; phone.glare.style.transform = `translate3d(${glareValue}%,0,0)`; }
      const side = a < 0.02 ? phone.side : s;
      if (side !== phone.side) { phone.side = side; const from = s < 0 ? '90deg' : '270deg'; phone.dim.style.setProperty('--dim-from', from); phone.mirrorDim.style.setProperty('--dim-from', from); }
      const isSide = Math.abs(wrap(phone.place.target)) > 0.5;
      if (isSide !== phone.isSide) { phone.isSide = isSide; phone.el.classList.toggle('is-side', isSide); }
      if (j !== 1) sideFan += fanC / 2;
    });

    const worldTransform = `translate3d(0,${fixed2(away * 70 * ru)}px,0) rotateX(${fixed2(-tiltY.value * 2.2 * (1 - away))}deg) rotateY(${fixed2(tiltX.value * 4.5 * (1 - away))}deg)`;
    world!.style.transform = worldTransform; mirrorWorld.style.transform = worldTransform;

    const mixed = clamp(mix.value, 0, 1), beamOn = clamp(beam.value, 0, 1) * flicker, poolOn = clamp(pool.value, 0, 1) * (0.4 + 0.6 * flicker);
    // the beam is a follow-spot: it leans after the pointer, and on a switch the old colour swings
    // away while the new one swings in. Each set turns about the top of its cone; its pool on the floor slides with it.
    const follow = (fx >= 1 ? tiltX.value * 3.4 : tiltX.value * 1.2) * (1 - away);
    const angleB = follow + swing.value * 15, angleA = follow + (swing.value + swingDir) * 15;
    const reach = 864 * u, radians = Math.PI / 180;
    const aim = (angle: number) => `rotate(${fixed2(angle)}deg)`, slide = (angle: number) => `translate3d(${fixed2(Math.tan(angle * radians) * reach)}px,0,0)`;
    lightSets.a.forEach((set, i) => { set.style.opacity = (1 - mixed).toFixed(3); set.style.transform = i ? slide(angleA) : aim(angleA); });
    lightSets.b.forEach((set, i) => { set.style.opacity = mixed.toFixed(3); set.style.transform = i ? slide(angleB) : aim(angleB); });
    lightsEl!.style.opacity = (beamOn * (1 - 0.8 * away)).toFixed(3);
    lightsEl!.style.transform = beamOn < 0.999 || away > 0 ? `scale(${(1 + 0.5 * away).toFixed(4)},${((0.62 + 0.38 * beamOn) * (1 + 0.35 * away)).toFixed(4)})` : '';
    poolsEl!.style.opacity = (poolOn * (1 - 0.7 * away)).toFixed(3);
    mirror.style.opacity = (0.42 * poolOn * (1 - 0.6 * away)).toFixed(3);
    const copyOpacity = clamp(1 - away * 1.7, 0, 1).toFixed(3);
    if (copyOpacity !== lastCopyOpacity) { lastCopyOpacity = copyOpacity; copy!.style.opacity = copyOpacity; }
    contact!.style.opacity = (0.8 * beamOn).toFixed(3);
    // the shadow on the floor lies under the phones that are standing: it reaches out only to the sides that have one
    contact!.style.transform = `translate3d(${fixed2(tiltX.value * 10 * u + (hasRight - hasLeft) * 61.5 * ru * sideFan)}px,0,0) scaleX(${lerp(0.56, 0.56 + 0.22 * (hasLeft + hasRight), sideFan).toFixed(3)})`;

    renderDock();
  }

  function renderDock(): void {
    const u = unit, grow: number[] = [], centre: number[] = [];
    const magnified = clamp(magnify.value, 0, 1), sigma = 62 * u;
    let total = 0, pointerAnchor = 0;
    for (let i = 0; i < COUNT; i++) {
      const d = dockX - iconBase[i];
      iconScale[i].target = 1 + (i === current ? 0.3 : 0) + (reducedMotion ? 0 : 0.5) * magnify.target * Math.exp(-(d * d) / (2 * sigma * sigma));
    }
    for (let i = 0; i < COUNT; i++) {
      grow[i] = iconSize * (iconScale[i].value - 1); total += grow[i];
      pointerAnchor += grow[i] * clamp((dockX - (iconBase[i] - iconPitch / 2)) / iconPitch, 0, 1);
    }
    // icons push their neighbours apart; the row stays centred, or pinned under the pointer
    const anchor = lerp(total / 2, pointerAnchor, magnified);
    let acc = 0;
    for (let i = 0; i < COUNT; i++) {
      centre[i] = iconBase[i] + acc + grow[i] / 2 - anchor; acc += grow[i];
      // each icon drops onto the floor and squashes as it lands; its reflection comes up to meet it
      const landed = arrival[i].value, over = Math.max(0, landed - 1), drop = Math.max(0, 1 - landed) * 74 * u + Math.max(0, hop[i].value) * 9 * u;
      const scale = iconScale[i].value;
      icons[i].style.transform = `translate3d(${fixed2(centre[i] - iconBase[i])}px,${fixed2(-drop)}px,0) scale(${(scale * (1 + over * 1.5)).toFixed(4)},${(scale * (1 - over * 2.4)).toFixed(4)})`;
      const reflected = drop > 0.01 ? `translate3d(0,${fixed2((2 * drop) / scale)}px,0)` : '';
      if (reflections[i].style.transform !== reflected) reflections[i].style.transform = reflected;
      const opacity = clamp(landed * 2.2, 0, 1).toFixed(2);
      if (icons[i].style.opacity !== opacity) icons[i].style.opacity = opacity;
    }
    // the icon in flight leaves a ghost in its slot
    const awayNow = awayIndex >= 0 ? (1 - 0.8 * clamp(lifted.value, 0, 1)).toFixed(2) : '';
    if (awayNow !== awayValue && awayIndex >= 0) {
      awayValue = awayNow;
      arts[awayIndex].style.opacity = awayNow === '1.00' ? '' : awayNow;
      if (awayNow === '1.00' && !flight) { awayIndex = -1; awayValue = ''; }
    }
    const k = clamp(indicator.value, 0, COUNT - 1), i0 = Math.floor(k), i1 = Math.min(COUNT - 1, i0 + 1);
    const spotX = lerp(centre[i0], centre[i1], k - i0) + (indicator.value - k) * iconPitch;
    spot!.style.transform = `translate3d(${fixed2(spotX)}px,0,0)`;
    spot!.style.opacity = clamp(arrival[current].value, 0, 1).toFixed(2);
    const tipFor = tipIndex >= 0 ? tipIndex : current;
    tipX.target = centre[tipFor];
    if (!tipPlaced) { tipPlaced = true; tipX.snap(); }
    tip!.style.transform = `translate3d(calc(${fixed2(tipX.value)}px - 50%),${fixed2(-(iconSize * iconScale[tipFor].value - iconSize) - 12 * u)}px,0)`;
  }

  let frameId = 0, lastFrame = 0;
  function tick(now: number): void {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now; frameNow = now;
    if (intro) introTimeline(now);
    const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
    for (let s = 0; s < steps; s++) advance(h);
    render();
    if (!heroVisible) { frameId = 0; return; }              // nothing to draw for: resumes in wake()
    // a screen still waiting for its picture does not keep the loop awake: the decode wakes it
    if (intro || shown !== current || springs.busy || flight || (armed && decoded && !launchHold)) { frameId = requestAnimationFrame(tick); return; }
    // at rest: settle everything exactly, draw once more, and stop
    frameId = 0;
    springs.snap();
    spin.set(0); spinGoal = lastHalfTurn = 0;
    phones.forEach(phone => phone.place.set(wrap(phone.place.target)));
    render();
  }
  function wake(): void {
    if (!heroVisible || frameId) return;
    lastFrame = performance.now();
    frameId = requestAnimationFrame(tick);
  }

  /* ---------- load sequence ---------- */
  function startIntro(): void {
    intro = true; introStep = 0; introStart = performance.now(); fanOpen = false;
    stage!.classList.add('is-intro-waiting', 'is-rising');
    root.classList.add('stage-intro-dark');
    beam.set(0); pool.set(0); flicker = 0;
    phones.forEach(phone => { phone.fan.set(0); phone.lit.set(0); phone.rise.set(0); });
    launchHold = true;
    armLaunch(current, false);
    phones.forEach(phone => { phone.pop.target = 0; });
    arrival.forEach(spring => spring.set(0));
    render();
    wake();
  }
  function revealCopy(animated: boolean): void {
    stage!.classList.remove('is-intro-waiting');
    if (!animated) return;
    $$('.stage-title .swap-layer').forEach(layer => { layer.classList.add('is-in'); layer.style.setProperty('--delay', '0ms'); });
    $$('.stage-meta', copy!).forEach(meta => { meta.classList.add('is-in'); meta.style.setProperty('--delay', '260ms'); });
  }
  /** The beam strikes like a lamp: on, one soft dip, then steady. */
  const strike = (t: number): number => (t < 0 ? 0 : t < 80 ? 0.6 : t < 150 ? 0.34 : 1);
  // the light strikes; the phones come up out of the floor as one dark slab with their reflection; the slab
  // fans open and each glass wakes with the app's icon; the shelf drops in as a wave; the icons launch into
  // their screens, centre first; the words and the name arrive with them. Readable inside two seconds.
  function introTimeline(now: number): void {
    const t = now - introStart;
    if (introStep < 1 && t >= 40) { introStep = 1; root.classList.remove('stage-intro-dark'); }
    if (introStep < 2 && t >= 140) { introStep = 2; beam.target = 1; beam.stiffness = 110; }
    flicker += (strike(t - 140) - flicker) * 0.6;
    if (introStep < 3 && t >= 260) { introStep = 3; phones.forEach(phone => { phone.rise.target = 1; }); pool.target = 1; }
    if (introStep < 4 && t >= 640) { introStep = 4; fanOpen = true; phones.forEach(phone => { phone.lit.target = 1; }); phones[1].pop.target = 1; }
    if (introStep === 4 && t >= 730) { phones[0].pop.target = 1; phones[2].pop.target = 1; }
    arrival.forEach((spring, i) => { if (!spring.target && t >= 620 + i * 38) spring.target = 1; });
    if (introStep < 5 && t >= 900) { introStep = 5; phones[0].pop.target = 1; phones[2].pop.target = 1; launchHold = false; revealCopy(true); light?.form(); }
    if (introStep === 5 && t >= 2300 && !armed) { intro = false; flicker = 1; beam.stiffness = 44; stage!.classList.remove('is-rising'); }
    if (introStep === 5 && t >= 6000) endIntro();     // pictures that never arrive do not hold the page in its opening
  }
  /** Any deliberate input skips what is left of the load sequence. */
  function endIntro(): void {
    if (!intro) return;
    intro = false; fanOpen = true;
    root.classList.remove('stage-intro-dark');
    beam.target = 1; pool.target = 1; beam.snap(); pool.snap(); flicker = 1; beam.stiffness = 44;
    stage!.classList.remove('is-rising');
    launchHold = false;
    arrival.forEach(spring => { spring.target = 1; if (spring.value < 0.7) spring.set(1); });
    phones.forEach(phone => {
      phone.lit.set(1); phone.rise.set(1); phone.pop.set(1);
      if (decoded) phone.launch.set(1);                       // a picture still loading keeps its splash and launches when it lands
      phone.fan.target = 1; if (phone.fan.value < 0.6) { phone.fan.value = 1; phone.fan.velocity = 0; }
    });
    if (decoded) armed = false;
    if (introStep < 5) revealCopy(false);
    introStep = 5;
    light?.finish();
    wake();
  }

  /* ---------- input ---------- */
  let lastKey = 0;
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, [contenteditable]')) return;
    const dir = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;   // up and down belong to the page
    if (!dir) { if (event.key !== 'Tab' && event.key !== 'Shift') endIntro(); return; }
    if (!heroVisible || (!compact && scrolled > 0.6)) return;
    event.preventDefault();
    const now = performance.now();
    if (event.repeat && now - lastKey < 110) return;   // a held key steps at a readable pace
    lastKey = now;
    const inDock = icons.includes(document.activeElement as HTMLAnchorElement);
    select(current + dir, dir);
    // keyboard focus that is already on a shelf icon follows the app; focus anywhere else is left alone
    if (inDock) icons[current].focus({ preventScroll: true });
  });
  stage.addEventListener('pointerdown', endIntro);
  stage.addEventListener('wheel', endIntro, { passive: true });
  stage.addEventListener('touchmove', endIntro, { passive: true });
  keys.hidden = false;
  $$<HTMLButtonElement>('[data-step]', keys).forEach(button => {
    const dir = Number(button.dataset.step);
    button.addEventListener('click', () => select(current + dir, dir));
  });

  const plainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  const showTip = (i: number) => { if (tipIndex !== i) { tipIndex = i; tip.textContent = apps[i].name; syncTip(); } };
  const hideTip = () => { tipIndex = -1; syncTip(); };
  icons.forEach((icon, i) => {
    // each icon is a real link to the app's page; a plain click puts the app on stage instead,
    // and a click on the app already on stage follows the link
    icon.addEventListener('click', event => { if (!plainClick(event) || i === current) return; event.preventDefault(); select(i); });
    icon.addEventListener('focus', () => {
      if (pointerInDock || !icon.matches(':focus-visible')) return;
      dockX = iconBase[i]; magnify.target = 1; showTip(i); wake();
    });
    icon.addEventListener('blur', () => { if (!pointerInDock) { magnify.target = 0; hideTip(); wake(); } });
  });
  shelf.addEventListener('pointermove', event => {
    if (intro || event.pointerType === 'touch' || compact) return;
    preloadAll();
    const x = event.clientX - shelf.getBoundingClientRect().left;
    pointerInDock = true; dockX = x; magnify.target = 1;
    let nearest = 0;
    iconBase.forEach((base, i) => { if (Math.abs(base - x) < Math.abs(iconBase[nearest] - x)) nearest = i; });
    if (nearest !== tipIndex && !reducedMotion) hop[nearest].velocity += 13;
    showTip(nearest);
    wake();
  });
  shelf.addEventListener('pointerleave', () => { pointerInDock = false; magnify.target = 0; hideTip(); wake(); });
  shelf.addEventListener('touchstart', preloadAll, { passive: true, once: true });

  stage.addEventListener('pointermove', event => {
    if (reducedMotion || event.pointerType === 'touch') return;
    const r = stage.getBoundingClientRect();
    tiltX.target = clamp(((event.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    tiltY.target = clamp(((event.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    wake();
  });
  stage.addEventListener('pointerleave', () => { tiltX.target = 0; tiltY.target = 0; hoveredPhone = -1; wake(); });
  // the phones are one link to the app's page (.rig-link lies over them); the side phone under the pointer still lights
  rigLink.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    // thirds of the fan, measured from the rig (800 units wide about the fan's centre): the link itself is narrower when a side is away
    const box = rig.getBoundingClientRect(), third = clamp(Math.floor((event.clientX - box.left - box.width / 2) / (box.width * 0.305) + 1.5), 0, 2) - 1;
    const found = phones.findIndex(phone => Math.round(wrap(phone.place.target)) === third);
    const over = found >= 0 && phones[found].el.classList.contains('is-absent') ? -1 : found;
    if (over !== hoveredPhone) { hoveredPhone = over; wake(); }
  });
  rigLink.addEventListener('pointerleave', () => { hoveredPhone = -1; wake(); });

  motionQuery.addEventListener('change', () => {
    reducedMotion = motionQuery.matches;
    if (reducedMotion) { endIntro(); cancelFlight(); setFx(0); tiltX.target = 0; tiltY.target = 0; spinGoal = Math.round(spin.value); }
    wake();
  });
  const relayout = () => { compact = compactQuery.matches; measure(); onScroll(); wake(); if (!frameId) render(); };
  let resizeTimer = 0;
  window.addEventListener('resize', () => { relayout(); clearTimeout(resizeTimer); resizeTimer = window.setTimeout(relayout, 160); });

  /* ---------- scroll: the hero winds down as it leaves, and the loop sleeps when it is gone ---------- */
  function onScroll(): void {
    const s = clamp(window.scrollY / ((stage!.offsetHeight || 1) * 0.9), 0, 1);
    if (s !== scrolled) {
      if (s > 0.004 !== scrolled > 0.004) stage!.classList.toggle('is-scrolled', s > 0.004 && !compact);
      scrolled = s;
      if (!frameId && heroVisible) render();
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  new IntersectionObserver(entries => {
    heroVisible = entries[entries.length - 1].isIntersecting;
    if (heroVisible) { wake(); if (!frameId) render(); }
    else if (frameId) { cancelAnimationFrame(frameId); frameId = 0; }
  }, { threshold: 0 }).observe(stage);

  /* ---------- the name made of light: loaded after first paint, never in the way of it ---------- */
  function loadLight(): void {
    import('../light').then(({ createLightName }) => {
      light = createLightName({
        stage: stage!, title: title!, before: copy!, initialIndex: current,
        onChange: () => { stage!.classList.toggle('is-lit', !!light?.active); setNameHeight(); },
        onTier: tier => setFx(fxOf(tier)),
      });
      if (!light) return;
      // catch up with whatever the load sequence has already done
      if (!intro) light.finish();
      else if (introStep >= 5) light.form();
    }).catch(() => { /* the text title is already on screen */ });
  }

  /* ---------- go ---------- */
  measure();
  let fitSignature = textTitle.fit();
  placeTitle();
  paintSets('a', colourA); paintSets('b', colourB);
  const refit = () => {
    const signature = textTitle.fit();
    if (signature !== fitSignature) { fitSignature = signature; placeTitle(); }   // redraw only if the font changed its measure
    measure(); wake();
  };
  const titleStyle = getComputedStyle(title);
  document.fonts?.load(`${titleStyle.fontWeight} 100px ${titleStyle.fontFamily}`).then(refit, refit);
  document.fonts?.ready.then(refit);
  onScroll();
  if (reducedMotion) render(); else startIntro();
  root.classList.remove('stage-prelude');     // the inline script in StageHero held the stage dark until now
  setTimeout(() => stage.classList.remove('is-intro-waiting'), 4000);   // never leave the copy hidden
  stage.dataset.ready = 'true';

  const idle = (task: () => void, timeout: number) => ('requestIdleCallback' in window ? window.requestIdleCallback(task, { timeout }) : setTimeout(task, Math.min(timeout, 400)));
  if (!reducedMotion) requestAnimationFrame(() => setTimeout(loadLight, 0));
  idle(() => preloadNeighbours(navigator.connection?.saveData ? 1 : 2), 1500);

  if (new URLSearchParams(location.search).has('perf')) {
    // test hook for real-device checks, only with ?perf in the address
    window.__houstonStage = { select, replay: () => { endIntro(); startIntro(); }, state: () => ({ current, shown, intro, armed, fx, running: !!frameId, scrolled, heroVisible }) };
  }
}

initStage();
