/**
 * Per-app data for the homepage stage: the light colour, a plain descriptor, optional line breaks for the big name, and what each of the three phones
 * shows ([left, centre, right]).
 *
 * Screen definitions index into `appPreviews[slug]` (1-based `preview`) and are expressed in
 * the preview image's native pixels, so they survive any change of rendered size.
 */
export type Rgb = readonly [number, number, number];

/** A window into the poster that fills the whole phone screen. */
export type CropScreen = {
  kind: 'crop';
  preview: number;
  x: number;
  y: number;
  /** Width of the window; its height follows from the phone's aspect ratio. */
  w: number;
  /** Counter-rotation in degrees for posters whose phone is tilted. */
  rotate?: number;
};

/** A UI region shorter than the screen; the rest is filled with the app's own background. */
export type FitScreen = {
  kind: 'fit';
  preview: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Where the region starts, as a fraction of the screen height. */
  top: number;
  bgTop: string;
  bgBottom: string;
  /** Fraction of the region's bottom edge feathered into `bgBottom`. */
  fade?: number;
};

/** Full-bleed poster art, for posters that do not contain a phone. */
export type CoverScreen = {
  kind: 'cover';
  preview: number;
  /** Push the art down (fraction of the screen) so a headline clears the island. */
  shift?: number;
  /** Fill colour above shifted art. */
  sky?: string;
};

export type StageScreen = CropScreen | FitScreen | CoverScreen;

export type AppStage = {
  /** Stage light colour, sampled from the app's icon or artwork. */
  rgb: Rgb;
  /** Plain descriptor shown in the chip above the tagline. */
  kind: string;
  /** Line breaks for the big name, when the default split reads badly. */
  lines?: readonly string[];
  screens: readonly [StageScreen, StageScreen, StageScreen];
};

const crop = (preview: number, x: number, y: number, w: number, rotate?: number): CropScreen => ({ kind: 'crop', preview, x, y, w, rotate });
const cover = (preview: number, shift?: number, sky?: string): CoverScreen => ({ kind: 'cover', preview, shift, sky });
const fit = (preview: number, x: number, y: number, w: number, h: number, top: number, bgTop = '#fff', bgBottom = bgTop, fade?: number): FitScreen =>
  ({ kind: 'fit', preview, x, y, w, h, top, bgTop, bgBottom, fade });

export const appStage: Record<string, AppStage> = {
  'daily-llama': {
    rgb: [26, 169, 238], kind: 'Fortnite companion',
    screens: [crop(6, 202, 309, 613), crop(1, 202, 304, 613), crop(7, 202, 305, 613)],
  },
  'unblock-me-colors': {
    rgb: [168, 85, 255], kind: 'Sliding-block puzzle', lines: ['Unblock Me', 'Colors'],
    screens: [crop(2, 190, 562, 623), crop(3, 169, 555, 623), crop(4, 198, 582, 623)],
  },
  'gel-glide': {
    rgb: [255, 77, 148], kind: 'Swipe puzzle game',
    // previews 4 to 6 are the posters' tilted screens, straightened (see app-previews.ts)
    screens: [fit(4, 0, 0, 660, 554, 0.008, '#e8d8fc', '#e8d8fc', 0.1), fit(5, 0, 0, 660, 1224, 0.008, '#ccddfb', '#ccddfb', 0.06), fit(6, 0, 0, 660, 1123, 0.008, '#ebefcc', '#ebefcc', 0.06)],
  },
  'idle-harvest': {
    rgb: [242, 164, 58], kind: 'Idle farming game',
    screens: [cover(3), cover(2, 0.055, '#d2e957'), cover(5)],
  },
  'idle-hobo': {
    rgb: [58, 124, 255], kind: 'Idle RPG',
    screens: [crop(5, 130, 505, 740), crop(2, 142, 592, 717), crop(3, 139, 508, 724)],
  },
  'grade-pal': {
    rgb: [234, 72, 60], kind: 'Grade tracker',
    screens: [
      fit(2, 200, 884, 600, 775, 0.085, '#fff', '#fff', 0.05),
      fit(1, 200, 884, 600, 894, 0.085, '#fff', '#fff', 0.1),
      fit(3, 200, 884, 600, 894, 0.085, '#fff', '#fff', 0.1),
    ],
  },
  'elementals-alchemy': {
    rgb: [64, 200, 90], kind: 'Element-merging game',
    screens: [
      fit(2, 267, 534, 489, 906, 0.09, '#f0a04a', '#e58f3c'),
      cover(1),
      fit(3, 250, 527, 488, 690, 0.09, '#f0a04a', '#e58f3c', 0.03),
    ],
  },
  'stack-em': {
    rgb: [96, 120, 255], kind: 'Tower-stacking game',
    screens: [crop(2, 139, 396, 731), crop(1, 135, 264, 731), crop(3, 139, 396, 731)],
  },
  'woof': {
    rgb: [20, 160, 240], kind: 'Dog community',
    screens: [fit(2, 191, 448, 600, 1118, 0.085), fit(1, 191, 448, 600, 1118, 0.085), fit(3, 191, 448, 600, 1118, 0.085)],
  },
  'north-pole': {
    rgb: [238, 78, 74], kind: 'Christmas gift planner',
    screens: [fit(2, 213, 409, 564, 1156, 0.085), fit(1, 213, 409, 564, 1156, 0.085, '#f4f4f4', '#fff'), fit(3, 213, 409, 564, 1156, 0.085)],
  },
  'jokes': {
    rgb: [255, 190, 24], kind: 'Jokes and riddles',
    screens: [fit(3, 219, 409, 566, 1156, 0.085), fit(2, 219, 409, 566, 1156, 0.085), fit(1, 219, 581, 566, 922, 0.085, '#f7c531')],
  },
  '52-card-workout': {
    rgb: [28, 150, 230], kind: 'Card-deck workouts', lines: ['52 Card', 'Workout'],
    screens: [fit(1, 213, 453, 581, 1125, 0.085), fit(2, 213, 453, 581, 1125, 0.085), fit(3, 213, 453, 581, 1125, 0.085)],
  },
  'i-dont-care': {
    rgb: [236, 64, 88], kind: 'Restaurant picker', lines: ['I Don’t', 'Care'],
    screens: [
      fit(3, 194, 697, 609, 1081, 0.085, '#fff', '#fff', 0.08),
      fit(2, 194, 697, 609, 1081, 0.085, '#fff', '#fff', 0.1),
      fit(1, 194, 697, 609, 1081, 0, '#e6433d', '#d33553'),
    ],
  },
};

/** Daily Llama's US App Store rating snapshot. Recheck both numbers before changing the date. */
export const dailyLlamaRating = { score: '4.7', count: '4,000+', store: 'US App Store', checked: 'October 2026' } as const;
