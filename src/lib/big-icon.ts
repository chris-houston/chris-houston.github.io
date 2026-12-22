/**
 * The top of the support page: every app's icon tiled into one giant app icon. What the server render and the
 * browser (scripts/big-icon.ts) share: where each tile lies, and the headline's lettering.
 */
import { escapeHtml, lineBearings, lineInk, setLine } from './stage-markup';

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
/** The letters as separate blocks, so each can be stood up or lit by itself. `--n` is a letter's place in the run. */
export function headlineHtml(text: string): string {
  let n = 0;
  const words = text.split(' '), html = words.map(word => {
    const letters = setLine(word).map(({ char, kern }) =>
      `<i style="--n:${n++}${kern ? `;margin-left:${kern}em` : ''}">${escapeHtml(char)}</i>`).join('');
    return `<span class="big-word" style="--ink:${(lineInk(word) + lineBearings(word)).toFixed(3)}">${letters}</span>`;
  }).join(' ');
  return `<span class="big-line" style="--ink:${(lineInk(text) + lineBearings(text) + WORD_GAP * (words.length - 1)).toFixed(3)}">${html}</span>`;
}
