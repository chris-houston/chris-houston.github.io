export type App = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  /** The store icon, square and to its edges, 448px (the same name without `-small` is 1024px). */
  icon: string;
  color: string;
  stores: { ios?: string; android?: string };
  privacy?: string;
  terms?: string;
};

export const apps: App[] = [
  {
    slug: 'daily-llama', name: 'Daily Llama',
    tagline: 'Everything you need for Fortnite',
    description: 'See today’s item shop, browse the cosmetic library and check player stats. There’s a map and a drop wheel for picking where to land.',
    icon: '/images/app-icons/daily-llama-small.webp', color: '#ccecf5',
    stores: { ios: 'https://apps.apple.com/us/app/daily-llama/id1445977851', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.dailyllama.android' },
    privacy: '/daily-llama-privacy-policy.html', terms: '/daily-llama-terms-of-service.html',
  },
  {
    slug: 'idle-hobo', name: 'Idle Hobo',
    tagline: 'From cardboard box to richest hobo',
    description: 'Earn cash from idle jobs, collect and upgrade gear and take on turn-based boss battles.',
    icon: '/images/app-icons/idle-hobo-small.webp', color: '#d9eaf5',
    stores: { ios: 'https://apps.apple.com/us/app/idle-hobo-street-legend/id6778127503', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idlehobo' },
    privacy: '/idle-hobo-privacy-policy.html', terms: '/idle-hobo-terms-of-service.html',
  },
  {
    slug: 'idle-harvest', name: 'Idle Harvest',
    tagline: 'From crops to farm empire',
    description: 'Start with a carrot patch and automate the harvest. Unlock producers and upgrades. The farm keeps earning while you’re away.',
    icon: '/images/app-icons/idle-harvest-small.webp', color: '#dfe8c9',
    stores: { ios: 'https://apps.apple.com/us/app/idle-harvest-farm-empire/id6760675821', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idleharvest' },
    privacy: '/idle-harvest-privacy-policy.html', terms: '/idle-harvest-terms-of-service.html',
  },
  {
    slug: 'woof', name: 'Woof',
    tagline: 'The social app for dog lovers',
    description: 'Browse posts by dog type and give awards to the ones you like.',
    icon: '/images/app-icons/woof-small.webp', color: '#f0dcc9',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.woof' },
    privacy: '/woof-privacy-policy.html', terms: '/woof-terms-of-service.html',
  },
  {
    slug: 'north-pole', name: 'North Pole',
    tagline: 'Christmas shopping, organized',
    description: 'Set a budget for each person, save ideas and links and note where each gift is hidden. A passcode keeps the list private.',
    icon: '/images/app-icons/north-pole-small.webp', color: '#dce7df',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.northpole' },
    privacy: '/north-pole-privacy-policy.html',
  },
  {
    slug: 'gel-glide', name: 'Gel Glide',
    tagline: 'A slide puzzle across 40 worlds',
    description: 'Your gel block keeps sliding until something stops it, so you have to plan the route. There are puzzle worlds to play through and a new puzzle every day. Try to finish in fewer moves.',
    icon: '/images/app-icons/gel-glide-small.webp', color: '#f5dfe5',
    stores: { ios: 'https://apps.apple.com/us/app/gel-glide/id6762057714', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.gelglide' },
    privacy: '/gel-glide-privacy-policy.html',
  },
  {
    slug: '52-card-workout', name: '52 Card Workout',
    tagline: 'Turn a deck of cards into a workout',
    description: 'Assign an exercise to each suit. Each card’s value sets your reps. You can add your own exercises, save workouts and look back through your history.',
    icon: '/images/app-icons/52-card-workout-small.webp', color: '#e0e6eb',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.cardworkout' },
    privacy: '/52-card-workout-privacy-policy.html',
  },
  {
    slug: 'unblock-me-colors', name: 'Unblock Me Colors',
    tagline: 'Thousands of sliding block puzzles',
    description: 'Move the other pieces out of the way to find your way out. The puzzles get tougher as you go.',
    icon: '/images/app-icons/unblock-me-colors-small.webp', color: '#f3e4be',
    stores: { ios: 'https://apps.apple.com/us/app/unblock-me-colors/id6762630544', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.unblockmecolors' },
    privacy: '/unblock-me-colors-privacy-policy.html', terms: '/unblock-me-colors-terms-of-service.html',
  },
  {
    slug: 'stack-em', name: 'Stack Em',
    tagline: 'Stack it high before it falls',
    description: 'Drag each block into position and let it drop. Aim for perfect placements and try to beat your high score.',
    icon: '/images/app-icons/stack-em-small.webp', color: '#e2e1f4',
    stores: { ios: 'https://apps.apple.com/us/app/stack-em-tower/id6761726968', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.stackem' },
    privacy: '/stack-em-privacy-policy.html',
  },
  {
    slug: 'elementals-alchemy', name: 'Elementals Alchemy',
    tagline: 'Discover over 100 elements',
    description: 'Start with the basic elements and combine them to find the rest, grouped by category.',
    icon: '/images/app-icons/elementals-alchemy-small.webp', color: '#e7dff1',
    stores: { ios: 'https://apps.apple.com/us/app/elementals-alchemy/id6478245563', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.elementalsalchemy.android' },
    privacy: '/elementals-alchemy-privacy-policy.html',
  },
  {
    slug: 'jokes', name: 'Jokes!',
    tagline: 'Dad jokes, knock knocks and more',
    description: 'Browse by category, save your favorites and share them. You can submit your own too.',
    icon: '/images/app-icons/jokes-small.webp', color: '#f4e7bc',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.jokes' },
    privacy: '/jokes-privacy-policy.html',
  },
  {
    slug: 'i-dont-care', name: 'I Don’t Care',
    tagline: 'Let the wheel decide where to eat',
    description: 'Search nearby restaurants for the food you’re craving and add them to the wheel.',
    icon: '/images/app-icons/i-dont-care-small.webp', color: '#f5dfce',
    stores: { ios: 'https://apps.apple.com/us/app/i-dont-care-restaurant-wheel/id1493874407' },
    privacy: '/i-dont-care-privacy-policy.html', terms: '/i-dont-care-terms-of-service.html',
  },
  {
    slug: 'grade-pal', name: 'Grade Pal',
    tagline: 'All your grades in one place',
    description: 'See how a future test or project would change your grade.',
    icon: '/images/app-icons/grade-pal-small.webp', color: '#f1e1de',
    stores: { ios: 'https://apps.apple.com/us/app/grade-pal-1-grade-tracker/id1442410668' },
  },
];

export const dailyLlama = apps[0];

/** The notice that goes wherever Daily Llama is presented: one wording, on the homepage and on its own page. */
export const DAILY_LLAMA_NOTICE = 'Daily Llama is an unofficial Fortnite companion app and is not affiliated with Epic Games.';
