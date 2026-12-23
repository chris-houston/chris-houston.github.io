/**
 * How the support page's big icon arrives. Daily Llama's icon comes up out of the floor, crouches, jumps and turns over
 * once; at the top the other twelve burst out from behind it into their places, and the whole shape falls and lands with
 * its weight. The reflection does the same. (scripts/big-icon.ts starts it and ends it early; support.css: .is-arriving.)
 *
 * The motion is worked out here once, a frame at a time, and played by the browser. Every length is in percent of the
 * icon, whose lower edge, 100, is the floor.
 */
import { TILES, tileBox, tileRadius } from '../lib/big-icon';

/** When each thing happens, in ms. */
const CROUCH = 190, JUMP = 330, BURST = 600, TOP = 900, FALL = 935, LAND = 1095, STILL = 1500;
const FRAME = 1000 / 60;
/** The hero as it stands on the floor, and the whole shape while it is in the air, beside their size at rest. */
const STANDING = .6, ALOFT = .9;
/** How low the hero crouches. */
const LOW = .24;
/** An app icon's own corner, in percent of its size (as --radius-icon). */
const CORNER = 23;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const smooth = (share: number) => { const s = clamp(share); return s * s * (3 - 2 * s); };
/** 0 to 1, a little past it and back. */
const past = (share: number) => 1 + 2.1 * (share - 1) ** 3 + 1.1 * (share - 1) ** 2;
/** Up from 0 to 1 on a stiff spring, which goes a little past it. */
const spring = (ms: number) => 1 - Math.exp(-ms * .016) * (Math.cos(ms * .014) + 1.15 * Math.sin(ms * .014));

/** Where an icon is: its middle, its turn in degrees and its size beside the one it has at rest. */
type Pose = { x: number; y: number; turn: number; width: number; height: number };

const tiles = TILES.map((place, index) => {
  const { x, y, size } = tileBox(place), outer = (left: boolean, top: boolean) => (left ? x < 1 : x + size > 99) && (top ? y < 1 : y + size > 99);
  return {
    size, x: x + size / 2, y: y + size / 2,
    // in its place it has the shape's own corner where it lies in one (and beside that, no more than there is room for)
    corners: [outer(true, true), outer(false, true), outer(false, false), outer(true, false)].map(isOuter => isOuter ? CORNER / size * 100 : Math.min(tileRadius(place), 100 - CORNER / size * 100)),
    // the burst turns each of them its own way
    spin: (((index * 7) % 13) / 12 - .5) * 150
  };
});
const hero = tiles[0];
type Tile = typeof hero;
/** A tile's place in the shape while that is in the air: a little smaller, and clear of the floor and of the header. */
const aloft = (tile: Tile) => ({ x: 50 + (tile.x - 50) * ALOFT, y: 44 + (tile.y - 50) * ALOFT });

function heroPose(ms: number): Pose {
  const half = hero.size / 2 * STANDING;
  if (ms < JUMP) {
    const crouch = LOW * smooth((ms - CROUCH) / 110);
    return { x: 50, y: 100 - half * (1 - crouch) + 34 * Math.max(0, 1 - spring(ms)), turn: 0, width: STANDING * (1 + crouch * .6), height: STANDING * (1 - crouch) };
  }
  // out of the crouch into a stretch, which goes as it flies
  const crouch = mix(LOW, -.12, smooth((ms - JUMP) / 110)) * (1 - smooth((ms - JUMP - 90) / 170));
  const share = clamp((ms - JUMP) / (TOP - JUMP)), top = aloft(hero), size = mix(STANDING, ALOFT, smooth(share / .85));
  return {
    x: mix(50, top.x, smooth(share)), y: mix(100 - half * (1 - LOW), top.y, 1 - (1 - share) ** 2.3),
    turn: 360 * smooth(share / .94), width: size * (1 + crouch * .6), height: size * (1 - crouch)
  };
}

/** When the tile leaves the hero: the nearest first. */
const leaves = (tile: Tile) => tile === hero ? 0 : BURST + Math.hypot(tile.x - hero.x, tile.y - hero.y) * 1.1;

function pose(tile: Tile, ms: number): Pose {
  let at: Pose;
  if (tile === hero) at = heroPose(Math.min(ms, TOP));
  else {
    const share = clamp((ms - leaves(tile)) / 320), out = past(share), from = heroPose(leaves(tile)), to = aloft(tile), size = mix(.35, ALOFT, Math.min(1.03, out));
    at = { x: mix(from.x, to.x, out), y: mix(from.y, to.y, out), turn: tile.spin * (1 - smooth(share)), width: size, height: size };
  }
  if (ms <= FALL) return at;
  const fall = clamp((ms - FALL) / (LAND - FALL)) ** 2, since = ms - LAND;
  at = { x: mix(at.x, tile.x, fall), y: mix(at.y, tile.y, fall), turn: at.turn, width: mix(at.width, 1, fall), height: mix(at.height, 1, fall) };
  if (since <= 0) return at;
  // the blow presses the whole shape against the floor; it springs back, once clear of it, and is still
  const press = .07 * Math.exp(-since * .011) * Math.sin(since * .03), wide = 1 + press * .55;
  const hop = since > 105 && since < 230 ? 1.4 * Math.sin(Math.PI * (since - 105) / 125) : 0;
  return { x: 50 + (at.x - 50) * wide, y: 100 - (100 - at.y) * (1 - press) - hop, turn: 0, width: wide, height: 1 - press };
}

/** Plays the arrival on every drawing of the icon at once. Calling what it returns puts everything in its place at once. */
export function burst(drawings: readonly (readonly HTMLElement[])[], after: () => void): () => void {
  const count = Math.round(STILL / FRAME), timing: KeyframeAnimationOptions = { duration: STILL, fill: 'both' };
  const animations = tiles.flatMap((tile, index) => {
    const from = leaves(tile), arrives = tile === hero ? TOP - 80 : from + 190;
    const frames = Array.from({ length: count + 1 }, (_, frame): Keyframe => {
      const ms = frame * STILL / count, { x, y, turn, width, height } = pose(tile, ms);
      return {
        opacity: ms >= from ? 1 : 0,
        transform: `translate(${((x - tile.x) / tile.size * 100).toFixed(2)}%, ${((y - tile.y) / tile.size * 100).toFixed(2)}%) rotate(${turn.toFixed(2)}deg) scale(${width.toFixed(4)}, ${height.toFixed(4)})`
      };
    });
    // apart from the rest, which can then run without the page's own thread
    const corners = [{ borderRadius: `${CORNER}%` }, { borderRadius: tile.corners.map(corner => `${corner.toFixed(2)}%`).join(' ') }];
    return drawings.flatMap(drawing => [
      drawing[index].animate(frames, timing),
      drawing[index].animate(corners, { duration: 140, delay: arrives, easing: 'ease-in-out', fill: 'both' })
    ]);
  });
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    for (const animation of animations) animation.cancel();
    after();
  };
  void Promise.allSettled(animations.map(animation => animation.finished)).then(end);
  return end;
}
