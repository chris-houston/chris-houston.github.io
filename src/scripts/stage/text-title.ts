/**
 * The app name as text (the fallback under the name made of light, and the only title where
 * WebGL does not run). Letters are separate boxes so they can rise out of the floor one by one;
 * their advance and kerning are measured once per font so the word keeps its natural spacing,
 * and each letter shows its own slice of one gradient that runs toward the light.
 */
import type { App } from '../../data/apps';
import { appStage } from '../../data/app-stage';
import { escapeHtml, titleLines } from '../../lib/stage-markup';
import { lerp } from './spring';

/** Design units: the block the name must fit, and the cap height for one and two lines. */
const TITLE_WIDTH = 556, CAP_ONE_LINE = 236, CAP_TWO_LINES = 132, LINE_GAP = 0.075, BLEED_TOP = 0.03;

type Cell = { char: string; x: number; kern: number; width: number };
type Layout = { rows: Cell[][]; size: number; lineWidth: number; height: number };

export class TextTitle {
  private readonly ctx = document.createElement('canvas').getContext('2d');
  private readonly layouts = new Map<string, Layout>();
  private cap = 0.69;
  private offset = 0.115;

  constructor(private readonly apps: readonly App[], private readonly boxes: readonly HTMLElement[]) {}

  /** Measures every name with the current font. Returns a signature that changes only when
      the font's measure actually changed, so callers can skip pointless redraws. */
  fit(): string {
    const ctx = this.ctx, style = getComputedStyle(this.boxes[0]);
    if (!ctx) return '';
    ctx.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    const stretch = parseFloat(style.fontStretch);
    if (stretch && stretch !== 100 && 'fontStretch' in ctx) {
      ctx.fontStretch = stretch >= 125 ? 'expanded' : stretch >= 112 ? 'semi-expanded' : stretch <= 75 ? 'condensed' : stretch <= 88 ? 'semi-condensed' : 'normal';
    }
    const probe = ctx.measureText('H');
    const cap = probe.actualBoundingBoxAscent / 100;
    const ascent = (probe.fontBoundingBoxAscent || 90) / 100, descent = (probe.fontBoundingBoxDescent || 25) / 100;
    if (cap > 0.3) { this.cap = cap; this.offset = (1 + ascent - descent) / 2 - cap - BLEED_TOP; }
    for (const box of this.boxes) { box.style.setProperty('--cap', this.cap.toFixed(4)); box.style.setProperty('--off', this.offset.toFixed(4)); }

    const width = (text: string) => ctx.measureText(text).width;
    for (const app of this.apps) {
      let widest = 0;
      const rows = titleLines(app).map(line => {
        let x = 0, previous = '';
        const cells = Array.from(line.toUpperCase()).map((char): Cell => {
          const w = width(char), kern = previous ? width(previous + char) - width(previous) - w : 0;
          x += kern;
          const cell = { char, x, kern, width: w };
          x += w; previous = char;
          return cell;
        });
        widest = Math.max(widest, x);
        return cells;
      });
      const size = Math.floor(Math.min((rows.length === 1 ? CAP_ONE_LINE : CAP_TWO_LINES) / this.cap, (100 * TITLE_WIDTH) / widest));
      this.layouts.set(app.slug, { rows, size, lineWidth: widest / 100, height: rows.length * this.cap * size + (rows.length - 1) * LINE_GAP * size });
    }
    return `${this.cap.toFixed(3)}/${this.apps.map(app => this.layouts.get(app.slug)?.size).join(',')}`;
  }

  /** Height of the name in design units. */
  height(slug: string): number { return this.layouts.get(slug)?.height ?? 264; }

  html(slug: string): string {
    const layout = this.layouts.get(slug);
    if (!layout) return '';
    return layout.rows.map((cells, line) => {
      let letter = 0;
      const glyphs = cells.map(cell => {
        const style = `--x:${(cell.x / 100).toFixed(4)}${cell.kern ? `;margin-left:${(cell.kern / 100).toFixed(4)}em` : ''}`;
        if (cell.char === ' ') return `<span class="glyph is-space" style="width:${(cell.width / 100).toFixed(3)}em;${style}"> </span>`;
        return `<span class="glyph" style="--i:${letter++};${style}">${escapeHtml(cell.char)}</span>`;
      }).join('');
      return `<span class="swap-line" style="--l:${line}"><span class="swap-inner">${glyphs}</span></span>`;
    }).join('');
  }

  /** Sizes and tints a title layer for an app. */
  dress(layer: HTMLElement, slug: string): void {
    const layout = this.layouts.get(slug);
    if (!layout) return;
    const rgb = appStage[slug]?.rgb ?? [200, 200, 200];
    layer.style.fontSize = `calc(var(--nu) * ${layout.size})`;
    layer.style.setProperty('--line-width', layout.lineWidth.toFixed(4));
    layer.style.setProperty('--title-tint', `rgb(${rgb.map(v => Math.round(lerp(v, 255, 0.4))).join(',')})`);
  }
}
