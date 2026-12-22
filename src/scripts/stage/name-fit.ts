/**
 * Sizes every app's name. On a desktop a name is one of two sizes (nameLayout: the large one when it fits beside its
 * phones, the small one when it does not); stacked it is one of the same two sizes: the large one when its widest line
 * fits the column and its lines fit its block, the small one when they do not (and a name of one line, which would leave
 * half its block empty, a step larger). In both it is then held to the room the stage really has for it, which the stage measures and passes in (`room`): a window of
 * another shape, or a fallback font with wider letters, makes the name smaller and never lets it run under anything.
 */
import type { App } from '../../data/apps';
import { NAME_CAP, NAME_SIZES, lineBearings, lineInk, nameLayout, nameRise, titleLines } from '../../lib/stage-markup';

/** What a name may take up, in name units: how wide and how tall; whether the hero is stacked; and whether the name has the narrow hero's line breaks. */
export type NameRoom = { width: number; height: number; stacked: boolean; narrow: boolean };
/** Stacked, a one-line name is set this much larger than the large size. */
const ONE_LINE_UP = 1.7;
type Fit = { size: number; height: number; width: number; lines: string[] };

export class NameFit {
  private readonly ctx = document.createElement('canvas').getContext('2d');
  private readonly fits = new Map<string, Fit>();
  private measured = false;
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
    this.measured = !!ctx;
    this.layout();
    return `${this.cap.toFixed(3)}/${this.apps.map(app => this.ink(nameLayout(app).lines).toFixed(2)).join(',')}`;
  }

  /** Sizes every name for the room the stage has now. */
  layout(): void { for (const app of this.apps) this.place(app); }

  /** The widest line of a name, ink to ink, in ems: never narrower than the shipped face's own measure, so a fallback face can only make a name smaller. */
  private ink(lines: readonly string[]): number {
    const ctx = this.measured ? this.ctx : null;
    const measured = ctx ? Math.max(...lines.map(line => ctx.measureText(line.toUpperCase()).width / 100 - lineBearings(line))) : 0;
    return Math.max(measured, ...lines.map(lineInk));
  }

  /** Sizes one name (after its room changed). */
  place(app: App): void {
    const room = this.room(app), lines = titleLines(app, room.narrow, room.stacked), ink = this.ink(lines);
    const rise = nameRise(lines.length) * (this.cap / NAME_CAP);
    // stacked: the large size where the column and the block have room for it (a hair of tolerance: the block is two lines of it exactly)
    // (a name of one word has the two-line block to itself: it is set a step up again, as large as the column lets it be, and fills most of it)
    const step = !room.stacked ? nameLayout(app).size : lines.length === 1 ? NAME_SIZES[0] * ONE_LINE_UP
      : NAME_SIZES[0] * ink <= room.width && NAME_SIZES[0] * rise <= room.height * 1.01 ? NAME_SIZES[0] : NAME_SIZES[1];
    const size = Math.max(40, Math.floor(Math.min(step, room.width / ink, room.height / rise)));
    this.fits.set(app.slug, { size, height: rise * size, width: ink * size, lines });
  }

  /** Height of the name in name units. */
  height(slug: string): number { return this.fits.get(slug)?.height ?? 278; }
  /** Width of the name's widest line in name units. */
  width(slug: string): number { return this.fits.get(slug)?.width ?? 530; }
  /** Font size of the name in name units. */
  size(slug: string): number { return this.fits.get(slug)?.size ?? 191; }
  /** The name's lines as it stands now. */
  lines(app: App): string[] { return this.fits.get(app.slug)?.lines ?? titleLines(app); }
}
