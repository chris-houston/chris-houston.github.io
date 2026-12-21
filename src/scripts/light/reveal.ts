/**
 * How the name's light comes on and goes off.
 *
 * A point of light never travels. It stands where its letter needs it and is switched: on a
 * change of name the old points go dark as a soft edge passes over them, then the new ones come
 * on behind a second edge, each striking a little hot and cooling to its colour. On load there
 * is nothing to switch off, so the name simply comes on from left to right.
 *
 * Each point stores the instant its old light goes and the instant its new light comes (seconds
 * into the change); the vertex shader does the rest from one uniform, the age of the change, so
 * a frame costs the CPU no per-point work. The same few lines exist in TypeScript only to
 * freeze a change that is interrupted by the next one (`captureInto`). Keep the two in step.
 */

/** Per-point floats: from(x, y, size, alpha), to(x, y, size, alpha), when(off, on). */
export const MOTION_STRIDE = 10;
/** Per-point bytes: colour0(r, g, b, unused), colour1(r, g, b, unused). */
export const COLOUR_STRIDE = 8;

/** A point coming on starts at this share of its size. */
const SMALL = 0.8;
/** How quickly the heat of the strike cools, per second. */
const COOLING = 4;
/** Seconds after the last point has come on until its heat has gone. */
const COOL_TIME = 1;

const f = (n: number): string => (Number.isInteger(n) ? `${n}.` : String(n));

/**
 * Declares `lit()`: sets the point's place, size, alpha and colour for the current age, and
 * returns the heat of a point that has just come on (1 at the strike, cooling to 0).
 */
export const REVEAL_GLSL = `
uniform float uAge, uOffFade, uOnFade;
float lit(out vec2 p, out float size, out float alpha, out vec3 colour) {
  float since = uAge - aWhen.y;
  float on = step(0., since);
  float k = clamp(since / uOnFade, 0., 1.); k = k * k * (3. - 2. * k);
  float o = clamp((uAge - aWhen.x) / uOffFade, 0., 1.); o = 1. - o * o * (3. - 2. * o);
  p = mix(aFrom.xy, aTo.xy, on);
  size = mix(aFrom.z, aTo.z * (${f(SMALL)} + ${f(1 - SMALL)} * k), on);
  alpha = mix(aFrom.w * o, aTo.w * k, on);
  colour = mix(aColour0, aColour1, on);
  return on * exp(-${f(COOLING)} * since);
}
`;

/** The uniforms that describe the change in progress. */
export interface Change {
  /** Clock time (seconds) when it started. */
  startedAt: number;
  /** Seconds a point takes to go dark, and to come on. */
  offFade: number;
  onFade: number;
  /** When every point is on and cool, in seconds after the start. */
  settlesAfter: number;
}

export const settleTime = (lastOn: number, onFade: number): number => lastOn + onFade + COOL_TIME;

const smooth = (v: number): number => { const t = v < 0 ? 0 : v > 1 ? 1 : v; return t * t * (3 - 2 * t); };

/**
 * Freezes point `source` of one set of buffers as it looks `age` seconds into `change` and
 * writes that as the starting state of point `i` in another (or the same) set.
 */
export function captureInto(
  src: { motion: Float32Array; colour: Uint8Array }, source: number,
  dst: { motion: Float32Array; colour: Uint8Array }, i: number,
  change: Change, age: number,
): void {
  const so = source * MOTION_STRIDE, sc = source * COLOUR_STRIDE, o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
  const since = age - src.motion[so + 9];
  if (since >= 0) {
    const k = smooth(since / change.onFade);
    dst.motion[o] = src.motion[so + 4]; dst.motion[o + 1] = src.motion[so + 5];
    dst.motion[o + 2] = src.motion[so + 6] * (SMALL + (1 - SMALL) * k); dst.motion[o + 3] = src.motion[so + 7] * k;
    dst.colour[c] = src.colour[sc + 4]; dst.colour[c + 1] = src.colour[sc + 5]; dst.colour[c + 2] = src.colour[sc + 6];
  } else {
    dst.motion[o] = src.motion[so]; dst.motion[o + 1] = src.motion[so + 1]; dst.motion[o + 2] = src.motion[so + 2];
    dst.motion[o + 3] = src.motion[so + 3] * (1 - smooth((age - src.motion[so + 8]) / change.offFade));
    dst.colour[c] = src.colour[sc]; dst.colour[c + 1] = src.colour[sc + 1]; dst.colour[c + 2] = src.colour[sc + 2];
  }
}
