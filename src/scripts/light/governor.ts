/**
 * Frame-time governor. It watches real frame intervals while the name is animating and asks
 * for a lower tier when they are slow for a sustained second, or a higher one after several
 * smooth seconds. It never oscillates: a tier that proved too slow becomes a ceiling that is
 * not tried again, and every change is followed by a cooldown.
 */
export interface GovernorStats { fps: number; p90: number; samples: number; smoothSeconds: number }

const WINDOW = 60;                 // frames in the rolling window (about one second)
const MIN_SAMPLES = 30;            // do not judge on less
const SPIKE_MS = 200;              // longer gaps are tab switches or one-off hitches, not frame rate
const SLOW_P90_MS = 22;            // slower than about 45 fps...
const SLOW_FOR_MS = 1000;          // ...for this long: step down
const UNUSABLE_P90_MS = 50;        // slower than 20 fps on the lowest tier: give up on WebGL
const SMOOTH_FOR_MS = 4000;        // this much smooth animation before trying a step up
const COOLDOWN_MS = 1500;          // ignore measurements right after a change

export class FrameGovernor {
  private readonly samples = new Float32Array(WINDOW);
  private count = 0;
  private cursor = 0;
  private lastFrame = 0;
  private slowSince = 0;
  private smoothMs = 0;
  private quietUntil = 0;
  /** Shortest typical frame seen: the display's refresh interval, near enough. */
  private refreshMs = 16.7;
  private sorted = new Float32Array(WINDOW);

  constructor(private readonly hooks: {
    /** `unusable` is true when even this tier runs below 20 fps. */
    onSlow(unusable: boolean): void;
    onSmooth(): void;
  }) {}

  /** Call once per animation frame while animating at full rate. */
  frame(now: number): void {
    const delta = now - this.lastFrame;
    const first = this.lastFrame === 0;
    this.lastFrame = now;
    if (first || delta <= 0) return;
    if (delta > SPIKE_MS) { this.slowSince = 0; return; }
    if (now < this.quietUntil) return;

    this.samples[this.cursor] = delta;
    this.cursor = (this.cursor + 1) % WINDOW;
    if (this.count < WINDOW) this.count++;
    if (this.count < MIN_SAMPLES) return;

    const p90 = this.percentile(0.9), median = this.percentile(0.5);
    if (median > 4 && median < this.refreshMs) this.refreshMs = median;

    if (p90 > SLOW_P90_MS) {
      this.smoothMs = 0;
      if (!this.slowSince) this.slowSince = now;
      else if (now - this.slowSince >= SLOW_FOR_MS) { this.settle(now); this.hooks.onSlow(p90 > UNUSABLE_P90_MS); }
      return;
    }
    this.slowSince = 0;
    // "smooth" means no dropped frames to speak of at this display's refresh rate
    if (p90 <= this.refreshMs * 1.25 + 1) {
      this.smoothMs += delta;
      if (this.smoothMs >= SMOOTH_FOR_MS) { this.settle(now); this.hooks.onSmooth(); }
    } else {
      this.smoothMs = Math.max(0, this.smoothMs - delta * 2);
    }
  }

  /** The loop stopped (idle, off screen, hidden tab): the next frame starts a fresh interval. */
  pause(): void { this.lastFrame = 0; this.slowSince = 0; }

  stats(): GovernorStats {
    const p90 = this.count ? this.percentile(0.9) : 0, median = this.count ? this.percentile(0.5) : 0;
    return { fps: median ? 1000 / median : 0, p90, samples: this.count, smoothSeconds: this.smoothMs / 1000 };
  }

  private settle(now: number): void {
    this.count = 0; this.cursor = 0; this.slowSince = 0; this.smoothMs = 0;
    this.quietUntil = now + COOLDOWN_MS;
  }

  private percentile(p: number): number {
    const view = this.sorted.subarray(0, this.count);
    view.set(this.samples.subarray(0, this.count));
    view.sort();
    return view[Math.min(this.count - 1, Math.floor(this.count * p))];
  }
}
