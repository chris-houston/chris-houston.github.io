export type App = {
  slug: string;
  name: string;
  category: 'Games' | 'Apps';
  tagline: string;
  description: string;
  icon: string;
  color: string;
  stores: { ios?: string; android?: string };
  privacy?: string;
  terms?: string;
};

export const apps: App[] = [
  {
    slug: 'daily-llama', name: 'Daily Llama', category: 'Apps',
    tagline: 'Everything you need for Fortnite',
    description: 'Browse the cosmetic library, check player stats and follow news and videos. There’s a map and a drop wheel for picking where to land.',
    icon: '/images/daily-llama-icon.png', color: '#ccecf5',
    stores: { ios: 'https://apps.apple.com/us/app/daily-llama/id1445977851', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.dailyllama.android' },
    privacy: '/daily-llama-privacy-policy.html', terms: '/daily-llama-terms-of-service.html',
  },
  {
    slug: 'idle-hobo', name: 'Idle Hobo', category: 'Games',
    tagline: 'From cardboard box to richest hobo',
    description: 'Earn cash from idle jobs, collect and upgrade gear and take on turn-based boss battles. The bosses get tougher.',
    icon: '/images/idle-hobo.png', color: '#d9eaf5',
    stores: { ios: 'https://apps.apple.com/us/app/idle-hobo-street-legend/id6778127503', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idlehobo' },
    privacy: '/idle-hobo-privacy-policy.html', terms: '/idle-hobo-terms-of-service.html',
  },
  {
    slug: 'idle-harvest', name: 'Idle Harvest', category: 'Games',
    tagline: 'From crops to farm empire',
    description: 'Start with a carrot patch and automate the harvest. Unlock producers and upgrades. The farm keeps earning while you’re away.',
    icon: '/images/idle-harvest.png', color: '#dfe8c9',
    stores: { ios: 'https://apps.apple.com/us/app/idle-harvest-farm-empire/id6760675821', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idleharvest' },
    privacy: '/idle-harvest-privacy-policy.html', terms: '/idle-harvest-terms-of-service.html',
  },
  {
    slug: 'woof', name: 'Woof', category: 'Apps',
    tagline: 'The social app for dog lovers',
    description: 'Browse posts by dog type and give awards to the ones you like.',
    icon: '/images/woof-icon.png', color: '#f0dcc9',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.woof' },
    privacy: '/woof-privacy-policy.html', terms: '/woof-terms-of-service.html',
  },
  {
    slug: 'north-pole', name: 'North Pole', category: 'Apps',
    tagline: 'Christmas shopping, organized',
    description: 'Set a budget for each person, save ideas and links and note where each gift is hidden. A passcode keeps the list private.',
    icon: '/images/north-pole-icon.png', color: '#dce7df',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.northpole' },
    privacy: '/north-pole-privacy-policy.html',
  },
  {
    slug: 'gel-glide', name: 'Gel Glide', category: 'Games',
    tagline: 'A slide puzzle across 40 worlds',
    description: 'Your gel block keeps sliding until something stops it, so you have to plan the route. There are puzzle worlds to play through and a new puzzle every day. Try to finish in fewer moves.',
    icon: '/images/gel_glide.png', color: '#f5dfe5',
    stores: { ios: 'https://apps.apple.com/us/app/gel-glide/id6762057714', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.gelglide' },
    privacy: '/gel-glide-privacy-policy.html',
  },
  {
    slug: '52-card-workout', name: '52 Card Workout', category: 'Apps',
    tagline: 'Turn a deck of cards into a workout',
    description: 'Assign an exercise to each suit. Each card’s value sets your reps. You can add your own exercises, save workouts and look back through your history.',
    icon: '/images/52cardworkout.png', color: '#e0e6eb',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.cardworkout' },
    privacy: '/52-card-workout-privacy-policy.html',
  },
  {
    slug: 'unblock-me-colors', name: 'Unblock Me Colors', category: 'Games',
    tagline: 'Thousands of sliding block puzzles',
    description: 'Move the other pieces out of the way to find your way out. The puzzles get tougher as you go.',
    icon: '/images/unblockmecolors.png', color: '#f3e4be',
    stores: { ios: 'https://apps.apple.com/us/app/unblock-me-colors/id6762630544', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.unblockmecolors' },
    privacy: '/unblock-me-colors-privacy-policy.html', terms: '/unblock-me-colors-terms-of-service.html',
  },
  {
    slug: 'stack-em', name: 'Stack Em', category: 'Games',
    tagline: 'Stack it high before it falls',
    description: 'Drag each block into position and let it drop. Aim for perfect placements and try to beat your high score.',
    icon: '/images/stack-em.png', color: '#e2e1f4',
    stores: { ios: 'https://apps.apple.com/us/app/stack-em-tower/id6761726968', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.stackem' },
    privacy: '/stack-em-privacy-policy.html',
  },
  {
    slug: 'elementals-alchemy', name: 'Elementals Alchemy', category: 'Games',
    tagline: 'Discover over 100 elements',
    description: 'Start with the basic elements. There are more than 100 to find, grouped by category.',
    icon: '/images/Elementals.png', color: '#e7dff1',
    stores: { ios: 'https://apps.apple.com/us/app/elementals-alchemy/id6478245563', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.elementalsalchemy.android' },
    privacy: '/elementals-alchemy-privacy-policy.html',
  },
  {
    slug: 'jokes', name: 'Jokes!', category: 'Apps',
    tagline: 'Dad jokes, knock knocks and more',
    description: 'Browse by category, save your favorites and share them. You can submit your own too.',
    icon: '/images/jokes.png', color: '#f4e7bc',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.jokes' },
    privacy: '/jokes-privacy-policy.html',
  },
  {
    slug: 'i-dont-care', name: 'I Don’t Care', category: 'Apps',
    tagline: 'Let the wheel decide where to eat',
    description: 'Search nearby restaurants for the food you’re craving and add them to the wheel.',
    icon: '/images/idc.png', color: '#f5dfce',
    stores: { ios: 'https://apps.apple.com/us/app/i-dont-care-restaurant-wheel/id1493874407' },
    privacy: '/i-dont-care-privacy-policy.html', terms: '/i-dont-care-terms-of-service.html',
  },
  {
    slug: 'grade-pal', name: 'Grade Pal', category: 'Apps',
    tagline: 'All your grades in one place',
    description: 'See how a future test or project would change your grade.',
    icon: '/images/grade-pal-icon-v2.png', color: '#f1e1de',
    stores: { ios: 'https://apps.apple.com/us/app/grade-pal-1-grade-tracker/id1442410668' },
  },
];

for (const app of apps) app.icon = `/images/app-icons/${app.slug}-small.webp`;

export const dailyLlama = apps[0];

/** The notice that goes wherever Daily Llama is presented: one wording, on the homepage and on its own page. */
export const DAILY_LLAMA_NOTICE = 'Daily Llama is an unofficial Fortnite companion app and is not affiliated with Epic Games.';
