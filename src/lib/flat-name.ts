/**
 * The apps' names (and pages' titles) in the site's flat lettering: heavy condensed caps, every line as wide as the
 * others, warm white with the last line in the app's colour (a name of one line is all in its colour). The outlines
 * are in data/name-shapes.ts, the drawing in styles/flat-name.css. Everything is measured in ems, and one em is 100
 * design pixels, so whoever renders this only has to give it a font size; it also gives the app's colour
 * (`--name-rgb`), hides the drawing from assistive tech and names the heading itself.
 */
import { nameShapes, type NameShape } from '../data/name-shapes';

/** Design pixels between an app's icon and its name. */
export const ICON_GAP = 26;
/** Outline units to a design pixel (scripts/build-name-shapes.py). */
const UNITS = 10;
const em = (pixels: number): string => `${+(pixels / 100).toFixed(4)}em`;

export const shapeOf = (slug: string): NameShape => nameShapes[slug];
/** An app's icon at the height of its name, the gap, and the name: how wide and how tall they stand together, in design pixels. */
export const lockupWidth = (shape: NameShape): number => shape.height + ICON_GAP + shape.width;

/** A name's letters, each an outline of its own standing on its line's feet. */
export function flatNameHtml(shape: NameShape): string {
  const letters = shape.letters.map(([row, middle, up, width, height, path]) => {
    const box = [-width / 2, -height, width, height].map(value => Math.round(value * UNITS)).join(' ');
    return `<svg class="flat-letter${row === shape.rows - 1 ? ' is-tint' : ''}" viewBox="${box}" style="left:${em(middle - width / 2)};bottom:${em(up)};width:${em(width)};height:${em(height)}"><path d="${shape.paths[path]}"/></svg>`;
  }).join('');
  return `<span class="flat-name" style="width:${em(shape.width)};height:${em(shape.height)}">${letters}</span>`;
}

/** The app's icon at the height of the text, and its name beside it. */
export function lockupHtml(slug: string, icon: string): string {
  const shape = shapeOf(slug);
  return `<span class="lockup-icon" style="width:${em(shape.height)};height:${em(shape.height)};background-image:url('${icon}')"><img src="/images/app-icons/${slug}-small.webp" alt="" width="448" height="448" decoding="async" draggable="false"></span>${flatNameHtml(shape)}`;
}
