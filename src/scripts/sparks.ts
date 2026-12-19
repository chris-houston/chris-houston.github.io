/**
 * Sparks: short-lived points of light on a small 2D canvas, for the moments the page wants a
 * trail or a burst (an icon in flight, a rating landing). It owns no loop: whoever uses it
 * calls `frame(dt)` while `alive` is true. The canvas is drawn at one device pixel per CSS
 * pixel at most and is cleared and hidden once the last spark has gone.
 */
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; r: number; g: number; b: number; gravity: number };

const MAX_SPARKS = 220;

export class Sparks {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly sparks: Spark[] = [];
  private width = 0;
  private height = 0;
  private scale = 1;
  private shown = false;

  constructor(private readonly host: HTMLElement, className: string, before: Node | null = null) {
    this.canvas.className = className;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    host.insertBefore(this.canvas, before);
  }

  get alive(): boolean { return this.sparks.length > 0; }

  /** Adds one spark. Positions and sizes are CSS pixels inside the host; velocity is pixels per second. */
  emit(x: number, y: number, vx: number, vy: number, life: number, size: number, rgb: readonly number[], gravity = 0): void {
    if (!this.ctx) return;
    if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
    if (!this.shown) this.resize();
    this.sparks.push({ x, y, vx, vy, age: 0, life, size, r: rgb[0] | 0, g: rgb[1] | 0, b: rgb[2] | 0, gravity });
  }

  /** A ring of sparks thrown outward from a point. */
  burst(x: number, y: number, count: number, speed: number, rgb: readonly number[], size = 2, squash = 1): void {
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * 6.2832 + Math.random() * 0.5, v = speed * (0.45 + Math.random() * 0.75);
      const white = Math.random() < 0.35;
      this.emit(x, y, Math.cos(angle) * v, Math.sin(angle) * v * squash, 0.4 + Math.random() * 0.45, size * (0.6 + Math.random() * 0.9), white ? [255, 255, 255] : rgb, 240);
    }
  }

  private resize(): void {
    this.width = this.host.clientWidth; this.height = this.host.clientHeight;
    this.scale = Math.min(1, 1600 / Math.max(this.width, 1));   // never more than 1x, less on very wide windows
    this.canvas.width = Math.max(1, Math.round(this.width * this.scale));
    this.canvas.height = Math.max(1, Math.round(this.height * this.scale));
    this.canvas.style.visibility = 'visible';
    this.shown = true;
  }

  /** Advances and draws. Call once per frame while `alive`. */
  frame(dt: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.shown) return;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';
    const drag = Math.exp(-dt * 2.6);
    for (let k = this.sparks.length - 1; k >= 0; k--) {
      const s = this.sparks[k];
      s.age += dt;
      if (s.age >= s.life) { this.sparks.splice(k, 1); continue; }
      s.vx *= drag; s.vy = s.vy * drag + s.gravity * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const t = s.age / s.life, a = (1 - t) * (1 - t), radius = s.size * (1 - 0.5 * t);
      ctx.fillStyle = `rgba(${s.r},${s.g},${s.b},${(a * 0.16).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, radius * 3.4, 0, 6.2832); ctx.fill();
      ctx.fillStyle = `rgba(${s.r},${s.g},${s.b},${(a * 0.95).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, radius, 0, 6.2832); ctx.fill();
    }
    if (!this.sparks.length) { ctx.clearRect(0, 0, this.width, this.height); this.canvas.style.visibility = 'hidden'; this.shown = false; }
  }

  clear(): void { this.sparks.length = 0; if (this.shown) this.frame(0); }
}
