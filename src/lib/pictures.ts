/**
 * The sizes each picture comes in, for `srcset` (scripts/build-stage-screens.py and scripts/build-image-sizes.py make
 * them), so a small phone on an ordinary screen does not load a picture meant for a large one on a sharp screen.
 */
const sized = (src: string, width: number): string => src.replace(/\.webp$/, `-${width}.webp`);

/** An app's screen, inside a drawn phone. */
export const screenSet = (src: string): string => `${sized(src, 360)} 360w, ${sized(src, 480)} 480w, ${src} 600w`;
/** How wide the drawn phones' screens are: the largest of them, the centre one. */
export const SCREEN_SIZES = '(max-width: 760px) 38vw, 17vw';

/** A store poster. */
export const posterSet = (src: string): string => `${[360, 540, 720].map(width => `${sized(src, width)} ${width}w`).join(', ')}, ${src} 1000w`;

/** An app's icon at the size the homepage's dock draws it. */
export const dockIcon = (icon: string): string => icon.replace('-small.webp', '-small-192.webp');
