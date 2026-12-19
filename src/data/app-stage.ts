/**
 * Per-app data for the homepage stage: the light colour, a plain descriptor, three short
 * feature labels, optional line breaks for the big name, and what each of the three phones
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
  /** Three short feature labels. */
  short: readonly [string, string, string];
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
    short: ['Item shop', 'Cosmetics', 'Player stats'],
    screens: [crop(3, 150, 230, 456), crop(1, 150, 226, 456), crop(4, 150, 227, 456)],
  },
  'unblock-me-colors': {
    rgb: [168, 85, 255], kind: 'Sliding-block puzzle', lines: ['Unblock Me', 'Colors'],
    short: ['Slide to solve', 'Hand-made puzzles', 'Rising difficulty'],
    screens: [crop(2, 112, 332, 368), crop(3, 100, 328, 368), cover(1)],
  },
  'gel-glide': {
    rgb: [255, 77, 148], kind: 'Swipe puzzle game',
    short: ['Puzzle worlds', 'Daily puzzle', 'Fewest moves'],
    screens: [crop(3, 150, 420, 350, -7), crop(2, 118, 398, 380, -2), crop(1, 226, 440, 300, -4)],
  },
  'idle-harvest': {
    rgb: [242, 164, 58], kind: 'Idle farming game',
    short: ['Automated farms', 'Upgrades', 'Offline earnings'],
    screens: [cover(2), cover(1, 0.06, '#3f97ea'), cover(3)],
  },
  'idle-hobo': {
    rgb: [58, 124, 255], kind: 'Idle RPG',
    short: ['Idle jobs', 'Gear upgrades', 'Boss battles'],
    screens: [crop(2, 84, 350, 424), cover(1, 0.05, '#1d6fd0'), crop(3, 82, 300, 428)],
  },
  'grade-pal': {
    rgb: [234, 72, 60], kind: 'Grade tracker',
    short: ['Grades by course', 'What-if calculator', 'Course overview'],
    screens: [
      fit(2, 128, 566, 384, 572, 0.085, '#fff', '#fff', 0.1),
      fit(1, 128, 566, 384, 572, 0.085, '#fff', '#fff', 0.1),
      fit(3, 128, 566, 384, 572, 0.085, '#fff', '#fff', 0.1),
    ],
  },
  'elementals-alchemy': {
    rgb: [64, 200, 90], kind: 'Element-merging game',
    short: ['Combine elements', '100+ elements', 'Collections'],
    screens: [
      fit(2, 171, 342, 313, 580, 0.09, '#f0a04a', '#e58f3c'),
      cover(1),
      fit(3, 171, 342, 313, 438, 0.09, '#f0a04a', '#e58f3c', 0.05),
    ],
  },
  'stack-em': {
    rgb: [96, 120, 255], kind: 'Tower-stacking game',
    short: ['Drag and drop', 'Perfect placements', 'High scores'],
    screens: [crop(2, 82, 234, 432), crop(1, 80, 156, 432), crop(3, 82, 234, 432)],
  },
  'woof': {
    rgb: [20, 160, 240], kind: 'Dog community',
    short: ['Follow friends', 'Browse by dog type', 'Post awards'],
    screens: [fit(2, 122, 279, 384, 723, 0.085), fit(1, 122, 279, 384, 723, 0.085), fit(3, 122, 279, 384, 723, 0.085)],
  },
  'north-pole': {
    rgb: [238, 78, 74], kind: 'Christmas gift planner',
    short: ['Gift budgets', 'Ideas and hiding spots', 'Passcode lock'],
    screens: [fit(2, 136, 262, 361, 740, 0.085), fit(1, 136, 262, 361, 740, 0.085, '#f4f4f4', '#fff'), fit(3, 136, 262, 361, 740, 0.085)],
  },
  'jokes': {
    rgb: [255, 190, 24], kind: 'Jokes and riddles',
    short: ['Joke categories', 'Favorites', 'Submit your own'],
    screens: [fit(3, 140, 262, 362, 740, 0.085), fit(2, 140, 262, 362, 740, 0.085), fit(1, 140, 372, 362, 590, 0.085, '#f7c531')],
  },
  '52-card-workout': {
    rgb: [28, 150, 230], kind: 'Card-deck workouts', lines: ['52 Card', 'Workout'],
    short: ['Custom workouts', 'Your own exercises', 'Workout history'],
    screens: [fit(1, 136, 290, 372, 720, 0.085), fit(2, 136, 290, 372, 720, 0.085), fit(3, 136, 290, 372, 720, 0.085)],
  },
  'i-dont-care': {
    rgb: [236, 64, 88], kind: 'Restaurant picker', lines: ['I Don’t', 'Care'],
    short: ['Nearby search', 'Custom list', 'Spin the wheel'],
    screens: [
      fit(3, 124, 446, 390, 692, 0.085, '#fff', '#fff', 0.08),
      fit(2, 124, 446, 390, 692, 0.085, '#fff', '#fff', 0.1),
      fit(1, 124, 446, 390, 692, 0, '#e8473f', '#d8365f'),
    ],
  },
};

/** Daily Llama's US App Store rating snapshot. Recheck both numbers before changing the date. */
export const dailyLlamaRating = { score: '4.7', count: '4,000+', store: 'US App Store', checked: 'October 2026' } as const;
