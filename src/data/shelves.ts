import type { App } from './apps';

/** The three shelves every app sits on, in the order they are shown. */
export const shelves: { category: App['category']; line: string; more: string }[] = [
  { category: 'Games', line: 'Puzzles, idle games and a tower stacker.', more: 'More games' },
  { category: 'Everyday', line: 'For school, the gym, dinner and Christmas.', more: 'More everyday apps' },
  { category: 'Companions', line: 'For Fortnite players and dog owners.', more: 'More companion apps' },
];
