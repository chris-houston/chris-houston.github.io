/**
 * How a point of light travels, written twice: once in GLSL, where it runs for every point on
 * every frame, and once in TypeScript, where it runs only at the instant of a switch to find
 * out where each point currently is (that becomes the next journey's starting place).
 *
 * The motion is a pure function of time. Each point stores where it started, where it is
 * going, the velocity it carried in and its own delay; the vertex shader does the rest, so the
 * CPU does no per-point work per frame and buffers are uploaded only when targets change.
 *
 *   mode 0  "fall": before the name forms, dust drops through the beam and rises off the floor.
 *   mode 1  "journey": a burst, one slow whirl that carries everything round and toward the
 *           beam, then a slightly under-damped spring into place.
 *
 * Keep the two implementations in step: the constants below are shared, the formulas mirror
 * each other line for line.
 */

/** Per-point floats: from(x, y, size, alpha), to(x, y, size, alpha), carry(vx, vy, delay, beamRelative). */
export const MOTION_STRIDE = 12;
/** Per-point bytes: colour0(r, g, b, wander), colour1(r, g, b, wander). */
export const COLOUR_STRIDE = 8;

const DRAG = 7;                         // how quickly a point takes up the whirl's velocity
const SPRING_DECAY = 10.74;             // zeta * omega of the settling spring (omega 15.8, zeta 0.68)
const SPRING_FREQ = 11.58;              // omega * sqrt(1 - zeta^2)
const WHIRL = 5.2, WHIRL_FALLOFF = 0.0000125, SWELL = 0.9, SWELL_TIME = 0.4167;
const DRIFT = 190, TURBULENCE = 130;
/** Seconds between the two evaluations used to estimate a point's speed. */
const SPEED_STEP = 0.012;

/** After this long into a journey every point is at rest (to well under a tenth of a unit). */
export const settleTime = (fly: number, ramp: number, maxDelay: number): number => fly + maxDelay + ramp * 0.6 + 0.95;

const f = (n: number): string => (Number.isInteger(n) ? `${n}.` : String(n));

export const FLIGHT_GLSL = `
uniform float uMode, uAge, uTime, uFly, uRamp, uEnergy, uDir, uBurst, uBeamX;
uniform vec2 uCentre, uBurstCentre;

vec2 flight(float t) {
  float ph = aSeed;
  vec2 from = aFrom.xy;
  vec2 to = aTo.xy + vec2(aCarry.w * uBeamX, 0.);
  if (uMode < .5) {
    float beamy = step(ph, .62);
    float c = mix(2.2, 1.1, beamy);
    float e = (1. - exp(-c * t)) / c;
    vec2 p = from + aCarry.xy * e + vec2(0., mix(60., 240., beamy)) * (t - e) / c;
    p.x += sin(from.y * .021 + ph * 40. + t * 2.3) * 34. * (1. - exp(-2. * t)) + (uBeamX - from.x) * beamy * .45 * (1. - exp(-1.2 * t));
    p.y = min(p.y, 0.);
    return p;
  }
  float e = (1. - exp(-${f(DRAG)} * t)) / ${f(DRAG)};
  float air = t - e;
  vec2 rel = from - uCentre;
  float ang = uDir * uEnergy * ${f(WHIRL)} / (1. + dot(rel, rel) * ${f(WHIRL_FALLOFF)}) * air;
  float tc = min(t, ${f(SWELL_TIME)});
  float swell = ${f(SWELL)} * uEnergy * (tc - 1.2 * tc * tc);
  rel *= vec2(exp(swell), exp(swell * .6));
  float cs = cos(ang), sn = sin(ang);
  vec2 q = uCentre + vec2(rel.x * cs - rel.y * sn, rel.x * sn + rel.y * cs);
  q.x += ${f(DRIFT)} * uEnergy * air;
  q += vec2(sin(from.y * .014 + uTime * 2.3 + ph * 1.6), cos(from.x * .012 - uTime * 1.7 + ph * 1.3)) * ${f(TURBULENCE)} * uEnergy * air;
  vec2 d = from - uBurstCentre;
  float push = (160. + 380. * ph) * uEnergy * uBurst;
  vec2 burst = d / (length(d) + 40.) * push * vec2(1., .7) + vec2(uDir * (120. + 200. * ph), -(60. + 160. * fract(ph * 7.3))) * uEnergy * uBurst;
  q += (burst + aCarry.xy) * e;
  float ts = max(t - uFly - aCarry.z, 0.);
  float tau = ts * ts / (ts + uRamp * .6 + .0001);
  float s = 1. - exp(-${f(SPRING_DECAY)} * tau) * (cos(${f(SPRING_FREQ)} * tau) + ${f(SPRING_DECAY / SPRING_FREQ)} * sin(${f(SPRING_FREQ)} * tau));
  vec2 p = mix(q, to, s);
  p.y = min(p.y, max(to.y, 0.));
  return p;
}
/* 0..1: how fast the point is moving right now */
float flightSpeed(vec2 p, float t) {
  vec2 prev = flight(max(t - ${f(SPEED_STEP)}, 0.));
  return min((abs(p.x - prev.x) + abs(p.y - prev.y)) * ${f(0.0011 / SPEED_STEP)}, 1.);
}
`;

/** The uniforms that describe the journey in progress. */
export interface Journey {
  mode: 0 | 1;
  /** Clock time (seconds) when it started. */
  startedAt: number;
  fly: number;
  ramp: number;
  energy: number;
  direction: number;
  burst: 0 | 1;
  centre: [number, number];
  burstCentre: [number, number];
  /** When every point has arrived, in seconds after the start. */
  settlesAfter: number;
}

const fract = (v: number) => v - Math.floor(v);

/** Mirror of the GLSL `flight`: position of point `i` at `t` seconds into the journey. */
export function flightAt(motion: Float32Array, seeds: Float32Array, i: number, journey: Journey, t: number, time: number, beamX: number, out: [number, number]): void {
  const o = i * MOTION_STRIDE, ph = seeds[i];
  const fromX = motion[o], fromY = motion[o + 1], carryX = motion[o + 8], carryY = motion[o + 9];
  const toX = motion[o + 4] + motion[o + 11] * beamX, toY = motion[o + 5];
  if (journey.mode === 0) {
    const beamy = ph <= 0.62 ? 1 : 0, c = beamy ? 1.1 : 2.2, e = (1 - Math.exp(-c * t)) / c;
    out[0] = fromX + carryX * e + Math.sin(fromY * 0.021 + ph * 40 + t * 2.3) * 34 * (1 - Math.exp(-2 * t)) + (beamX - fromX) * beamy * 0.45 * (1 - Math.exp(-1.2 * t));
    out[1] = Math.min(fromY + carryY * e + ((beamy ? 240 : 60) * (t - e)) / c, 0);
    return;
  }
  const { energy, direction, burst } = journey;
  const e = (1 - Math.exp(-DRAG * t)) / DRAG, air = t - e;
  let relX = fromX - journey.centre[0], relY = fromY - journey.centre[1];
  const ang = ((direction * energy * WHIRL) / (1 + (relX * relX + relY * relY) * WHIRL_FALLOFF)) * air;
  const tc = Math.min(t, SWELL_TIME), swell = SWELL * energy * (tc - 1.2 * tc * tc);
  relX *= Math.exp(swell); relY *= Math.exp(swell * 0.6);
  const cs = Math.cos(ang), sn = Math.sin(ang);
  let qx = journey.centre[0] + relX * cs - relY * sn + DRIFT * energy * air;
  let qy = journey.centre[1] + relX * sn + relY * cs;
  qx += Math.sin(fromY * 0.014 + time * 2.3 + ph * 1.6) * TURBULENCE * energy * air;
  qy += Math.cos(fromX * 0.012 - time * 1.7 + ph * 1.3) * TURBULENCE * energy * air;
  const dx = fromX - journey.burstCentre[0], dy = fromY - journey.burstCentre[1], dist = Math.sqrt(dx * dx + dy * dy) + 40;
  const push = (160 + 380 * ph) * energy * burst;
  qx += ((dx / dist) * push + direction * (120 + 200 * ph) * energy * burst + carryX) * e;
  qy += ((dy / dist) * push * 0.7 - (60 + 160 * fract(ph * 7.3)) * energy * burst + carryY) * e;
  const ts = Math.max(t - journey.fly - motion[o + 10], 0), tau = (ts * ts) / (ts + journey.ramp * 0.6 + 0.0001);
  const s = 1 - Math.exp(-SPRING_DECAY * tau) * (Math.cos(SPRING_FREQ * tau) + (SPRING_DECAY / SPRING_FREQ) * Math.sin(SPRING_FREQ * tau));
  out[0] = qx + (toX - qx) * s;
  out[1] = Math.min(qy + (toY - qy) * s, Math.max(toY, 0));
}

/** How far colour, size and alpha have eased toward their targets `t` seconds in (shared with the shader). */
export const easeColour = (t: number): number => 1 - Math.exp(-7 * Math.max(t - 0.06, 0));
export const easeSize = (t: number): number => 1 - Math.exp(-9 * t);
export const easeAlpha = (t: number): number => 1 - Math.exp(-5 * t);

const scratchNow: [number, number] = [0, 0], scratchBefore: [number, number] = [0, 0];

/**
 * Freezes point `source` of one set of buffers as it is right now and writes that as the
 * starting state of point `i` in another (or the same) set: position, carried velocity, size,
 * alpha, colour and wander.
 */
export function captureInto(
  src: { motion: Float32Array; colour: Uint8Array; seeds: Float32Array }, source: number,
  dst: { motion: Float32Array; colour: Uint8Array }, i: number,
  journey: Journey, t: number, time: number, beamX: number,
): void {
  const now = scratchNow, before = scratchBefore;
  flightAt(src.motion, src.seeds, source, journey, t, time, beamX, now);
  const back = Math.min(SPEED_STEP, t);
  let vx = 0, vy = 0;
  if (back > 0.001) {
    flightAt(src.motion, src.seeds, source, journey, t - back, time - back, beamX, before);
    vx = (now[0] - before[0]) / back; vy = (now[1] - before[1]) / back;
    const speed = Math.hypot(vx, vy);
    if (speed > 1500) { vx *= 1500 / speed; vy *= 1500 / speed; }
  }
  const so = source * MOTION_STRIDE, sc = source * COLOUR_STRIDE, o = i * MOTION_STRIDE, c = i * COLOUR_STRIDE;
  const ks = easeSize(t), ka = easeAlpha(t), kc = easeColour(t);
  const size = src.motion[so + 2] + (src.motion[so + 6] - src.motion[so + 2]) * ks;
  const alpha = src.motion[so + 3] + (src.motion[so + 7] - src.motion[so + 3]) * ka;
  const r = src.colour[sc] + (src.colour[sc + 4] - src.colour[sc]) * kc;
  const g = src.colour[sc + 1] + (src.colour[sc + 5] - src.colour[sc + 1]) * kc;
  const b = src.colour[sc + 2] + (src.colour[sc + 6] - src.colour[sc + 2]) * kc;
  const wander = src.colour[sc + 3] + (src.colour[sc + 7] - src.colour[sc + 3]) * ka;
  dst.motion[o] = now[0]; dst.motion[o + 1] = now[1]; dst.motion[o + 2] = size; dst.motion[o + 3] = alpha;
  dst.motion[o + 8] = vx; dst.motion[o + 9] = vy;
  dst.colour[c] = r; dst.colour[c + 1] = g; dst.colour[c + 2] = b; dst.colour[c + 3] = wander;
}
