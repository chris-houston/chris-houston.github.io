/**
 * The second row of pictures on an app's page: only what its phones at the top of the page do not already show, so an app
 * whose screens are all up there has no second row. An app's own screens are in drawn phones with a line under each;
 * a game's store posters are artwork with lettering of their own, and stand as they are.
 */
import { appPreviews, type AppPreview } from './app-previews';
import { screen, type StageScreen } from './app-stage';

export type AppGallery = { phones: readonly StageScreen[] } | { posters: readonly AppPreview[] };

const posters = (slug: string, ...numbers: number[]): AppGallery => ({ posters: numbers.map(number => appPreviews[slug][number - 1]) });

export const appGalleries: Record<string, AppGallery> = {
  'daily-llama': { phones: [
    screen('daily-llama', 4, 'Item details', 'dark'),
    screen('daily-llama', 5, 'Weapon stats', 'dark'),
    screen('daily-llama', 6, 'Battle pass', 'dark'),
    screen('daily-llama', 7, 'Challenges', 'dark'),
  ] },
  'grade-pal': { phones: [screen('grade-pal', 4, 'New course', 'dark', 'dark'), screen('grade-pal', 5, 'Add a grade', 'dark', 'dark')] },
  'idle-hobo': posters('idle-hobo', 3, 4),
  'idle-harvest': posters('idle-harvest', 3, 5),
  'elementals-alchemy': posters('elementals-alchemy', 3, 4),
};
