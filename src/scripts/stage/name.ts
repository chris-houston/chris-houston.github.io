/**
 * The app's name on the homepage stage: one thick slab standing on the floor (markup: slabHtml; drawing: stage.css).
 *
 * It moves as a heavy board moves. It is walked up from lying on its back, about its heel, carries past upright
 * onto its toe, and rocks back to rest. On a switch the standing name topples face-down toward the audience and is
 * gone when it is flat (the eye is at floor height, so a board lying on the floor is edge-on), and the next one is
 * walked up behind it. The reflection is the same body, flipped by its box, so the two open and close like a hinge.
 *
 * The angle is in degrees: 0 upright, negative leaning back, positive leaning toward the audience.
 */
import type { App } from '../../data/apps';
import { appStage } from '../../data/app-stage';
import { SLAB_PLANES, SLAB_STEP, slabHtml, titleLines } from '../../lib/stage-markup';
import type { NameFit } from './name-fit';
import { clamp, Spring } from './spring';

const RADIANS = Math.PI / 180;
const DOWN = -90;
/** Walking a board up: stiff enough to be upright in a quarter of a second, loose enough to carry 7 degrees past. */
const RISE_STIFFNESS = 150, RISE_DAMPING = 0.62;
/** Toppling: a short lean back, a push, then gravity. Flat in a little under 300ms. */
const FALL_LEAN = -110, FALL_PUSH = 2400, FALL_GRAVITY = 6000;
/** The next name starts up just before the old one is flat, so the two are never both readable. */
const RISE_AFTER = 0.21;
/** The light comes from the front and above: a face leaning back takes more of it, a face leaning forward goes dark. */
const LIGHT_ELEVATION = 30;
const DEPTH = SLAB_PLANES * SLAB_STEP;

type Body = {
  index: number;
  els: HTMLElement[];           // the slab, and the same slab in the reflection
  shade: HTMLElement | null;
  angle: Spring;
  falling: boolean;
  wait: number;                 // seconds of the stage's own clock before a new body starts up
  pose: string; shadeValue: string;
};

export class StageName {
  /** Called when a toppled name lands flat: how hard, 0 to 1. */
  onImpact: ((strength: number) => void) | null = null;
  private body: Body;
  private fallen: Body[] = [];
  private held = false;         // lying down and waiting to be told to rise (the load sequence)

  constructor(private readonly apps: readonly App[], private readonly boxes: readonly HTMLElement[], private readonly fit: NameFit) {
    // the server's slab is the first body, already standing
    const els = boxes.map(box => box.querySelector<HTMLElement>('.slab')).filter((el): el is HTMLElement => !!el);
    this.body = this.wrap(0, els.length === boxes.length ? els : this.build(0), 0);
    this.dress(this.body);
  }

  private build(index: number): HTMLElement[] {
    const html = slabHtml(titleLines(this.apps[index]));
    return this.boxes.map(box => {
      const el = document.createElement('span');
      el.className = 'slab'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = html;
      box.appendChild(el);
      return el;
    });
  }
  private wrap(index: number, els: HTMLElement[], angle: number): Body {
    return { index, els, shade: els[0].querySelector<HTMLElement>('.slab-shade'), angle: new Spring(angle, RISE_STIFFNESS, RISE_DAMPING), falling: false, wait: 0, pose: '', shadeValue: '' };
  }
  private dress(body: Body): void {
    const slug = this.apps[body.index].slug, rgb = appStage[slug]?.rgb ?? [200, 200, 200];
    for (const el of body.els) {
      el.style.fontSize = `calc(var(--nu) * ${this.fit.size(slug)})`;
      el.style.setProperty('--name-rgb', rgb.join(','));
    }
  }
  private remove(body: Body): void { body.els.forEach(el => el.remove()); }

  /** After the font's measure changed: every name on stage takes its new size. */
  refit(): void { this.dress(this.body); this.fallen.forEach(body => this.dress(body)); }

  /** Lays the name on its back to wait for `raise` (the load sequence). */
  lay(): void { this.held = true; this.body.angle.set(DOWN); this.body.angle.target = 0; this.render(); }
  /** Walks the waiting name up; the opening takes it slower than a switch does. */
  raise(stiffness = RISE_STIFFNESS): void { if (this.held) { this.held = false; this.body.wait = 0; this.body.angle.stiffness = stiffness; } }
  /** Everything where it ends up, now. */
  finish(): void {
    this.held = false;
    this.fallen.forEach(body => this.remove(body)); this.fallen = [];
    this.body.angle.set(0); this.body.wait = 0;
    this.render();
  }

  /** Changes the name. `motion`: 'swap' topples the old and walks up the new, 'rapid' does the same without the wait, 'cut' just replaces it. */
  show(index: number, motion: 'swap' | 'rapid' | 'cut'): void {
    const old = this.body;
    this.held = false;
    if (motion === 'cut') {
      this.fallen.forEach(body => this.remove(body)); this.fallen = [];
      this.remove(old);
      this.body = this.wrap(index, this.build(index), 0);
    } else if (old.angle.value < -45) {
      // the old one never got up: the new name carries on from where it was
      this.remove(old);
      this.body = this.wrap(index, this.build(index), old.angle.value);
      this.body.angle.velocity = old.angle.velocity; this.body.angle.target = 0;
      this.body.wait = old.wait;
    } else {
      old.falling = true;
      old.angle.velocity = Math.max(old.angle.velocity, 0) + FALL_LEAN;
      this.fallen.push(old);
      while (this.fallen.length > 2) this.remove(this.fallen.shift()!);
      this.body = this.wrap(index, this.build(index), DOWN);
      this.body.angle.target = 0;
      this.body.wait = motion === 'rapid' ? 0.04 : RISE_AFTER;
    }
    this.dress(this.body);
    this.render();
  }

  /** Still moving by an amount anyone could see (a spring's own test is far finer than a slab this size needs). */
  get busy(): boolean {
    const a = this.body.angle;
    return this.fallen.length > 0 || (!this.held && (this.body.wait > 0 || Math.abs(a.value - a.target) > 0.03 || Math.abs(a.velocity) > 0.6));
  }
  /** At rest: exactly upright. */
  settle(): void { if (!this.held && !this.busy) this.body.angle.snap(); }

  step(dt: number): void {
    if (this.body.wait > 0) this.body.wait -= dt;
    else if (!this.held) this.body.angle.step(dt);
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const body = this.fallen[i], a = body.angle;
      a.velocity += (FALL_GRAVITY * Math.sin(a.value * RADIANS) + FALL_PUSH) * dt;
      a.value += a.velocity * dt;
      if (a.value >= 89.6) {
        this.fallen.splice(i, 1); this.remove(body);
        this.onImpact?.(clamp(a.velocity / 1000, 0, 1));
      }
    }
  }

  render(): void {
    this.draw(this.body);
    this.fallen.forEach(body => this.draw(body));
  }
  private draw(body: Body): void {
    const a = clamp(body.angle.value, DOWN, 90);
    // it rocks on its heel when it leans back and on its toe when it leans forward: the body never enters the floor
    const turn = `rotateX(${(-a).toFixed(2)}deg)`;
    const pose = a <= DOWN + 0.05 ? 'down' : a < 0 ? `translateZ(calc(var(--nu) * ${-DEPTH})) ${turn} translateZ(calc(var(--nu) * ${DEPTH}))` : Math.abs(a) < 0.005 ? '' : turn;
    if (pose !== body.pose) {
      body.pose = pose;
      for (const el of body.els) { el.style.visibility = pose === 'down' ? 'hidden' : ''; el.style.transform = pose === 'down' ? '' : pose; }
    }
    const lit = Math.cos((a + LIGHT_ELEVATION) * RADIANS) / Math.cos(LIGHT_ELEVATION * RADIANS);
    const shadeValue = clamp(1 - lit, 0, 0.9).toFixed(2);
    if (shadeValue !== body.shadeValue && body.shade) { body.shadeValue = shadeValue; body.shade.style.opacity = shadeValue; }
  }
}
