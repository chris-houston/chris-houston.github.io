/**
 * The app's name on the homepage stage: one slab of type standing on the floor (markup: slabHtml; drawing: slab.css).
 *
 * It only ever turns about the line its feet stand on, in the stage's own perspective, and its reflection is the same
 * body in a flipped box, so the two open and close like a book. On load it is stood up from lying on its back, in the
 * dark; the stage then tells it how much light it stands in (`light`), and its lit drawing and the pool of colour on
 * the floor in front of it come up with that. On a switch the standing name goes down and, only once it is flat (the
 * eye is at floor height, so a flat board is edge-on and gone), the next one is stood up from the other side: going
 * forward through the apps the old name falls away from the audience and the new one comes up from the front; going
 * back, the reverse. There is one body: a new name is new letters put in it while it is down, so two names are never
 * on stage together, and stepping fast never queues: whatever is wanted when the body is down is what stands up.
 *
 * The angle is in degrees: 0 upright, negative leaning back, positive leaning toward the audience.
 */
import type { App } from '../../data/apps';
import { appStage } from '../../data/app-stage';
import { slabHtml, titleLines } from '../../lib/stage-markup';
import type { NameFit } from './name-fit';
import { clamp } from './spring';

const RADIANS = Math.PI / 180;
/** Seconds: standing up on load (with its settle), going down on a switch, and standing up on a switch. */
const RISE_LOAD = 0.76, FALL = 0.19, RISE_SWITCH = 0.34;
/** How far past upright the name carries before it comes back, once (the swing's own measure: about 3 and 2.6 degrees). */
const CARRY_LOAD = 3.4, CARRY_SWITCH = 2.8;
/** Past this the body is too near edge-on to draw. */
const FLAT = 88.5;
/** The light comes from the front and above: a face leaning forward turns away from it, a face leaning back keeps it. */
const LIGHT_ELEVATION = 40;

type Phase = 'rest' | 'held' | 'fall' | 'rise';

/**
 * Standing up: a decaying swing about upright, so the body starts at once, slows as it comes up, carries a little past
 * and comes back once. `p` runs 0 to 1; the result is the share of the starting angle that is left (negative: carried past).
 */
function swing(p: number, carry: number): number {
  if (p >= 1) return 0;
  const ratio = 1.35 + (0.03 - carry / 90) * 11.6;            // decay against swing: 1.35 leaves 3% of a right angle on the far side
  const turn = 4.7 * Math.pow(p, 1.22);                       // to the end of the one return; eased in, as the weight is taken
  return Math.exp(-ratio * turn) * Math.cos(turn) * (1 - p * p * p * p);   // and exactly upright at the end
}
/** Going down: a breath the other way, then gravity. `p` runs 0 to 1; the result is the share of the way down. */
function topple(p: number): number {
  return Math.pow(p, 2.2) - 0.022 * Math.sin(Math.PI * Math.pow(p, 0.6)) * Math.pow(1 - p, 3);
}

export class StageName {
  /** How much of the stage's light reaches the name, 0 to 1: the stage sets it every frame. */
  light = 1;
  private glow = 1;             // the light on the name itself: it comes up with the stage's, and dies away a little after it
  private index = 0;            // the name in the body now
  private want = 0;             // the name that should stand
  private phase: Phase = 'rest';
  private clock = 0;            // seconds into the phase
  private span = 0;             // seconds the phase takes
  private from = 0;             // the angle a fall or a rise starts at
  private to = 0;               // the side a fall goes to
  private carry = CARRY_SWITCH;
  private angle = 0;
  private slabs: HTMLElement[];
  private lits: HTMLElement[] = [];
  private pose = '?'; private litValue = ''; private floorValue = '';

  /** `boxes`: the heading and its reflection, each holding the slab. `floor`: what the name puts on the floor (its pool of light, then its contact shadow). */
  constructor(private readonly apps: readonly App[], private readonly boxes: readonly HTMLElement[], private readonly fit: NameFit, private readonly floor: readonly HTMLElement[]) {
    this.slabs = boxes.map(box => {
      let el = box.querySelector<HTMLElement>('.slab');
      if (!el) {
        el = document.createElement('span');
        el.className = 'slab'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = slabHtml(titleLines(apps[0]));
        box.appendChild(el);
      }
      return el;
    });
    this.dress();
  }

  /** Puts a name's letters in the body. Only ever called while it cannot be seen, or for a plain cut. */
  private letter(index: number): void {
    this.index = index;
    const html = slabHtml(titleLines(this.apps[index]));
    for (const el of this.slabs) el.innerHTML = html;
    this.dress();
  }
  private dress(): void {
    const slug = this.apps[this.index].slug, rgb = (appStage[slug]?.rgb ?? [200, 200, 200]).join(',');
    for (const el of this.slabs) {
      el.style.fontSize = `calc(var(--nu) * ${this.fit.size(slug)})`;
      el.style.setProperty('--name-rgb', rgb);
    }
    // the turn is looked at from straight in front of the name, whatever its width (see .stage-title)
    for (const box of this.boxes) box.style.setProperty('--name-mid', (this.fit.width(slug) / 2).toFixed(0));
    for (const el of this.floor) {
      el.style.setProperty('--name-rgb', rgb);
      el.style.setProperty('--name-w', String(Math.round(this.fit.width(slug))));
    }
    this.lits = this.slabs.map(el => el.querySelector<HTMLElement>('.slab-lit')).filter((el): el is HTMLElement => !!el);
    this.litValue = '';
  }

  /** After the font's measure changed: the name takes its new size. */
  refit(): void { this.dress(); this.render(); }

  /** Lays the name on its back, out of sight, to wait for `raise` (the load sequence). */
  lay(): void { this.phase = 'held'; this.angle = -90; this.render(); }
  /** Stands the waiting name up. */
  raise(): void {
    if (this.phase !== 'held') return;
    this.phase = 'rise'; this.clock = 0; this.span = RISE_LOAD; this.from = -90; this.carry = CARRY_LOAD;
  }
  /** Everything where it ends up, now. */
  finish(): void {
    if (this.index !== this.want) this.letter(this.want);
    this.phase = 'rest'; this.angle = 0; this.glow = this.light;
    this.render();
  }

  /**
   * Changes the name. 'swap' takes the old one down and stands the new one up (`dir`: 1 going forward through the
   * apps, -1 going back); 'cut' just replaces it.
   */
  show(index: number, motion: 'swap' | 'cut', dir = 1): void {
    this.want = index;
    if (motion === 'cut' || this.phase === 'held') { this.finish(); return; }
    if (this.phase === 'fall') return;                                  // already on its way down: the latest name is the one that stands up
    if (this.phase === 'rise' && Math.abs(this.angle) > 60) { this.letter(index); return; }   // barely off the floor and still unreadable: it carries on up as the new name
    if (index === this.index && this.phase === 'rest') return;
    // forward: it falls away from the audience; back: toward them. A name caught leaning keeps going the way it leans.
    this.to = Math.abs(this.angle) > 8 ? Math.sign(this.angle) * 90 : dir < 0 ? 90 : -90;
    this.from = this.angle;
    this.phase = 'fall'; this.clock = 0;
    this.span = FALL * Math.sqrt(Math.abs(this.to - this.from) / 90);
  }

  get busy(): boolean { return this.phase === 'fall' || this.phase === 'rise'; }

  step(dt: number): void {
    this.glow = this.light >= this.glow ? this.light : this.glow + (this.light - this.glow) * (1 - Math.exp(-dt / 0.1));
    if (this.phase === 'fall') {
      this.clock += dt;
      const p = clamp(this.clock / this.span, 0, 1);
      this.angle = this.from + (this.to - this.from) * topple(p);
      if (p >= 1) {
        // down and out of sight: the body becomes the next name and comes up from the other side
        this.letter(this.want);
        this.phase = 'rise'; this.clock = 0; this.span = RISE_SWITCH; this.from = -this.to; this.carry = CARRY_SWITCH;
        this.angle = this.from;
      }
    } else if (this.phase === 'rise') {
      this.clock += dt;
      const p = clamp(this.clock / this.span, 0, 1);
      this.angle = this.from * swing(p, this.carry);
      if (p >= 1) { this.phase = 'rest'; this.angle = 0; }
    }
  }

  render(): void {
    const a = clamp(this.angle, -90, 90), lean = Math.abs(a);
    const hidden = this.phase === 'held' || lean >= FLAT;
    const pose = hidden ? 'down' : lean < 0.005 ? '' : `rotateX(${(-a).toFixed(2)}deg)`;
    if (pose !== this.pose) {
      this.pose = pose;
      for (const el of this.slabs) { el.style.visibility = hidden ? 'hidden' : ''; el.style.transform = hidden ? '' : pose; }
    }
    // how much of the light the face takes at this angle, and none of it in the last few degrees before it is flat
    const light = clamp(this.glow, 0, 1);
    const facing = clamp(Math.cos((a + LIGHT_ELEVATION) * RADIANS) / Math.cos(LIGHT_ELEVATION * RADIANS), 0, 1) * clamp((90 - lean) / 16, 0, 1);
    const litValue = hidden ? '0' : (light * facing).toFixed(3);
    if (litValue !== this.litValue) { this.litValue = litValue; for (const el of this.lits) el.style.opacity = litValue; }
    // on the floor: the pool is the light the standing face sends down in front of it; the contact shadow is the body's own
    const standing = hidden ? 0 : Math.pow(Math.cos(a * RADIANS), 1.5);
    const floorValue = `${(light * standing).toFixed(3)}|${(standing * (0.3 + 0.7 * light)).toFixed(3)}`;
    if (floorValue !== this.floorValue) {
      this.floorValue = floorValue;
      const cut = floorValue.indexOf('|');
      if (this.floor[0]) this.floor[0].style.opacity = floorValue.slice(0, cut);
      if (this.floor[1]) this.floor[1].style.opacity = floorValue.slice(cut + 1);
    }
  }
}
