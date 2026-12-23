/**
 * The app's name on the homepage stage: its icon at the height of the text, and the name in flat lettering beside it,
 * standing on the floor (markup: lib/flat-name.ts).
 *
 * When another app is chosen its icon dips in its place in the dock, jumps out of it, turns over once in the air and
 * lands beside the name, squashing with its weight; the name follows it out of the same place along the same arc, as
 * one block that bends: small at first, the end nearest its landing place leading, straightening as it comes down. The
 * old icon and the old name sink into the floor as this starts. The stage changes with the landing: it reads `eta`, the
 * seconds until the icon is down, and swaps the light, the phones and the copy on it.
 *
 * Every pose is a function of the seconds since the app was chosen, so nothing drifts and nothing is queued: choosing
 * again lets go of a name still in the air (it fades where it is) and sends the next one. Lengths are the drawing's
 * design pixels, scaled as the name itself is.
 */
import type { App } from '../../data/apps';
import { appStage } from '../../data/app-stage';
import { ICON_GAP, lockupHtml, lockupWidth, shapeOf } from '../../lib/flat-name';
import type { NameFit } from './name-fit';
import { clamp, lerp } from './spring';

/** Seconds from the choice: the icon leaves the dock, and lands; a new icon comes up in its place there; everything is still. */
const TAKEOFF = 0.14, LANDING = 0.62, REFILL = 0.72, STILL = 1.55;
/** Seconds a letter is in the air, and the first and last moments one leaves. */
const FLIGHT = 0.56, LEAVE = 0.23, SPREAD = 0.13, ALL_DOWN = LEAVE + SPREAD + FLIGHT;
/** Seconds the old icon and one old letter take to sink, and how fast that wave runs along the name (design pixels a second). */
const SINK_ICON = 0.26, SINK_LETTER = 0.27, SINK_SPEED = 3600, SINK_ALL = 0.6;
/** Seconds a name caught in the air takes to go. */
const LET_GO = 0.14;
/** The arcs' heights in design pixels; where the way is long (stacked, over the phones) a share of the way instead, so both still come down onto the floor. */
const ICON_ARC = 235, NAME_ARC = 190, ICON_ARC_SHARE = 0.37, NAME_ARC_SHARE = 0.32;

const seg = (t: number, from: number, to: number): number => clamp((t - from) / (to - from), 0, 1);
const smooth = (v: number): number => v * v * (3 - 2 * v);
/** A knock that dies away. */
const jolt = (t: number, decay: number, rate: number): number => (t <= 0 ? 0 : Math.exp(-decay * t) * Math.sin(rate * t));
const px = (v: number): string => v.toFixed(2);

/** Where an icon stands in the dock, in the stage's pixels: its middle, its foot, and its size. */
export type Slot = { x: number; foot: number; size: number };
/** What the stage tells the name about itself: the lockup's left edge and the floor it stands on, and a design pixel, in the stage's pixels. */
export type NameGround = { left: number; floor: number; unit: number };
/** What the name puts on the floor: its pool of light and its contact shadow; and, as it lands, a wave of light along the floor and a flash behind the icon. */
export type NameFloor = { pool: HTMLElement; contact: HTMLElement; wave: HTMLElement; flash: HTMLElement };

type Part = { els: (HTMLElement | SVGElement)[]; x: number; up: number; width: number; height: number };
type Body = {
  index: number; phase: 'rest' | 'fly' | 'sink' | 'gone'; t: number;
  roots: HTMLElement[]; icon: Part; letters: Part[]; e: number; from: Slot | null; hidden: boolean;
};

export class StageName {
  private body: Body;                          // the name that stands, or is on its way
  private leaving: Body[] = [];
  private slots = new Map<number, { t: number; from: number }>();   // dock places whose icon has jumped
  private thrown: Slot | null = null;
  private held = false;
  private glow = 1;                            // the pool of light and the shadow under the name

  /** `boxes`: the heading and its reflection. `slotOf`: where an app's icon stands in the dock now. */
  constructor(private readonly apps: readonly App[], private readonly boxes: readonly HTMLElement[], private readonly fit: NameFit,
    private readonly floor: NameFloor, private readonly ground: () => NameGround, private readonly slotOf: (index: number) => Slot) {
    this.body = this.adopt(0, boxes.map(box => box.querySelector<HTMLElement>('.lockup')!));
    this.dressFloor();
  }

  private adopt(index: number, roots: HTMLElement[]): Body {
    const slug = this.apps[index].slug, shape = shapeOf(slug), e = this.ground().unit * this.fit.scale(slug);
    for (const root of roots) root.style.fontSize = `${(100 * e).toFixed(3)}px`;
    const letters = roots.map(root => Array.from(root.querySelectorAll<SVGElement>('.flat-letter')));
    return {
      index, roots, e, phase: 'rest', t: 0, from: null, hidden: false,
      icon: { els: roots.map(root => root.querySelector<HTMLElement>('.lockup-icon')!), x: shape.height / 2 * e, up: 0, width: shape.height * e, height: shape.height * e },
      letters: shape.letters.map(([, middle, up, width, height], i) => ({
        els: letters.map(list => list[i]), x: (shape.height + ICON_GAP + middle) * e, up: up * e, width: width * e, height: height * e,
      })),
    };
  }
  private make(index: number): Body {
    const app = this.apps[index], html = lockupHtml(app.slug, app.icon), rgb = (appStage[app.slug]?.rgb ?? [200, 200, 200]).join(',');
    return this.adopt(index, this.boxes.map(box => {
      const root = document.createElement('span');
      root.className = 'lockup'; root.setAttribute('aria-hidden', 'true');
      root.style.setProperty('--name-rgb', rgb);
      root.innerHTML = html;
      box.appendChild(root);
      return root;
    }));
  }
  private drop(body: Body): void { body.phase = 'gone'; for (const root of body.roots) root.remove(); }
  private dressFloor(): void {
    const slug = this.apps[this.body.index].slug, rgb = (appStage[slug]?.rgb ?? [200, 200, 200]).join(',');
    for (const el of Object.values(this.floor)) el.style.setProperty('--name-rgb', rgb);
    for (const el of [this.floor.pool, this.floor.contact]) el.style.setProperty('--name-w', String(Math.round(this.fit.width(slug))));
  }

  /** The icon chosen last has not left its place yet. */
  get waiting(): boolean { return this.body.phase === 'fly' && this.body.t < TAKEOFF; }
  /** Seconds until the icon on its way is down; 0 when none is. */
  get eta(): number { return this.held ? Infinity : this.body.phase === 'fly' ? Math.max(0, LANDING - this.body.t) : 0; }
  get busy(): boolean { return this.body.phase === 'fly' || this.leaving.length > 0 || this.slots.size > 0 || (!this.held && this.glow < 1); }

  /** How an app's place in the dock looks while its icon is out: how far it is pressed down (design pixels), and its size. */
  slot(index: number): { dip: number; size: number } {
    const slot = this.slots.get(index);
    if (!slot) return { dip: 0, size: 1 };
    if (slot.t < TAKEOFF) return { dip: 7 * Math.sin(Math.PI * slot.t / TAKEOFF), size: lerp(slot.from, 1, smooth(slot.t / TAKEOFF)) };
    const back = slot.t - REFILL;
    return { dip: 0, size: back <= 0 ? 0 : 1 - Math.exp(-11 * back) * Math.cos(16 * back) };
  }

  /** Changes the name: 'swap' sends the new one out of the dock (or from where a finger let go of it, `from`), 'cut' just replaces it. */
  show(index: number, motion: 'swap' | 'cut', from: Slot | null = null): void {
    this.thrown = from;
    const old = this.body;
    if (motion === 'cut') { this.finish(); if (old.index !== index) { this.drop(this.body); this.body = this.make(index); this.dressFloor(); } return; }
    let t = 0;
    if (old.phase === 'fly' && old.t < TAKEOFF) {         // not off yet: the new choice goes in its place, on time, so fast choices still show names
      t = old.t; this.drop(old); this.slots.delete(old.index);
    } else {
      old.phase = 'sink';
      old.hidden = old.t > 0 && old.t < ALL_DOWN;       // caught in the air: it fades where it is
      if (!old.hidden) this.pose(old, STILL);
      this.leaving.push(old);
      old.from = null; old.t = 0;
      while (this.leaving.length > 2) this.drop(this.leaving.shift()!);
    }
    this.fly(index, t);
  }
  private fly(index: number, t = 0): void {
    this.slots.set(index, { t, from: clamp(this.slot(index).size, 0, 1) });
    this.body = this.make(index);
    this.body.phase = 'fly'; this.body.t = t;
    for (const root of this.body.roots) { root.classList.add('is-moving'); root.style.visibility = 'hidden'; }
  }

  /** Takes the name off the stage, to wait for `raise` (the load sequence). */
  lay(): void { this.held = true; this.glow = 0; for (const root of this.body.roots) root.style.visibility = 'hidden'; }
  /** Sends the waiting name out of the dock. */
  raise(): void {
    if (!this.held) return;
    this.held = false;
    const index = this.body.index;
    this.drop(this.body);
    this.fly(index);
  }
  /** Everything where it ends up, now. */
  finish(): void {
    this.held = false; this.glow = 1;
    for (const body of this.leaving.splice(0)) this.drop(body);
    this.slots.clear();
    this.land();
    this.dressFloor();
  }
  private land(): void {
    const body = this.body;
    body.phase = 'rest'; body.t = 0;
    for (const part of [body.icon, ...body.letters]) for (const el of part.els) el.style.transform = '';
    for (const root of body.roots) { root.style.visibility = ''; root.classList.remove('is-moving'); }
  }
  /** The stage changed size: everything lands, and the name takes its new one. */
  refit(): void {
    if (this.held) { this.body = this.adopt(this.body.index, this.body.roots); return; }
    this.finish();
    this.body = this.adopt(this.body.index, this.body.roots);
  }

  step(dt: number): void {
    if (this.held) return;
    for (const [index, slot] of this.slots) { slot.t += dt; if (slot.t > STILL) this.slots.delete(index); }
    this.leaving = this.leaving.filter(body => {
      body.t += dt;
      if (body.t < (body.hidden ? LET_GO : SINK_ALL)) return true;
      this.drop(body);
      return false;
    });
    const body = this.body;
    if (body.phase !== 'fly') { this.glow = 1; return; }
    const before = body.t;
    body.t += dt;
    if (before < TAKEOFF && body.t >= TAKEOFF) { body.from = this.thrown ?? this.slotOf(body.index); for (const root of body.roots) root.style.visibility = ''; }
    if (body.t < LANDING) this.glow = Math.min(this.glow, 1 - seg(body.t, 0.02, 0.24));
    else { if (before < LANDING) this.dressFloor(); this.glow = seg(body.t, LANDING, LANDING + 0.3); }
    if (body.t >= STILL) this.land();
  }

  /** Writes a part's pose: its foot at (x, y) in the lockup's own pixels (y up is negative, 0 the floor), turned and scaled about that foot. */
  private put(part: Part, x: number, y: number, turn: number, sx: number, sy = sx): void {
    const value = `translate3d(${px(x - part.x)}px,${px(y + part.up)}px,0) rotate(${turn.toFixed(4)}rad) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    for (const el of part.els) el.style.transform = value;
  }
  private pose(body: Body, t: number): void {
    const { icon, letters, from, e } = body, { left, floor } = this.ground();
    if (!from) return;
    const slotX = from.x - left, way = Math.max(0, from.foot - floor);
    // the icon: out of the dock, once over, and down
    if (t < LANDING) {
      const u = seg(t, TAKEOFF, LANDING), size = lerp(from.size, icon.width, smooth(u)), turn = -2 * Math.PI * u, half = size / 2;
      const rise = way + half, arc = Math.max(ICON_ARC * e, ICON_ARC_SHARE * rise);
      // (where the dock is at the screen's edge, its corners keep off that edge as it turns)
      const reach = half * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn)));
      const x = Math.max(lerp(slotX, icon.x, u), reach + 4 - left), y = lerp(way - from.size / 2, -icon.height / 2, u) - 4 * arc * u * (1 - u);
      this.put(icon, x - Math.sin(turn) * half, y + Math.cos(turn) * half, turn, size / icon.width);
    } else {
      const j = jolt(t - LANDING, 9, 21) * 0.2;
      this.put(icon, icon.x, 0, 0, 1 + j * 0.75, 1 - j);
    }
    // the name: one block that bends, its middle on the arc
    const x0 = icon.width + ICON_GAP * e, end = lockupWidth(shapeOf(this.apps[body.index].slug)) * e, middle = (x0 + end) / 2;
    const start = way - 10 * e, away = slotX - middle, k = clamp(away / (220 * e), -1, 1);
    // (the further it has to go, the faster, and the closer together its letters leave, so it stays one name)
    const stagger = SPREAD * Math.min(1, 250 * e / Math.max(1, Math.abs(away), start * 0.9)), arc = Math.max(NAME_ARC * e, NAME_ARC_SHARE * start);
    // flying up a phone's screen it turns less and is level sooner: the copy is close above it
    const steep = clamp((start / e - 200) / 300, 0, 1), bend = lerp(0.6, 0.2, steep), level = lerp(1, 0.8, steep);
    for (const letter of letters) {
      const along = (letter.x - x0) / (end - x0), leave = LEAVE + stagger * (k >= 0 ? along * k : (1 - along) * -k), u = seg(t, leave, leave + FLIGHT);
      if (u < 1) {
        const size = lerp(0.16, 1, smooth(Math.min(1, u * 1.06))), turn = bend * k * Math.cos(Math.PI * Math.min(1, u * 1.15)) * (1 - smooth(seg(u, 0.6 * level, level)));
        const side = (letter.x - middle) * size, up = letter.up * size, cos = Math.cos(turn), sin = Math.sin(turn);
        // it comes down beside the icon, never across it
        const x = lerp(slotX, middle, u) + side * cos + up * sin, clear = icon.width + 12 * e + (letter.x - x0) * size;
        this.put(letter, x + Math.max(0, clear - x) * smooth(seg(u, 0.3, 0.62)), lerp(start, 0, u) - 4 * arc * u * (1 - u) + side * sin - up * cos, turn, u > 0 ? size : 0);
      } else {
        const j = jolt(t - leave - FLIGHT, 12, 23) * 0.12;
        this.put(letter, letter.x, -letter.up * (1 - j), 0, 1 + j * 0.5, 1 - j);
      }
    }
  }
  private sink(body: Body): void {
    const { icon, letters, t, e } = body;
    if (body.hidden) { for (const root of body.roots) root.style.opacity = px(1 - t / LET_GO); return; }
    this.put(icon, icon.x, (icon.height + 6 * e) * Math.pow(seg(t, 0, SINK_ICON), 2.2), 0, 1);
    const x0 = icon.width + ICON_GAP * e;
    for (const letter of letters) {
      const begin = 0.03 + (letter.x - x0) / (SINK_SPEED * e);
      this.put(letter, letter.x, -letter.up + (icon.height + 8 * e) * Math.pow(seg(t, begin, begin + SINK_LETTER), 2.1), 0, 1);
    }
  }

  private lastGlow = -1;
  render(): void {
    for (const body of this.leaving) {
      for (const root of body.roots) root.classList.add('is-moving', ...(body.hidden ? [] : ['is-sinking']));
      this.sink(body);
    }
    const body = this.body, { pool, contact, wave, flash } = this.floor;
    if (body.phase === 'fly' && body.t >= TAKEOFF) this.pose(body, body.t);
    if (this.glow !== this.lastGlow) { this.lastGlow = this.glow; pool.style.opacity = contact.style.opacity = px(this.glow); }
    // the landing: a wave of the app's colour runs out along the floor, and the air behind the icon flashes
    const since = body.phase === 'fly' ? body.t - LANDING : 0, on = since > 0;
    wave.style.display = flash.style.display = on ? '' : 'none';
    if (!on) return;
    const { left, floor, unit } = this.ground(), x = left + body.icon.x;
    wave.style.transform = `translate3d(${px(x)}px,${px(floor)}px,0) scale(${((1350 * since * unit + 30 * unit) / 500).toFixed(4)},${((1350 * since * unit + 30 * unit) / 5000).toFixed(4)})`;
    wave.style.opacity = (0.5 * Math.exp(-4.2 * since)).toFixed(3);
    flash.style.transform = `translate3d(${px(x)}px,${px(floor - body.icon.height / 2)}px,0) scale(${body.e.toFixed(4)})`;
    flash.style.opacity = (0.22 * Math.exp(-5 * since)).toFixed(3);
  }
}
