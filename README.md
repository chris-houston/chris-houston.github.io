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

- `src/styles/tokens.css` is the single source of design tokens: colours, type, spacing, radii and motion. `src/styles/base.css` holds the `@font-face` rules, the reset and the one focus ring used everywhere (2px of ink, keyboard focus only).
- `src/layouts/SiteLayout.astro` wraps every page with `SiteHeader.astro` and `SiteFooter.astro`. `variant="stage"` is the homepage; the default `variant="page"` is every inner page, styled by `src/styles/pages.css`.
- `src/components/SiteHeader.astro`, `Standing.astro` and `src/scripts/header.ts` are the page header. There is no logo: the header is a floor hairline across the page, and the text wordmark HOUSTON APPS rises through it once on load and stands on it with its reflection (`Standing.astro` and `src/styles/standing.css`: a word, and a flipped, fading copy under the line that is hidden from assistive tech). The two links (Apps, Support) are at the right: smaller, clear of the line, their caps level with the top of the wordmark's. The line lights up under the current page (a 2px ink bar lying on the hairline) and more faintly under the pointer or keyboard focus. The load animation is CSS only, moves nothing with reduced motion, and on the homepage waits for the stage's opening. The script only turns the line into a shorter solid band once the page has scrolled; without scripts the header scrolls away with the page. It is generic and identical on every page; it never reflects which app is selected on the homepage. The wordmark's reflection is short and faint (about 45% of the letters' height). The footer is static, with the same wordmark standing on its own line without a reflection.
- Fonts are self-hosted in `public/fonts/` with their OFL licence texts: Archivo (condensed black, display) and Instrument Sans (variable 400 to 700, text). Both use `font-display: swap`; the layout preloads them.

### Homepage

- `src/pages/index.astro` composes the homepage from `src/components/home/`: `StageHero.astro` (the stage) and `AllApps.astro` (every app on two shelves, each one a `src/components/Shelf.astro`). Styles are `src/styles/stage.css`, `src/styles/home.css` and `src/styles/shelves.css`.
- The hero is server-rendered complete for Daily Llama, with a real `<h1>`, and works without JavaScript: the shelf icons and app lists are links to the app pages.
- `src/scripts/stage/` switches apps in place (shelf icons, previous/next buttons and arrow keys) with a small spring engine. `src/lib/stage-markup.ts` builds the hero markup for both the server render and the script, so the two cannot drift. The copy block is the tagline, the store badges and a ghost button, "View app", to the app's own page; the three phones are one link to the same page (`.rig-link`, lying over them), and a click on the dock icon of the app already on stage follows its link. Daily Llama's copy block also carries its rating and its notice (`DAILY_LLAMA_NOTICE` in `src/data/apps.ts`, the same sentence its page uses). The shelves below the hero link straight to the app pages.
- Motion on the stage is kept to a few moments, all driven by the same spring engine and interruptible at any time. Once the page has loaded it is still until something is touched.
  - Load: an inline script in `StageHero.astro` holds the stage dark before first paint (with a timer as a fallback), so the finished hero never flashes ahead of the show. The beam strikes, the phones rise out of the floor as one slab with their reflection, fan open and wake as splashes (dark glass and the app's icon), the shelf drops in as a wave, and each icon launches into its screen once its picture has decoded. A slow picture holds the splash; no screen is ever empty. Copy and name are readable inside two seconds; any input skips it.
  - Switch: the chosen shelf icon lifts off (leaving a ghost in its slot), arcs to the centre phone and launches into its screen while the side phones follow; the beam swings to the new colour, and the name's light goes off and comes on again as the new name (see below). Stepping quickly (clicks or a held arrow key) drops the flight and only retargets the turn.
  - Pointer: the beam leans after the pointer, a side phone lights when hovered, and the shelf magnifies under the pointer, with a tooltip naming the icon under it (never the app already on stage).
- Controls change border or background on hover and give slightly when pressed; nothing leans toward the pointer or takes a sheen. Easings and durations come from `tokens.css`; only the phones and the shelf use springs.
- `src/scripts/home-sections.ts` reveals each heading, line and shelf below the stage once, as it first comes into view, and never hides it again. All waiting states sit under `.is-live`, which only the script sets: without scripts, and with reduced motion, the sections are simply complete.
- `src/scripts/light/` draws the app name as points of light with WebGL. It is loaded after first paint, waits for the display font before sampling the letters, and cross-fades over the text title. The points never travel: on load the light comes on across the name from left to right, each point striking a little hot and cooling to its colour; on a switch the old name goes dark under a passing edge and the new one comes on behind it, in about two thirds of a second. The name takes no notice of the pointer. All of this runs in the vertex shader from one uniform (`reveal.ts`); buffers are uploaded only when the name changes. It stops drawing when the name is at rest, off screen, or the tab is hidden, and falls back to the text title if the WebGL context is lost.

### Data

- `src/data/apps.ts` holds the app names, taglines, descriptions, categories (Games or Apps), icon paths, store URLs and policy links. A card and the homepage hero show the tagline; the app's page shows the description too.
- `src/data/app-previews.ts` holds the store screenshots for every app: 54 posters at 1000px wide in `public/images/app-previews/<slug>/`, each with alt text that describes what is visible and a short label used in the drawn phones' alt text. Most are store posters (a picture of a phone on a coloured background, often with a caption), not raw screen captures. `docs/app-preview-sources.json` records every source URL and how each file was made.
- `src/data/app-stage.ts` holds what the stage adds per app: light colour, how the name breaks into lines, and the three screens in the phones. Each screen is its own 600 x 1308 picture in `public/images/app-stage/<slug>/`: only the app's screen, cut out of a store poster's pictured phone, with no bezel, status bar or camera cut-out of its own. The drawn phone adds one status bar, island and home indicator to all of them (`shotHtml` in `src/lib/stage-markup.ts`), in light or dark ink per screen. `scripts/build-stage-screens.py` makes the pictures from the full-size store originals (not in the repository) using the measured rectangles in `scripts/stage-screens.json`. The homepage and the top of each app page use the same three screens. It also holds Daily Llama’s US App Store rating snapshot. Recheck the rating and count before updating the copy and verification date.
- `src/data/shelves.ts` names the two shelves: Games and Apps. Where the page is already called Apps (the homepage section and `/apps/`) the second is headed "Everything else"; under an app's page they are "More games" and "More apps".

### Performance tiers

The name made of light picks a quality tier and adjusts it while running (`src/scripts/light/tiers.ts`, `governor.ts`):

| Tier | Points | Pixel ratio cap | Bloom | Reflection |
| --- | --- | --- | --- | --- |
| `ultra` | 14,000 | 2 | yes | yes |
| `high` | 10,000 | 2 | yes | yes |
| `medium` | 6,500 | 1.5 | no | yes |
| `low` | 3,600 | 1.5 | no | no |
| `static` | none: the text title, no WebGL | | | |

- The starting tier comes from capability hints only (reduced-motion preference, WebGL support, Save-Data, device memory, CPU cores, viewport pixels, coarse pointer and small viewport). No browser or device names are read. Reduced motion and missing WebGL always give `static`.
- While the name animates, a governor watches frame times. A 90th-percentile frame over 22 ms for one second steps down a tier and that tier is not tried again; four smooth seconds allow one step up. If even `low` runs under 20 frames per second, it switches to `static`. The result is remembered for the browser session.
- The pointer-following motion on the stage follows the same tier (`data-fx` on the stage: 1 for `ultra`/`high`/`medium`, 0 for `low`/`static`). Level 0 keeps everything essential (the load sequence, the launch zoom, the icon's flight) but the beam follows the pointer only slightly, and the highlights on the glass stay put. Small screens and coarse pointers skip the flight. Reduced motion skips all of it: settled states and plain cross-fades.
- Add `?perf` to the homepage URL for an overlay showing tier, point count, frame rate and pixel ratio. Add `?tier=ultra|high|medium|low|static` to force a tier, which also switches the governor off.

### Inner pages

Every inner page is the homepage's stage again: a floor line, things that stand on it and reflect below it, and plain text set beneath it. Nothing sits in a card. Light comes only from an app's own colour (`app-stage.ts`); pages without an app are lit by the warm white of the type alone. `src/styles/pages.css` holds all of it: the set (light, floor, reflections) and each page's own rules. Page titles share one size and one floor position; an app's name is the only larger type. Space comes in two sizes (`--space-section`, `--space-inner`). Links come in three styles, defined in `base.css`: a solid button (`.btn`), a ghost button (`.btn.is-ghost`) and a link in text (`.text-link`). Reflections belong to the hero phones, the page titles, the header wordmark and, short, the shelf icons. Text is ink or one grey (`--c-ink-grey`); display type is the condensed face.

- `src/components/FloorTitle.astro` sets display type standing on the floor, and again flipped beneath it as its reflection. It is plain text; the name made of light stays unique to the homepage.
- `src/components/Shelf.astro` and `src/styles/shelves.css` are the shelf: a heading above a grid of cards (icon on a line with a short reflection, name, tagline; the platforms are in each link's accessible name and in `data-platforms`, not shown). It is one component and one layout on the homepage, on `/apps/` and under each app: seven columns on a desktop, fewer on a tablet, two on a phone.
- `src/pages/apps/index.astro` is the two shelves under the title. All / iPhone / Android is a segmented control of three toggle buttons that filters in place and keeps the address shareable (`/apps/?platform=iphone` or `android`; `ios` is still accepted). Without JavaScript the control is not shown and every app is listed.
- `src/pages/apps/[slug].astro` is one app under its own light: its name and three drawn phones (`home/Phone.astro`, the homepage's phone) on the floor, with tagline and the stage's store badges. Under the floor, with no headings: the description at lead size with one row of plain links under it ("Get help", and the policies that exist); every store poster in one row (up to five fill the column, never taller than 70% of the window; more scroll sideways, with two arrow buttons above the row's right end and a fade on the side with more to show); and a shelf of other apps. Daily Llama alone shows its rating and, under the links, the Epic Games notice.
- `src/pages/support.astro` is one form whose first question is the app. The title stands alone on its floor line; under it a narrow left column carries one sentence and the email address, and the form is at the right. The form's first field, “Which app is it about?” (optional), is a row of every app's icon set in the same raised surface as the other fields: one row on a wide screen, two rows (seven and six) on a phone. Each icon is a toggle button named after its app (`aria-pressed`; the row is one stop in the tab order, the arrow keys, Home and End move along it, Space or Enter chooses). Nothing is chosen at the start and choosing the same app again lets it go. The chosen icon wears a 2px ink ring and the others dim; keyboard focus is the usual ring drawn round the whole button. One line, at the right of the field's label (under the row on a phone), is empty until it shows the name of the app under the pointer or the keyboard, or the chosen app's name with its privacy policy and its terms; a hidden status line announces the choice. Under that are the message, then email and phone or tablet on one row (stacked on narrower screens). `src/scripts/support.ts` does the choosing and keeps it in the address (`/support/?app=slug`, which is also how an app’s page links here; `/support/` and `?app=general` are no choice). Without JavaScript, or with no form endpoint set, the same page is a plain list of every app with its email link (subject “<App> support”) and policies, and it does not submit forms or collect information.
- The contact form on the support page is switched on by one constant, `SUPPORT_FORM_ENDPOINT` in `src/data/site.ts`. It is the web app address of the Google Apps Script relay in [`relay/apps-script`](relay/apps-script/README.md), which checks each message and forwards it to a private Discord channel through a webhook. The relay's address is public by design (the visitor's browser posts to it), so it is safe to commit; the Discord webhook URL is a secret that lives only in the script's properties and must never be committed here. `relay/` is not part of the Astro build and nothing in it is published. While the constant is the empty string no form markup is built and the page is the plain list described above. With an endpoint the form is always there: the app, message (a character count appears past 3,500 of 4,000), email and device (optional), posted as JSON text (`app`, `appName`, `subject`, `email`, `message`, `device`, `name`, `page`, `botcheck`) with the subject “<App> support” (`name` is always empty: the form no longer asks for one, and the relay still expects the key), or with `app` `general` and the subject “Houston Apps support” when no app is chosen. The body is sent as `text/plain` so the browser makes no preflight request, which Apps Script cannot answer. The relay always answers HTTP 200 with `{ ok: true }` or `{ ok: false, error }`; anything else counts as not sent. The address stays beside the form as a plain link. The form is shown only once its script is running, so without JavaScript the page is still the plain list with email links. A sent message is confirmed in place of the form and the sentence beside it (“Sent”, the address the reply will go to, and a ghost button to send another), with the heading focused and brought into view clear of the header. A failed send keeps everything typed and says so above the button in one sentence whose last words, “email it to me”, are an email link with the message already in it (no connection and too many messages each have their own sentence); nothing typed is stored in the browser. Spam protection is a honeypot field and the relay's shared limit of 30 messages per 10 minutes: no captcha and no third-party script.
- `src/pages/404.astro` is a page title, one line and a button back to the apps.
- Motion: on load the light comes up and the phones rise out of the floor once (CSS only). Nothing replays on scroll; with reduced motion nothing moves; every page is complete without JavaScript.
- `public/` contains static files. Everything in this directory is publicly served. The favicon (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) is a plain condensed heavy H, drawn as a path so it needs no font; the `.ico` and `.png` are rendered from the `.svg`.
- `docs/asset-sources.json` records Daily Llama's store figures, icon sources and copy verification notes; `docs/app-preview-sources.json` records the screenshot sources.

Screenshots are the official App Store and Google Play screenshots, resized to WebP. Artwork uses the original app icons and store screenshots; every app page shows the posters whole, and the drawn phones show the app screen from inside a poster. It does not simulate app functionality or live item-shop data.

## GitHub Pages launch

This is the root website repository, `chris-houston/chris-houston.github.io`, not the separate `apps` repository. The public URL remains `https://chris-houston.github.io/`.

The site now requires a build. At launch, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow in `.github/workflows/deploy.yml` builds and verifies pull requests; pushes to `master` also deploy the verified `dist/` artifact. Branch names in that workflow intentionally match this repository’s existing `master` branch.

The approved redesign is published from `master`. Keep the previous commit available for rollback; restoring the old buildless site also requires restoring its prior Pages publishing source. The older `chris-houston/apps` project must have Pages disabled because its `/apps/` mount otherwise overrides this site’s collection and detail pages. Its legal and advertising URLs are preserved here before retiring that duplicate deployment. The separate `chris-houston/daily-llama` project remains published to preserve its original landing page. Its missing `/daily-llama/privacy-policy.html` file was restored there using the identical policy also kept in this repository.

## Compatibility

All 26 existing root policy, credits, and advertising URLs are retained in `public/`. Their content is unchanged except that Gel Glide and Stack Em no longer reference nonexistent terms documents, following the owner’s confirmation that separate terms are optional. Their privacy and data-handling statements remain unchanged. A further 20 URLs from the older `chris-houston/apps` project are preserved under `public/apps/`, along with the two images used by those legal pages. These were copied unchanged from its `main` snapshot `fba858b` during launch, so installed apps can continue using their `/apps/` policy addresses. The collection at `/apps/` and the app detail pages are generated by Astro; no old homepage is copied over them. Homework Pal is retired from the app listings and sharing artwork; its existing privacy-policy URL remains available for installed copies. The old `/resume/` route is deliberately removed and returns the site’s 404 page after deployment. The résumé is not included in the static output or linked from the site. A deployed 404 does not immediately remove historical search-engine entries or copies in Git history.

Terms links appear only for apps with existing terms documents. All listed apps have a privacy-policy link except legacy Grade Pal, whose policy link is intentionally omitted at the owner’s request; the app remains listed and supported. Apps without legal documents are omitted from the policy directory. The verifier rejects every missing local link; there are no exceptions for broken legal links.

## Checks

After each deployment, `npm run verify:live` checks all app pages and fetches all 46 legacy URLs from the public server, comparing their content byte-for-byte with the current policy files. It retries during CDN propagation and fails the deployment check if another Pages project overrides a route. The same command can be run locally when auditing production.

The static verifier requires a privacy policy for each listed app except the approved Grade Pal exception, and requires every declared legal URL to be included in the protected live checks. It also checks preserved URLs and exact policy content, retirement of the résumé, local page and asset links, metadata, image alternatives, social artwork, sitemap, and font files. Browser checks (Playwright, not part of `npm run verify`) cover the homepage with every app selected in turn, `/apps/` and its platform links, app pages, support and its `?app=` links, the 404 page, 1440 and 390 pixel widths, keyboard focus, reduced motion and pages with JavaScript off.
