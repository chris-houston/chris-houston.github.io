/**
 * The top of the support page: every app's icon tiled into one giant app icon. What the server render and the
 * browser (scripts/big-icon.ts) share: where each tile lies, and the headline's lettering.
 */
import { NAME_CAP, escapeHtml, lineBearings, lineInk, setLine } from './stage-markup';

/** Where an app's tile lies on the icon's 4 by 4 grid: its column, its row and how many cells it spans. */
type Place = readonly [slug: string, column: number, row: number, span: number];
export const TILES: readonly Place[] = [
  ['daily-llama', 0, 0, 2], ['jokes', 2, 0, 1], ['gel-glide', 3, 0, 1],
  ['idle-hobo', 2, 1, 1], ['idle-harvest', 3, 1, 1],
  ['grade-pal', 0, 2, 1], ['stack-em', 1, 2, 1], ['elementals-alchemy', 2, 2, 1], ['north-pole', 3, 2, 1],
  ['unblock-me-colors', 0, 3, 1], ['i-dont-care', 1, 3, 1], ['52-card-workout', 2, 3, 1], ['woof', 3, 3, 1]
];
/** Tiles whose own artwork carries lettering along its foot: their name is set at the top instead. */
export const NAME_ON_TOP: readonly string[] = ['unblock-me-colors', 'woof'];

/** The gap between two tiles, and so the size of a cell, in percent of the icon. */
const GAP = 1;
const CELL = (100 - 3 * GAP) / 4;
export type Box = { x: number; y: number; size: number };
/** A tile's square, in percent of the icon. */
export const tileBox = ([, column, row, span]: Place): Box =>
  ({ x: column * (CELL + GAP), y: row * (CELL + GAP), size: span * CELL + (span - 1) * GAP });
/** A tile's corner radius, in percent of the tile: the same corner on a large tile as on a small one. */
export const tileRadius = ([, , , span]: Place): number => 8 / span;

/** The app's icon, square and without its corners: large enough for the whole shape, or (`small`) for its tile. */
export const iconSrc = (slug: string, small = false): string => `/images/app-icons/${slug}${small ? '-small' : ''}.webp`;

/** What two words of the headline stand apart beyond the face's own narrow space, in ems (support.css has it as a margin). */
const WORD_GAP = .09;
/**
 * The headline, flat and in two tones as the homepage sets an app's name: warm white, with the name's last word (the
 * whole of a one-word name) in the app's colour (`.is-tone`). `Support`, the page's own title, is white throughout.
 * It is one line beside the big icon; in one column the last word is a line of its own, and both lines are as wide as
 * each other: --ink is how wide a line is in ems, and --rise how tall such a block is for its width.
 * The letters are separate blocks, so each can be stood up or lit by itself.
 */
export function headlineHtml(text: string, isApp = false): string {
  const words = text.split(' '), last = words.length - 1;
  const lines = last > 0 ? [words.slice(0, last), words.slice(last)] : [words];
  const ink = (line: readonly string[]) => lineInk(line.join(' ')) + lineBearings(line.join(' ')) + WORD_GAP * (line.length - 1);
  const letters = (word: string) => setLine(word).map(({ char, kern }) => `<i${kern ? ` style="margin-left:${kern}em"` : ''}>${escapeHtml(char)}</i>`).join('');
  const html = lines.map((line, index) => `<span class="big-part${isApp && index === lines.length - 1 ? ' is-tone' : ''}" style="--ink:${ink(line).toFixed(3)}">` +
    line.map(word => `<span class="big-word">${letters(word)}</span>`).join(' ') + '</span>').join(' ');
  const rise = lines.reduce((sum, line) => sum + NAME_CAP / ink(line), 0);
  return `<span class="big-line" style="--ink:${ink(words).toFixed(3)};--rise:${rise.toFixed(4)}">${html}</span>`;
}
