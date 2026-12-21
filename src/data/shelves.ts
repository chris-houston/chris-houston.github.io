import type { App } from './apps';

/**
 * The two shelves every app sits on, in the order they are shown. `title` is the shelf's name where
 * the page is already called Apps (the homepage section and /apps/); `more` is its name under an app's page.
 */
export const shelves: { category: App['category']; title: string; more: string }[] = [
  { category: 'Games', title: 'Games', more: 'More games' },
  { category: 'Apps', title: 'Everything else', more: 'More apps' },
];
