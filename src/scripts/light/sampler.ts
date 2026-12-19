/**
 * Turns an app's name (and its icon) into targets for the points of light.
 *
 * Each name is rasterised once with the display face and sampled on a hexagonal grid; every
 * grid cell that holds ink becomes a target, placed at the ink's centroid and sized by its
 * coverage, so edges stay sharp at any point count. Colours come from the app's light colour
 * and the icon's own pixels. Positions are in design units relative to the left edge of the
 * name and the floor line (y is negative above the floor), so resizing never re-samples.
 */
import type { App } from '../../data/apps';
import { appStage, type Rgb } from '../../data/app-stage';
import { titleLines } from '../../lib/stage-markup';

/** The name always fits this block (design units). */
export const BLOCK_WIDTH = 556, BLOCK_HEIGHT = 264;
const CAP_ONE_LINE = 236, LINE_GAP = 15;
const ICON_SIDE = 236;
const FULL_DUST = 420;                 // visible ambient dust points at full quality
const DISPLAY_FONT = 'Archivo';
const FALLBACK_RGB: Rgb = [200, 200, 200];

type Colour = [number, number, number];

/** Where every point should be for one name or icon. Arrays are `count` long. */
export interface Targets {
  /** Points that form the shape; the rest are dust. */
  shapePoints: number;
  pitch: number;
  width: number;
  height: number;
  x: Float32Array;
  y: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  /** 0 for a point of the shape, up to 1 for drifting dust. */
  wander: Float32Array;
  colour: Float32Array;
  /** 0 shape, 1 dust near the name, 2 dust in the beam (x is relative to the beam). */
  dust: Uint8Array;
}

type IconRecord = { pixels: Uint8ClampedArray | null; accents: Colour[]; loading: Promise<void> };
type Row = { text: string; size: number; base: number; left: number };
type Layout = { rows: Row[]; width: number; height: number };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const luminance = (c: ArrayLike<number>) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

/** Waits for the self-hosted display face; glyphs must never be sampled from a fallback font. */
export async function displayFontReady(): Promise<boolean> {
  if (!document.fonts?.load) return false;
  const spec = `900 100px ${DISPLAY_FONT}`;
  try {
    const faces = await document.fonts.load(spec);
    return faces.length > 0 && document.fonts.check(spec);
  } catch {
    return false;
  }
}

function setFont(ctx: CanvasRenderingContext2D, px: number): void {
  ctx.font = `900 ${px}px ${DISPLAY_FONT}, "Arial Narrow", sans-serif`;
  if ('fontStretch' in ctx) ctx.fontStretch = 'condensed';
}

/** Brightens a colour until it reads as light, keeping its hue where possible. */
function lift(r: number, g: number, b: number, min: number): Colour {
  let l = luminance([r, g, b]);
  if (l >= min) return [r, g, b];
  const k = Math.min(255 / Math.max(r, g, b, 1), min / Math.max(l, 0.02));
  r *= k; g *= k; b *= k;
  l = luminance([r, g, b]);
  if (l < min) { const t = (min - l) / (1 - l); r = lerp(r, 255, t); g = lerp(g, 255, t); b = lerp(b, 255, t); }
  return [Math.min(255, r), Math.min(255, g), Math.min(255, b)];
}

/** The icon's dominant hues, found with a weighted hue histogram. */
function dominantHues(pixels: Uint8ClampedArray, count: number): Colour[] {
  const BINS = 30;
  const weight = new Float32Array(BINS), sumR = new Float32Array(BINS), sumG = new Float32Array(BINS), sumB = new Float32Array(BINS);
  for (let i = 0; i < count; i++) {
    const r = pixels[i * 4], g = pixels[i * 4 + 1], b = pixels[i * 4 + 2];
    if (pixels[i * 4 + 3] < 200) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, s = max ? d / max : 0, v = max / 255;
    if (s < 0.22 || v < 0.3) continue;
    const hue = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const bin = Math.floor((hue / 6) * BINS) % BINS, w = s * s * v;
    weight[bin] += w; sumR[bin] += r * w; sumG[bin] += g * w; sumB[bin] += b * w;
  }
  const hues: Colour[] = [], used: number[] = [];
  let strongest = 0;
  for (let k = 0; k < 3; k++) {
    let best = -1, bestWeight = 0;
    for (let j = 0; j < BINS; j++) {
      const free = used.every(u => { const dd = Math.abs(j - u); return Math.min(dd, BINS - dd) >= 4; });
      const w = weight[j] + 0.5 * (weight[(j + 1) % BINS] + weight[(j + BINS - 1) % BINS]);
      if (free && w > bestWeight) { bestWeight = w; best = j; }
    }
    if (best < 0 || (hues.length && bestWeight < strongest * 0.16)) break;
    if (!hues.length) strongest = bestWeight;
    const next = (best + 1) % BINS, prev = (best + BINS - 1) % BINS, total = weight[best] + weight[next] + weight[prev];
    hues.push([(sumR[best] + sumR[next] + sumR[prev]) / total, (sumG[best] + sumG[next] + sumG[prev]) / total, (sumB[best] + sumB[next] + sumB[prev]) / total]);
    used.push(best);
  }
  return hues;
}

/**
 * Gradient for one app: built on its light colour, deep on the far side and almost white
 * toward the beam.
 */
function rampFor(key: Rgb): Colour[] {
  const max = Math.max(key[0], key[1], key[2], 1);
  // the key colour, fully lit and a touch purer
  const pure = key.map(v => clamp(max - (max - v) * 1.18, 0, 255) * (255 / max));
  const deep = lift(pure[0] * 0.8, pure[1] * 0.8, pure[2] * 0.8, 0.4);
  const mid = lift(pure[0], pure[1], pure[2], 0.52);
  const toward = (t: number): Colour => [lerp(mid[0], 255, t), lerp(mid[1], 255, t), lerp(mid[2], 255, t)];
  return [deep, mid, mid, toward(0.62), toward(0.9)];
}
function rampAt(stops: Colour[], t: number, out: Colour): void {
  const scaled = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled)), f = scaled - i;
  for (let c = 0; c < 3; c++) out[c] = lerp(stops[i][c], stops[i + 1][c], f);
}

/** Builds and caches targets for one particle count. A tier change makes a new sampler. */
export class Sampler {
  private readonly scale: number;          // sampling resolution: canvas px per design unit
  private readonly iconGrid: number;
  private readonly layouts = new Map<string, Layout>();
  private readonly names = new Map<string, Targets>();
  private readonly iconTargets = new Map<string, Targets>();
  private readonly icons = new Map<string, IconRecord>();
  private textCtx: CanvasRenderingContext2D | null = null;
  private seed = 1234567;

  /**
   * @param count points of light
   * @param dust share of the ambient dust to show, 0 to 1
   */
  constructor(private readonly apps: readonly App[], readonly count: number, private readonly dust: number) {
    this.scale = count > 8000 ? 3 : 2;
    this.iconGrid = Math.min(109, Math.floor(Math.sqrt(count * 0.85)));
    this.measure();
  }

  private random(): number { this.seed = (this.seed * 1664525 + 1013904223) | 0; return ((this.seed >>> 8) & 0xffff) / 65536; }
  private gauss(): number { return (this.random() + this.random() + this.random() + this.random() - 2) * 0.87; }
  private keyColour(slug: string): Rgb { return appStage[slug]?.rgb ?? FALLBACK_RGB; }

  /** Lays every name out in the block: one line at cap height, or two lines set to the full measure. */
  private measure(): void {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable');
    setFont(ctx, 100);
    const probe = ctx.measureText('H');
    const cap = probe.actualBoundingBoxAscent > 30 ? probe.actualBoundingBoxAscent / 100 : 0.69;
    for (const app of this.apps) {
      const lines = titleLines(app).map(line => line.toUpperCase());
      const boxes = lines.map(line => { const m = ctx.measureText(line); return { left: m.actualBoundingBoxLeft, width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight }; });
      let sizes: number[];
      if (lines.length === 1) sizes = [Math.min(CAP_ONE_LINE / cap, (100 * BLOCK_WIDTH) / boxes[0].width)];
      else {
        sizes = boxes.map(box => (100 * BLOCK_WIDTH) / box.width);
        const gaps = LINE_GAP * (lines.length - 1);
        const height = sizes.reduce((sum, size) => sum + size * cap, 0) + gaps;
        if (height > BLOCK_HEIGHT) { const k = (BLOCK_HEIGHT - gaps) / (height - gaps); sizes = sizes.map(size => size * k); }
      }
      let y = 0;
      const rows: Row[] = [];
      for (let i = lines.length - 1; i >= 0; i--) {
        rows[i] = { text: lines[i], size: sizes[i], base: y, left: (boxes[i].left * sizes[i]) / 100 };
        y -= sizes[i] * cap + LINE_GAP;
      }
      this.layouts.set(app.slug, { rows, height: -y - LINE_GAP, width: Math.max(...boxes.map((box, i) => (box.width * sizes[i]) / 100)) });
    }
  }

  /** Height of an app's name in design units. */
  height(slug: string): number { return this.layouts.get(slug)?.height ?? 0; }

  /** Reads the icon's pixels (for the icon made of points, and accent colours in the name). */
  loadIcon(app: App): Promise<void> {
    const known = this.icons.get(app.slug);
    if (known) return known.loading;
    const record: IconRecord = { pixels: null, accents: [], loading: Promise.resolve() };
    this.icons.set(app.slug, record);
    record.loading = new Promise<void>(resolve => {
      const image = new Image();
      let done = false;
      const finish = (loaded: boolean) => {
        if (done) return;
        done = true;
        if (loaded) {
          try {
            const grid = this.iconGrid, canvas = document.createElement('canvas');
            canvas.width = canvas.height = grid;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(image, 0, 0, grid, grid);
              record.pixels = ctx.getImageData(0, 0, grid, grid).data;
              const key = this.keyColour(app.slug);
              // hues far enough from the light colour ride along as scattered accents
              record.accents = dominantHues(record.pixels, grid * grid).filter(c => Math.abs(c[0] - key[0]) + Math.abs(c[1] - key[1]) + Math.abs(c[2] - key[2]) > 150);
            }
          } catch { record.pixels = null; }
        }
        resolve();
      };
      image.onload = () => finish(true);
      image.onerror = () => finish(false);
      setTimeout(() => finish(false), 2500);
      image.src = app.icon;
    });
    return record.loading;
  }

  private placeDust(t: Targets, i: number, shown: boolean, beamShare: number): void {
    const beam = this.random() < beamShare, depth = this.random();
    t.x[i] = beam ? this.gauss() * (70 + depth * 170) : lerp(-70, 640, this.random());
    t.y[i] = beam ? -lerp(560, 16, Math.sqrt(depth)) : -lerp(6, 400, this.random() * this.random());
    t.dust[i] = beam ? 2 : 1;
    t.size[i] = 1.1 + this.random() * 1.7;
    t.alpha[i] = shown ? 0.14 + this.random() * 0.5 : 0;
    t.wander[i] = 0.55 + this.random() * 0.45;
  }

  private empty(shapePoints: number, pitch: number, width: number, height: number): Targets {
    const n = this.count;
    return { shapePoints, pitch, width, height, x: new Float32Array(n), y: new Float32Array(n), size: new Float32Array(n), alpha: new Float32Array(n), wander: new Float32Array(n), colour: new Float32Array(n * 3), dust: new Uint8Array(n) };
  }

  /** Targets for an app's name. */
  name(app: App): Targets {
    const cached = this.names.get(app.slug);
    if (cached) return cached;
    const layout = this.layouts.get(app.slug);
    if (!layout) throw new Error(`No layout for ${app.slug}`);
    const N = this.count, S = this.scale, pad = 6;
    if (!this.textCtx) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil((BLOCK_WIDTH + pad * 2) * S);
      canvas.height = Math.ceil((BLOCK_HEIGHT + pad * 2 + 30) * S);
      this.textCtx = canvas.getContext('2d', { willReadFrequently: true });
      if (!this.textCtx) throw new Error('2D canvas unavailable');
    }
    const ctx = this.textCtx, cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    const floorPx = ch - pad * S;
    for (const row of layout.rows) { setFont(ctx, row.size * S); ctx.fillText(row.text, (pad + row.left) * S, floorPx + row.base * S); }
    const data = ctx.getImageData(0, 0, cw, ch).data;
    const ink = new Uint8Array(cw * ch);
    let total = 0;
    for (let i = 0; i < cw * ch; i++) { ink[i] = data[i * 4 + 3]; total += ink[i]; }
    const area = total / 255 / (S * S);

    // one pass over a hexagonal grid of the given pitch: [x, y, size factor] per inked cell
    const sample = (pitch: number): number[] => {
      const out: number[] = [], rowHeight = pitch * 0.866, rows = Math.ceil(ch / S / rowHeight), cols = Math.ceil(cw / S / pitch) + 1;
      for (let j = 0; j < rows; j++) {
        const cy = (j + 0.5) * rowHeight, y0 = Math.max(0, Math.round((cy - rowHeight / 2) * S)), y1 = Math.min(ch, Math.round((cy + rowHeight / 2) * S));
        for (let k = 0; k < cols; k++) {
          const cx = (k + (j & 1 ? 0.5 : 0)) * pitch, x0 = Math.max(0, Math.round((cx - pitch / 2) * S)), x1 = Math.min(cw, Math.round((cx + pitch / 2) * S));
          if (x1 <= x0 || y1 <= y0) continue;
          let sum = 0, sumX = 0, sumY = 0;
          for (let yy = y0; yy < y1; yy++) { const o = yy * cw; for (let xx = x0; xx < x1; xx++) { const a = ink[o + xx]; if (a) { sum += a; sumX += a * xx; sumY += a * yy; } } }
          const coverage = sum / (255 * (x1 - x0) * (y1 - y0));
          if (coverage < 0.14) continue;
          if (coverage > 0.93) out.push(cx, cy, 1);
          else out.push((sumX / sum + 0.5) / S, (sumY / sum + 0.5) / S, Math.max(0.5, Math.sqrt(coverage)));
        }
      }
      return out;
    };
    // choose the pitch that spends nearly every point on the letters
    const wanted = Math.round(N * 0.925);
    let pitch = Math.sqrt(area / (0.866 * wanted)) * 1.03, points = sample(pitch);
    for (let guard = 0; guard < 6 && points.length / 3 > N * 0.96; guard++) {
      pitch *= Math.sqrt(points.length / 3 / wanted) * 1.004;
      points = sample(pitch);
    }

    const n = Math.min(N, points.length / 3);
    const order = this.shuffled(n);
    const targets = this.empty(n, pitch, layout.width, layout.height);
    const key = this.keyColour(app.slug), stops = rampFor(key), accents = this.icons.get(app.slug)?.accents ?? [], c: Colour = [0, 0, 0];
    const floor = ch / S - pad;
    for (let i = 0; i < n; i++) {
      const q = order[i] * 3, x = points[q] - pad, y = points[q + 1] - floor;
      targets.x[i] = x; targets.y[i] = y; targets.size[i] = pitch * points[q + 2]; targets.alpha[i] = 1;
      const gx = x / Math.max(layout.width, 1), gy = clamp(-y / Math.max(layout.height, 1), 0, 1);
      rampAt(stops, gx * 0.9 + gy * 0.1 + (this.random() - 0.5) * 0.05, c);
      if (accents.length && this.random() < 0.06) {
        const accent = accents[Math.floor(this.random() * accents.length)], k = Math.min(2.2, (luminance(c) + 0.08) / Math.max(luminance(accent), 0.05));
        for (let ch3 = 0; ch3 < 3; ch3++) c[ch3] = Math.min(255, accent[ch3] * k);
      }
      let brightness = (0.93 + 0.07 * this.random()) * (0.84 + 0.16 * gy);
      if (this.random() < 0.045) { for (let ch3 = 0; ch3 < 3; ch3++) c[ch3] = lerp(c[ch3], 255, 0.55); brightness = 1; }   // a few hotter points
      targets.colour.set([c[0] * brightness, c[1] * brightness, c[2] * brightness], i * 3);
    }
    // what is left over hangs in the light as dust
    const visibleDust = Math.round(FULL_DUST * this.dust * (N / 14000 + 0.5) / 1.5);
    for (let i = n; i < N; i++) {
      const k = i - n;
      this.placeDust(targets, i, k % 3 === 0 && k / 3 < visibleDust, 0.55);
      const m = 0.35 + this.random() * 0.5;
      targets.colour.set([lerp(key[0], 255, m), lerp(key[1], 255, m), lerp(key[2], 255, m)], i * 3);
    }
    this.names.set(app.slug, targets);
    return targets;
  }

  /** Targets for the app's icon, pixel for pixel, or null if its pixels could not be read. */
  icon(app: App): Targets | null {
    const cached = this.iconTargets.get(app.slug);
    if (cached) return cached;
    const pixels = this.icons.get(app.slug)?.pixels;
    if (!pixels) return null;
    const N = this.count, G = this.iconGrid, pitch = ICON_SIDE / G, radius = 0.225 * G;
    const cells: number[] = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      // inside the icon's rounded-square mask, and not transparent
      const qx = Math.max(0, radius - x - 0.5, x + 0.5 - (G - radius)), qy = Math.max(0, radius - y - 0.5, y + 0.5 - (G - radius));
      if ((qx / radius) ** 4 + (qy / radius) ** 4 > 1) continue;
      const offset = (y * G + x) * 4;
      if (pixels[offset + 3] < 128) continue;
      cells.push(x, y, offset);
    }
    const available = cells.length / 3, n = Math.min(N, available), order = this.shuffled(available);
    const base = this.name(app);
    const targets: Targets = { ...base, shapePoints: n, pitch, width: ICON_SIDE, height: ICON_SIDE, x: base.x.slice(), y: base.y.slice(), size: base.size.slice(), alpha: base.alpha.slice(), wander: base.wander.slice(), colour: base.colour.slice(), dust: base.dust.slice() };
    for (let i = 0; i < N; i++) {
      if (i < n) {
        const q = order[i] * 3, offset = cells[q + 2];
        targets.x[i] = (cells[q] + 0.5) * pitch; targets.y[i] = -ICON_SIDE + (cells[q + 1] + 0.5) * pitch;
        targets.size[i] = pitch * 1.22; targets.alpha[i] = 1; targets.wander[i] = 0; targets.dust[i] = 0;
        targets.colour.set([pixels[offset], pixels[offset + 1], pixels[offset + 2]], i * 3);
      } else if (i < base.shapePoints) {
        this.placeDust(targets, i, this.dust > 0 && this.random() < 0.12, 0.5);   // spare letter points become dust for the moment
      }
    }
    this.iconTargets.set(app.slug, targets);
    return targets;
  }

  private shuffled(n: number): Uint32Array {
    const order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    return order;
  }
}
