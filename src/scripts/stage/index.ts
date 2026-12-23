/**
 * The homepage stage: motion engine.
 *
 * Everything that moves is a damped spring stepped in one requestAnimationFrame loop, so any
 * interaction simply moves a target and the scene retargets from wherever it is. The loop runs
 * only while something is moving and sleeps when the hero is off screen.
 *
 * The server has already rendered the default app; this script takes that markup over, the
 * name included (./name moves it, ./name-fit sizes it).
 */
import { apps } from '../../data/apps';
import { appStage, drawsStatus, stageSides, type Rgb } from '../../data/app-stage';
import { SCREEN_SIZES, screenSet } from '../../lib/pictures';
import { metaHtml, onAndroid, shotHtml } from '../../lib/stage-markup';
import { copyRoom } from '../copy-room';
import { LOW, NARROW, STACKED } from './modes';
import { StageName, type Slot } from './name';
import { NameFit, type NameRoom } from './name-fit';
import { clamp, lerp, SpringSet } from './spring';

const COUNT = apps.length;
const FALLBACK_RGB: Rgb = [200, 200, 200];
/** How far a side phone stands in the centre one's shadow when the fan is open (1 would be unlit glass). */
const SIDE_DIM = 0.3;
const rgbOf = (index: number): Rgb => appStage[apps[index].slug]?.rgb ?? FALLBACK_RGB;
/** Wraps a carousel position into (-1.5, 1.5]. */
const wrap = (v: number): number => ((v + 1.5) % 3 + 3) % 3 - 1.5;
const fixed2 = (v: number): string => v.toFixed(2);
const smooth = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
/**
 * How the phones are composed for an app that has fewer than three. One phone alone stands this much larger, in the
 * middle of the room between the name and the page's right edge; two keep the places they have among three.
 * In rig units: half the width of the fan of three and of the centre phone, as they are seen at rest.
 */
const SOLO_SCALE = 1.12, FAN_HALF = 330, FAN_HALF_STACKED = 296, CENTRE_HALF = 134;
/** The air kept between the name and the nearest phone, and between the copy and the name under it (stage units). */
const NAME_AIR = 65, COPY_AIR = 28;
/** On a phone on its side: the air between the name and the nearest phone, in px (as in app-page.css). */
const LOW_AIR = 20;
/** Stacked, how tall a name may stand: its block (278 name units, see --name-block in stage.css) less a little air over it. */
const STACKED_BLOCK = 262;
/** Seconds before the next app's icon lands that the old copy goes, and that the screens go dark (stacked, sooner: the name flies over them). */
const COPY_OUT = 0.26, DARK = 0.17, DARK_STACKED = 0.36;
const sidesOf = (index: number) => { const entry = appStage[apps[index].slug]; return entry ? stageSides(entry) : 'both'; };
/** How much larger than the others the selected icon stands in the dock that is touched (stage.css leaves it the room: --dock-up). */
const CURRENT_UP_TOUCH = 0.2;
/** How far along its row a dock that scrolls has its icons start at load, in icon pitches: they slide to their places as they land, so the row is seen to move. */
const SLIDE_IN = 2.6;
/** The splash icon's width as a share of the screen's. */
const SPLASH_ICON = 0.3;

function initStage(): void {
  const stage = document.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => root.querySelector<T>(selector);
  const $$ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = stage) => Array.from(root.querySelectorAll<T>(selector));

  const rig = $('[data-rig]'), copy = $('[data-copy]'), title = $('[data-title]'), titleMirror = $('[data-title-mirror]'), titleText = $('[data-title-text]'), said = $('[data-said]');
  const shelf = $('[data-shelf]'), keys = $('[data-keys]'), rigLink = $<HTMLAnchorElement>('[data-rig-link]');
  const spot = $('.dock-spot'), tip = $('.dock-tip'), lightsEl = $('.stage-lights'), poolsEl = $('.stage-pools'), washesEl = $('.stage-washes'), contact = $('.stage-contact');
  const namePool = $('.stage-name-pool'), nameContact = $('.stage-name-contact'), nameWave = $('.stage-name-wave'), nameFlash = $('.stage-name-flash');
  const world = rig && $('.rig-world', rig);
  const phoneEls = [0, 1, 2].map(j => rig && $(`[data-phone="${j}"]`, rig));
  const icons = shelf ? $$<HTMLAnchorElement>('.dock-icon', shelf) : [];
  if (!rig || !world || !copy || !title || !titleMirror || !titleText || !said || !shelf || !keys || !rigLink || !spot || !tip || !lightsEl || !poolsEl || !washesEl || !contact || !namePool || !nameContact || !nameWave || !nameFlash) return;
  if (phoneEls.some(el => !el) || icons.length !== COUNT) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactQuery = window.matchMedia(NARROW), stackedQuery = window.matchMedia(STACKED), lowQuery = window.matchMedia(LOW);
  let reducedMotion = motionQuery.matches;
  // compact: narrower than 1100px, where the dock is a row to touch; stacked: upright as well, where the hero is one column
  let compact = compactQuery.matches, stacked = stackedQuery.matches;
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

  // layers made and driven by the script only: each screen's splash
  const layer = (className: string, html = ''): HTMLElement => {
    const el = document.createElement('i');
    el.className = className; el.setAttribute('aria-hidden', 'true'); el.innerHTML = html;
    return el;
  };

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
      wanted: !el!.classList.contains('is-absent'),   // the app on stage has a screen for this phone
      away: el!.classList.contains('is-absent'),      // put away: not drawn at all
      hover: springs.add(0, 210, 0.72),
      // last values written to the DOM, so unchanged styles are not written again
      side: 9, isSide: null as boolean | null, dimValue: '', offValue: '',
    };
  });

  /* ---------- state ---------- */
  let current = 0;        // the app that is chosen (shelf, links)
  let scene = 0;          // the app the stage is lit and laid out for: it follows when the chosen app's icon lands
  let hurried = false;    // another app was chosen before the last one's icon was down: the old screens go dark at once
  let leaving = false;    // the copy has gone, ahead of that landing
  let dark = false;       // the screens are off, or going off, for the app on its way: they stay off until it is on them
  let direction = 1;      // the way through the apps the last choice went
  let shown = 0;          // the app whose screens are on the phones right now
  let wokeAt = 0;         // when the screens last came back on with a new app
  const beam = springs.add(1, 44, 1), pool = springs.add(1, 40, 1), mix = springs.add(1, 36, 1);
  const tiltX = springs.add(0, 26, 1), tiltY = springs.add(0, 26, 1);
  const indicator = springs.add(0, 190, 0.66), tipX = springs.add(0, 420, 1), magnify = springs.add(0, 300, 1);
  const iconScale = icons.map(() => springs.add(1, 430, 0.85));
  const arrival = icons.map(() => springs.add(1, 210, 0.58));   // each icon landing on the floor at load
  const hop = icons.map(() => springs.add(0, 300, 0.42));      // a small jump when the pointer reaches an icon
  const swing = springs.add(0, 52, 0.6);                        // the beam swinging onto a new app, like a moving head
  const reflections = icons.map(icon => $('.dock-icon-reflection', icon)!);
  let fanOpen = true, intro = false, introStart = 0, introStep = 0;
  let swingDir = 1, frameNow = performance.now();
  // launching: after a swap the screens wait as splashes until their pictures are decoded
  let armed = false, launchHold = false, decoded = true, decodeToken = 0, gateOpenAt = 0;
  let screenW = 247, screenH = 538, screenRadius = 33;
  let hoveredPhone = -1, pointerInDock = false, dockX = 0, tipIndex = -1, tipPlaced = false;
  let colourA: number[] = [...rgbOf(0)], colourB: number[] = [...colourA];
  let unit = 1, rigUnit = 1, nameUnit = 1, iconSize = 56, iconPitch = 76, iconBase: number[] = [];
  let stageWidth = 0, gutter = 0, fanX = 0, floorY = 0, copyTop = 0;
  const copyHeights = new Map<string, number>();
  let scrolled = 0, heroVisible = true;
  let rowScrolls = false;                   // the dock that is touched, when its row does not fit the screen and scrolls sideways
  const rowSlide = springs.add(0, 46, 1);   // the row sliding to its place at load, in icon pitches
  const drag = springs.add(0, 210, 0.9);    // how far a finger has pulled the stage sideways (px); let go, it springs back
  // where the phones stand along the floor (px from the fan's own place), and how far a phone alone has stepped up to its larger size
  const shift = springs.add(0, 92, 0.9), solo = springs.add(0, 100, 0.86);

  /* ---------- sizing: the stylesheet lays the board out; these read its units back ---------- */
  function measure(): void {
    unit = parseFloat(getComputedStyle(stage!).fontSize) / 16 || 1;
    rigUnit = rig!.offsetWidth / 800 || unit;
    nameUnit = parseFloat(getComputedStyle(title!).scrollMarginTop) / 1000 || unit;
    stageWidth = stage!.clientWidth; gutter = copy!.offsetLeft; copyTop = copy!.offsetTop;
    fanX = rig!.offsetLeft + rig!.offsetWidth / 2; floorY = rig!.offsetTop + rig!.offsetHeight;
    const meta = $('.stage-meta:not(.is-out)', copy!);
    if (meta) copyHeights.set(apps[scene].slug, meta.offsetHeight);
    iconSize = icons[0].offsetWidth || 56 * unit;
    const between = parseFloat(getComputedStyle(shelf!).columnGap) || 0;
    rowScrolls = compact && COUNT * iconSize + (COUNT - 1) * between + 2 * (gutter + iconSize * 0.1) > shelf!.clientWidth + 0.5;
    iconBase = icons.map(icon => icon.offsetLeft + iconSize / 2);
    iconPitch = iconBase.length > 1 ? iconBase[1] - iconBase[0] : iconSize * 1.36;
    screenW = phones[1].screen.offsetWidth || 247 * rigUnit; screenH = phones[1].screen.offsetHeight || 538 * rigUnit;
    screenRadius = screenW * (onAndroid(apps[shown]) ? 0.081 : 0.134);   // (as --r in stage.css)
  }

  /* ---------- the name's room, and where the phones stand beside it ---------- */
  /** How wide the phones of an app stand, in px: the fan of three, the centre phone and one side, or one phone alone at its larger size. */
  const groupWidth = (sides: string): number => (sides === 'both' ? FAN_HALF * 2 : sides === 'none' ? CENTRE_HALF * 2 * SOLO_SCALE : FAN_HALF + CENTRE_HALF) * rigUnit;
  function nameRoom(app: (typeof apps)[number]): NameRoom {
    const column = stageWidth - gutter * 2;
    if (stacked) return { width: column / nameUnit, height: STACKED_BLOCK, stacked: true };
    if (lowQuery.matches) return { width: (fanX - FAN_HALF * rigUnit - LOW_AIR - gutter) / nameUnit, height: STACKED_BLOCK, stacked: true };
    const entry = appStage[app.slug], sides = entry ? stageSides(entry) : 'both', air = NAME_AIR * unit;
    // beside three phones the name ends short of the left one; beside fewer it shares the column with them, air either side of them
    const width = sides === 'both' ? fanX - FAN_HALF * rigUnit - air - gutter : column - groupWidth(sides) - air * (sides === 'none' ? 2 : 1);
    const copyBottom = copyTop + (copyHeights.get(app.slug) ?? 134 * unit);
    return { width: width / nameUnit, height: (floorY - copyBottom - COPY_AIR * unit) / nameUnit, stacked: false };
  }
  const nameFit = new NameFit(apps, nameRoom);
  measure();
  nameFit.layout();
  /** Where an app's icon stands in the dock now; one that is scrolled out of the row is taken to be at its nearer end. */
  const dockSlot = (index: number): Slot => {
    const box = stage.getBoundingClientRect(), icon = icons[index].getBoundingClientRect(), row = shelf.getBoundingClientRect();
    const middle = icon.left + icon.width / 2;
    return { x: (rowScrolls ? clamp(middle, row.left + iconSize / 2, row.right - iconSize / 2) : middle) - box.left, foot: icon.bottom - box.top, size: icon.width };
  };
  let nameFloor = title.offsetHeight;
  const name = new StageName(apps, [title, titleMirror], nameFit, { pool: namePool, contact: nameContact, wave: nameWave, flash: nameFlash },
    () => ({ left: gutter, floor: nameFloor, unit: nameUnit }), dockSlot);
  /**
   * Puts the phones where the app on stage wants them: three stand on the fan's own place, two keep the places they have
   * among three (the page's right edge is always kept); one alone stands in the middle of the room beside the name, a size up.
   * They walk there along the floor (`cut`: they are there at once). Stacked, they stay in the middle of the screen.
   */
  function compose(cut = false): void {
    const sides = sidesOf(scene);
    // the middle of the phones that are standing, measured from the centre one
    const mid = (sides === 'right' ? 1 : sides === 'left' ? -1 : 0) * (FAN_HALF_STACKED - CENTRE_HALF) / 2 * rigUnit;
    let x = 0, alone = 0;
    if (stacked) x = -mid;
    else if (sides === 'none') {
      alone = 1;
      x = (gutter + nameFit.width(apps[scene].slug) * nameUnit + stageWidth - gutter) / 2 - fanX;
      // (on its side in a small window it stops short of the copy's column)
      if (compact) x = Math.max(x, gutter + copy!.offsetWidth + NAME_AIR * unit + groupWidth(sides) / 2 - fanX);
    }
    shift.target = x; solo.target = alone;
    if (cut) { shift.snap(); solo.snap(); }
    // the link over the phones goes where they go
    stage!.style.setProperty('--rig-shift', `${x.toFixed(1)}px`);
    stage!.style.setProperty('--rig-scale', (1 + (SOLO_SCALE - 1) * alone).toFixed(3));
  }

  /* ---------- screens ---------- */
  const putAway = (phone: (typeof phones)[number], away: boolean) => {
    if (phone.away === away) return;
    phone.away = away;
    phone.el.classList.toggle('is-absent', away); phone.mirrored.classList.toggle('is-absent', away);
  };
  /** Which phones the app has a screen for: a side phone it has none for steps back behind the centre one (see advance). */
  function setWanted(index: number): void {
    const screens = appStage[apps[index].slug]?.screens;
    phones.forEach((phone, j) => { phone.wanted = j === 1 || !!screens?.[j]; });
  }
  /** Puts an app's pictures in the phones. Only ever called while the screens are dark (or under a fade). */
  function setScreens(index: number, cut = false): void {
    const app = apps[index], entry = appStage[app.slug], screens = entry?.screens;
    setWanted(index);
    phones.forEach((phone, j) => {
      const screen = screens?.[j] ?? null;
      for (const el of [phone.el, phone.mirrored]) el.classList.toggle('is-android', onAndroid(app));
      if (screen) {
        phone.shot.innerHTML = shotHtml(app, screen);
        phone.mirrorShot.innerHTML = shotHtml(app, screen, true);
        for (const el of [phone.el, phone.mirrored]) $('.phone-screen', el)!.classList.toggle('has-own-status', !drawsStatus(screen.status));
        // a phone that was put away steps out from behind the centre one
        if (phone.away) { putAway(phone, false); phone.fan.set(cut ? 1 : 0); }
      } else if (cut) { putAway(phone, true); phone.fan.set(0); }
      phone.place.set(j - 1);
    });
    screenRadius = screenW * (onAndroid(app) ? 0.081 : 0.134);
    if (entry) stage!.dataset.phones = stageSides(entry);
  }
  /** Puts the screens just set into their splash state; they launch once decoded (see advance). */
  function armLaunch(index: number): void {
    const icon = apps[index].icon, token = ++decodeToken;
    armed = true; decoded = false; gateOpenAt = 0;
    phones.forEach(phone => {
      if (phone.launcherIcon.getAttribute('src') !== icon) phone.launcherIcon.src = icon;
      phone.launch.set(0);
      phone.pop.value = 0; phone.pop.velocity = 0; phone.pop.target = 1;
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
    new Image().src = `/images/app-icons/${apps[i].slug}-small.webp`;    // the icon beside the name
    for (const screen of appStage[apps[i].slug]?.screens ?? []) {
      if (!screen) continue;
      const image = new Image();
      image.sizes = SCREEN_SIZES; image.srcset = screenSet(screen.src); image.src = screen.src;
      image.decode?.().catch(() => { /* a missing picture only leaves that screen blank */ });
    }
  }
  /** The apps a visitor is most likely to reach next (none where they have asked to save data); everything once they touch the shelf. */
  const preloadNeighbours = () => { if (!navigator.connection?.saveData) { preload(current + 1); preload(current - 1); } };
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

  /* ---------- text swaps ---------- */
  /** The copy on stage goes (a moment ahead of the next). */
  function dropMeta(): void {
    $$('.stage-meta', copy!).forEach(old => {
      if (old.classList.contains('is-out')) return;
      old.classList.remove('is-in'); old.classList.add('is-out');
      setTimeout(() => old.remove(), 240);
    });
  }
  const watchCopy = copyRoom(stage, () => { relayout(); });
  function swapMeta(index: number): void {
    dropMeta();
    const meta = document.createElement('div');
    meta.className = 'stage-meta is-in';
    meta.style.setProperty('--delay', '0ms');
    meta.style.setProperty('--meta-rgb', rgbOf(index).join(','));
    meta.innerHTML = metaHtml(apps[index]);
    copy!.appendChild(meta);
    copyHeights.set(apps[index].slug, meta.offsetHeight);
    watchCopy(meta);
  }
  function updateName(cut = reducedMotion): void {
    const app = apps[current];
    name.show(current, cut ? 'cut' : 'swap', thrown);
    if (reducedMotion) for (const box of [title!, titleMirror!]) { box.classList.remove('is-cut'); void box.offsetWidth; box.classList.add('is-cut'); }
    titleText!.textContent = app.name;
    rigLink!.href = `/apps/${app.slug}/`;
    rigLink!.setAttribute('aria-label', `View app: ${app.name}`);
  }
  /** The name over an icon: only for an icon under the pointer or the keyboard, and never for the app already on stage. */
  function syncTip(): void {
    const on = tipIndex >= 0 && tipIndex !== current;
    if (on && !tip!.classList.contains('is-on')) tipPlaced = false;   // it appears over its icon rather than sliding in from the last one
    tip!.classList.toggle('is-on', on);
  }
  function updateShelf(smoothly = !reducedMotion): void {
    icons.forEach((icon, i) => {
      icon.classList.toggle('is-current', i === current);
      if (i === current) icon.setAttribute('aria-current', 'true'); else icon.removeAttribute('aria-current');
    });
    indicator.target = current;
    syncTip();
    if (compact) centreCurrent(smoothly);
  }
  /** The dock that is touched: the selected icon stands in the middle of the row, as far as the row's ends allow. */
  function centreCurrent(smoothly: boolean): void {
    const icon = icons[current];
    shelf!.scrollTo({ left: icon.offsetLeft - (shelf!.clientWidth - icon.offsetWidth) / 2, behavior: smoothly ? 'smooth' : 'auto' });
  }
  /** The row fades out at an end only while there is more of it that way (stage.css: --fade-l, --fade-r). */
  let fades = '';
  function fadeShelf(): void {
    const more = shelf!.scrollWidth - shelf!.clientWidth, at = shelf!.scrollLeft, reach = iconSize * 0.9;
    const left = compact && more > 2 ? clamp(at, 0, reach) : 0, right = compact && more > 2 ? clamp(more - at, 0, reach) : 0;
    const next = `${left.toFixed(0)}/${right.toFixed(0)}`;
    if (next === fades) return;
    fades = next;
    shelf!.style.setProperty('--fade-l', `${left.toFixed(0)}px`); shelf!.style.setProperty('--fade-r', `${right.toFixed(0)}px`);
  }

  /* ---------- choosing an app ---------- */
  function select(index: number, way = 0): void {
    const i = ((index % COUNT) + COUNT) % COUNT;
    endIntro();
    if (i === current) return;
    const dir = way || (i > current ? 1 : -1);
    if (!frameId) frameNow = performance.now();
    if (name.eta > 0) { hurried = true; if (!leaving) { leaving = true; dropMeta(); } }   // (choosing on while an icon is in the air: no copy stays behind without its name)
    current = i;
    direction = dir;
    remember();
    updateShelf();
    updateName();
    preload(current);
    preloadNeighbours();
    if (reducedMotion) {
      setScene();
      shown = current; setScreens(current, true);
      stage!.classList.remove('is-fading'); void stage!.offsetWidth; stage!.classList.add('is-fading');
    }
    wake();                                   // the rest of the stage changes as the icon lands (see advance)
  }
  /** The app on stage is kept with this visit to the page, so coming back to it (or reloading it) finds the same one. */
  const remember = () => { try { history.replaceState({ ...history.state, app: apps[current].slug }, ''); } catch { /* only the memory is lost */ } };
  /** Puts the remembered app on stage at once: no jump, no opening. */
  function restore(index: number): void {
    current = scene = shown = index;
    setScreens(index, true);
    // (drawn with the page, not a frame after it: Safari would show dark glass first)
    for (const phone of phones) for (const shot of [phone.shot, phone.mirrorShot]) $$<HTMLImageElement>('img', shot).forEach(img => { img.decoding = 'sync'; });
    updateName(true);
    stage!.classList.toggle('has-fine', apps[index].slug === 'daily-llama');
    $$('.stage-meta', copy!).forEach(meta => meta.remove());
    swapMeta(index);
    $('.stage-meta', copy!)?.classList.remove('is-in');
    colourA = [...rgbOf(index)]; colourB = [...colourA];
    paintSets('a', colourA); paintSets('b', colourB);
    stage!.style.setProperty('--rgb', colourA.join(','));
    indicator.set(index); iconScale.forEach(spring => spring.set(1));
    updateShelf(false);
    settleName();
    compose(true);
  }
  /** The stage becomes the chosen app's: its light, its copy, and where its phones stand. */
  function setScene(): void {
    scene = current; leaving = hurried = false;
    // Daily Llama's rating and notice are the hero's last lines: it is taller by them while that app is on stage (stage.css)
    stage!.classList.toggle('has-fine', apps[scene].slug === 'daily-llama');
    swapMeta(scene);
    said!.textContent = `${apps[scene].name}. ${apps[scene].tagline}`;
    compose(reducedMotion);
    setLight(rgbOf(scene));
    swingLight(direction);
    setWanted(scene);
  }
  /* ---------- frame ---------- */
  function advance(dt: number): void {
    // a choice: its icon is in the air (name.ts); the copy goes and the screens go dark just before it lands, and the
    // light, the copy and the phones are the new app's as it does
    const eta = name.eta;
    if (!intro && (scene !== current || leaving)) {
      if (eta <= 0) setScene();
      else if (eta < COPY_OUT && !leaving) { leaving = true; dropMeta(); }
    }
    dark = shown !== current && (dark || hurried || eta < (stacked ? DARK_STACKED : DARK));
    const swapping = dark, awake = !intro || introStep >= 4;
    phones.forEach((phone, j) => {
      // a side phone the app has no screen for steps back behind the centre one, and is put away once it is there
      const out = fanOpen && phone.wanted ? 1 : 0;
      phone.fan.target = out;
      if (out) { phone.fan.stiffness = j === 0 ? 96 : j === 2 ? 116 : 135; phone.fan.damping = intro ? 0.55 : 0.8; }
      else { phone.fan.stiffness = 210; phone.fan.damping = 1; }
      if (!phone.wanted && !phone.away && !intro && phone.fan.value < 0.03) { putAway(phone, true); phone.fan.set(0); }
      const side = Math.abs(wrap(phone.place.target)) > 0.5;
      phone.hover.target = hoveredPhone === j && side && !swapping && out ? 1 : 0;
      // a switch: every screen goes dark, as a phone's does, and comes back on with the new app, the centre one first
      if (swapping) { phone.lit.target = 0; phone.lit.stiffness = 1100; }
      else if (awake) { phone.lit.stiffness = intro ? 150 : 420; if (frameNow - wokeAt >= (j === 1 ? 0 : j === 0 ? 60 : 110)) phone.lit.target = 1; }
    });
    springs.step(dt);
    name.step(dt);
    if (swapping && eta <= 0 && phones[1].lit.value < 0.03) {
      // dark: the new screens go in as splashes, and launch once their pictures are decoded
      shown = current; dark = false; setScreens(current); armLaunch(current); wokeAt = frameNow;
    }
    if (armed) {
      if (!gateOpenAt && shown === current && decoded && !launchHold && phones[1].lit.value > 0.6) gateOpenAt = frameNow;
      if (gateOpenAt) {
        let waiting = false;
        phones.forEach((phone, j) => {
          if (phone.launch.target === 1) return;
          if (frameNow - gateOpenAt >= (j === 1 ? 0 : j === 0 ? 70 : 120)) phone.launch.target = 1;
          else waiting = true;
        });
        if (!waiting && phones.every(phone => phone.launch.value > 0.995)) armed = false;
      }
    }
  }

  // the app a finger is pulling in: its icon comes from the side the stage is pulled away from, and let go far enough it
  // jumps from there to the name's place (`thrown`), instead of out of the dock
  const incoming = document.createElement('span');
  incoming.className = 'stage-incoming'; incoming.setAttribute('aria-hidden', 'true');
  incoming.innerHTML = '<img alt="" draggable="false">';
  stage.append(incoming);
  let incomingApp = -1, thrown: Slot | null = null;
  function renderIncoming(): void {
    const pull = drag.value;
    if (thrown && !name.waiting) thrown = null;
    if (!thrown && (Math.abs(pull) < 1 || !swipe && drag.target === 0 && leaving)) { if (incomingApp >= 0) { incomingApp = -1; incoming.style.display = 'none'; } return; }
    if (thrown) return;                       // (it waits where it was let go until it jumps)
    const next = ((current + (pull < 0 ? 1 : -1)) % COUNT + COUNT) % COUNT;
    if (next !== incomingApp) {
      incomingApp = next;
      incoming.querySelector('img')!.src = icons[next].querySelector('img')!.src;
      incoming.style.setProperty('--c', rgbOf(next).join(','));
      incoming.style.display = 'block';
    }
    const { x, foot, size } = incomingSlot(pull);
    incoming.style.width = incoming.style.height = `${size}px`;
    incoming.style.transform = `translate3d(${fixed2(x - size / 2)}px,${fixed2(foot - size)}px,0)`;
  }
  function incomingSlot(pull: number): Slot {
    const size = Math.round(150 * rigUnit), x = -size * 0.6 + Math.min(Math.abs(pull) * 1.15, stageWidth * 0.3 + size);
    return { x: pull < 0 ? stageWidth - x : x, foot: floorY - 283 * rigUnit + size / 2, size };
  }

  let lastCopyOpacity = '', lastRigShift = '', lastNameAt = '';
  function render(): void {
    const u = unit, ru = rigUnit;
    // a phone alone comes forward along the eye's own line (the rig's vanishing point is on the floor under it), so it grows standing on the floor
    const forward = (2600 - 40) * (1 - 1 / (1 + (SOLO_SCALE - 1) * clamp(solo.value, 0, 1.2)));
    // a finger pulling the stage: the phones go some of the way with it, the name a little further, and the screens dim
    const pulled = clamp(Math.abs(drag.value) / Math.max(1, stageWidth), 0, 1);
    renderIncoming();
    const along = fixed2(shift.value + drag.value * 0.35);
    const nameAt = Math.abs(drag.value) < 0.05 ? '' : `translate3d(${fixed2(drag.value * 0.5)}px,0,0)`;
    if (nameAt !== lastNameAt) {
      lastNameAt = nameAt;
      title!.style.transform = nameAt; titleMirror!.style.transform = nameAt && `${nameAt} scaleY(-1)`;
      copy!.style.transform = nameAt; copy!.style.opacity = nameAt ? (1 - Math.min(1, pulled * 2.4) * 0.6).toFixed(3) : lastCopyOpacity;
    }
    if (along !== lastRigShift) {
      lastRigShift = along;
      rig!.style.transform = `translate3d(${along}px,0,0)`; mirror.style.transform = `translate3d(${along}px,0,0) scaleY(-1)`;
    }
    const spread = (stacked ? 206 : 244) * ru, away = reducedMotion || compact ? 0 : scrolled;
    const unlit = 1 - clamp(beam.value, 0, 1);
    phones.forEach(phone => {
      const c = wrap(phone.place.value), a = Math.abs(c), s = c < 0 ? -1 : 1, a1 = Math.min(a, 1), behind = Math.max(0, a - 1) * 2;
      const fan = phone.fan.value, fanC = clamp(fan, 0, 1);
      const out = a <= 1 ? a : 1 - behind;
      let x = s * spread * out, z = a <= 1 ? lerp(40, -260, a) : -260 - 230 * behind, rotateY = -s * 31 * out, dim = a1 * SIDE_DIM;
      // scrolling away: the fan opens flat and steps back
      rotateY *= 1 - 0.92 * away; x *= 1 + 0.2 * away; z = lerp(z, 40, away); dim *= 1 - 0.55 * away;
      const h = phone.hover.value * a1 * fanC;
      z += 125 * h; dim *= 1 - 0.92 * h; rotateY *= 1 - 0.22 * h; x += s * 14 * ru * h;
      const tx = lerp(s * 12 * ru * a1, x, fan);
      const tz = (lerp(40 - 80 * a1, z, fan) + forward) * ru;
      const ty = -6 * ru * h + (1 - phone.rise.value) * 572 * ru;
      const transform = `translate3d(${fixed2(tx)}px,${fixed2(ty)}px,${fixed2(tz)}px) rotateY(${fixed2(rotateY * fan)}deg)`;
      phone.el.style.transform = transform; phone.mirrored.style.transform = transform;
      const dimValue = clamp(lerp(a1 * 0.96, dim, fanC) + unlit * 0.85 * (1 - a1) + Math.min(0.4, pulled * 1.1) * (1 - dim), 0, 1).toFixed(3);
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
        phone.launcher.style.display = cut < 0 ? 'none' : 'block';   // (left lying over the screen, unseen, it cost the centre phone its camera in Safari)
        if (cut >= 0) phone.launcher.style.transform = launchValue.slice(cut + 1);
      }
      if (phone.splashValue !== splashValue) { phone.splashValue = splashValue; phone.splash.style.opacity = splashValue; phone.splash.style.display = splashValue === '0' ? 'none' : ''; }   // gone entirely when unused, so its waiting pulse costs nothing
      // the highlight on the glass leans with the light
      const glareValue = reducedMotion ? '0.00' : fixed2((tiltX.value * 6 + swing.value * 3) * (1 - a1 * 0.5));
      if (phone.glareValue !== glareValue) { phone.glareValue = glareValue; phone.glare.style.transform = `translate3d(${glareValue}%,0,0)`; }
      const side = a < 0.02 ? phone.side : s;
      if (side !== phone.side) { phone.side = side; const from = s < 0 ? '90deg' : '270deg'; phone.dim.style.setProperty('--dim-from', from); phone.mirrorDim.style.setProperty('--dim-from', from); }
      const isSide = Math.abs(wrap(phone.place.target)) > 0.5;
      if (isSide !== phone.isSide) { phone.isSide = isSide; phone.el.classList.toggle('is-side', isSide); }
    });

    const worldTransform = `translate3d(0,${fixed2(away * 70 * ru)}px,0) rotateX(${fixed2(-tiltY.value * 2.2 * (1 - away))}deg) rotateY(${fixed2(tiltX.value * 4.5 * (1 - away))}deg)`;
    world!.style.transform = worldTransform; mirrorWorld.style.transform = worldTransform;

    const mixed = clamp(mix.value, 0, 1), beamOn = clamp(beam.value, 0, 1), poolOn = clamp(pool.value, 0, 1);
    // the beam is a follow-spot: it leans after the pointer, and on a switch the old colour swings
    // away while the new one swings in. Each set turns about the top of its cone; its pool on the floor slides with it.
    const follow = tiltX.value * 3.4 * (1 - away);
    const reachOut = compact ? 8 : 15;   // (a narrow screen's light sets are not wide enough to swing further without showing an edge)
    const angleB = follow + swing.value * reachOut, angleA = follow + (swing.value + swingDir) * reachOut;
    const reach = 864 * u, radians = Math.PI / 180;
    // the light stands over the phones wherever they stand
    const aim = (angle: number) => `translate3d(${along}px,0,0) rotate(${fixed2(angle)}deg)`, slide = (angle: number) => `translate3d(${fixed2(shift.value + Math.tan(angle * radians) * reach)}px,0,0)`;
    lightSets.a.forEach((set, i) => { set.style.opacity = (1 - mixed).toFixed(3); set.style.transform = i ? slide(angleA) : aim(angleA); });
    lightSets.b.forEach((set, i) => { set.style.opacity = mixed.toFixed(3); set.style.transform = i ? slide(angleB) : aim(angleB); });
    lightsEl!.style.opacity = (beamOn * (1 - 0.8 * away)).toFixed(3);
    lightsEl!.style.transform = beamOn < 0.999 || away > 0 ? `scale(${(1 + 0.5 * away).toFixed(4)},${((0.62 + 0.38 * beamOn) * (1 + 0.35 * away)).toFixed(4)})` : '';
    washesEl!.style.opacity = (beamOn * (1 - 0.7 * away)).toFixed(3);
    poolsEl!.style.opacity = (poolOn * (1 - 0.7 * away)).toFixed(3);
    mirror.style.opacity = (0.42 * poolOn * (1 - 0.6 * away)).toFixed(3);
    const copyOpacity = clamp(1 - away * 1.7, 0, 1).toFixed(3);
    if (copyOpacity !== lastCopyOpacity) { lastCopyOpacity = copyOpacity; copy!.style.opacity = copyOpacity; }
    contact!.style.opacity = (0.8 * beamOn).toFixed(3);
    // the shadow on the floor lies under the phones that are standing: it reaches out only as far as each side phone has stepped
    const leftOut = phones[0].away ? 0 : clamp(phones[0].fan.value, 0, 1), rightOut = phones[2].away ? 0 : clamp(phones[2].fan.value, 0, 1);
    contact!.style.transform = `translate3d(${fixed2(shift.value + tiltX.value * 10 * u + (rightOut - leftOut) * 61.5 * ru)}px,0,0) scaleX(${((0.56 + 0.22 * (leftOut + rightOut)) * (1 + (SOLO_SCALE - 1) * solo.value)).toFixed(3)})`;

    name.render();
    renderDock();
  }

  function renderDock(): void {
    const u = unit, grow: number[] = [], centre: number[] = [];
    const magnified = clamp(magnify.value, 0, 1), sigma = 62 * u;
    let total = 0, pointerAnchor = 0;
    for (let i = 0; i < COUNT; i++) {
      const d = dockX - iconBase[i];
      iconScale[i].target = 1 + (i === current ? (compact ? CURRENT_UP_TOUCH : 0.3) : 0) + (reducedMotion ? 0 : 0.5) * magnify.target * Math.exp(-(d * d) / (2 * sigma * sigma));
    }
    for (let i = 0; i < COUNT; i++) {
      grow[i] = iconSize * (iconScale[i].value - 1); total += grow[i];
      pointerAnchor += grow[i] * clamp((dockX - (iconBase[i] - iconPitch / 2)) / iconPitch, 0, 1);
    }
    // icons push their neighbours apart; the row stays centred, or pinned under the pointer
    const anchor = lerp(total / 2, pointerAnchor, magnified) - rowSlide.value * iconPitch;
    let acc = 0;
    for (let i = 0; i < COUNT; i++) {
      centre[i] = iconBase[i] + acc + grow[i] / 2 - anchor; acc += grow[i];
      // each icon drops onto the floor and squashes as it lands; its reflection comes up to meet it
      const landed = arrival[i].value, over = Math.max(0, landed - 1), drop = Math.max(0, 1 - landed) * (compact ? 0.7 * iconSize : 74 * u) + Math.max(0, hop[i].value) * 9 * u;
      // the icon of the app just chosen dips, jumps out of the row and comes up in its place again (name.ts)
      const slot = name.slot(i), scale = Math.max(0.001, iconScale[i].value * slot.size);
      icons[i].style.transform = `translate3d(${fixed2(centre[i] - iconBase[i])}px,${fixed2(slot.dip * u - drop)}px,0) scale(${(scale * (1 + over * 1.5)).toFixed(4)},${(scale * (1 - over * 2.4)).toFixed(4)})`;
      const reflected = drop > 0.01 ? `translate3d(0,${fixed2((2 * drop) / scale)}px,0)` : '';
      if (reflections[i].style.transform !== reflected) reflections[i].style.transform = reflected;
      const opacity = clamp(landed * 2.2, 0, 1).toFixed(2);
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
    lastFrame = now; frameNow = now;
    if (intro) introTimeline(now);
    const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
    for (let s = 0; s < steps; s++) advance(h);
    render();
    if (!heroVisible) { frameId = 0; return; }              // nothing to draw for: resumes in wake()
    // a screen still waiting for its picture does not keep the loop awake: the decode wakes it
    if (intro || shown !== current || springs.busy || name.busy || (armed && decoded && !launchHold)) { frameId = requestAnimationFrame(tick); return; }
    // at rest: settle everything exactly, draw once more, and stop
    frameId = 0;
    if (refitLater) { refitLater = false; measure(); settleName(); }
    springs.snap();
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
    beam.set(0); pool.set(0);
    phones.forEach(phone => { phone.fan.set(0); phone.lit.set(0); phone.rise.set(0); phone.rise.stiffness = 84; phone.rise.damping = 0.72; });
    launchHold = true;
    armLaunch(current);
    phones.forEach(phone => { phone.pop.target = 0; });
    arrival.forEach(spring => spring.set(0));
    if (rowScrolls) rowSlide.set(SLIDE_IN);
    name.lay();
    render();
    wake();
  }
  function revealCopy(animated: boolean): void {
    stage!.classList.remove('is-intro-waiting');
    if (!animated) return;
    $$('.stage-meta', copy!).forEach(meta => { meta.classList.add('is-in'); meta.style.setProperty('--delay', '0ms'); });
  }
  /** Milliseconds into the load sequence: the dock drops in; the app's icon is off out of it with the name behind it; it lands and the centre phone wakes; the apps open; the copy arrives. */
  const DOCK_AT = 220, NAME_UP_AT = 640, WAKE_AT = 1260, OPEN_AT = 1510, COPY_AT = 1380;
  let copyShown = false;
  // One opening, about two and a half seconds, and it shows what the dock does. In the dark, with only a trace of light
  // in the room: the header's wordmark rises, the phones come up out of the floor as dark glass, and the icons drop onto
  // the floor as a wave. Then the first of them jumps out of the row, its name behind it, as any of them does when it is
  // chosen, and its landing brings the light: the centre phone wakes, the phones fan open and wake in turn, the apps
  // open out of their icons and the words arrive over the standing name.
  function introTimeline(now: number): void {
    const t = now - introStart;
    if (introStep < 1 && t >= 40) { introStep = 1; root.classList.remove('stage-intro-dark'); }
    if (introStep < 2 && t >= 120) { introStep = 2; beam.target = 0.16; beam.stiffness = 60; pool.target = 0.1; }
    if (introStep < 3 && t >= 170) { introStep = 3; phones.forEach(phone => { phone.rise.target = 1; }); }
    if (t >= NAME_UP_AT) name.raise();
    if (introStep < 4 && t >= WAKE_AT) {
      introStep = 4; fanOpen = true; wokeAt = now;
      beam.target = 1; beam.stiffness = 190; pool.target = 1; pool.stiffness = 90;
      phones[1].pop.target = 1;
    }
    if (introStep === 4 && t >= WAKE_AT + 90) { phones[0].pop.target = 1; phones[2].pop.target = 1; }
    arrival.forEach((spring, i) => { if (!spring.target && t >= DOCK_AT + i * 30) spring.target = 1; });
    if (t >= DOCK_AT) rowSlide.target = 0;
    if (introStep === 4 && t >= OPEN_AT) { introStep = 5; phones[0].pop.target = 1; phones[2].pop.target = 1; launchHold = false; }
    if (introStep === 5 && !copyShown && t >= COPY_AT) { copyShown = true; revealCopy(true); }
    if (introStep === 5 && t >= 2300 && !armed) { intro = false; beam.stiffness = 44; pool.stiffness = 40; stage!.classList.remove('is-rising'); }
    if (introStep === 5 && t >= 6000) endIntro();     // pictures that never arrive do not hold the page in its opening
  }
  /** Any deliberate input skips what is left of the load sequence. */
  function endIntro(): void {
    if (!intro) return;
    intro = false; fanOpen = true;
    root.classList.remove('stage-intro-dark');
    beam.target = 1; pool.target = 1; beam.snap(); pool.snap(); beam.stiffness = 44; pool.stiffness = 40;
    stage!.classList.remove('is-rising');
    launchHold = false;
    arrival.forEach(spring => { spring.target = 1; if (spring.value < 0.7) spring.set(1); });
    rowSlide.target = 0;
    phones.forEach(phone => {
      phone.lit.set(1); phone.rise.set(1); phone.pop.set(1);
      if (decoded) phone.launch.set(1);                       // a picture still loading keeps its splash and launches when it lands
      phone.fan.target = 1; if (phone.fan.value < 0.6) { phone.fan.value = 1; phone.fan.velocity = 0; }
    });
    if (decoded) armed = false;
    if (!copyShown) { copyShown = true; revealCopy(false); }
    introStep = 5;
    name.finish();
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
    if (event.repeat && now - lastKey < 700) return;   // a held key steps once an icon has landed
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
  shelf.addEventListener('scroll', fadeShelf, { passive: true });

  // On a touch screen the stage is pulled sideways to the next app or the one before, anywhere but on the dock, which
  // scrolls. It follows the finger once the stroke is clearly a level one, and changes the app when it is let go past a
  // quarter of the screen (110px on a wide one) or with a flick; short of that it springs back. It takes sideways movement only (touch-action
  // in stage.css): once the page starts to scroll the browser cancels the pointer and nothing is chosen.
  const PULL_FROM = 10, PULL_FAR = 0.25, PULL_ENOUGH = 110, FLICK = 0.45, FLICK_LEAST = 24;   // px, share of the width or px, px a millisecond, px
  let swipe: { id: number; x: number; y: number; pulling: boolean; lastX: number; lastAt: number; speed: number } | null = null, swipedAt = 0;
  const letGo = () => { swipe = null; drag.target = 0; wake(); };
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary || !compact || (event.target as Element).closest('.dock')) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, pulling: false, lastX: event.clientX, lastAt: event.timeStamp, speed: 0 };
  });
  stage.addEventListener('pointermove', event => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (!swipe.pulling) {
      if (Math.abs(dx) < PULL_FROM || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      swipe.pulling = true;
      stage.setPointerCapture?.(event.pointerId);
    }
    const passed = Math.max(1, event.timeStamp - swipe.lastAt);
    swipe.speed = lerp(swipe.speed, (event.clientX - swipe.lastX) / passed, 0.5);
    swipe.lastX = event.clientX; swipe.lastAt = event.timeStamp;
    if (reducedMotion) return;
    drag.set(dx - Math.sign(dx) * PULL_FROM);
    wake();
  });
  stage.addEventListener('pointercancel', () => { if (swipe) letGo(); });
  stage.addEventListener('pointerup', event => {
    const from = swipe;
    if (!from || from.id !== event.pointerId) return;
    const pull = drag.value;
    letGo();
    if (!from.pulling) return;
    swipedAt = event.timeStamp;
    const dx = event.clientX - from.x, speed = event.timeStamp - from.lastAt > 90 ? 0 : from.speed;
    const flicked = Math.abs(dx) > FLICK_LEAST && Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(dx);
    if (Math.abs(dx) <= Math.min(stageWidth * PULL_FAR, PULL_ENOUGH) && !flicked) return;
    if (!reducedMotion && Math.abs(pull) > 1) thrown = incomingSlot(pull);
    select(current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    // (the pull has already dimmed the old copy: it goes on from there, and does not come back first)
    if (!reducedMotion && scene !== current && !leaving) { leaving = true; dropMeta(); }
  });
  // (a stroke that pulled the stage is not also a tap on what is under it)
  stage.addEventListener('click', event => { if (event.timeStamp - swipedAt < 500) { event.preventDefault(); event.stopPropagation(); } }, true);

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
    if (reducedMotion) { endIntro(); tiltX.target = 0; tiltY.target = 0; name.finish(); }
    wake();
  });
  // Sizes the name for the stage as it is now. A resize that changes nothing for it (a phone's address bar) leaves a name in the air alone.
  let nameSet = '', refitLater = false;
  function settleName(): void {
    nameFloor = title!.offsetHeight; nameFit.layout();
    const next = [stageWidth, gutter, nameUnit, nameFloor, ...apps.map(app => nameFit.scale(app.slug))].join();
    if (next === nameSet) return;
    nameSet = next;
    name.refit(); compose(true);
  }
  const relayout = () => { compact = compactQuery.matches; stacked = stackedQuery.matches; measure(); settleName(); if (compact) centreCurrent(false); fadeShelf(); onScroll(); wake(); if (!frameId) render(); };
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

  /* ---------- go ---------- */
  measure();
  settleName();
  paintSets('a', colourA); paintSets('b', colourB);
  // (the copy's own height depends on its font)
  document.fonts?.ready.then(() => { refitLater = true; wake(); });
  watchCopy($('.stage-meta', copy)!);
  onScroll();
  fadeShelf();
  // the inline script in StageHero held the stage dark until now; if it gave up waiting, the finished hero is already
  // on show and stays as it is: an opening that started over what the visitor is reading would be a flash of the wrong state
  // Someone coming back to the page finds it as it was left: the app that was on stage, standing.
  // Someone who comes home from an app's page finds that app on stage; and the opening is played once in a visit.
  const left = document.documentElement.dataset.returnTo, seen = left !== undefined;
  const kept = apps.findIndex(app => app.slug === ((history.state as { app?: string } | null)?.app ?? left));
  const back = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward';
  if (kept > 0) { restore(kept); remember(); }
  if (reducedMotion || kept >= 0 || back || seen || root.classList.contains('stage-shown')) render(); else startIntro();
  root.classList.remove('stage-prelude');
  setTimeout(() => stage.classList.remove('is-intro-waiting'), 4000);   // never leave the copy hidden
  stage.dataset.ready = 'true';

  const idle = (task: () => void, timeout: number) => ('requestIdleCallback' in window ? window.requestIdleCallback(task, { timeout }) : setTimeout(task, Math.min(timeout, 400)));
  idle(preloadNeighbours, 1500);
}

initStage();
