export type App = {
  slug: string;
  name: string;
  category: 'Games' | 'Everyday' | 'Companions';
  tagline: string;
  description: string;
  icon: string;
  color: string;
  stores: { ios?: string; android?: string };
  features: string[];
  privacy?: string;
  terms?: string;
};

export const apps: App[] = [
  {
    slug: 'daily-llama', name: 'Daily Llama', category: 'Companions',
    tagline: 'Today’s Fortnite item shop, on your phone',
    description: 'Browse the cosmetic library, check player stats and follow the news. There’s a map and a drop wheel for picking where to land.',
    icon: '/images/daily-llama-icon.png', color: '#ccecf5',
    stores: { ios: 'https://apps.apple.com/us/app/daily-llama/id1445977851', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.dailyllama.android' },
    features: ['See today’s item shop', 'Browse the cosmetic library', 'Check player stats', 'Follow news and videos', 'Find your next drop with the map and drop wheel'],
    privacy: '/daily-llama-privacy-policy.html', terms: '/daily-llama-terms-of-service.html',
  },
  {
    slug: 'unblock-me-colors', name: 'Unblock Me Colors', category: 'Games',
    tagline: 'Slide the blocks, clear a path',
    description: 'A colorful sliding-block puzzle. Move the pieces, clear a path, and find your way out.',
    icon: '/images/unblockmecolors.png', color: '#f3e4be',
    stores: { ios: 'https://apps.apple.com/us/app/unblock-me-colors/id6762630544', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.unblockmecolors' },
    features: ['Slide blocks to clear a path', 'Work through hand-curated puzzles', 'Build up to tougher challenges'],
    privacy: '/unblock-me-colors-privacy-policy.html', terms: '/unblock-me-colors-terms-of-service.html',
  },
  {
    slug: 'gel-glide', name: 'Gel Glide', category: 'Games',
    tagline: 'Your block slides until something stops it',
    description: 'Swipe your gel block toward the star. It keeps sliding until something stops it, so you have to plan the route.',
    icon: '/images/gel_glide.png', color: '#f5dfe5',
    stores: { ios: 'https://apps.apple.com/us/app/gel-glide/id6762057714', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.gelglide' },
    features: ['Play through colorful puzzle worlds', 'Try a new daily puzzle', 'Find a route with fewer moves'], privacy: '/gel-glide-privacy-policy.html',
  },
  {
    slug: 'idle-harvest', name: 'Idle Harvest', category: 'Games',
    tagline: 'Start with a carrot patch',
    description: 'Automate your harvests and unlock upgrades to grow it into a farm. The farm keeps earning while you’re away.',
    icon: '/images/idle-harvest.png', color: '#dfe8c9',
    stores: { ios: 'https://apps.apple.com/us/app/idle-harvest-farm-empire/id6760675821', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idleharvest' },
    features: ['Build and automate your farm', 'Unlock producers and upgrades', 'Keep growing with offline earnings'], privacy: '/idle-harvest-privacy-policy.html', terms: '/idle-harvest-terms-of-service.html',
  },
  {
    slug: 'idle-hobo', name: 'Idle Hobo', category: 'Games',
    tagline: 'Build your own street legend',
    description: 'Start with a cardboard box and work your way up. Take on jobs, collect and upgrade gear, and fight tougher bosses.',
    icon: '/images/idle-hobo.png', color: '#d9eaf5',
    stores: { ios: 'https://apps.apple.com/us/app/idle-hobo-street-legend/id6778127503', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.idlehobo' },
    features: ['Earn cash from idle jobs', 'Collect and upgrade your gear', 'Take on turn-based boss battles'],
    privacy: '/idle-hobo-privacy-policy.html', terms: '/idle-hobo-terms-of-service.html',
  },
  {
    slug: 'grade-pal', name: 'Grade Pal', category: 'Everyday',
    tagline: 'Know where you stand',
    description: 'Keep track of your courses and grades, and see how a future test or project would change your grade.',
    icon: '/images/grade-pal-icon-v2.png', color: '#f1e1de',
    stores: { ios: 'https://apps.apple.com/us/app/grade-pal-1-grade-tracker/id1442410668' },
    features: ['Track grades by course', 'Calculate possible future grades', 'Keep a clear course overview'],
  },
  {
    slug: 'elementals-alchemy', name: 'Elementals Alchemy', category: 'Games',
    tagline: 'Combine elements to make new ones',
    description: 'Start with the basic elements. There are more than 100 to find, grouped by category.',
    icon: '/images/Elementals.png', color: '#e7dff1',
    stores: { ios: 'https://apps.apple.com/us/app/elementals-alchemy/id6478245563', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.elementalsalchemy.android' },
    features: ['Combine elements to make new ones', 'Find more than 100 elements', 'Build a collection across categories'], privacy: '/elementals-alchemy-privacy-policy.html',
  },
  {
    slug: 'stack-em', name: 'Stack Em', category: 'Games',
    tagline: 'Just one more block',
    description: 'Drag to position each block, let it drop, and build the tallest tower you can.',
    icon: '/images/stack-em.png', color: '#e2e1f4',
    stores: { ios: 'https://apps.apple.com/us/app/stack-em-tower/id6761726968', android: 'https://play.google.com/store/apps/details?id=com.chrishouston.stackem' },
    features: ['Drag to position each block', 'Aim for perfect placements', 'Beat your own high score'], privacy: '/stack-em-privacy-policy.html',
  },
  {
    slug: 'woof', name: 'Woof', category: 'Companions',
    tagline: 'Share your dog and follow other owners',
    description: 'Browse posts by dog type and give awards to the ones you like.',
    icon: '/images/woof-icon.png', color: '#f0dcc9',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.woof' },
    features: ['Follow friends and their dogs', 'Browse by dog type', 'Give awards to favorite posts'], privacy: '/woof-privacy-policy.html', terms: '/woof-terms-of-service.html',
  },
  {
    slug: 'north-pole', name: 'North Pole', category: 'Everyday',
    tagline: 'Gift ideas, budgets and hiding spots',
    description: 'Set a budget for each person, save ideas and links, and note where each gift is hidden. A passcode keeps the list private.',
    icon: '/images/north-pole-icon.png', color: '#dce7df',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.northpole' },
    features: ['Set a gift budget for each person', 'Save gift ideas, links, and hiding spots', 'Protect your plans with a passcode'], privacy: '/north-pole-privacy-policy.html',
  },
  {
    slug: 'jokes', name: 'Jokes!', category: 'Everyday',
    tagline: 'Dad jokes and riddles',
    description: 'Browse by category, save your favorites and share them. You can submit your own jokes too.',
    icon: '/images/jokes.png', color: '#f4e7bc',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.jokes' },
    features: ['Browse joke categories', 'Save favorites and share them', 'Submit your own jokes'], privacy: '/jokes-privacy-policy.html',
  },
  {
    slug: '52-card-workout', name: '52 Card Workout', category: 'Everyday',
    tagline: 'Shuffle up your routine',
    description: 'Assign an exercise to each suit. Each card’s value sets your reps.',
    icon: '/images/52cardworkout.png', color: '#e0e6eb',
    stores: { android: 'https://play.google.com/store/apps/details?id=com.chrishouston.cardworkout' },
    features: ['Create and save your workouts', 'Add custom exercises', 'Look back through your workout history'], privacy: '/52-card-workout-privacy-policy.html',
  },
  {
    slug: 'i-dont-care', name: 'I Don’t Care', category: 'Everyday',
    tagline: 'Dinner decisions, sorted',
    description: 'Search for the food you’re craving, build a wheel of restaurants, and spin it to pick where to eat.',
    icon: '/images/idc.png', color: '#f5dfce',
    stores: { ios: 'https://apps.apple.com/us/app/i-dont-care-restaurant-wheel/id1493874407' },
    features: ['Search nearby restaurants', 'Fine-tune your list', 'Spin the wheel to pick a place'], privacy: '/i-dont-care-privacy-policy.html', terms: '/i-dont-care-terms-of-service.html',
  },
];

export const dailyLlama = apps[0];
