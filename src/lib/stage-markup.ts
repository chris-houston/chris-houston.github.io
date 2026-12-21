/**
 * Markup shared by the server render and the browser. The homepage stage is rendered once at
 * build time for Daily Llama and rebuilt in the browser whenever another app is chosen; both
 * paths call these functions, so the two can never drift apart.
 */
import { DAILY_LLAMA_NOTICE, type App } from '../data/apps';
import type { AppPreview } from '../data/app-previews';
import { appStage, dailyLlamaRating, type StageScreen } from '../data/app-stage';

/** Height / width of the drawn phone's screen. */
const SCREEN_RATIO = 2.04 / 0.935;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (value: string): string => value.replace(/[&<>"]/g, char => ESCAPES[char]);

const pct = (value: number): string => `${Math.round(value * 1000) / 1000}%`;

export const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

/** The big name is set on one or two lines; the last word drops to the second line. */
export function titleLines(app: App): string[] {
  const custom = appStage[app.slug]?.lines;
  if (custom) return [...custom];
  const words = app.name.split(' ');
  if (words.length <= 2) return words;
  return [words.slice(0, -1).join(' '), words[words.length - 1]];
}

/**
 * The inside of a phone screen. Everything is in percentages, so it scales with the phone and
 * needs no measuring. `decorative` empties the alt text (reflections, repeated screens).
 */
export function shotHtml(app: App, previews: readonly AppPreview[], screen: StageScreen, decorative = false): string {
  const preview = previews[screen.preview - 1];
  if (!preview) return '';
  const alt = decorative ? '' : escapeHtml(`${app.name}: ${preview.label}`);
  const img = (style: string) => `<img src="${preview.src}" alt="${alt}" draggable="false" style="${style}">`;

  if (screen.kind === 'cover') {
    const shift = (screen.shift ?? 0) * 100;
    const mask = shift ? '-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 4%);mask-image:linear-gradient(180deg,transparent 0,#000 4%);' : '';
    return `<i class="shot-fill" style="background:${screen.sky ?? '#0b0a09'}"></i>` +
      img(`left:0;top:${pct(shift)};width:100%;height:100%;object-fit:cover;object-position:50% 0%;${mask}`);
  }

  const full = screen.w * SCREEN_RATIO;
  const wanted = screen.kind === 'fit' ? screen.h : full;
  const h = Math.min(wanted, full, preview.height - screen.y);
  const clipH = (h / full) * 100;
  let top = screen.kind === 'fit' ? screen.top * 100 : (100 - clipH) / 2;
  if (top + clipH > 100) top = 100 - clipH;
  const bgTop = screen.kind === 'fit' ? screen.bgTop : '#fff';
  const bgBottom = screen.kind === 'fit' ? screen.bgBottom : bgTop;
  const fade = screen.kind === 'fit' ? screen.fade : undefined;
  const rotate = screen.kind === 'crop' && screen.rotate
    ? `transform:rotate(${screen.rotate}deg);transform-origin:${pct(((screen.x + screen.w / 2) / preview.width) * 100)} ${pct(((screen.y + h / 2) / preview.height) * 100)};`
    : '';

  let out = '';
  if (clipH < 99.9) out += `<i class="shot-fill" style="background:linear-gradient(180deg,${bgTop} ${pct(top + 1)},${bgBottom} ${pct(top + clipH - 1)})"></i>`;
  out += `<i class="shot-clip" style="top:${pct(top)};height:${pct(clipH)}">` +
    img(`width:${pct((preview.width / screen.w) * 100)};left:${pct((-screen.x / screen.w) * 100)};top:${pct((-screen.y / h) * 100)};${rotate}`) +
    (fade ? `<i class="shot-feather" style="height:${pct(fade * 100)};background:linear-gradient(180deg,transparent,${bgBottom})"></i>` : '') +
    '</i>';
  return out;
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

/** "iPhone", "Android" or both. */
export const platformText = (app: App): string => [app.stores.ios && 'iPhone', app.stores.android && 'Android'].filter(Boolean).join(' · ');

export const ARROW_RIGHT = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 7h9.5M8 3l4 4-4 4"/></svg>';
export const ARROW_LEFT = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 7H2.5M6 3L2 7l4 4"/></svg>';

/** The copy block above the name: tagline, one sentence, then the stores and a button to the app's own page. Daily Llama adds its rating and its notice. */
export function metaHtml(app: App): string {
  const row = (index: number) => `style="--row:${index}"`;
  const isLlama = app.slug === 'daily-llama';
  return `<p class="meta-row meta-tag" ${row(0)}>${escapeHtml(app.tagline)}</p>` +
    `<p class="meta-row meta-desc" ${row(1)}>${escapeHtml(firstSentence(app.description))}</p>` +
    `<div class="meta-row meta-cta" ${row(2)}>${storeBadgesHtml(app)}<a class="btn is-ghost" href="/apps/${app.slug}/" aria-label="View app: ${escapeHtml(app.name)}">View app${ARROW_RIGHT}</a></div>` +
    (isLlama ? `<div class="meta-row meta-rating" ${row(3)}>${ratingHtml()}</div><p class="meta-row meta-fine" ${row(4)}>${escapeHtml(DAILY_LLAMA_NOTICE)}</p>` : '');
}

/**
 * The name as plain text, one box per letter. The server has no font metrics, so it spaces the
 * gradient with an average advance; the browser replaces this with measured positions.
 */
export function titleFallbackHtml(lines: readonly string[]): string {
  const AVERAGE_ADVANCE = 0.56;
  return lines.map((line, lineIndex) => {
    let letter = 0;
    const glyphs = Array.from(line.toUpperCase()).map((char, position) => {
      const x = `--x:${(position * AVERAGE_ADVANCE).toFixed(2)}`;
      if (char === ' ') return `<span class="glyph is-space" style="${x}"> </span>`;
      return `<span class="glyph" style="--i:${letter++};${x}">${escapeHtml(char)}</span>`;
    }).join('');
    return `<span class="swap-line" style="--l:${lineIndex}"><span class="swap-inner">${glyphs}</span></span>`;
  }).join('');
}
