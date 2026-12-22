/**
 * Sizes every app's name. On a desktop a name is one of two sizes (nameLayout: the large one when it fits beside its
 * phones, the small one when it does not); stacked on a phone it is as large as the column and its block allow. In both
 * it is then held to the room the stage really has for it, which the stage measures and passes in (`room`): a window of
 * another shape, or a fallback font with wider letters, makes the name smaller and never lets it run under anything.
 */
import type { App } from '../../data/apps';
import { NAME_CAP, NAME_SIZES, lineBearings, lineInk, nameLayout, nameRise } from '../../lib/stage-markup';

/** What a name may take up, in name units: how wide and how tall, and whether the hero is stacked. */
export type NameRoom = { width: number; height: number; stacked: boolean };
type Fit = { size: number; height: number; width: number };
/** Stacked, a name on one line may stand this much taller than the large size. */
const STACKED_MAX = 1.22;

export class NameFit {
  private readonly ctx = document.createElement('canvas').getContext('2d');
  private readonly fits = new Map<string, Fit>();
  private readonly inks = new Map<string, number>();     // each name's widest line, ink to ink, in ems
  private cap = NAME_CAP;

  constructor(private readonly apps: readonly App[], private readonly box: HTMLElement, private readonly room: (app: App) => NameRoom) {}

  /** Measures every name with the current font. Returns a signature that changes only when
      the font's measure actually changed, so callers can skip pointless redraws. */
  fit(): string {
    const ctx = this.ctx, style = getComputedStyle(this.box);
    if (ctx) {
      ctx.font = `${style.fontWeight} 100px ${style.fontFamily}`;
      const stretch = parseFloat(style.fontStretch);
      if (stretch && stretch !== 100 && 'fontStretch' in ctx) {
        ctx.fontStretch = stretch >= 125 ? 'expanded' : stretch >= 112 ? 'semi-expanded' : stretch <= 75 ? 'condensed' : stretch <= 88 ? 'semi-condensed' : 'normal';
      }
      const cap = ctx.measureText('H').actualBoundingBoxAscent / 100;
      if (cap > 0.3) this.cap = cap;
    }
    for (const app of this.apps) {
      const lines = nameLayout(app).lines;
      // never narrower than the shipped face's own measure: a fallback face can only make a name smaller
      const measured = ctx ? Math.max(...lines.map(line => ctx.measureText(line.toUpperCase()).width / 100 - lineBearings(line))) : 0;
      this.inks.set(app.slug, Math.max(measured, ...lines.map(lineInk)));
    }
    this.layout();
    return `${this.cap.toFixed(3)}/${this.apps.map(app => this.inks.get(app.slug)?.toFixed(2)).join(',')}`;
  }

  /** Sizes every name for the room the stage has now. */
  layout(): void { for (const app of this.apps) this.place(app); }

  /** Sizes one name (after its room changed). */
  place(app: App): void {
    const { lines, size: step } = nameLayout(app), ink = this.inks.get(app.slug) ?? Math.max(...lines.map(lineInk));
    const rise = nameRise(lines.length) * (this.cap / NAME_CAP), room = this.room(app);
    const most = room.stacked ? NAME_SIZES[0] * (lines.length === 1 ? STACKED_MAX : 1) : step;
    const size = Math.max(40, Math.floor(Math.min(most, room.width / ink, room.height / rise)));
    this.fits.set(app.slug, { size, height: rise * size, width: ink * size });
  }

  /** Height of the name in name units. */
  height(slug: string): number { return this.fits.get(slug)?.height ?? 278; }
  /** Width of the name's widest line in name units. */
  width(slug: string): number { return this.fits.get(slug)?.width ?? 530; }
  /** Font size of the name in name units. */
  size(slug: string): number { return this.fits.get(slug)?.size ?? 191; }
}
