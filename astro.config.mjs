import { readFile, writeFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';

/**
 * Someone who comes home from a page of the site sees that page until the stage's script is here (a render-blocking module
 * in the <head>), so the homepage is never drawn dark in between. A first visit does not wait for it: its opening starts dark.
 */
const stageOnReturn = {
  name: 'stage-on-return',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const page = new URL('index.html', dir), html = await readFile(page, 'utf8');
      const script = html.match(/<script type="module" src="([^"]*StageHero[^"]*)">/)?.[1];
      if (!script) throw new Error('The homepage has no stage script to load on the way home');
      const early = `<script>try{if(document.referrer&&new URL(document.referrer).origin===location.origin||history.state&&history.state.app){var s=document.createElement('script');s.type='module';s.blocking='render';s.src='${script}';document.head.append(s)}}catch(e){}</script>`;
      await writeFile(page, html.replace('</head>', () => `${early}</head>`));
    },
  },
};

export default defineConfig({
  site: 'https://chris-houston.github.io',
  output: 'static',
  devToolbar: { enabled: false },
  trailingSlash: 'always',
  integrations: [stageOnReturn],
});
