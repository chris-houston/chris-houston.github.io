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
import { appPreviews } from '../../data/app-previews';
import { appStage, type Rgb } from '../../data/app-stage';
import { metaHtml, padIndex, shotHtml } from '../../lib/stage-markup';
import type { LightName } from '../light';
import { clamp, lerp, SpringSet } from './spring';
import { TextTitle } from './text-title';

const COUNT = apps.length;
const FALLBACK_RGB: Rgb = [200, 200, 200];
const rgbOf = (index: number): Rgb => appStage[apps[index].slug]?.rgb ?? FALLBACK_RGB;
/** Wraps a carousel position into (-1.5, 1.5]. */
const wrap = (v: number): number => ((v + 1.5) % 3 + 3) % 3 - 1.5;
const fixed2 = (v: number): string => v.toFixed(2);

type SwapLayer = HTMLElement & { bornAt?: number };

function initStage(): void {
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => root.querySelector<T>(selector);
  const $$ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => Array.from(root.querySelectorAll<T>(selector));

  const rig = $('[data-rig]'), copy = $('[data-copy]'), title = $('[data-title]'), titleMirror = $('[data-title-mirror]');
  const fine = $('[data-fine]'), counter = $('[data-count]'), shelf = $('[data-shelf]'), keys = $('[data-keys]');
  const spot = $('.dock-spot'), tip = $('.dock-tip'), lightsEl = $('.stage-lights'), poolsEl = $('.stage-pools'), contact = $('.stage-contact');
  const world = rig && $('.rig-world', rig);
  const phoneEls = [0, 1, 2].map(j => rig && $(`[data-phone="${j}"]`, rig));
  const icons = shelf ? $$<HTMLAnchorElement>('.dock-icon', shelf) : [];
  if (!rig || !world || !copy || !title || !titleMirror || !fine || !counter || !shelf || !keys || !spot || !tip || !lightsEl || !poolsEl || !contact) return;
  if (phoneEls.some(el => !el) || icons.length !== COUNT) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactQuery = window.matchMedia('(max-width: 760px)');
  let reducedMotion = motionQuery.matches;
  let compact = compactQuery.matches;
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

  const springs = new SpringSet();
  const phones = phoneEls.map((el, j) => {
    const mirrored = $(`[data-phone="${j}"]`, mirror)!;
    return {
      el: el!, mirrored,
      shot: $('.phone-shot', el!)!, mirrorShot: $('.phone-shot', mirrored)!,
      dim: $('.phone-dim', el!)!, mirrorDim: $('.phone-dim', mirrored)!,
      off: $('.phone-off', el!)!, mirrorOff: $('.phone-off', mirrored)!,
      launchIcon: $<HTMLImageElement>('.launch-icon', el!), mirrorLaunchIcon: $<HTMLImageElement>('.launch-icon', mirrored),
      bootToken: 0, glare: '',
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
  const spin = springs.add(0, 125, 0.68);    // half-turns; the screens swap at each x.5
  let spinGoal = 0, lastHalfTurn = 0;
  const beam = springs.add(1, 44, 1), pool = springs.add(1, 40, 1), mix = springs.add(0, 36, 1);
  const rise = springs.add(1, 70, 0.78);     // the phones coming up out of the dark at load
  const tiltX = springs.add(0, 26, 1), tiltY = springs.add(0, 26, 1);
  const indicator = springs.add(0, 190, 0.66), tipX = springs.add(0, 420, 1), magnify = springs.add(0, 300, 1);
  const iconScale = icons.map(() => springs.add(1, 430, 0.85));
  const arrival = icons.map(() => springs.add(1, 210, 0.58));   // each icon landing on the floor at load
  let fanOpen = true, intro = false, introStart = 0, introStep = 0;
  let hoveredPhone = -1, pointerInDock = false, dockX = 0, tipIndex = -1, tipPlaced = false;
  let colourA: number[] = [...rgbOf(0)], colourB: number[] = [...colourA];
  let unit = 1, rigUnit = 1, iconSize = 56, iconPitch = 76, iconBase: number[] = [];
  let scrolled = 0, heroVisible = true, pendingShow = -1;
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
  }

  /* ---------- screens ---------- */
  function setScreens(index: number): void {
    const app = apps[index], screens = appStage[app.slug]?.screens, previews = appPreviews[app.slug] ?? [];
    phones.forEach((phone, j) => {
      const screen = screens?.[j];
      phone.shot.innerHTML = screen ? shotHtml(app, previews, screen) : '';
      phone.mirrorShot.innerHTML = screen ? shotHtml(app, previews, screen, true) : '';
      phone.place.set(j - 1);
    });
  }
  const preloaded = new Set<number>();
  function preload(index: number): void {
    const i = ((index % COUNT) + COUNT) % COUNT;
    if (preloaded.has(i)) return;
    preloaded.add(i);
    const previews = appPreviews[apps[i].slug] ?? [];
    for (const screen of appStage[apps[i].slug]?.screens ?? []) {
      const preview = previews[screen.preview - 1];
      if (!preview) continue;
      const image = new Image();
      image.src = preview.src;
      image.decode?.().catch(() => { /* a missing preview only leaves that screen blank */ });
    }
  }
  /** The apps a visitor is most likely to reach next; everything once they touch the shelf. */
  const preloadNeighbours = (reach = 2) => { for (let d = 1; d <= reach; d++) { preload(current + d); preload(current - d); } };
  const preloadAll = () => { for (let i = 0; i < COUNT; i++) preload(i); };

  /* ---------- launching: a phone "opens" its app the way a phone does ----------
     The screen wakes into the app's colour with its icon, holds until the screenshot is
     decoded (so a screen is never blank), then the icon zooms through the glass into the app.
     Everything here is CSS animation on transform and opacity, started by two classes. */
  const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
  function boot(phone: (typeof phones)[number], index: number, hold: number): void {
    const token = ++phone.bootToken;
    const els = [phone.el, phone.mirrored];
    const rgb = rgbOf(index).join(','), icon = apps[index].icon;
    for (const icn of [phone.launchIcon, phone.mirrorLaunchIcon]) if (icn && icn.getAttribute('src') !== icon) icn.src = icon;
    els.forEach(el => {
      el.style.setProperty('--launch-rgb', rgb);
      el.classList.remove('is-booting', 'is-opening');
    });
    void phone.el.offsetWidth;                                   // restart the animations
    els.forEach(el => el.classList.add('is-booting'));
    const images = Array.from(phone.shot.querySelectorAll('img'));
    const decoded = Promise.all(images.map(img => (img.decode ? img.decode().catch(() => undefined) : undefined)));
    void Promise.race([Promise.all([decoded, delay(hold)]), delay(2600)]).then(() => {
      if (phone.bootToken !== token) return;
      els.forEach(el => { el.classList.remove('is-booting'); el.classList.add('is-opening'); });
      setTimeout(() => { if (phone.bootToken === token) els.forEach(el => el.classList.remove('is-opening')); }, 950);
    });
  }
  /** Shows the screenshots at once, with no launch (reduced motion, skipped intro). */
  function unboot(phone: (typeof phones)[number]): void {
    phone.bootToken++;
    [phone.el, phone.mirrored].forEach(el => el.classList.remove('is-booting', 'is-opening'));
  }
  const centrePhone = () => phones.find(phone => Math.abs(wrap(phone.place.target)) < 0.5) ?? phones[1];

  /** The chosen app's icon lifts off the shelf and flies into the centre phone. */
  let lastFlight = 0;
  function launchFromDock(index: number): void {
    const now = performance.now();
    const quick = now - lastFlight < 380;
    lastFlight = now;
    const icon = icons[index];
    icon.classList.remove('is-tapped'); void icon.offsetWidth; icon.classList.add('is-tapped');
    if (reducedMotion || compact || quick || !heroVisible || scrolled > 0.3) return;
    const screen = $('.phone-screen', centrePhone().el);
    if (!screen) return;
    const from = icon.getBoundingClientRect(), to = screen.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const ghost = document.createElement('img');
    ghost.className = 'dock-flight';
    ghost.src = apps[index].icon; ghost.alt = ''; ghost.setAttribute('aria-hidden', 'true');
    ghost.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;--c:${rgbOf(index).join(',')}`;
    document.body.appendChild(ghost);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height * 0.47 - (from.top + from.height / 2);
    const scale = (to.width * 0.3) / from.width;
    const animation = ghost.animate([
      { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 },
      { transform: `translate3d(${dx * 0.28}px,${dy * 0.7}px,0) scale(${lerp(1, scale, 0.5)}) rotate(${dx > 0 ? 8 : -8}deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate3d(${dx * 0.9}px,${dy * 1.02}px,0) scale(${scale * 0.96})`, opacity: 0.9, offset: 0.84 },
      { transform: `translate3d(${dx}px,${dy}px,0) scale(${scale * 1.6})`, opacity: 0 },
    ], { duration: 720, easing: 'cubic-bezier(.5,0,.25,1)' });
    animation.onfinish = animation.oncancel = () => ghost.remove();
  }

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
    if (rapid) meta.style.setProperty('--delay', '0ms');
    meta.style.setProperty('--meta-rgb', rgbOf(index).join(','));
    meta.innerHTML = metaHtml(apps[index]);
    copy!.appendChild(meta);
  }
  function updateCopy(direction: number): void {
    const app = apps[current];
    counter!.style.setProperty('--dir', String(direction));
    swap(counter!, `<span class="swap-line"><span class="swap-inner">${padIndex(current)}</span></span>`);
    const html = textTitle.html(app.slug), dress = (layer: HTMLElement) => textTitle.dress(layer, app.slug);
    swap(title!, html, dress); swap(titleMirror!, html, dress);
    title!.setAttribute('aria-label', app.name);
    setNameHeight();
    swapMeta(current);
    const isLlama = app.slug === 'daily-llama';   // the "unofficial companion" line belongs to Daily Llama
    fine!.classList.toggle('is-gone', !isLlama);
    fine!.setAttribute('aria-hidden', String(!isLlama));
  }
  function updateShelf(): void {
    icons.forEach((icon, i) => {
      icon.classList.toggle('is-current', i === current);
      if (i === current) icon.setAttribute('aria-current', 'true'); else icon.removeAttribute('aria-current');
    });
    indicator.target = current;
    if (tipIndex < 0) tip!.textContent = apps[current].name;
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
    current = i;
    updateShelf();
    updateCopy(dir);
    light?.set(current, dir);
    setLight(rgbOf(current));
    preloadNeighbours();
    if (reducedMotion) {
      shown = current; setScreens(current);
      stage!.classList.remove('is-fading'); void stage!.offsetWidth; stage!.classList.add('is-fading');
    } else if (shown === current) {
      spinGoal = Math.round(spin.value);                       // came back before the swap: just unwind
    } else if (Math.round(spinGoal) === Math.round(spin.value)) {
      spinGoal += dir;                                         // one more half-turn; otherwise a swap is already on its way
    }
    wake();
  }
  /** From further down the page: go back up, then switch once the stage is in view. */
  function show(index: number): void {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    if (window.scrollY < stage!.offsetHeight * 0.27) { select(index); return; }
    pendingShow = index;
    setTimeout(() => { if (pendingShow === index) { pendingShow = -1; select(index); } }, 1600);
  }
  /** Bring a side phone to the centre. */
  function rotateTo(j: number): void {
    if (shown !== current) return;
    const steps = Math.round(wrap(phones[j].place.target));
    if (!steps) return;
    phones.forEach(phone => { phone.place.target -= steps; });
    hoveredPhone = -1;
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
      if (shown !== current) {
        shown = current; setScreens(current);
        if (!reducedMotion) phones.forEach(phone => boot(phone, current, phone === centrePhone() ? 300 : 420));
      }
    }
  }

  let lastTitleShift = '', lastCopyOpacity = '', lastPresence = '';
  function render(): void {
    const u = unit, ru = rigUnit;
    const spread = 244 * ru, away = reducedMotion || compact ? 0 : scrolled;
    const turn = spin.value - Math.round(spin.value), lift = Math.sin(Math.PI * Math.abs(turn));
    const dark = 1 - clamp(beam.value, 0, 1);
    let sideFan = 0;
    phones.forEach((phone, j) => {
      const c = wrap(phone.place.value), a = Math.abs(c), s = c < 0 ? -1 : 1, a1 = Math.min(a, 1), behind = Math.max(0, a - 1) * 2;
      const fan = phone.fan.value, fanC = clamp(fan, 0, 1);
      const out = a <= 1 ? a : 1 - behind;
      let x = s * spread * out, z = a <= 1 ? lerp(40, -260, a) : -260 - 230 * behind, rotateY = -s * 31 * out, dim = a1;
      // scrolling away: the fan opens flat and steps back
      rotateY *= 1 - 0.92 * away; x *= 1 + 0.2 * away; z = lerp(z, 40, away); dim *= 1 - 0.55 * away;
      const h = phone.hover.value * a1 * fanC;
      z += 125 * h; dim *= 1 - 0.92 * h; rotateY *= 1 - 0.22 * h; x += s * 14 * ru * h;
      const tx = lerp(s * 12 * ru * a1, x, fan);
      const tz = lerp(40 - 80 * a1, z, fan) * ru;
      const ty = -18 * ru * lift - 6 * ru * h + (1 - rise.value) * 70 * ru;
      const transform = `translate3d(${fixed2(tx)}px,${fixed2(ty)}px,${fixed2(tz)}px) rotateY(${fixed2(rotateY * fan + turn * 180)}deg) scale(${(1 - 0.045 * lift).toFixed(4)})`;
      phone.el.style.transform = transform; phone.mirrored.style.transform = transform;
      // the reflection on the glass slides with the phone's angle and with the pointer
      const glare = clamp(tiltX.value * 0.8 + (rotateY * fan + turn * 180) / 40, -2.5, 2.5).toFixed(2);
      if (glare !== phone.glare) { phone.glare = glare; phone.el.style.setProperty('--gx', glare); }
      const dimValue = clamp(lerp(a1 * 0.96, dim, fanC) + dark * 0.85 * (1 - a1), 0, 1).toFixed(3);
      if (phone.dimValue !== dimValue) { phone.dimValue = dimValue; phone.dim.style.opacity = dimValue; phone.mirrorDim.style.opacity = dimValue; }
      const offValue = (1 - clamp(phone.lit.value, 0, 1)).toFixed(3);
      if (phone.offValue !== offValue) { phone.offValue = offValue; phone.off.style.opacity = offValue; phone.mirrorOff.style.opacity = offValue; }
      const side = a < 0.02 ? phone.side : s;
      if (side !== phone.side) { phone.side = side; const from = s < 0 ? '90deg' : '270deg'; phone.dim.style.setProperty('--dim-from', from); phone.mirrorDim.style.setProperty('--dim-from', from); }
      const isSide = Math.abs(wrap(phone.place.target)) > 0.5;
      if (isSide !== phone.isSide) { phone.isSide = isSide; phone.el.classList.toggle('is-side', isSide); }
      if (j !== 1) sideFan += fanC / 2;
    });

    // until the lamp strikes, the phones are in the dark: no silhouette waiting on a black stage
    const presence = clamp(rise.value * 1.8, 0, 1).toFixed(3);
    if (presence !== lastPresence) { lastPresence = presence; rig!.style.opacity = presence === '1.000' ? '' : presence; mirrorWorld.style.opacity = rig!.style.opacity; }

    const worldTransform = `translate3d(0,${fixed2(away * 70 * ru)}px,0) rotateX(${fixed2(-tiltY.value * 2.2 * (1 - away))}deg) rotateY(${fixed2(tiltX.value * 4.5 * (1 - away))}deg)`;
    world!.style.transform = worldTransform; mirrorWorld.style.transform = worldTransform;

    const mixed = clamp(mix.value, 0, 1), beamOn = clamp(beam.value, 0, 1), poolOn = clamp(pool.value, 0, 1);
    const shiftLights = `translate3d(${fixed2(-tiltX.value * 9 * u)}px,0,0)`, shiftPools = `translate3d(${fixed2(tiltX.value * 16 * u)}px,0,0)`;
    lightSets.a.forEach((set, i) => { set.style.opacity = (1 - mixed).toFixed(3); set.style.transform = i ? shiftPools : shiftLights; });
    lightSets.b.forEach((set, i) => { set.style.opacity = mixed.toFixed(3); set.style.transform = i ? shiftPools : shiftLights; });
    lightsEl!.style.opacity = (beamOn * (1 - 0.8 * away)).toFixed(3);
    lightsEl!.style.transform = beamOn < 0.999 || away > 0 ? `scale(${(1 + 0.5 * away).toFixed(4)},${((0.62 + 0.38 * beamOn) * (1 + 0.35 * away)).toFixed(4)})` : '';
    poolsEl!.style.opacity = (poolOn * (1 - 0.7 * away)).toFixed(3);
    mirror.style.opacity = (0.42 * poolOn * (1 - 0.6 * away)).toFixed(3);
    const titleShift = fixed2(-tiltX.value * 7 * u);
    if (titleShift !== lastTitleShift) {
      lastTitleShift = titleShift;
      title!.style.transform = `translate3d(${titleShift}px,0,0)`;
      titleMirror!.style.transform = `translate3d(${titleShift}px,0,0) scaleY(-1)`;
    }
    const copyOpacity = clamp(1 - away * 1.7, 0, 1).toFixed(3);
    if (copyOpacity !== lastCopyOpacity) { lastCopyOpacity = copyOpacity; copy!.style.opacity = copyOpacity; }
    contact!.style.opacity = (0.8 * beamOn).toFixed(3);
    contact!.style.transform = `translate3d(${fixed2(tiltX.value * 10 * u)}px,0,0) scaleX(${lerp(0.56, 1, sideFan).toFixed(3)})`;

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
      const landed = arrival[i].value;
      icons[i].style.transform = `translate3d(${fixed2(centre[i] - iconBase[i])}px,${fixed2((1 - landed) * 34 * u)}px,0) scale(${(iconScale[i].value * lerp(0.5, 1, landed)).toFixed(4)})`;
      const opacity = clamp(landed, 0, 1).toFixed(2);
      if (icons[i].style.opacity !== opacity) icons[i].style.opacity = opacity;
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
    lastFrame = now;
    if (intro) introTimeline(now);
    const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
    for (let s = 0; s < steps; s++) advance(h);
    render();
    if (!heroVisible) { frameId = 0; return; }              // nothing to draw for: resumes in wake()
    if (intro || shown !== current || springs.busy) { frameId = requestAnimationFrame(tick); return; }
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
    stage!.classList.add('is-intro-waiting');
    root.classList.add('stage-intro-dark');
    beam.set(0); pool.set(0);
    phones.forEach(phone => { phone.fan.set(0); phone.lit.set(0); });
    arrival.forEach(spring => spring.set(0));
    rise.set(0);
    render();
    wake();
  }
  function revealCopy(animated: boolean): void {
    stage!.classList.remove('is-intro-waiting');
    if (!animated) return;
    $$('.stage-title .swap-layer').forEach(layer => { layer.classList.add('is-in'); layer.style.setProperty('--delay', '0ms'); });
    $$('.stage-meta', copy!).forEach(meta => { meta.classList.add('is-in'); meta.style.setProperty('--delay', '260ms'); });
  }
  // the collection lands first, one icon after another; then the stage light strikes (a flicker,
  // like a real lamp), the phones rise into it and wake one by one, then the words
  function introTimeline(now: number): void {
    const t = now - introStart;
    if (introStep < 1 && t >= 40) { introStep = 1; root.classList.remove('stage-intro-dark'); }
    arrival.forEach((spring, i) => { if (!spring.target && t >= 90 + i * 42) spring.target = 1; });
    if (introStep < 2 && t >= 430) { introStep = 2; beam.set(0.72); rise.target = 1; light?.fall(); stage!.classList.add('is-struck'); }
    if (introStep < 3 && t >= 490) { introStep = 3; beam.set(0.12); }
    if (introStep < 4 && t >= 560) { introStep = 4; beam.set(0.9); }
    if (introStep < 5 && t >= 610) { introStep = 5; beam.set(0.45); beam.target = 1; }
    if (introStep < 6 && t >= 700) { introStep = 6; phones[1].lit.set(1); boot(phones[1], current, 480); }
    if (introStep < 7 && t >= 780) { introStep = 7; fanOpen = true; }
    if (introStep < 8 && t >= 880) { introStep = 8; phones[0].lit.set(1); phones[2].lit.set(1); boot(phones[0], current, 520); boot(phones[2], current, 600); pool.target = 1; }
    if (introStep < 9 && t >= 1000) { introStep = 9; revealCopy(true); light?.form(); }
    if (introStep === 9 && t >= 2300) { intro = false; stage!.classList.remove('is-struck'); }
  }
  /** Any deliberate input skips what is left of the load sequence. */
  function endIntro(): void {
    if (!intro) return;
    intro = false; fanOpen = true;
    root.classList.remove('stage-intro-dark');
    beam.target = 1; pool.target = 1; beam.snap(); pool.snap();
    arrival.forEach(spring => { spring.target = 1; if (spring.value < 0.7) spring.set(1); });
    phones.forEach(phone => { phone.lit.set(1); phone.fan.target = 1; if (phone.fan.value < 0.6) { phone.fan.value = 1; phone.fan.velocity = 0; } });
    rise.target = 1; if (rise.value < 0.6) rise.set(1);
    phones.forEach(phone => { if (phone.el.classList.contains('is-booting')) unboot(phone); });
    stage!.classList.remove('is-struck');
    if (introStep < 9) revealCopy(false);
    introStep = 9;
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
    if (!event.repeat) launchFromDock((current + dir + COUNT) % COUNT);
    select(current + dir, dir);
  });
  stage.addEventListener('pointerdown', endIntro);
  stage.addEventListener('wheel', endIntro, { passive: true });
  stage.addEventListener('touchmove', endIntro, { passive: true });
  keys.hidden = false;
  $$<HTMLButtonElement>('[data-step]', keys).forEach(button => {
    const dir = Number(button.dataset.step);
    button.addEventListener('click', () => { launchFromDock((current + dir + COUNT) % COUNT); select(current + dir, dir); });
  });

  const plainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  const showTip = (i: number) => { if (tipIndex !== i) { tipIndex = i; tip.textContent = apps[i].name; } };
  const hideTip = () => { tipIndex = -1; tip.textContent = apps[current].name; };
  icons.forEach((icon, i) => {
    // each icon is a real link to the app's page; a plain click puts the app on stage instead
    icon.addEventListener('click', event => { if (!plainClick(event)) return; event.preventDefault(); if (i !== current) launchFromDock(i); select(i); });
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
  phones.forEach((phone, j) => {
    phone.el.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') { hoveredPhone = j; wake(); } });
    phone.el.addEventListener('pointerleave', () => { if (hoveredPhone === j) hoveredPhone = -1; wake(); });
    phone.el.addEventListener('click', () => rotateTo(j));
  });

  // the sections below the stage ask for an app with this event (see scripts/home-sections)
  document.addEventListener('stage:show', event => show((event as CustomEvent<{ index: number }>).detail.index));

  motionQuery.addEventListener('change', () => {
    reducedMotion = motionQuery.matches;
    if (reducedMotion) { endIntro(); tiltX.target = 0; tiltY.target = 0; spinGoal = Math.round(spin.value); }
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
    if (pendingShow >= 0 && scrolled < 0.3) { const index = pendingShow; pendingShow = -1; select(index); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  new IntersectionObserver(entries => {
    heroVisible = entries[entries.length - 1].isIntersecting;
    stage.classList.toggle('is-asleep', !heroVisible);
    if (heroVisible) { wake(); if (!frameId) render(); }
    else if (frameId) { cancelAnimationFrame(frameId); frameId = 0; }
  }, { threshold: 0 }).observe(stage);

  /* ---------- the name made of light: loaded after first paint, never in the way of it ---------- */
  function loadLight(): void {
    import('../light').then(({ createLightName }) => {
      light = createLightName({
        stage: stage!, title: title!, rig: rig!, before: copy!, initialIndex: current,
        onChange: () => { stage!.classList.toggle('is-lit', !!light?.active); setNameHeight(); },
      });
      if (!light) return;
      // catch up with whatever the load sequence has already done
      if (!intro) light.finish();
      else if (introStep >= 9) light.form();
      else if (introStep >= 2) light.fall();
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
  setTimeout(() => stage.classList.remove('is-intro-waiting'), 4000);   // never leave the copy hidden
  stage.dataset.ready = 'true';

  const idle = (task: () => void, timeout: number) => ('requestIdleCallback' in window ? window.requestIdleCallback(task, { timeout }) : setTimeout(task, Math.min(timeout, 400)));
  if (!reducedMotion) requestAnimationFrame(() => setTimeout(loadLight, 0));
  idle(() => preloadNeighbours(navigator.connection?.saveData ? 1 : 2), 1500);

  if (new URLSearchParams(location.search).has('perf')) {
    // test hook for real-device checks, only with ?perf in the address
    window.__houstonStage = { select, state: () => ({ current, shown, intro, running: !!frameId, scrolled, heroVisible }) };
  }
}

initStage();
