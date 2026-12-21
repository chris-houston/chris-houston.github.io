/**
 * The small screens of the line-up of phones on /apps/: each app's centre-phone poster (the one
 * src/data/app-stage.ts names), scaled down at build time to what a phone 150px wide needs on a
 * dense screen. The aspect ratio is kept, so the stage's own crop arithmetic applies unchanged.
 */
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { apps } from '../../../data/apps';
import { appPreviews } from '../../../data/app-previews';
import { appStage } from '../../../data/app-stage';

/** The widest the poster is ever drawn inside a line-up phone, in device pixels. */
export function rankWidth(slug: string): number {
  const screen = appStage[slug].screens[1];
  const preview = appPreviews[slug][screen.preview - 1];
  const shown = screen.kind === 'cover' ? 1.1 : preview.width / screen.w;   // times the screen's width
  return Math.min(preview.width, Math.round(140 * shown * 2));
}

export function getStaticPaths() { return apps.map(app => ({ params: { slug: app.slug } })); }

export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug!;
  const preview = appPreviews[slug][appStage[slug].screens[1].preview - 1];
  // the path is relative to the project's root, where the build and the dev server run
  const image = await sharp(`public${preview.src}`).resize({ width: rankWidth(slug) }).webp({ quality: 62 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/webp' } });
};
