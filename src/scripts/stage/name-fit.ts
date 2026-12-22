/**
 * Fits every app's name to the block it stands in: the font size for one or two lines of caps, measured once per
 * font so the widest line fills the block and no more.
 */
import type { App } from '../../data/apps';
import { titleLines } from '../../lib/stage-markup';

/** Name units: the block the name must fit, the cap height for one and two lines, and the gap between two lines (in ems). */
const NAME_WIDTH = 556, CAP_ONE_LINE = 236, CAP_TWO_LINES = 132, LINE_GAP = 0.075;

type Fit = { size: number; height: number; width: number };

export class NameFit {
  private readonly ctx = document.createElement('canvas').getContext('2d');
  private readonly fits = new Map<string, Fit>();
  private cap = 0.69;

  constructor(private readonly apps: readonly App[], private readonly box: HTMLElement) {}

  /** Measures every name with the current font. Returns a signature that changes only when
      the font's measure actually changed, so callers can skip pointless redraws. */
  fit(): string {
    const ctx = this.ctx, style = getComputedStyle(this.box);
    if (!ctx) return '';
    ctx.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    const stretch = parseFloat(style.fontStretch);
    if (stretch && stretch !== 100 && 'fontStretch' in ctx) {
      ctx.fontStretch = stretch >= 125 ? 'expanded' : stretch >= 112 ? 'semi-expanded' : stretch <= 75 ? 'condensed' : stretch <= 88 ? 'semi-condensed' : 'normal';
    }
    const cap = ctx.measureText('H').actualBoundingBoxAscent / 100;
    if (cap > 0.3) this.cap = cap;
    for (const app of this.apps) {
      const lines = titleLines(app);
      const widest = Math.max(1, ...lines.map(line => ctx.measureText(line.toUpperCase()).width));
      const size = Math.floor(Math.min((lines.length === 1 ? CAP_ONE_LINE : CAP_TWO_LINES) / this.cap, (100 * NAME_WIDTH) / widest));
      this.fits.set(app.slug, { size, height: lines.length * this.cap * size + (lines.length - 1) * LINE_GAP * size, width: (widest * size) / 100 });
    }
    return `${this.cap.toFixed(3)}/${this.apps.map(app => this.fits.get(app.slug)?.size).join(',')}`;
  }

  /** Height of the name in name units. */
  height(slug: string): number { return this.fits.get(slug)?.height ?? 264; }
  /** Width of the name's widest line in name units. */
  width(slug: string): number { return this.fits.get(slug)?.width ?? 520; }
  /** Font size of the name in name units. */
  size(slug: string): number { return this.fits.get(slug)?.size ?? 191; }
}
