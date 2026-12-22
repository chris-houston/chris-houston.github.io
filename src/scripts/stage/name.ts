/**
 * The app's name on the homepage stage: a slab of type standing on the floor, every letter a block of its own
 * (markup: slabHtml; drawing: slab.css).
 *
 * A block only ever turns about the line the name stands on, looked at from straight in front of the name with the eye
 * at floor height, and its reflection is the same block in a flipped box, so the two open and close like a book. The
 * name is stood up as a run of blocks, one after another from one end to the other, each quick up and settling once
 * with its weight; on load from lying on their backs in the dark, from the end away from the phones toward them. The
 * stage then tells the name how much light it stands in (`light`): when the centre phone's glass comes on, its light
 * crosses the name from the phones' end outward (each block's lit drawing comes up as the light reaches it), and the
 * pool of colour on the floor in front of it follows. On a switch the light goes, the standing blocks are toppled in a
 * run, and only once they are flat (the eye is at floor height, so a flat block is edge-on and gone) the next name is
 * stood up from the other side, in the direction of travel. There is one body: a new name is new letters put in it
 * while it is down, so two names are never on stage together, and stepping fast never queues: whatever is wanted when
 * the body is down is what stands up.
 *
 * Nothing here is written every frame: a move is a set of transform and opacity animations made once, when it starts,
 * and left to the browser. What a block's angle is at any moment is known from the same curves, so a move can be
 * turned around from wherever it has got to. Angles are in degrees: 0 upright, negative leaning back, positive
 * leaning toward the audience.
 */
import type { App } from '../../data/apps';
import { appStage } from '../../data/app-stage';
import { NAME_PITCH, nameLetters, nameRise, slabHtml, wallKeep, type NameLetter } from '../../lib/stage-markup';
import { STACKED } from './modes';
import type { NameFit } from './name-fit';

/** A run of blocks: seconds from the first block starting to the last one starting (`run`), and each block's own turn. */
type Run = { run: number; turn: number; carry: number };
/** Standing up on load and on a switch (`carry`: degrees past upright a block swings before it comes back, once), and going down. */
const RISE_LOAD: Run = { run: 0.25, turn: 0.5, carry: 3 }, RISE_SWITCH: Run = { run: 0.1, turn: 0.24, carry: 2.4 }, FALL: Run = { run: 0.06, turn: 0.115, carry: 0 };
/** Seconds the phones' light takes to cross the name, on load and on a switch; and to leave it. */
const WASH_LOAD = 0.32, WASH_SWITCH = 0.24, DOUSE = 0.11;
/** The light's edge is this soft (ems: about two letters, so no letter is ever cut in two by it), and a block's mask
    slides this far to bring it across (the widest block's box is under one em: a clear em, the edge, a solid em). */
const EDGE = 1.15, TRAVEL = 1 + EDGE;
/** The edge is not a ramp but an S: light arriving has no line where it starts or where it is all there (a mask along `deg`). */
const washMask = (deg: number): string => `linear-gradient(${deg}deg, transparent 1em, ${[[0.12, 0.04], [0.25, 0.16], [0.38, 0.34], [0.5, 0.54], [0.62, 0.72], [0.75, 0.87], [0.88, 0.96]].map(([at, alpha]) => `rgba(0, 0, 0, ${alpha}) ${(1 + EDGE * at).toFixed(3)}em`).join(', ')}, #000 ${1 + EDGE}em)`;
/** The eye's distance from the name while a block turns, in name units (the stage's 1440-wide board). */
const EYE = 1300;

type Phase = 'rest' | 'held' | 'fall' | 'rise';

/**
 * Standing up: a decaying swing about upright, so the block starts at once, slows as it comes up, carries a little past
 * and comes back once. `p` runs 0 to 1; the result is the share of the starting angle that is left (negative: carried past).
 */
function swing(p: number, carry: number): number {
  if (p <= 0) return 1;
  if (p >= 1) return 0;
  const ratio = 1.35 + (0.03 - carry / 90) * 11.6;            // decay against swing: 1.35 leaves 3% of a right angle on the far side
  const turn = 4.7 * Math.pow(p, 1.22);                       // to the end of the one return; eased in, as the weight is taken
  return Math.exp(-ratio * turn) * Math.cos(turn) * (1 - p * p * p * p);   // and exactly upright at the end
}
/** Going down: a breath the other way, then gravity. `p` runs 0 to 1; the result is the share of the way down. */
function topple(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return Math.pow(p, 2.2) - 0.022 * Math.sin(Math.PI * Math.pow(p, 0.6)) * Math.pow(1 - p, 3);
}

export class StageName {
  /** How much of the stage's light reaches the name, 0 to 1: the stage sets it every frame. */
  light = 1;
  private lit = true;           // whether that light is on the name
  private index = 0;            // the name in the body now
  private want = 0;             // the name that should stand
  private phase: Phase = 'rest';
  private to = 0;               // the side a fall goes to
  private side = -90;           // the side a rise comes from
  private along = 1;            // the way a run goes through the blocks: 1 from the left end, -1 from the right
  private spec: Run = RISE_SWITCH;
  private total = 0;            // seconds the move takes, first block to last
  private begins: number[] = [];   // each block's start, seconds into the move
  private froms: number[] = [];    // each block's angle when the move began
  private spans: number[] = [];    // each block's own seconds
  private moves: Animation[] = [];
  private lights: Animation[] = [];
  private letters: NameLetter[] = [];
  private slabs: HTMLElement[];
  private blocks: HTMLElement[][] = [];   // per slab: its letters
  /** Stacked (stage.css), the phones stand under the name and their light comes up it. */
  private readonly stacked = window.matchMedia(STACKED);
  private written = '';         // the lines in the body now

  /** `boxes`: the heading and its reflection, each holding the slab. `floor`: what the name puts on the floor (its pool of light, then its contact shadow). */
  constructor(private readonly apps: readonly App[], boxes: readonly HTMLElement[], private readonly fit: NameFit, private readonly floor: readonly HTMLElement[]) {
    this.slabs = boxes.map((box, n) => {
      let el = box.querySelector<HTMLElement>('.slab');
      if (!el) {
        el = document.createElement('span');
        el.className = n ? 'slab is-floor' : 'slab'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = slabHtml(fit.lines(apps[0]));
        box.appendChild(el);
      }
      return el;
    });
    this.written = fit.lines(apps[0]).join('/');
    this.dress();
  }

  /** Puts a name's letters in the body. Only ever called while it cannot be seen, or for a plain cut. */
  private letter(index: number): void {
    this.index = index;
    this.stop(this.moves);
    const lines = this.fit.lines(this.apps[index]), html = slabHtml(lines);
    this.written = lines.join('/');
    for (const el of this.slabs) el.innerHTML = html;
    this.dress();
  }
  private dress(): void {
    const slug = this.apps[this.index].slug, colour = appStage[slug]?.rgb ?? [200, 200, 200], rgb = colour.join(',');
    for (const el of this.slabs) {
      el.style.fontSize = `calc(var(--nu) * ${this.fit.size(slug)})`;
      el.style.setProperty('--name-rgb', rgb);
      el.style.setProperty('--wall', String(wallKeep(colour)));
    }
    for (const el of this.floor) {
      el.style.setProperty('--name-rgb', rgb);
      el.style.setProperty('--name-w', String(Math.round(this.fit.width(slug))));
    }
    this.letters = nameLetters(this.fit.lines(this.apps[this.index]));
    this.blocks = this.slabs.map(el => Array.from(el.querySelectorAll<HTMLElement>('i')));
  }
  private stop(list: Animation[]): void { for (const animation of list.splice(0)) animation.cancel(); }

  /** After the font's measure changed: the name takes its new size. */
  refit(): void {
    // (a window that changed shape can change where the name breaks: then the body is written again, where it stands)
    const lines = this.fit.lines(this.apps[this.index]).join('/');
    if (this.written && lines !== this.written && this.phase === 'rest') this.letter(this.index); else this.dress();
  }

  /** Lays the name on its back, out of sight and unlit, to wait for `raise` (the load sequence). */
  lay(): void {
    this.phase = 'held'; this.stop(this.moves); this.stop(this.lights);
    this.lit = false;
    this.show_(false);
  }
  /** Stands the waiting name up. */
  raise(): void {
    if (this.phase !== 'held') return;
    this.show_(true);
    this.rise(-90, 1, RISE_LOAD);
  }
  /** Everything where it ends up, now. */
  finish(): void {
    this.stop(this.moves); this.stop(this.lights);
    if (this.index !== this.want) this.letter(this.want);
    this.phase = 'rest'; this.lit = true; this.light = 1;
    this.show_(true);
  }
  /** Whether the body is on stage at all, and what it has on the floor with it. */
  private show_(standing: boolean): void {
    for (const el of this.slabs) { el.style.visibility = standing ? '' : 'hidden'; el.classList.toggle('is-unlit', !this.lit); }
    if (this.floor[0]) this.floor[0].style.opacity = standing && this.lit ? '' : '0';
    if (this.floor[1]) this.floor[1].style.opacity = standing ? '' : '0';
  }

  /**
   * Changes the name. 'swap' takes the old one down and stands the new one up (`dir`: 1 going forward through the
   * apps, -1 going back); 'cut' just replaces it.
   */
  show(index: number, motion: 'swap' | 'cut', dir = 1): void {
    this.want = index;
    if (motion === 'cut' || this.phase === 'held') { this.finish(); return; }
    if (this.phase === 'fall') return;                                  // already on its way down: the latest name is the one that stands up
    const t = this.clock();
    if (this.phase === 'rise' && t < 0.07) { this.letter(index); this.rise(this.side, this.along, this.spec); return; }   // barely off the floor and still unreadable: it comes up as the new name
    if (index === this.index && this.phase === 'rest') return;
    // forward: it falls away from the audience; back: toward them. A name caught on its way up goes back down the way it came.
    const angles = this.letters.map((_, i) => this.angle(i, t));
    const caught = this.phase === 'rise' && angles.some(angle => Math.abs(angle) > 8);
    this.fall(angles, caught ? this.side : dir < 0 ? 90 : -90, dir < 0 ? -1 : 1);
  }

  get busy(): boolean { return this.phase === 'fall' || this.phase === 'rise'; }

  /** Seconds into the move, by the browser's own clock for it. */
  private clock(): number {
    const time = this.moves[0]?.currentTime;
    return typeof time === 'number' ? time / 1000 : this.moves.length ? 0 : Infinity;
  }
  /** A block's angle `t` seconds into the move. */
  private angle(i: number, t: number): number {
    if (this.phase === 'rest') return 0;
    if (this.phase === 'held') return this.side;
    const p = (t - this.begins[i]) / this.spans[i];
    return this.phase === 'rise' ? this.froms[i] * swing(p, this.spec.carry) : this.froms[i] + (this.to - this.froms[i]) * topple(p);
  }
  /** Where a block is in a run that goes `along` the name, 0 first to 1 last. */
  private place(i: number, along: number): number { return along > 0 ? this.letters[i].u : 1 - this.letters[i].u; }
  /**
   * A block turned to `angle` about the line the name stands on (its transform's origin is its own foot on that line,
   * slab.css). Each block is looked at from straight in front of itself: its top goes away or comes forward evenly, both
   * sides alike, so it reads as a slab tilting on its foot. (Looked at from one point in front of the middle of the
   * name, the blocks at its ends lean toward that point as they tilt, and a flat letter leaning reads as an italic.)
   */
  private pose(angle: number, eye: number): string { return `perspective(${eye}em) rotateX(${(-angle).toFixed(2)}deg)`; }
  /** Sets every block moving: `curve` gives a block's angle for its own progress 0 to 1. */
  private move(fill: FillMode, curve: (i: number, p: number) => number): void {
    const old = this.moves; this.moves = [];
    const eye = +(EYE / this.fit.size(this.apps[this.index].slug)).toFixed(2);
    const STEPS = 20;
    this.letters.forEach((_, i) => {
      const begin = this.begins[i] / this.total, span = this.spans[i] / this.total;
      const frames: Keyframe[] = [];
      if (begin > 0.0005) frames.push({ offset: 0, transform: this.pose(curve(i, 0), eye) });
      for (let k = 0; k <= STEPS; k++) frames.push({ offset: Math.min(1, begin + span * k / STEPS), transform: this.pose(curve(i, k / STEPS), eye) });
      if (begin + span < 0.9995) frames.push({ offset: 1, transform: this.pose(curve(i, 1), eye) });
      for (const blocks of this.blocks) if (blocks[i]) this.moves.push(blocks[i].animate(frames, { duration: this.total * 1000, fill }));
    });
    for (const animation of old) animation.cancel();
  }

  private rise(side: number, along: number, spec: Run): void {
    this.phase = 'rise'; this.side = side; this.along = along; this.spec = spec;
    this.total = spec.run + spec.turn;
    this.begins = this.letters.map((_, i) => spec.run * this.place(i, along));
    this.spans = this.letters.map(() => spec.turn);
    this.froms = this.letters.map(() => side);
    this.move('backwards', (_, p) => side * swing(p, spec.carry));
    for (const el of this.slabs) el.classList.toggle('is-unlit', !this.lit);
    // the floor takes the weight as the run passes: the shadow under the feet spreads from the end the run starts at,
    // loose while the blocks are still coming up, and is tight and dark once they are down on it
    const contact = this.floor[1];
    if (contact) {
      const land = (spec.run + spec.turn * 0.4) / this.total, first = spec.turn * 0.3 / this.total;
      contact.style.opacity = '';
      contact.style.transformOrigin = `${along > 0 ? 0 : 100}% 50%`;
      this.moves.push(contact.animate([
        { offset: 0, opacity: 0, transform: 'scale(0.05, 2.4)' }, { offset: first, opacity: 0.12, transform: 'scale(0.12, 2.4)' },
        { offset: land, opacity: 0.5, transform: 'scale(1, 2.2)' }, { offset: Math.min(0.98, land + 0.1 / this.total), opacity: 1, transform: 'scale(1, 1)' }, { offset: 1, opacity: 1, transform: 'scale(1, 1)' },
      ], { duration: this.total * 1000, fill: 'backwards' }));
    }
  }
  private fall(angles: number[], to: number, along: number): void {
    this.phase = 'fall'; this.to = to; this.along = along; this.spec = FALL;
    this.froms = angles;
    this.begins = this.letters.map((_, i) => FALL.run * this.place(i, along));
    this.spans = angles.map(angle => Math.max(0.02, FALL.turn * Math.sqrt(Math.abs(to - angle) / 90)));
    this.total = Math.max(...this.begins.map((begin, i) => begin + this.spans[i]));
    this.move('both', (i, p) => angles[i] + (to - angles[i]) * topple(p));
    if (this.lit) this.douse();                                         // the glass beside it is going dark: a block does not go down lit
    const contact = this.floor[1];
    if (contact) { this.moves.push(contact.animate([{ opacity: 1 }, { opacity: 0 }], { duration: this.total * 1000, fill: 'both' })); }
  }

  /**
   * The phones' light reaches the name: it crosses from their end outward with a soft edge, and the floor in front
   * follows. Each block's lit drawing is let through a mask that slides off it once, at the moment the edge passes
   * (a clear part, the edge, then a solid part: the block's box is under the clear part before and the solid one after).
   */
  private strike(): void {
    this.lit = true;
    this.stop(this.lights);
    const wash = this.spec === RISE_LOAD ? WASH_LOAD : WASH_SWITCH, up = this.stacked.matches;
    const lines = this.fit.lines(this.apps[this.index]), slug = this.apps[this.index].slug;
    // how far the edge has to go, in ems: across the name (or up it), and then off the last block
    const span = up ? nameRise(lines.length) : this.fit.width(slug) / this.fit.size(slug), speed = (span + TRAVEL) / wash;
    const image = washMask(up ? 180 : 90), size = up ? `100% ${TRAVEL + 1}em` : `${TRAVEL + 1}em 100%`;
    const from = '0 0', to = up ? `0 ${-TRAVEL}em` : `${-TRAVEL}em 0`;
    const frames: Keyframe[] = [0, 1].map(end => {
      const position = end ? to : from;
      return { maskImage: image, maskSize: size, maskRepeat: 'no-repeat', maskPosition: position, webkitMaskImage: image, webkitMaskSize: size, webkitMaskRepeat: 'no-repeat', webkitMaskPosition: position };
    });
    this.letters.forEach((letter, i) => {
      // where the edge meets the block first: its side by the phones (or its foot)
      const far = up ? letter.up * NAME_PITCH : Math.max(0, span - letter.x - 0.4);
      this.blocks.forEach((blocks, n) => {
        const lit = blocks[i]?.firstElementChild;
        if (!lit) return;
        const duration = TRAVEL / speed * 1000, delay = far / speed * 1000;
        // the floor shows it a moment after the body does, and only the foot of it: there the block's light simply comes up as the edge passes
        if (n) this.lights.push(lit.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration * 0.5, delay: delay + duration * 0.35 + 30, fill: 'backwards' }));
        else this.lights.push(lit.animate(frames, { duration, delay, fill: 'backwards' }));
      });
    });
    for (const el of this.slabs) el.classList.remove('is-unlit');
    const pool = this.floor[0];
    if (pool && this.phase !== 'held') {
      pool.style.opacity = '';
      pool.style.transformOrigin = up ? '50% 0' : '100% 0';
      this.lights.push(pool.animate([{ opacity: 0, transform: up ? 'scale(1, 0.4)' : 'scale(0.5, 1)' }, { opacity: 1, transform: 'scale(1, 1)' }], { duration: wash * 1000, delay: wash * 220, fill: 'backwards', easing: 'cubic-bezier(.3, 0, .35, 1)' }));
    }
  }
  /** The light leaves the name, all at once, as the glass goes dark. */
  private douse(): void {
    this.lit = false;
    this.stop(this.lights);
    for (const blocks of this.blocks) for (const block of blocks) {
      const lit = block.firstElementChild;
      if (lit) this.lights.push(lit.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DOUSE * 1000, fill: 'backwards' }));
    }
    for (const el of this.slabs) el.classList.add('is-unlit');
    const pool = this.floor[0];
    if (pool) { this.lights.push(pool.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DOUSE * 1000, fill: 'backwards' })); pool.style.opacity = '0'; }
  }

  step(_dt: number): void {
    if (this.phase === 'held') return;
    // the light: on once the glass beside it is, off once that is dark
    const on = this.light > (this.lit ? 0.07 : 0.14);
    if (on !== this.lit && (on ? this.phase !== 'fall' : true)) { if (on) this.strike(); else this.douse(); }
    if (this.phase === 'fall' && this.clock() >= this.total - 0.0005) {
      // down and out of sight: the body becomes the next name and comes up from the other side, the way the run was going
      const to = this.to, along = this.along;
      this.letter(this.want);
      this.rise(-to, along, RISE_SWITCH);
    } else if (this.phase === 'rise' && this.clock() >= this.total - 0.0005) {
      this.phase = 'rest';
      this.stop(this.moves);
    }
  }

  /** Nothing is drawn by hand: the moves are the browser's. (The stage calls this every frame it draws.) */
  render(): void { /* see step */ }
}
