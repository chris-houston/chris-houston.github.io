/**
 * Per-app data for the stage: the light colour, optional line breaks for the big name, and what each of the phones
 * shows ([left, centre, right]).
 *
 * Every screen is its own image in public/images/app-stage/<slug>/, exactly the drawn screen's shape (600 x 1308). Every
 * pixel of app in it is the store original's: nothing is blurred, cloned or painted in. The store posters are all there
 * is, so a screen is taken from one wherever it can be done honestly: laid flat where the poster tilts the phone, ended
 * at a boundary of its own (between two cards or rows) above whatever the poster lays over it or where the poster cuts
 * it off, and continued below in the one flat colour of its own background. An app whose posters still do not give three
 * screens shows fewer phones: the centre and the right one. `null` is a phone the app does not have.
 * scripts/build-stage-screens.py makes the images from the full-size store originals (and rank.webp, the centre screen's
 * small copy); scripts/stage-screens.json holds the measured rectangle for each one.
 */
export type Rgb = readonly [number, number, number];
/** Ink that reads on the picture: `dark` on a light screen, `light` on a dark one. */
export type Ink = 'dark' | 'light';
/**
 * What the phone draws at the top of a screen.
 * `dark` / `light`: its own clock, signal and battery in that ink, either side of its island. The picture is the app
 *   under a blank status zone (an older iPhone's or an Android phone's screen).
 * `own`: nothing. The picture is the whole screen of a modern iPhone and brings its own status bar and island.
 * `none`: nothing either. The picture is full-bleed artwork with no status bar, and its lettering runs up under where
 *   an island would sit, so the glass is left clear.
 */
export type Status = Ink | 'own' | 'none';
/** Whether the phone draws its own status bar and island over a screen. */
export const drawsStatus = (status: Status): status is Ink => status === 'dark' || status === 'light';

export type StageScreen = {
  src: string;
  /** The same screen at 300 x 654, for a small phone; only the centre screen has one (the line-up on /apps/). */
  small?: string;
  /** What the screen shows, for the alt text. */
  label: string;
  status: Status;
  /** Ink of the home indicator; left out where the app's own content or tab bar reaches the bottom edge. */
  home?: Ink;
};

export type AppStage = {
  /** Stage light colour, sampled from the app's icon or artwork. */
  rgb: Rgb;
  /** Line breaks for the big name, when one word to a line reads badly or does not fit beside the phones. */
  lines?: readonly string[];
  /** The breaks where the name has a narrow column of its own (the hero narrower than 1100px), when they differ. */
  linesNarrow?: readonly string[];
  /** The breaks where the hero is one column (stacked), when they differ again: there a name has a block two lines tall to itself. */
  linesStacked?: readonly string[];
  /** [left, centre, right]. Every app has the centre screen; a side it has no honest screen for is `null`. */
  screens: readonly [StageScreen | null, StageScreen, StageScreen | null];
};

/** The slots an app fills, back to front as the phones are painted: left, right, then the centre one on top. */
export const stageSlots = (stage: AppStage): (0 | 1 | 2)[] => ([0, 2, 1] as const).filter(slot => stage.screens[slot] !== null);

/** Which side phones an app has, as the stage's `data-phones`: `both`, `right`, `left` or `none`. */
export const stageSides = (stage: AppStage): 'both' | 'right' | 'left' | 'none' =>
  stage.screens[0] ? (stage.screens[2] ? 'both' : 'left') : stage.screens[2] ? 'right' : 'none';

const screen = (slug: string, index: number, label: string, status: Status, home?: Ink): StageScreen =>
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
    rgb: [168, 85, 255], lines: ['Unblock', 'Me', 'Colors'], linesNarrow: ['Unblock Me', 'Colors'],
    screens: [
      screen('unblock-me-colors', 1, 'Level 1', 'own', 'light'),
      screen('unblock-me-colors', 2, 'Level 2993', 'own', 'light'),
      screen('unblock-me-colors', 3, 'Daily level', 'own', 'light'),
    ],
  },
  // the posters show the phone at an angle: two screens laid flat, each ended under its board, above the poster's props.
  // The third poster has a hand across the middle of the board, so there is no left phone.
  'gel-glide': {
    rgb: [255, 77, 148],
    screens: [null, screen('gel-glide', 2, 'Level 301', 'own', 'dark'), screen('gel-glide', 3, 'Daily level', 'own', 'dark')],
  },
  // the side posters are full-screen pictures of the game, each with the store's caption bubble and a mascot on it
  'idle-harvest': {
    rgb: [242, 164, 58],
    screens: [screen('idle-harvest', 1, 'Crops and their earnings', 'none'), screen('idle-harvest', 2, 'Title artwork', 'none'), screen('idle-harvest', 3, 'Daily spin', 'none')],
  },
  // both side screens end above the poster's mascots (after the second job, and above the daily quests)
  'idle-hobo': {
    rgb: [58, 124, 255],
    screens: [screen('idle-hobo', 1, 'Available jobs', 'own', 'light'), screen('idle-hobo', 2, 'Title artwork', 'none'), screen('idle-hobo', 3, 'Stats and gear', 'own', 'light')],
  },
  // the posters cut every screen off part-way down: each ends between two cards or rows, and the page continues blank
  'grade-pal': {
    rgb: [234, 72, 60],
    screens: [screen('grade-pal', 1, 'One course and its grades', 'dark', 'dark'), screen('grade-pal', 2, 'Courses', 'dark', 'dark'), screen('grade-pal', 3, 'Grade calculator', 'dark', 'dark')],
  },
  // one board, ended above the poster's trees (its two big bubbles at the sides are the poster's); the other two
  // pictured screens are behind a palm and behind rocks, so there is no left phone
  'elementals-alchemy': {
    rgb: [64, 200, 90],
    screens: [null, screen('elementals-alchemy', 2, 'Title artwork', 'none'), screen('elementals-alchemy', 3, 'Elements to combine', 'light', 'light')],
  },
  // one line: on two, "Em" stands alone with a hole beside it
  'stack-em': {
    rgb: [96, 120, 255], lines: ['Stack Em'], linesStacked: ['Stack', 'Em'],
    screens: [
      screen('stack-em', 1, 'A short tower', 'own'),
      screen('stack-em', 2, 'Start screen', 'own'),
      screen('stack-em', 3, 'A tall tower', 'own'),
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
  // the home screen's poster has two speech bubbles over it
  'jokes': {
    rgb: [255, 190, 24],
    screens: [null, screen('jokes', 2, 'Categories', 'dark', 'dark'), screen('jokes', 3, 'A joke', 'dark', 'dark')],
  },
  '52-card-workout': {
    rgb: [28, 150, 230], lines: ['52 Card', 'Workout'],
    screens: [
      screen('52-card-workout', 1, 'Home', 'dark', 'dark'),
      screen('52-card-workout', 2, 'A workout in progress', 'dark', 'dark'),
      screen('52-card-workout', 3, 'Workout history', 'dark', 'dark'),
    ],
  },
  // the posters cut every screen off a little above its bottom edge; the list ends after its fifth place
  'i-dont-care': {
    rgb: [236, 64, 88], lines: ['I Don’t', 'Care'],
    screens: [screen('i-dont-care', 1, 'Places near you', 'dark', 'dark'), screen('i-dont-care', 2, 'The wheel', 'dark', 'dark'), screen('i-dont-care', 3, 'The place it picked', 'light', 'light')],
  },
};

/** Daily Llama's US App Store rating snapshot. Recheck both numbers before changing the date. */
export const dailyLlamaRating = { score: '4.7', count: '4,000+', store: 'US App Store', checked: 'October 2026' } as const;
