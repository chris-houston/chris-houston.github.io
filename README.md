# Chris Houston Apps

A public app showcase, built with Astro and published to GitHub Pages. Daily Llama leads the collection; the site contains no résumé, employment history, or download-count claims.

## Local development

Use Node 24 LTS (minimum supported version: 22.23.4).

```sh
npm ci
npm run dev
```

Open the local URL printed by Astro. Before publishing:

```sh
npm run build
npm run check
npm run verify
npm run preview
```

## Content and design

The site is dark, sans-serif only, and shares one header, footer, palette and pair of typefaces across every page.

### Shared foundation

- `src/styles/tokens.css` is the single source of design tokens: colours, type, spacing, radii and motion. `src/styles/base.css` holds the `@font-face` rules and reset.
- `src/layouts/SiteLayout.astro` wraps every page with `SiteHeader.astro` and `SiteFooter.astro`. `variant="stage"` is the homepage; the default `variant="page"` adds `src/styles/pages.css` spacing for the inner pages.
- `src/components/SiteHeader.astro`, `Wordmark.astro` and `src/scripts/header.ts` are the page header: the H mark drawn from 13 points, the wordmark, section links and the “All 13 apps” control. It is generic and identical on every page; it never reflects which app is selected on the homepage.
- Fonts are self-hosted in `public/fonts/` with their OFL licence texts: Archivo (condensed black, display) and Instrument Sans (variable 400 to 700, text). Both use `font-display: swap`; the layout preloads them.

### Homepage

- `src/pages/index.astro` composes the homepage from `src/components/home/`: `StageHero.astro` (the stage), `AllApps.astro` (all 13 apps in three shelves), `LeadApp.astro` (Daily Llama feature) and `AboutContact.astro`. Styles are `src/styles/stage.css` and `src/styles/home.css`.
- The hero is server-rendered complete for Daily Llama, with a real `<h1>`, and works without JavaScript: the shelf icons and app lists are links to the app pages.
- `src/scripts/stage/` switches apps in place (shelf icons, previous/next buttons, arrow keys, and the lists below the hero) with a small spring engine. `src/lib/stage-markup.ts` builds the hero markup for both the server render and the script, so the two cannot drift.
- Motion on the stage, all of it driven by the same spring engine and interruptible at any moment:
  - Load: an inline script in `StageHero.astro` holds the stage dark before first paint (with a timer as a fallback), so the finished hero never flashes ahead of the show. The beam strikes, the phones rise out of the floor as one slab with their reflection, fan open and wake as splashes (dark glass and the app's icon), the shelf drops in as a wave, and each icon launches into its screen once its picture has decoded. A slow picture holds the splash; no screen is ever empty. Copy and name are readable inside two seconds; any input skips it.
  - Switch: the chosen shelf icon lifts off (leaving a ghost in its slot), arcs to the centre phone with a trail of sparks and launches into its screen while the side phones follow; the beam swings off and on like a moving head and a ring of light crosses the floor. Stepping quickly (clicks or a held arrow key) drops the flight and only retargets the turn.
  - Idle and pointer: left alone, the fan deals each of the three screens to the front once and then rests; a glint crosses the glass of the phone that arrives. The beam leans after the pointer and the highlights on the glass lean with it; shelf icons hop as the pointer reaches them.
- `src/scripts/sparks.ts` (a small 2D canvas for trails and bursts), `src/scripts/frame-loop.ts` (one shared animation loop for the small effects, stopped when idle) and `src/scripts/tactile.ts` (buttons that lean toward the pointer, take a sheen and give when pressed) are shared by the stage, the sections and the header. Easings and durations come from `tokens.css`.
- `src/scripts/home-sections.ts` drives the sections below the stage from the scroll position, so everything runs backward as readily as forward and the wheel is never taken over: the name's points let go and pour down the page as the hero leaves, headings are crossed by a light, each shelf lights one app at a time, the Daily Llama phones open out of a stack and wake, the rating counts up, the about icons fall into line. Element positions are measured once, so scrolling reads no layout. All waiting states sit under `.is-live`, which only the script sets: without scripts, and with reduced motion, the sections are simply complete.
- `src/scripts/light/` draws the app name as points of light with WebGL. It is loaded after first paint, waits for the display font before sampling the letters, and cross-fades over the text title. All per-point motion runs in the vertex shader; buffers are uploaded only when the name changes. It stops drawing when the name is at rest, off screen, or the tab is hidden, and falls back to the text title if the WebGL context is lost.

### Data

- `src/data/apps.ts` holds the app names, descriptions, categories, icon paths, store URLs, and policy links.
- `src/data/app-previews.ts` holds 40 official previews across all 13 apps; `docs/app-preview-sources.json` records their store sources.
- `src/data/app-stage.ts` holds what the homepage stage adds per app: light colour, three short feature labels, how the name breaks into lines, and which three previews go in the phones and how each is cropped. It also holds Daily Llama’s US App Store rating snapshot, used by the homepage and `src/components/AppRating.astro`. Recheck the rating and count before updating the copy and verification date.
- `src/data/app-themes.ts` holds the muted per-app colours used on the collection and app pages.

### Performance tiers

The name made of light picks a quality tier and adjusts it while running (`src/scripts/light/tiers.ts`, `governor.ts`):

| Tier | Points | Pixel ratio cap | Bloom | Reflection | Dust |
| --- | --- | --- | --- | --- | --- |
| `ultra` | 14,000 | 2 | yes | yes | full |
| `high` | 10,000 | 2 | yes | yes | full |
| `medium` | 6,500 | 1.5 | no | yes | half |
| `low` | 3,600 | 1.5 | no | no | none |
| `static` | none: the text title, no WebGL | | | | |

- The starting tier comes from capability hints only (reduced-motion preference, WebGL support, Save-Data, device memory, CPU cores, viewport pixels, coarse pointer and small viewport). No browser or device names are read. Reduced motion and missing WebGL always give `static`.
- While the name animates, a governor watches frame times. A 90th-percentile frame over 22 ms for one second steps down a tier and that tier is not tried again; four smooth seconds allow one step up. If even `low` runs under 20 frames per second, it switches to `static`. The result is remembered for the browser session.
- The rest of the motion follows the same tier (`data-fx` on the stage: 2 for `ultra`/`high`, 1 for `medium`, 0 for `low`/`static`). Level 0 keeps the essentials (the load sequence, the launch zoom, the icon's flight, scroll states) and drops sparks, the floor ripple, the leaning glass highlights and the pouring name; level 1 runs them lighter. Small screens and coarse pointers skip the flight. Reduced motion skips all of it: settled states and plain cross-fades.
- Add `?perf` to the homepage URL for an overlay showing tier, point count, frame rate and pixel ratio. Add `?tier=ultra|high|medium|low|static` to force a tier, which also switches the governor off.

### Other pages

- `src/pages/apps/` contains the collection and generated app pages. The collection uses `CollectionCard.astro` and `collection.css` for an artwork-led storefront, with a larger Daily Llama feature, Idle Hobo near the top, category counts, platform filters, and shareable filter URLs. Every app appears once; without JavaScript, the full collection and all app links remain available.
- `src/components/ScreenshotGallery.astro` renders every app’s full preview set in a static grid on its detail page. All images are visible without tabs, clicking, or JavaScript; images retain their original proportions. `app-detail.css` styles the app header, download panel, features, and support links.
- `src/components/StoreLinks.astro` uses the existing App Store badge and a complete Google Play download badge, with their original artwork and proportions.
- `src/pages/support.astro` provides app-specific email links and a policy directory. It does not submit forms or collect information on the site.
- `public/` contains static files. Everything in this directory is publicly served.
- `docs/asset-sources.json` records the official screenshot sources and copy verification notes.

Screenshots are official App Store and Google Play promotional previews, optimized to WebP. Artwork uses the original app icons and store previews, with the complete screenshots shown on every detail page. It does not simulate app functionality or live item-shop data.

## GitHub Pages launch

This is the root website repository, `chris-houston/chris-houston.github.io`, not the separate `apps` repository. The public URL remains `https://chris-houston.github.io/`.

The site now requires a build. At launch, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow in `.github/workflows/deploy.yml` builds and verifies pull requests; pushes to `master` also deploy the verified `dist/` artifact. Branch names in that workflow intentionally match this repository’s existing `master` branch.

The approved redesign is published from `master`. Keep the previous commit available for rollback; restoring the old buildless site also requires restoring its prior Pages publishing source. The older `chris-houston/apps` project must have Pages disabled because its `/apps/` mount otherwise overrides this site’s collection and detail pages. Its legal and advertising URLs are preserved here before retiring that duplicate deployment. The separate `chris-houston/daily-llama` project remains published to preserve its original landing page. Its missing `/daily-llama/privacy-policy.html` file was restored there using the identical policy also kept in this repository.

## Compatibility

All 26 existing root policy, credits, and advertising URLs are retained in `public/`. Their content is unchanged except that Gel Glide and Stack Em no longer reference nonexistent terms documents, following the owner’s confirmation that separate terms are optional. Their privacy and data-handling statements remain unchanged. A further 20 URLs from the older `chris-houston/apps` project are preserved under `public/apps/`, along with the two images used by those legal pages. These were copied unchanged from its `main` snapshot `fba858b` during launch, so installed apps can continue using their `/apps/` policy addresses. The collection at `/apps/` and the app detail pages are generated by Astro; no old homepage is copied over them. Homework Pal is retired from the app listings, support picker, and sharing artwork; its existing privacy-policy URL remains available for installed copies. The old `/resume/` route is deliberately removed and returns the site’s 404 page after deployment. The résumé is not included in the static output or linked from the site. A deployed 404 does not immediately remove historical search-engine entries or copies in Git history.

Terms links appear only for apps with existing terms documents. All listed apps have a privacy-policy link except legacy Grade Pal, whose policy link is intentionally omitted at the owner’s request; the app remains listed and supported. Apps without legal documents are omitted from the policy directory. The verifier rejects every missing local link; there are no exceptions for broken legal links.

## Checks

After each deployment, `npm run verify:live` checks all app pages and fetches all 46 legacy URLs from the public server, comparing their content byte-for-byte with the current policy files. It retries during CDN propagation and fails the deployment check if another Pages project overrides a route. The same command can be run locally when auditing production.

The static verifier requires a privacy policy for each listed app except the approved Grade Pal exception, and requires every declared legal URL to be included in the protected live checks. It also checks preserved URLs and exact policy content, retirement of the résumé, local page and asset links, metadata, image alternatives, social artwork, sitemap, and font files. Browser checks additionally cover all 13 app selections, the matching screenshot galleries, image enlargement and dismissal, category deep links, the full app-page screenshot grids, combined category/platform filters, app-specific support links, mobile layouts, and keyboard navigation. Reduced-motion rules are also checked in source; browser emulation was unavailable.
