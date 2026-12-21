/**
 * Per-app data for the stage: the light colour, optional line breaks for the big name, and what each of the three phones
 * shows ([left, centre, right]).
 *
 * Every screen is its own image in public/images/app-stage/<slug>/, exactly the drawn screen's shape (600 x 1308). It holds
 * only the app's screen, cut out of a store poster's pictured phone: no bezel, no status bar, no notch, island or camera hole.
 * The page draws the clock, signal, battery and island itself (see shotHtml), so every app sits on the same device.
 * scripts/build-stage-screens.py makes the images from the full-size store originals (and rank.webp, the centre screen's
 * small copy); scripts/stage-screens.json holds the
 * measured rectangle for each one.
 */
export type Rgb = readonly [number, number, number];
/** Ink that reads on the picture: `dark` on a light screen, `light` on a dark one. */
export type Ink = 'dark' | 'light';

export type StageScreen = {
  src: string;
  /** The same screen at 300 x 654, for a small phone; only the centre screen has one (the line-up on /apps/). */
  small?: string;
  /** What the screen shows, for the alt text. */
  label: string;
  /** Ink of the drawn status bar, chosen against the top edge of the screen. */
  status: Ink;
  /** Ink of the home indicator; left out where the app's own tab bar reaches the bottom edge. */
  home?: Ink;
};

export type AppStage = {
  /** Stage light colour, sampled from the app's icon or artwork. */
  rgb: Rgb;
  /** Line breaks for the big name, when the default split reads badly. */
  lines?: readonly string[];
  screens: readonly [StageScreen, StageScreen, StageScreen];
};

const screen = (slug: string, index: number, label: string, status: Ink, home?: Ink): StageScreen =>
  ({ src: `/images/app-stage/${slug}/screen-${index}.webp`, small: index === 2 ? `/images/app-stage/${slug}/rank.webp` : undefined, label, status, home });

export const appStage: Record<string, AppStage> = {
  'daily-llama': {
    rgb: [26, 169, 238],
    screens: [
      screen('daily-llama', 1, 'Player stats', 'dark'),
      screen('daily-llama', 2, 'Item shop', 'dark'),
      screen('daily-llama', 3, 'Map', 'dark'),
    ],
  },
  'unblock-me-colors': {
    rgb: [168, 85, 255], lines: ['Unblock Me', 'Colors'],
    screens: [
      screen('unblock-me-colors', 1, 'Level 1', 'light', 'light'),
      screen('unblock-me-colors', 2, 'Level 2993', 'light', 'light'),
      screen('unblock-me-colors', 3, 'Daily level', 'light', 'light'),
    ],
  },
  'gel-glide': {
    rgb: [255, 77, 148],
    screens: [
      screen('gel-glide', 1, 'Level 2', 'dark', 'dark'),
      screen('gel-glide', 2, 'Level 301', 'dark', 'dark'),
      screen('gel-glide', 3, 'Daily puzzle', 'dark', 'dark'),
    ],
  },
  'idle-harvest': {
    rgb: [242, 164, 58],
    screens: [
      screen('idle-harvest', 1, 'Achievements', 'dark'),
      screen('idle-harvest', 2, 'Upgrades', 'dark'),
      screen('idle-harvest', 3, 'Daily spin', 'light'),
    ],
  },
  'idle-hobo': {
    rgb: [58, 124, 255],
    screens: [
      screen('idle-hobo', 1, 'Battle matchup', 'light', 'light'),
      screen('idle-hobo', 2, 'Home', 'light'),
      screen('idle-hobo', 3, 'Jobs', 'light'),
    ],
  },
  'grade-pal': {
    rgb: [234, 72, 60],
    screens: [
      screen('grade-pal', 1, 'Grade calculator', 'dark', 'dark'),
      screen('grade-pal', 2, 'Courses', 'dark', 'dark'),
      screen('grade-pal', 3, 'One course', 'dark', 'dark'),
    ],
  },
  'elementals-alchemy': {
    rgb: [64, 200, 90],
    screens: [
      screen('elementals-alchemy', 1, 'A new element', 'light', 'light'),
      screen('elementals-alchemy', 2, 'Merging', 'light', 'light'),
      screen('elementals-alchemy', 3, 'More elements', 'light', 'light'),
    ],
  },
  'stack-em': {
    rgb: [96, 120, 255],
    screens: [
      screen('stack-em', 1, 'A short tower', 'dark', 'dark'),
      screen('stack-em', 2, 'Start screen', 'dark', 'dark'),
      screen('stack-em', 3, 'A tall tower', 'dark', 'dark'),
    ],
  },
  'woof': {
    rgb: [20, 160, 240],
    screens: [
      screen('woof', 1, 'Explore', 'dark', 'dark'),
      screen('woof', 2, 'Home feed', 'dark', 'dark'),
      screen('woof', 3, 'Dog categories', 'dark', 'dark'),
    ],
  },
  'north-pole': {
    rgb: [238, 78, 74],
    screens: [
      screen('north-pole', 1, 'Everyone on the list', 'dark'),
      screen('north-pole', 2, 'Welcome screen', 'dark'),
      screen('north-pole', 3, 'One person', 'dark'),
    ],
  },
  'jokes': {
    rgb: [255, 190, 24],
    screens: [
      screen('jokes', 1, 'A joke', 'dark', 'dark'),
      screen('jokes', 2, 'Categories', 'dark', 'dark'),
      screen('jokes', 3, 'Home', 'dark', 'dark'),
    ],
  },
  '52-card-workout': {
    rgb: [28, 150, 230], lines: ['52 Card', 'Workout'],
    screens: [
      screen('52-card-workout', 1, 'Home', 'dark', 'dark'),
      screen('52-card-workout', 2, 'A workout in progress', 'dark', 'dark'),
      screen('52-card-workout', 3, 'Workout history', 'dark', 'dark'),
    ],
  },
  'i-dont-care': {
    rgb: [236, 64, 88], lines: ['I Don’t', 'Care'],
    screens: [
      screen('i-dont-care', 1, 'The wheel', 'dark'),
      screen('i-dont-care', 2, 'The pick', 'light', 'light'),
      screen('i-dont-care', 3, 'Places near you', 'dark', 'dark'),
    ],
  },
};

/** Daily Llama's US App Store rating snapshot. Recheck both numbers before changing the date. */
export const dailyLlamaRating = { score: '4.7', count: '4,000+', store: 'US App Store', checked: 'October 2026' } as const;
