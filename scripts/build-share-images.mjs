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
  .site-header, .site-footer, .app-about, .reveals, .app-tagline, .app-get, .rating, .name-contact { display: none !important; }
  .is-page main { --g: 1px !important; --u: 1px !important; }
  .app-set { --floor: 540px !important; --shift: 0px !important; --lx: calc(100% - 290px) !important; }
  .app-set .wrap { width: 1080px; }
  .app-set .set-above { padding-top: 0 !important; }
  .app-set .set-below { min-height: 90px !important; }
  .app-set .set-above::before { background: radial-gradient(1100px 640px at 73% 88%, rgba(var(--rgb), .62), rgba(var(--rgb), .24) 55%, rgba(var(--rgb), .08)) !important; }
  .app-set .floor-title { font-size: calc(100px * var(--card-size, 1)) !important; }
  .app-copy { width: 480px !important; flex: none; }
  .app-phones { --ru: .92px !important; }
  .card-title { display: flex; flex-direction: column; font: 900 131px/.668 "Archivo"; font-stretch: 68%; text-transform: uppercase; color: #f8f6f2; }
  .card-title b { font-weight: inherit; display: block; margin-top: .1em; }
  .set-below .card-title { position: absolute; left: 0; bottom: 100%; transform: scaleY(-1); transform-origin: 50% 100%; opacity: .3; -webkit-mask-image: linear-gradient(0deg, #000, transparent 30%); }
`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
for (const slug of ['home', ...apps.map(app => app.slug)]) {
  await page.goto(`${site}/apps/${slug === 'home' ? 'idle-hobo' : slug}/`);
  await page.addStyleTag({ content: style });
  await page.evaluate(async home => {
    if (home) for (const [side, slug] of [['s0', 'idle-harvest'], ['s2', 'woof']]) {
      const other = new DOMParser().parseFromString(await (await fetch(`/apps/${slug}/`)).text(), 'text/html');
      for (const old of document.querySelectorAll(`.app-phones .${side}`)) {
        const phone = document.importNode(other.querySelector('.app-phones .s1'), true);
        phone.classList.replace('s1', side);
        old.replaceWith(phone);
      }
    }
    if (home) for (const title of document.querySelectorAll('.app-set .floor-title')) title.outerHTML = '<div class="card-title" style="margin-top:auto"><span>Houston</span><b>Apps</b></div>';
    // the name is as wide as the room beside the phones, and at most as large as on the page
    const lockup = document.querySelector('.app-copy .lockup'), left = Math.min(...Array.from(document.querySelectorAll('.app-phones .phone'), phone => phone.getBoundingClientRect().left));
    if (lockup) document.documentElement.style.setProperty('--card-size', String(Math.min(1.25, (left - 60 - 44) / lockup.getBoundingClientRect().width)));
    await Promise.all([document.fonts.ready, ...Array.from(document.querySelectorAll('.app-set img'), image => image.decode().catch(() => {}))]);
  }, slug === 'home');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${slug}.jpg`, type: 'jpeg', quality: 88 });
}
await browser.close();
console.log(`${apps.length + 1} pictures in ${out}`);
