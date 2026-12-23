/**
 * The support page's choice of app: every app's icon tiled into one giant app icon (markup: pages/support.astro,
 * styles/support.css). Pointing at a tile names its app in the headline, unlit. Choosing it grows its icon out of the
 * tile until it fills the whole shape, pushing the others out past the edges, while the floor and the glow take its
 * colour and the headline lights up; "Change app" runs the same move backwards. The reflection does what the icon does.
 *
 * In one column the page also changes shape (the chosen icon is small, with the name beside it): every part is moved
 * from where it was to where the new layout puts it. Only transforms, opacity and the growing icon's corners move.
 */
import { TILES, headlineHtml, iconSrc, tileBox, tileRadius } from '../lib/big-icon';
import { burst } from './burst';

export type ChosenApp = { slug: string; name: string; rgb: string };

const EASE = 'cubic-bezier(.22, .9, .24, 1)';
const GROW = 'cubic-bezier(.42, .08, .14, 1)';
const GROW_MS = 640;
const SHRINK_MS = 540;
/** The headline's ink while an app is only pointed at. As in support.css. */
const UNLIT = '#a9a6a1';

/** Runs the big icon. `onChoose` hears of every choice, and whether the visitor made it (or the address did). */
export function bigIcon(root: HTMLElement, requested: string | null, onChoose: (app: ChosenApp | null, byHand: boolean) => void): void {
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-big${name}]`);
  const section = find(''), icon = find('-icon'), mirror = find('-mirror'), reflected = mirror?.firstElementChild as HTMLElement | null | undefined;
  const title = find('-title'), letters = find('-letters'), row = find('-row'), backButton = find<HTMLButtonElement>('-back');
  const write = root.querySelector<HTMLElement>('[data-support-write]'), message = root.querySelector<HTMLTextAreaElement>('#form-message');
  const floor = root.querySelector<HTMLElement>('.big-floor');
  if (!section || !icon || !mirror || !reflected || !title || !letters || !row || !backButton || !write || !message || !floor) return;

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const oneColumn = window.matchMedia('(max-width: 990px) and (orientation: portrait), (max-width: 640px)');
  const noHover = window.matchMedia('(hover: none)');
  /** The icon and its reflection: whatever one does, the other does. */
  const drawings = [icon, reflected].map(drawing => ({
    drawing,
    tiles: Array.from(drawing.querySelectorAll<HTMLElement>('.big-tile')),
    full: drawing.querySelector<HTMLElement>('[data-big-full]') as HTMLElement
  }));
  const buttons = drawings[0].tiles as HTMLButtonElement[];
  const appOf = (tile: HTMLElement): ChosenApp => ({ slug: tile.dataset.app ?? '', name: tile.dataset.name ?? '', rgb: tile.dataset.rgb ?? '' });

  let chosen: ChosenApp | null = null;
  /** The chosen icon's animations: held at their ends while it is chosen, and run backwards to let it go. */
  let grown: Animation[] = [];

  /* ---------- one move at a time: a choice made during a move hurries that move along, then has its turn ---------- */
  let running: Animation[] | null = null;
  let waiting: (() => void) | null = null;
  const whenStill = (move: () => void) => {
    if (!running) { move(); return; }
    waiting = move;
    for (const animation of running) animation.updatePlaybackRate(3);
  };
  const run = (animations: Animation[], after?: () => void) => {
    running = animations;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      running = null;
      document.documentElement.classList.remove('big-moving');
      after?.();
      const next = waiting;
      waiting = null;
      next?.();
    });
  };

  // the focus a move hands on shows its ring only to someone using the keyboard
  let byKeys = false;
  document.addEventListener('keydown', () => { byKeys = true; }, true);
  document.addEventListener('pointerdown', () => { byKeys = false; }, true);
  const focus = (element: HTMLElement) => {
    if (byKeys && element === message) write.classList.add('by-keys');
    element.focus({ preventScroll: true, focusVisible: byKeys } as FocusOptions);
  };

  /* ---------- the headline ---------- */
  type Entrance = 'none' | 'stand' | 'light';
  const headline = (app: ChosenApp | null, entrance: Entrance, unlit = false, delay = 90) => {
    letters.innerHTML = headlineHtml(app?.slug ?? null);
    letters.classList.toggle('is-unlit', unlit);
    if (app) section.style.setProperty('--name-rgb', app.rgb);
    else section.style.removeProperty('--name-rgb');
    if (calm.matches || entrance === 'none') return;
    for (const drawing of letters.children) drawing.querySelectorAll('.flat-letter').forEach((letter, index) => {
      if (entrance === 'light') letter.animate([{ fill: UNLIT }, { fill: '#fff' }, { fill: getComputedStyle(letter).fill }], { duration: 380, delay: 80 + index * 22, fill: 'backwards' });
      else letter.animate([{ transform: 'rotateX(-88deg)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: delay + index * 22, easing: EASE, fill: 'backwards' });
    });
  };

  /* ---------- pointing at a tile ---------- */
  let pointed: string | null = null;
  /** The tile under the mouse: a press takes the focus from another tile, and the name must not go with it. */
  let under: HTMLElement | null = null;
  const point = (tile: HTMLElement | null) => {
    const slug = tile?.dataset.app ?? null;
    if (chosen || slug === pointed) return;
    pointed = slug;
    for (const { drawing, tiles } of drawings) {
      drawing.classList.toggle('is-pointed', slug !== null);
      for (const other of tiles) other.classList.toggle('is-hot', other.dataset.app === slug);
    }
    if (slug) loadLarge(slug);
    headline(tile && appOf(tile), 'none', tile !== null);
  };

  /** The icons at full size: fetched when a tile is pointed at or pressed, so it is there when it has grown. */
  const large = new Map<string, Promise<string>>();
  const loadLarge = (slug: string): Promise<string> => {
    let ready = large.get(slug);
    if (!ready) {
      const image = new Image();
      image.src = iconSrc(slug);
      ready = image.decode().then(() => image.src);
      ready.catch(() => large.delete(slug));
      large.set(slug, ready);
    }
    return ready;
  };
  /** Fills the growing layer: with the tile's own picture at once, and with the large one as soon as it is here. */
  const fill = (full: HTMLElement, slug: string): HTMLImageElement => {
    const image = document.createElement('img');
    image.alt = '';
    image.draggable = false;
    image.src = iconSrc(slug, true);
    full.replaceChildren(image);
    loadLarge(slug).then(src => { image.src = src; }, () => { /* the small one stays */ });
    return image;
  };

  /* ---------- the one-column page changes shape: every part goes from where it was to where it is now ---------- */
  const reshape = (change: () => void, moving = true): Animation[] => {
    if (!moving || calm.matches || !oneColumn.matches) { change(); return []; }
    const parts = [icon, write, floor, reflected];
    const before = parts.map(part => part.getBoundingClientRect());
    change();
    const after = parts.map(part => part.getBoundingClientRect());
    const move = (part: HTMLElement, from: string) => part.animate(
      [{ transform: from, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: GROW_MS, easing: GROW });
    const by = (index: number) => `translate(${before[index].left - after[index].left}px, ${before[index].top - after[index].top}px)`;
    const moves = [
      move(icon, `${by(0)} scale(${before[0].width / after[0].width})`),
      move(write, by(1)),
      move(floor, by(2)),
      // (the reflection hangs from the floor, which carries it: it only changes size, under a fade that keeps its depth)
      reflected.animate([before[3].width / after[3].width, 1].map(size => ({ transform: `scale(${size}) translateY(100%) scaleY(-1)`, transformOrigin: '0 0' })), { duration: GROW_MS, easing: GROW })
    ];
    // (the row starts where the icon's reflection still is: it is not seen until it has cleared it)
    if (chosen) moves.push(move(row, by(1)), row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 260, fill: 'backwards' }));
    else moves.push(row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 420, fill: 'backwards' }));
    return moves;
  };
  /** In one column a choice is answered at the top of the page, where the icon is. */
  const toTop = () => {
    if (!oneColumn.matches || window.scrollY <= 0) return;
    document.documentElement.classList.add('big-moving'); // (the header stays solid while the tiles pass under it)
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const setLayout = (app: ChosenApp | null) => {
    section.classList.toggle('is-chosen', app !== null);
    if (app) section.style.setProperty('--app-rgb', app.rgb); // (stays while its light goes out)
    row.querySelectorAll<HTMLElement>('[data-links-for]').forEach(links => { links.hidden = links.dataset.linksFor !== app?.slug; });
    title.textContent = app ? `Support: ${app.name}` : 'Support';
    icon.inert = app !== null;
  };

  const choose = (slug: string, byHand: boolean) => {
    const place = TILES.find(([other]) => other === slug), tile = buttons.find(button => button.dataset.app === slug);
    if (chosen || !place || !tile) return;
    const app = appOf(tile), wasNamed = byHand && pointed === slug && !noHover.matches;
    const box = tileBox(place), radius = `${tileRadius(place)}%`, middle = { x: box.x + box.size / 2, y: box.y + box.size / 2 };
    const timing: KeyframeAnimationOptions = { duration: byHand && !calm.matches ? GROW_MS : 1, easing: GROW, fill: 'both' };
    chosen = app;
    pointed = null;
    under = null;
    section.classList.add('is-ready');
    grown = drawings.flatMap(({ drawing, tiles, full }) => {
      const image = fill(full, slug);
      drawing.classList.remove('is-pointed');
      drawing.classList.add('is-filled');
      return [
        full.animate([{ transform: `translate(${box.x}%, ${box.y}%) scale(${box.size / 100})`, borderRadius: radius }, { transform: 'none', borderRadius: '23%' }], timing),
        image.animate([{ transform: 'none' }, { transform: 'scale(.92)' }], timing),
        // the others are pushed outward, away from the tile that grows; a larger tile has less way to go
        ...tiles.flatMap((other, index) => {
          other.classList.remove('is-hot');
          if (TILES[index] === place) return [];
          const at = tileBox(TILES[index]), dx = at.x + at.size / 2 - middle.x, dy = at.y + at.size / 2 - middle.y;
          const push = 34 * (1 - box.size / 130) / Math.hypot(dx, dy) / at.size * 100;
          return other.animate([{ transform: 'none' }, { transform: `translate(${dx * push}%, ${dy * push}%)` }], timing);
        })
      ];
    });
    const moves = reshape(() => {
      setLayout(app);
      onChoose(app, byHand);
      if (byHand) toTop();
      headline(app, byHand ? (wasNamed ? 'light' : 'stand') : 'none', false, oneColumn.matches ? 360 : 90);
    }, byHand);
    run([...grown, ...moves]);
    // on to the message; in one column (or under a finger, whose keyboard would cover the page) only to the row under the icon
    if (byHand) focus(oneColumn.matches || noHover.matches ? backButton : message);
  };

  const letGo = () => {
    if (!chosen) return;
    const slug = chosen.slug, timing: KeyframeAnimationOptions = { duration: calm.matches ? 1 : SHRINK_MS, easing: GROW, fill: 'both' };
    chosen = null;
    const shrinking = grown.map(animation => {
      const effect = animation.effect as KeyframeEffect, [from, to] = effect.getKeyframes();
      const frame = ({ transform, borderRadius }: ComputedKeyframe): Keyframe => ({ transform: String(transform), ...(borderRadius ? { borderRadius: String(borderRadius) } : {}) });
      const back = (effect.target as HTMLElement).animate([frame(to), frame(from)], timing);
      animation.cancel();
      return back;
    });
    grown = [];
    for (const { drawing } of drawings) drawing.classList.add('is-emptying');
    const moves = reshape(() => { setLayout(null); toTop(); headline(null, 'stand'); });
    run([...shrinking, ...moves], () => {
      for (const { drawing, full } of drawings) { drawing.classList.remove('is-filled', 'is-emptying'); full.replaceChildren(); }
      for (const animation of shrinking) animation.cancel();
    });
    onChoose(null, true);
    const tile = buttons.find(button => button.dataset.app === slug);
    if (tile) { stopAt(tile); focus(tile); }
  };

  /* ---------- pointer, finger and keyboard ---------- */
  const isSending = () => root.classList.contains('is-sending');
  // (a move, not merely being over: when the tiles come back under a mouse at rest, none of them has been pointed at)
  icon.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') { under = (event.target as Element).closest<HTMLElement>('.big-tile'); point(under); } });
  icon.addEventListener('pointerleave', () => { under = null; point(null); });
  icon.addEventListener('pointerdown', event => { const tile = (event.target as Element).closest<HTMLElement>('.big-tile'); if (tile?.dataset.app) void loadLarge(tile.dataset.app).catch(() => undefined); });
  icon.addEventListener('focusin', event => { const tile = event.target as HTMLElement; if (tile.matches('.big-tile:focus-visible')) point(tile); });
  icon.addEventListener('focusout', () => point(under));
  icon.addEventListener('click', event => {
    const tile = (event.target as Element).closest<HTMLElement>('.big-tile');
    if (tile?.dataset.app && !isSending()) { const slug = tile.dataset.app; whenStill(() => choose(slug, true)); }
  });
  const goBack = () => { if (chosen && !isSending()) whenStill(letGo); };
  backButton.addEventListener('click', goBack);
  // so do the chosen icon itself (it is inert: a press on it lands on what holds it) and, with nothing written yet, Escape
  section.addEventListener('click', event => {
    const box = icon.getBoundingClientRect();
    if (chosen && !(event.target as Element).closest('button, a, form') && event.clientX > box.left && event.clientX < box.right && event.clientY > box.top && event.clientY < box.bottom) goBack();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !event.isComposing && !message.value) goBack(); });

  // the icon is one stop in the tab order; the arrow keys go from tile to tile the way they point
  const stopAt = (tile: HTMLElement) => { for (const other of buttons) other.tabIndex = other === tile ? 0 : -1; };
  icon.addEventListener('keydown', event => {
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    if (from < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    let to: number | undefined;
    if (event.key === 'Home') to = 0;
    else if (event.key === 'End') to = buttons.length - 1;
    else {
      const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
      if (!way) return;
      const here = tileBox(TILES[from]);
      let nearest = Infinity;
      TILES.forEach((place, index) => {
        const box = tileBox(place), ahead = way[0] * (box.x - here.x) + way[1] * (box.y - here.y);
        // only tiles beyond this one's edge, and of those the closest, level with it before anything else
        const beyond = ahead >= (way[0] + way[1] > 0 ? here.size : box.size);
        const aside = Math.abs(way[1] * (box.x + box.size / 2 - here.x - here.size / 2) + way[0] * (box.y + box.size / 2 - here.y - here.size / 2));
        const distance = Math.abs(ahead) + aside * 2;
        if (index !== from && beyond && distance < nearest) { nearest = distance; to = index; }
      });
    }
    event.preventDefault();
    if (to === undefined) return;
    stopAt(buttons[to]);
    buttons[to].focus();
  });

  /* ---------- on load: an app the address names is already chosen; else the icon arrives (scripts/burst.ts) ---------- */
  if (requested && buttons.some(button => button.dataset.app === requested)) {
    choose(requested, false);
    return;
  }
  onChoose(null, false);
  const open = () => {
    if (section.classList.contains('is-ready')) return;
    section.classList.add('is-ready');
    if (chosen || calm.matches) return;
    headline(null, 'stand');
    section.classList.add('is-arriving');
    const arrive = burst(drawings.map(({ tiles }) => tiles), () => {
      section.classList.remove('is-arriving');
      icon.removeEventListener('click', early);
      icon.removeEventListener('focusin', arrive);
    });
    // nobody has to wait for it: a press ends it and goes to the tile whose place that is, and so does the keyboard
    const early = (event: MouseEvent) => {
      arrive();
      if (event.target === icon) document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.big-tile')?.click();
    };
    icon.addEventListener('click', early);
    icon.addEventListener('focusin', arrive);
  };
  // it waits for its pictures and its lettering, but not for long
  const pictures = buttons.map(button => button.querySelector('img')?.decode().catch(() => undefined));
  void Promise.race([Promise.all([...pictures, document.fonts.ready]), new Promise(resolve => window.setTimeout(resolve, 1500))]).then(open);
}
