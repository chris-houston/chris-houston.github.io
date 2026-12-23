/**
 * The top of the support page: every app's icon tiled into one giant app icon. What the server render and the
 * browser (scripts/big-icon.ts) share: where each tile lies, and the headline's lettering.
 */
import { lineShapes } from '../data/line-shapes';
import { nameShapes, pageShapes, type NameShape } from '../data/name-shapes';
import { flatNameHtml } from './flat-name';

/** Where an app's tile lies on the icon's 4 by 4 grid: its column, its row and how many cells it spans. */
type Place = readonly [slug: string, column: number, row: number, span: number];
export const TILES: readonly Place[] = [
  ['daily-llama', 0, 0, 2], ['jokes', 2, 0, 1], ['gel-glide', 3, 0, 1],
  ['idle-hobo', 2, 1, 1], ['idle-harvest', 3, 1, 1],
  ['grade-pal', 0, 2, 1], ['elementals-alchemy', 1, 2, 1], ['stack-em', 2, 2, 1], ['north-pole', 3, 2, 1],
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
/**
 * A tile's corner radius, in percent of the tile: the same corner on a large tile as on a small one, and as round as
 * the shape's own corner leaves room for beside it.
 */
export const tileRadius = ([, , , span]: Place): number => 5.1 / span;
/** An app icon's own corner, and so the whole shape's, in percent of its size (as --radius-icon). */
export const ICON_RADIUS = 23;
/**
 * A tile's four corners at rest, clockwise from the top left, in percent of the tile: the shape's own corner where the
 * tile lies in one. The arrival (scripts/burst.ts) ends on the same.
 */
export function tileCorners(place: Place): number[] {
  const { x, y, size } = tileBox(place);
  return [[x, y], [100 - x - size, y], [100 - x - size, 100 - y - size], [x, 100 - y - size]]
    .map(([aside, along]) => aside < .5 && along < .5 ? ICON_RADIUS / size * 100 : tileRadius(place));
}

/** The app's icon, square and without its corners: large enough for the whole shape, or (`small`) for its tile. */
export const iconSrc = (slug: string, small = false): string => `/images/app-icons/${slug}${small ? '-small' : ''}.webp`;

/**
 * The headline, in the homepage's lettering (lib/flat-name.ts): the page's own title, or an app's name with its last
 * line in the app's colour. A name is drawn twice and support.css shows one: a line as tall as the title at most
 * (beside the form, and under the pointer), and the homepage's block of lines (in one column, beside the chosen app's icon).
 */
export function headlineHtml(slug: string | null): string {
  const drawing = (kind: string, shape: NameShape) => `<span class="${kind}" style="--wide:${shape.width};--tall:${shape.height}">${flatNameHtml(shape)}</span>`;
  return slug === null ? drawing('big-line', pageShapes.support) : drawing('big-line', lineShapes[slug]) + drawing('big-block', nameShapes[slug]);
}
