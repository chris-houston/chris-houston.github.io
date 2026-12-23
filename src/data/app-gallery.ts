/**
 * The second part of an app's page: its words, and beside them one or two pictures on a floor lit in its colour. A picture the
 * phones at the top do not show comes first (another screen, or a game's store poster, which has lettering of its own and
 * stands as it is). An app that has no more is shown by the two screens that stand half hidden and at an angle up there:
 * here they face the visitor and can be read.
 */
import { appPreviews, type AppPreview } from './app-previews';
import { appStage, screen, type StageScreen } from './app-stage';

export type AppGallery = { phones: readonly StageScreen[]; /** The screens are empty further down: the phones are larger, and only their upper part is out of the floor. */ sunk?: true } | { posters: readonly AppPreview[] };

const posters = (slug: string, ...numbers: number[]): AppGallery => ({ posters: numbers.map(number => appPreviews[slug][number - 1]) });

const more: Record<string, AppGallery> = {
  'daily-llama': { phones: [screen('daily-llama', 5, 'Weapon stats', 'dark'), screen('daily-llama', 4, 'Item details', 'dark')] },
  'grade-pal': { phones: [screen('grade-pal', 4, 'New course', 'dark', 'dark'), screen('grade-pal', 5, 'Add a grade', 'dark', 'dark')], sunk: true },
  '52-card-workout': { phones: [screen('52-card-workout', 1, 'Home', 'dark', 'dark'), screen('52-card-workout', 3, 'Workout history', 'dark', 'dark')], sunk: true },
  'idle-hobo': posters('idle-hobo', 3, 4),
  'idle-harvest': posters('idle-harvest', 3, 5),
  'elementals-alchemy': posters('elementals-alchemy', 3, 4),
};

export const galleryOf = (slug: string): AppGallery =>
  more[slug] ?? { phones: [appStage[slug].screens[0], appStage[slug].screens[2]].filter(side => side !== null) };
