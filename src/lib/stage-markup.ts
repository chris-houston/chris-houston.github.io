/**
 * Markup shared by the server render and the browser. The homepage stage is rendered once at
 * build time for Daily Llama and rebuilt in the browser whenever another app is chosen; both
 * paths call these functions, so the two can never drift apart.
 */
import { DAILY_LLAMA_NOTICE, type App } from '../data/apps';
import { appStage, dailyLlamaRating, drawsStatus, stageSides, type StageScreen } from '../data/app-stage';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (value: string): string => value.replace(/[&<>"]/g, char => ESCAPES[char]);

/** The big name's lines: an app's own breaks (app-stage.ts), or its last word on a line of its own. */
export function titleLines(app: App): string[] {
  const custom = appStage[app.slug]?.lines;
  if (custom) return [...custom];
  const words = app.name.split(' ');
  if (words.length <= 2) return words;
  return [words.slice(0, -1).join(' '), words[words.length - 1]];
}

/**
 * The display face's caps, measured from the shipped font, in ems: [advance, left side bearing, right side bearing].
 * The server has no font metrics, and the name is laid out the same way on both sides: how wide a line stands, and how
 * far its first letter's ink sits in from its box (so that every line's ink starts on the copy's left edge).
 */
const GLYPHS: Record<string, readonly [number, number, number]> = {
  A: [.569, .002, .001], B: [.542, .046, .014], C: [.555, .032, .029], D: [.551, .046, .031], E: [.503, .046, .025], F: [.444, .046, .01], G: [.589, .032, .039],
  H: [.564, .046, .046], I: [.28, .046, .046], J: [.487, .008, .037], K: [.561, .046, -.001], L: [.469, .046, .011], M: [.747, .046, .045], N: [.568, .046, .046],
  O: [.598, .032, .032], P: [.522, .046, .008], Q: [.598, .032, .03], R: [.551, .046, .005], S: [.509, .028, .019], T: [.514, .016, .016], U: [.555, .042, .041],
  V: [.535, .002, .003], W: [.772, .002, .002], X: [.544, -.006, -.006], Y: [.528, -.01, -.008], Z: [.514, .016, .018],
  0: [.479, .03, .029], 1: [.418, .034, .012], 2: [.465, .028, .027], 3: [.476, .022, .028], 4: [.472, .012, .012], 5: [.473, .024, .025], 6: [.48, .03, .026],
  7: [.439, .012, .011], 8: [.469, .02, .019], 9: [.48, .026, .03], '!': [.277, .044, .045], '’': [.216, .042, .042], "'": [.223, .042, .043], ' ': [.121, 0, 0],
};
const glyph = (char: string) => GLYPHS[char.toUpperCase()] ?? [.54, .03, .02];
export const capAdvance = (char: string): number => glyph(char)[0];
/** How far a line's first letter's ink sits in from the line's left edge, in ems. */
export const lineInset = (line: string): number => glyph(Array.from(line)[0] ?? ' ')[1];
/** The side bearings at the two ends of a line, together: what its ink is narrower than its advance by, in ems. */
export function lineBearings(line: string): number { const chars = Array.from(line); return lineInset(line) + glyph(chars[chars.length - 1] ?? ' ')[2]; }
/** A line's width from the first letter's ink to the last letter's, in ems. */
export const lineInk = (line: string): number => Array.from(line).reduce((sum, char) => sum + capAdvance(char), 0) - lineBearings(line);

/** The display face's cap height, and the distance from one line's feet to the next line's, in ems (slab.css). */
export const NAME_CAP = 0.69, NAME_PITCH = 0.765;
/** The height of a name of so many lines, from the feet of the last to the top of the first line's caps, in ems. */
export const nameRise = (lines: number): number => NAME_CAP + (lines - 1) * NAME_PITCH;
/**
 * The name comes in two sizes and no others (font size in design pixels of the 1440-wide board: caps 132 and 101 tall).
 * A name is the large one when its widest line fits beside its phones, and the small one when it does not.
 */
export const NAME_SIZES = [191, 147] as const;
/** The room a name has beside its phones on the 1440-wide board, by which side phones stand (`data-phones`). */
export const NAME_ROOM = { both: 602, left: 706, right: 706, none: 849 } as const;
/** An app's name as it stands on a desktop: its lines, its size, and how wide and tall its ink is (design pixels). */
export function nameLayout(app: App): { lines: string[]; size: number; width: number; height: number } {
  const lines = titleLines(app), stage = appStage[app.slug];
  const widest = Math.max(...lines.map(lineInk)), room = NAME_ROOM[stage ? stageSides(stage) : 'both'];
  const size = NAME_SIZES[0] * widest <= room ? NAME_SIZES[0] : NAME_SIZES[1];
  return { lines, size, width: widest * size, height: nameRise(lines.length) * size };
}

/**
 * The drawn status bar: clock, signal, wifi and battery either side of the island. One SVG the width of the screen, so it
 * scales with the phone; it takes its ink from `currentColor`.
 */
const STATUS_SVG = '<svg viewBox="0 0 300 62" aria-hidden="true">' +
  '<text x="55" y="39.6" text-anchor="middle" font-size="15.5" font-weight="600" letter-spacing="-.2" fill="currentColor">9:41</text>' +
  '<g fill="currentColor"><rect x="209" y="36.4" width="3.2" height="4.2" rx=".9"/><rect x="213.8" y="34.2" width="3.2" height="6.4" rx=".9"/><rect x="218.6" y="31.6" width="3.2" height="9" rx=".9"/><rect x="223.4" y="28.8" width="3.2" height="11.8" rx=".9"/>' +
  '<path d="M239.5 31.2c2.6 0 5 1 6.8 2.7l1.3-1.4a11.6 11.6 0 0 0-16.2 0l1.3 1.4a9.7 9.7 0 0 1 6.8-2.7zm0 3.7c1.6 0 3.1.6 4.2 1.7l1.3-1.4a7.9 7.9 0 0 0-11 0l1.3 1.4a6 6 0 0 1 4.2-1.7zm0 3.6c-.9 0-1.7.3-2.3.9l2.3 2.4 2.3-2.4c-.6-.6-1.4-.9-2.3-.9z"/>' +
  '<rect x="256.6" y="29.6" width="19.8" height="10.4" rx="3.1"/><rect x="277.6" y="32.9" width="1.7" height="3.8" rx=".8" opacity=".5"/></g></svg>';

/**
 * The inside of a phone screen: the app's screen, then the status bar and the home indicator the phone draws over it.
 * A screen that brings its own status bar (`own`) or has none (`none`) gets no drawn one.
 * Everything is in percentages, so it scales with the phone and needs no measuring. `decorative` empties the alt text
 * (reflections, repeated screens). `small` takes the screen's small copy where it has one (the line-up on /apps/).
 */
export function shotHtml(app: App, screen: StageScreen, decorative = false, small = false): string {
  const alt = decorative ? '' : escapeHtml(`${app.name}: ${screen.label}`);
  const [src, width, height] = small && screen.small ? [screen.small, 300, 654] : [screen.src, 600, 1308];
  return `<img src="${src}" alt="${alt}" width="${width}" height="${height}" decoding="async" draggable="false">` +
    (drawsStatus(screen.status) ? `<i class="shot-status is-${screen.status}">${STATUS_SVG}</i>` : '') +
    (screen.home ? `<i class="shot-home is-${screen.home}"></i>` : '');
}

const APPLE_GLYPH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>';
const PLAY_GLYPH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#12b5f6" d="M3.6 1.9c-.3.3-.4.8-.4 1.4v17.4c0 .6.1 1.1.4 1.4L13.3 12z"/><path fill="#00f076" d="M3.6 1.9c.5-.5 1.3-.5 2.2 0l10.7 6.1-3.2 4z"/><path fill="#ffd500" d="M16.5 8l4 2.3c1.3.7 1.3 2.6 0 3.4l-4 2.3L13.3 12z"/><path fill="#ff3a44" d="M3.6 22.1c.5.5 1.3.5 2.2 0L16.5 16l-3.2-4z"/></svg>';

/** Drawn store badges (the stage's own black pair, so the two always match). */
export function storeBadgesHtml(app: App): string {
  const name = escapeHtml(app.name);
  let out = '';
  if (app.stores.ios) out += `<a class="store-badge is-ios" href="${escapeHtml(app.stores.ios)}" target="_blank" rel="noopener noreferrer" aria-label="Download ${name} on the App Store">${APPLE_GLYPH}<span class="store-badge-text"><b>Download on the</b><span>App Store</span></span></a>`;
  if (app.stores.android) out += `<a class="store-badge is-play" href="${escapeHtml(app.stores.android)}" target="_blank" rel="noopener noreferrer" aria-label="Get ${name} on Google Play">${PLAY_GLYPH}<span class="store-badge-text"><b>Get it on</b><span>Google Play</span></span></a>`;
  return out;
}

/** Five stars, 94% filled. */
export const STARS_HTML = '<span class="stars" aria-hidden="true"><i></i><i></i></span>';

/** Daily Llama's rating, shown only beside Daily Llama: the same line on the homepage and on its page. */
export function ratingHtml(): string {
  const { score, count, store, checked } = dailyLlamaRating;
  return `<div class="rating" role="img" aria-label="Rated ${score} out of 5, with ${count} ratings on the ${store}, checked ${checked}"><b>${score}</b>${STARS_HTML}<span>${count} ratings, ${store}</span></div>`;
}

/** "iPhone", "Android" or "iPhone and Android": said to screen readers where the platforms are not shown. */
export const platformText = (app: App): string => [app.stores.ios && 'iPhone', app.stores.android && 'Android'].filter(Boolean).join(' and ');

export const ARROW_RIGHT = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 7h9.5M8 3l4 4-4 4"/></svg>';
export const ARROW_LEFT = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7H2.5M6 3L2 7l4 4"/></svg>';

/** The copy block above the name: the tagline, then the stores and a button to the app's own page. Daily Llama adds its rating and its notice. */
export function metaHtml(app: App): string {
  const row = (index: number) => `style="--row:${index}"`;
  const isLlama = app.slug === 'daily-llama';
  return `<p class="meta-row meta-tag" ${row(0)}>${escapeHtml(app.tagline)}</p>` +
    `<div class="meta-row meta-cta" ${row(1)}>${storeBadgesHtml(app)}<a class="btn is-ghost" href="/apps/${app.slug}/" aria-label="View app: ${escapeHtml(app.name)}">View app${ARROW_RIGHT}</a></div>` +
    (isLlama ? `<div class="meta-row meta-rating" ${row(2)}>${ratingHtml()}</div><p class="meta-row meta-fine" ${row(3)}>${escapeHtml(DAILY_LLAMA_NOTICE)}</p>` : '');
}

/** One copy of the name with every letter in its own element, carrying how far along the line it stands (`--x`, in ems).
    Each line is drawn in by its first letter's side bearing (`--ox`), so its ink starts exactly at the slab's left edge. */
function letteredLines(lines: readonly string[]): string {
  return lines.map((line, row) => {
    let x = -lineInset(line), out = '';
    for (const char of Array.from(line)) {
      const advance = capAdvance(char);
      out += char === ' ' ? ' ' : `<i style="--x:${(x + advance / 2).toFixed(2)}">${escapeHtml(char)}</i>`;
      x += advance;
    }
    return `<span class="slab-line" style="--up:${lines.length - 1 - row};--ox:${(-lineInset(line)).toFixed(3)}">${out}</span>`;
  }).join('');
}

/**
 * The name as one slab of type standing on the floor, drawn twice: unlit (a dark body whose flank catches a little of
 * the room) and lit (an off-white face that falls off away from the light, its flank in the app's colour). Each
 * drawing is two copies of the same letters: the flank, which every letter throws toward the eye's vanishing point,
 * and the face over it. slab.css draws them; whoever renders this hides it from assistive tech and names the
 * heading itself.
 */
export function slabHtml(lines: readonly string[]): string {
  const text = letteredLines(lines);
  const drawing = (name: string) => `<span class="slab-${name}"><span class="slab-edge">${text}</span><span class="slab-face">${text}</span></span>`;
  return drawing('dark') + drawing('lit');
}
