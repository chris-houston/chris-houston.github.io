/**
 * Store screenshots for every app, resized from the App Store and Google Play originals (see
 * docs/app-preview-sources.json). Most are store posters: a picture of a phone on a coloured
 * background, often with a caption. `label` and `alt` describe what is visible.
 */
export type AppPreview = {
  src: string; label: string; alt: string; width: number; height: number;
  /** A screen taken out of a poster and straightened, for the drawn phones only. Not listed with the posters. */
  screen?: true;
};

export const appPreviews: Record<string, AppPreview[]> = {
  "daily-llama": [
    { src: "/images/app-previews/daily-llama/preview-1.webp", label: "Item shop", alt: "The item shop screen on a white phone: featured bundles with their prices.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-2.webp", label: "Item details", alt: "An item pack’s detail screen on a white phone, with the pack’s artwork, the items in it and its release date.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-3.webp", label: "Weapon stats", alt: "Two phones showing a weapon’s picture and its list of stats.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-4.webp", label: "Battle pass", alt: "The battle pass screen on a white phone: season dates and the rewards on each page.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-5.webp", label: "Challenges", alt: "A challenge bundle’s screen on a white phone, listing each stage and its reward.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-6.webp", label: "Player stats", alt: "A player’s lifetime stats on a white phone, in solo, duo and squad tables.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-7.webp", label: "Map", alt: "The island map on a white phone with a “Pick drop location” button.", width: 1000, height: 1778 },
    { src: "/images/app-previews/daily-llama/preview-8.webp", label: "Cosmetics", alt: "Four tilted phones showing grids of outfits from the cosmetic library.", width: 1000, height: 1778 },
  ],
  "unblock-me-colors": [
    { src: "/images/app-previews/unblock-me-colors/preview-1.webp", label: "Title artwork", alt: "The Unblock Me Colors logo above a board of coloured blocks, with a hand sliding the red one.", width: 1000, height: 2164 },
    { src: "/images/app-previews/unblock-me-colors/preview-2.webp", label: "Level 1", alt: "Level 1 on a phone: a six-by-six board with a red block and five others, in front of a meadow.", width: 1000, height: 2164 },
    { src: "/images/app-previews/unblock-me-colors/preview-3.webp", label: "Level 2993", alt: "Level 2993 on a phone: a board packed with blocks.", width: 1000, height: 2164 },
    { src: "/images/app-previews/unblock-me-colors/preview-4.webp", label: "Daily level", alt: "A daily level on a phone, with hint and undo buttons above the board.", width: 1000, height: 2164 },
  ],
  "gel-glide": [
    { src: "/images/app-previews/gel-glide/preview-1.webp", label: "Level 2", alt: "Level 2 on a tilted phone, with a finger swiping a purple block toward a star.", width: 1000, height: 2164 },
    { src: "/images/app-previews/gel-glide/preview-2.webp", label: "Level 301", alt: "Level 301 on a phone: a blue block among red ones on a checked board.", width: 1000, height: 2164 },
    { src: "/images/app-previews/gel-glide/preview-3.webp", label: "Daily puzzle", alt: "A daily puzzle on a phone: orange blocks, one green block and a blue star.", width: 1000, height: 2164 },
    { src: "/images/app-previews/gel-glide/screen-1.webp", label: "Level 2", alt: "The top of level 2: a star and three pink blocks on a checked board.", width: 660, height: 554, screen: true },
    { src: "/images/app-previews/gel-glide/screen-2.webp", label: "Level 301", alt: "Level 301: a blue block among red ones on a checked board.", width: 660, height: 1224, screen: true },
    { src: "/images/app-previews/gel-glide/screen-3.webp", label: "Daily puzzle", alt: "A daily puzzle: orange blocks, one green block and a blue star.", width: 660, height: 1123, screen: true },
  ],
  "idle-harvest": [
    { src: "/images/app-previews/idle-harvest/preview-1.webp", label: "Title artwork", alt: "The Idle Harvest logo over a cartoon farm with a barn, a tractor, a farmer, a cow and a chicken.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-harvest/preview-2.webp", label: "Producers", alt: "The main screen: cash and level at the top, and a list of crops with buy buttons.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-harvest/preview-3.webp", label: "Upgrades", alt: "The upgrades screen, with a production speed upgrade on a wooden board.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-harvest/preview-4.webp", label: "Daily spin", alt: "A prize wheel with cash, gems and time boosts.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-harvest/preview-5.webp", label: "Achievements", alt: "The achievements screen, with rewards to claim.", width: 1000, height: 2164 },
  ],
  "idle-hobo": [
    { src: "/images/app-previews/idle-hobo/preview-1.webp", label: "Title artwork", alt: "The Idle Hobo logo above a cartoon man holding a money bag, with a dog and a cat, in front of a city.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-hobo/preview-2.webp", label: "Home", alt: "The home screen on a phone: the character’s stats, gear slots and daily quests.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-hobo/preview-3.webp", label: "Battle matchup", alt: "A battle matchup on a phone, comparing your stats and gear with an opponent’s.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-hobo/preview-4.webp", label: "Inventory", alt: "The inventory on a phone, with gear cards for a balloon hat, a helmet, a chainsaw, a baseball bat and a plunger.", width: 1000, height: 2164 },
    { src: "/images/app-previews/idle-hobo/preview-5.webp", label: "Jobs", alt: "The list of available jobs on a phone: day labor, car washing, dumpster dive and window washing.", width: 1000, height: 2164 },
  ],
  "grade-pal": [
    { src: "/images/app-previews/grade-pal/preview-1.webp", label: "Courses", alt: "The course list on a white phone: Biology 102, English 101 and Math 157 as coloured cards with a grade on each.", width: 1000, height: 1778 },
    { src: "/images/app-previews/grade-pal/preview-2.webp", label: "Grade calculator", alt: "The grade calculator on a white phone, showing a current grade of 89.75%.", width: 1000, height: 1778 },
    { src: "/images/app-previews/grade-pal/preview-3.webp", label: "New course", alt: "The new course form on a white phone, with a row of colours to pick from.", width: 1000, height: 1778 },
    { src: "/images/app-previews/grade-pal/preview-4.webp", label: "One course", alt: "A course screen on a white phone: Math 157, the current grade beside the goal, and the homework grades.", width: 1000, height: 1778 },
    { src: "/images/app-previews/grade-pal/preview-5.webp", label: "Add a grade", alt: "The form for adding a homework grade on a white phone.", width: 1000, height: 1778 },
  ],
  "elementals-alchemy": [
    { src: "/images/app-previews/elementals-alchemy/preview-1.webp", label: "Title artwork", alt: "The Elementals Alchemy logo above a small green planet with trees, among clouds.", width: 1000, height: 1778 },
    { src: "/images/app-previews/elementals-alchemy/preview-2.webp", label: "Merging", alt: "The merge screen on a white phone: two columns of elements with a plus sign between them.", width: 1000, height: 1778 },
    { src: "/images/app-previews/elementals-alchemy/preview-3.webp", label: "A new element", alt: "A phone showing a new element, a palm tree, made from a tree and sand.", width: 1000, height: 1778 },
    { src: "/images/app-previews/elementals-alchemy/preview-4.webp", label: "Categories", alt: "A row of category bubbles above a phone showing the merge screen.", width: 1000, height: 1778 },
  ],
  "stack-em": [
    { src: "/images/app-previews/stack-em/preview-1.webp", label: "Start screen", alt: "The start screen on a phone: the Stack Em logo, a play button and a pile of fallen blocks.", width: 1000, height: 2164 },
    { src: "/images/app-previews/stack-em/preview-2.webp", label: "A short tower", alt: "A game on a phone with a score of 17: a short tower on grass and a green block about to drop.", width: 1000, height: 2164 },
    { src: "/images/app-previews/stack-em/preview-3.webp", label: "A tall tower", alt: "A game on a phone with a score of 44: a tall, uneven tower.", width: 1000, height: 2164 },
  ],
  "woof": [
    { src: "/images/app-previews/woof/preview-1.webp", label: "Home feed", alt: "The home feed on a white phone: a post with a photo of two golden retrievers in a river.", width: 1000, height: 1778 },
    { src: "/images/app-previews/woof/preview-2.webp", label: "Explore", alt: "The explore screen on a white phone, filtered to Siberian huskies, with a photo of a husky.", width: 1000, height: 1778 },
    { src: "/images/app-previews/woof/preview-3.webp", label: "Dog categories", alt: "The filter screen on a white phone: two favourite breeds, then an alphabetical list of breeds.", width: 1000, height: 1778 },
  ],
  "north-pole": [
    { src: "/images/app-previews/north-pole/preview-1.webp", label: "Welcome screen", alt: "The welcome screen on a white phone: a cartoon Santa waving above a “Get started” button.", width: 1000, height: 1778 },
    { src: "/images/app-previews/north-pole/preview-2.webp", label: "Everyone on the list", alt: "A list of seven people on a white phone, each with a status and a count of gifts bought.", width: 1000, height: 1778 },
    { src: "/images/app-previews/north-pole/preview-3.webp", label: "One person", alt: "One person’s page on a white phone: a budget bar and two gift ideas.", width: 1000, height: 1778 },
  ],
  "jokes": [
    { src: "/images/app-previews/jokes/preview-1.webp", label: "Home", alt: "The home screen on a phone: today’s jokes, favourites and categories.", width: 1000, height: 1778 },
    { src: "/images/app-previews/jokes/preview-2.webp", label: "Categories", alt: "A grid of joke categories on a phone, among them dad, knock knock, riddle and one liner.", width: 1000, height: 1778 },
    { src: "/images/app-previews/jokes/preview-3.webp", label: "A joke", alt: "A dad joke on a card on a phone, with buttons to share it and to vote.", width: 1000, height: 1778 },
  ],
  "52-card-workout": [
    { src: "/images/app-previews/52-card-workout/preview-1.webp", label: "Home", alt: "The home screen on a white phone: two saved workouts and the workout history.", width: 1000, height: 1778 },
    { src: "/images/app-previews/52-card-workout/preview-2.webp", label: "A workout in progress", alt: "A workout on a white phone: the eight of hearts, “8 Burpees” and a timer.", width: 1000, height: 1778 },
    { src: "/images/app-previews/52-card-workout/preview-3.webp", label: "Workout history", alt: "One past workout on a white phone, with the total reps for each suit.", width: 1000, height: 1778 },
  ],
  "i-dont-care": [
    { src: "/images/app-previews/i-dont-care/preview-1.webp", label: "Launch screen", alt: "Two speech bubbles, “Where do you want to eat?” and “I don’t care”, above a white phone showing the app’s logo.", width: 1000, height: 1778 },
    { src: "/images/app-previews/i-dont-care/preview-2.webp", label: "Places near you", alt: "Search results for “Burger” on a white phone: nearby restaurants with ratings and distances.", width: 1000, height: 1778 },
    { src: "/images/app-previews/i-dont-care/preview-3.webp", label: "The wheel", alt: "A wheel of restaurant names on a white phone, with a spin button in the middle.", width: 1000, height: 1778 },
    { src: "/images/app-previews/i-dont-care/preview-4.webp", label: "The pick", alt: "The chosen restaurant on a white phone, with its photo, rating and address.", width: 1000, height: 1778 },
    { src: "/images/app-previews/i-dont-care/preview-5.webp", label: "Dark mode", alt: "The wheel and the list of places in dark mode, on two phones.", width: 1000, height: 1778 },
  ],
};

/** The store posters for an app, as published (without the straightened screens). */
export const appPosters = (slug: string): AppPreview[] => (appPreviews[slug] ?? []).filter(preview => !preview.screen);
