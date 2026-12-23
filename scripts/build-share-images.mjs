// Draws the pictures a link to the site is shown with (public/images/share/<page>.jpg, 1200 x 630): each app's own stage
// with its name and its phones, and for every other page the site's name beside the phones of three apps.
// Run it after an app's name, icon, colour or screens change. It photographs the built site, so first:
//   npm run build && npm run preview
// then, with Playwright installed anywhere Node can find it (it is not one of the site's own dependencies):
//   node scripts/build-share-images.mjs [http://127.0.0.1:4321]
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { apps } from '../src/data/apps.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.argv[2] ?? 'http://127.0.0.1:4321';
const out = 'public/images/share';
await mkdir(out, { recursive: true });

// the app's page with everything put away but the name, the phones, the floor and the light, set for a 1200 x 630 board
const style = `
  .site-header, .site-footer, .app-about, .reveals, .stage-copy, .stage-name-contact { display: none !important; }
  .stage.app-set { --u: 1px !important; --nu: 1px !important; --cx: 60px !important; --ru: .86px !important; --fy: 540px !important; --ny: 540px !important; --fx: 855px !important; --under: 90px !important; }
  .light-wash { background: radial-gradient(1100px 640px at var(--lfx) 88%, rgba(var(--rgb), .62), rgba(var(--rgb), .24) 55%, rgba(var(--rgb), .08)) !important; }
  .app-set .stage-title .lockup { font-size: calc(100px * var(--card-size, 1)) !important; }
  .card-title { display: flex; flex-direction: column; font: 900 116px/.668 "Archivo"; font-stretch: 68%; text-transform: uppercase; color: #f8f6f2; }
  .card-title b { font-weight: inherit; display: block; margin-top: .1em; }
  .stage-title .card-title { position: absolute; left: 60px; bottom: 0; }
`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
for (const slug of ['home', ...apps.map(app => app.slug)]) {
  await page.goto(`${site}/apps/${slug === 'home' ? 'idle-hobo' : slug}/`);
  await page.addStyleTag({ content: style });
  await page.evaluate(async home => {
    if (home) for (const [side, slug] of [['p0', 'idle-harvest'], ['p2', 'woof']]) {
      const other = new DOMParser().parseFromString(await (await fetch(`/apps/${slug}/`)).text(), 'text/html');
      for (const old of document.querySelectorAll(`.rig .${side}`)) {
        const phone = document.importNode(other.querySelector('.rig:not(.is-mirror) .p1'), true);
        phone.classList.replace('p1', side);
        old.replaceWith(phone);
      }
    }
    if (home) for (const title of document.querySelectorAll('.app-set .stage-title')) title.innerHTML = '<div class="card-title"><span>Houston</span><b>Apps</b></div>';
    // the name is as wide as the room beside the phones, and at most as large as on the page
    const lockup = document.querySelector('.stage-title .lockup'), left = Math.min(...Array.from(document.querySelectorAll('.rig:not(.is-mirror) .phone'), phone => phone.getBoundingClientRect().left));
    if (lockup) document.documentElement.style.setProperty('--card-size', String(Math.min(1.25, (left - 60 - 44) / lockup.getBoundingClientRect().width)));
    await Promise.all([document.fonts.ready, ...Array.from(document.querySelectorAll('.app-set img'), image => image.decode().catch(() => {}))]);
  }, slug === 'home');
  await page.evaluate(() => { for (const image of document.images) { image.decoding = 'sync'; image.loading = 'eager'; } });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${slug}.jpg`, type: 'jpeg', quality: 88 });
}
await browser.close();
console.log(`${apps.length + 1} pictures in ${out}`);
