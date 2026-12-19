/**
 * WebGL for the name made of light: one program, three buffers, up to four passes of points.
 * Everything per-point happens in the vertex shader (see motion.ts); this file only uploads
 * buffers when targets change and sets a handful of uniforms per frame.
 */
import { COLOUR_STRIDE, FLIGHT_GLSL, MOTION_STRIDE, type Journey } from './motion';

const VERTEX_SHADER = `
attribute vec4 aFrom, aTo, aCarry, aColour0, aColour1;
attribute float aSeed;
uniform vec2 uResolution, uOrigin;
uniform float uUnit, uSweep, uPass, uFade, uDot, uMoving, uSpillGain, uPointerRadius, uScroll;
uniform vec3 uPointer;      /* x, y, strength */
uniform vec4 uPointerTrail; /* lagging x, y and the pointer's velocity */
varying vec4 vColour;
varying float vRadius, vSoft, vAdditive;
${FLIGHT_GLSL}
void main() {
  float t = uAge;
  vec2 p = flight(t);
  float speed = uMoving > .5 ? flightSpeed(p, t) : 0.;
  float ph = aSeed * 6.2831853;
  float w = mix(aColour0.a, aColour1.a, 1. - exp(-5. * t));
  vec3 base = mix(aColour0.rgb, aColour1.rgb, 1. - exp(-7. * max(t - .06, 0.)));
  float size = mix(aFrom.z, aTo.z, 1. - exp(-9. * t));
  float alpha = mix(aFrom.w, aTo.w, 1. - exp(-5. * t));

  if (uPointer.z > .01) {                                                          /* the pointer: push, swirl, and a little drag-along */
    vec2 centre = mix(uPointer.xy, uPointerTrail.xy, fract(aSeed * 13.7) * .85);
    vec2 d = p - centre; float dist = length(d) + .001;
    float push = max(0., 1. - dist / uPointerRadius); push = push * push * uPointer.z;
    vec2 n = d / dist;
    p += (n + vec2(-n.y, n.x) * .38) * push * 44. + uPointerTrail.zw * .03 * push;
    speed = min(1., speed + push * .5);
  }

  float gone = 0.;
  if (uScroll > .001) {                                                            /* the page scrolls on: the name lets go and pours down, point by point */
    float lag = fract(aSeed * 5.31);
    gone = clamp(uScroll * 2.5 - lag * 1.15, 0., 1.); gone = gone * gone * (3. - 2. * gone);
    float drop = gone * gone * (360. + 620. * fract(aSeed * 9.17));
    p.x += sin(ph * 3. + drop * .011) * 46. * gone + (aSeed - .5) * 150. * gone * gone;
    p.y += drop;
    speed = max(speed, gone * (1. - gone) * 3.2);
  }

  p += vec2(sin(uTime * .83 + ph * 3.), cos(uTime * .61 + ph * 5.)) * (.13 + w * 11.);   /* everything breathes; dust wanders */
  float twinkle = .5 + .5 * sin(uTime * (1.1 + aSeed * 2.4) + ph * 7.);
  float sweep = exp(-pow((p.x + p.y * .5 - uSweep) / 52., 2.)) * (1. - w);          /* the light that travels over the letters */
  vec3 colour = base * (.88 + .12 * twinkle); colour = mix(colour, vec3(1.), sweep * .62 + speed * .12);
  float d = size * mix(uDot, 1., w) * (1. + sweep * .14 + speed * .25);
  float a = alpha * mix(1., .2 + .8 * twinkle, w) * uFade * (1. - .55 * gone);
  float additive = clamp(speed * .9 + w, 0., 1.);
  float soft = 0.;
  if (uPass > .5 && uPass < 1.5) {                                                 /* floor reflection */
    float h = max(-p.y, 0.); p.y = h; float fall = clamp(1. - h / 128., 0., 1.); a *= .36 * fall * fall * (1. - gone); d *= 1.35; soft = .75;
  } else if (uPass > 1.5 && uPass < 2.5) {                                         /* bloom */
    d = d * 5. + 9.; a *= .05 * (1. - .8 * w); soft = 1.; additive = 1.;
  } else if (uPass > 2.5) {                                                        /* spill on the floor */
    float h = max(-p.y, 0.); p.y = 2. + h * .10; p.x += sin(ph * 9.) * 14.; d = 66.; a *= .017 * uSpillGain * clamp(1. - h / 330., 0., 1.) * (1. - w) * (1. - gone); soft = 1.; additive = 1.;
  }
  vec2 px = uOrigin + p * uUnit; float diameter = d * uUnit;
  gl_Position = vec4(px.x / uResolution.x * 2. - 1., 1. - px.y / uResolution.y * 2., 0., 1.);
  gl_PointSize = diameter + 2.; vRadius = diameter * .5; vSoft = soft; vAdditive = additive; vColour = vec4(colour, a);
}`;

const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 vColour;
varying float vRadius, vSoft, vAdditive;
void main() {
  float r = length(gl_PointCoord - .5) * (vRadius * 2. + 2.);
  float hard = clamp(vRadius - r + .5, 0., 1.);
  float q = clamp(1. - r / max(vRadius, .001), 0., 1.);
  float a = vColour.a * mix(hard, q * q, vSoft);
  gl_FragColor = vec4(vColour.rgb * a, a * (1. - vAdditive));
}`;

const UNIFORMS = ['uResolution', 'uOrigin', 'uUnit', 'uSweep', 'uPass', 'uFade', 'uDot', 'uMoving', 'uSpillGain', 'uPointerRadius', 'uScroll', 'uPointer', 'uPointerTrail',
  'uMode', 'uAge', 'uTime', 'uFly', 'uRamp', 'uEnergy', 'uDir', 'uBurst', 'uBeamX', 'uCentre', 'uBurstCentre'] as const;
type UniformName = (typeof UNIFORMS)[number];
const ATTRIBUTES = ['aFrom', 'aTo', 'aCarry', 'aColour0', 'aColour1', 'aSeed'] as const;

export interface FrameUniforms {
  /** Canvas pixels. */
  width: number; height: number;
  /** Canvas pixels of the name's origin (left edge, floor line), and per design unit. */
  originX: number; originY: number; unit: number;
  beamX: number;
  time: number; age: number; moving: boolean;
  fade: number; sweep: number;
  /** 0..1: how far the hero has scrolled away; the points let go of the name and pour down. */
  scroll: number;
  pointer: { x: number; y: number; strength: number; trailX: number; trailY: number; vx: number; vy: number; radius: number };
  /** 0..1 strength of the optional passes; 0 skips the pass altogether. */
  bloom: number; reflection: number;
}

export class LightRenderer {
  private uniforms = {} as Record<UniformName, WebGLUniformLocation | null>;
  private motionBuffer: WebGLBuffer | null = null;
  private colourBuffer: WebGLBuffer | null = null;
  private seedBuffer: WebGLBuffer | null = null;
  private count = 0;

  constructor(private readonly gl: WebGLRenderingContext) { this.init(); }

  /** Compiles the program and resets GL state. Also called after a restored context. */
  init(): void {
    const gl = this.gl;
    const compile = (type: number, source: string): WebGLShader => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader allocation failed');
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compile failed');
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new Error('Program allocation failed');
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    ATTRIBUTES.forEach((name, location) => gl.bindAttribLocation(program, location, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Program link failed');
    gl.useProgram(program);
    for (const name of UNIFORMS) this.uniforms[name] = gl.getUniformLocation(program, name);
    this.motionBuffer = gl.createBuffer(); this.colourBuffer = gl.createBuffer(); this.seedBuffer = gl.createBuffer();
    this.count = 0;
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // premultiplied; a point's alpha term decides how additive it is
    gl.clearColor(0, 0, 0, 0);
  }

  /** Uploads every per-point buffer. Called when targets change, never per frame. */
  upload(motion: Float32Array, colour: Uint8Array, seeds: Float32Array): void {
    const gl = this.gl, count = seeds.length, resized = count !== this.count;
    this.count = count;
    const floatBytes = Float32Array.BYTES_PER_ELEMENT, stride = MOTION_STRIDE * floatBytes;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.motionBuffer);
    if (resized) gl.bufferData(gl.ARRAY_BUFFER, motion, gl.DYNAMIC_DRAW); else gl.bufferSubData(gl.ARRAY_BUFFER, 0, motion);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, stride, k * 4 * floatBytes); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colourBuffer);
    if (resized) gl.bufferData(gl.ARRAY_BUFFER, colour, gl.DYNAMIC_DRAW); else gl.bufferSubData(gl.ARRAY_BUFFER, 0, colour);
    for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.UNSIGNED_BYTE, true, COLOUR_STRIDE, k * 4); }
    if (resized) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, floatBytes, 0);
    }
  }

  setJourney(journey: Journey): void {
    const gl = this.gl, u = this.uniforms;
    gl.uniform1f(u.uMode, journey.mode);
    gl.uniform1f(u.uFly, journey.fly); gl.uniform1f(u.uRamp, journey.ramp);
    gl.uniform1f(u.uEnergy, journey.energy); gl.uniform1f(u.uDir, journey.direction); gl.uniform1f(u.uBurst, journey.burst);
    gl.uniform2f(u.uCentre, journey.centre[0], journey.centre[1]);
    gl.uniform2f(u.uBurstCentre, journey.burstCentre[0], journey.burstCentre[1]);
  }

  draw(frame: FrameUniforms): void {
    const gl = this.gl, u = this.uniforms, n = this.count;
    gl.viewport(0, 0, frame.width, frame.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!n) return;
    gl.uniform2f(u.uResolution, frame.width, frame.height);
    gl.uniform2f(u.uOrigin, frame.originX, frame.originY);
    gl.uniform1f(u.uUnit, frame.unit);
    gl.uniform1f(u.uBeamX, frame.beamX);
    gl.uniform1f(u.uTime, frame.time);
    gl.uniform1f(u.uAge, frame.age);
    gl.uniform1f(u.uMoving, frame.moving ? 1 : 0);
    gl.uniform1f(u.uSweep, frame.sweep);
    gl.uniform1f(u.uScroll, frame.scroll);
    gl.uniform1f(u.uDot, frame.unit < 1.5 ? 1.15 : 1);   // on a 1x screen the dots are too small to resolve, so they close up
    gl.uniform1f(u.uSpillGain, 14000 / n);
    const p = frame.pointer;
    gl.uniform3f(u.uPointer, p.x, p.y, p.strength);
    gl.uniform4f(u.uPointerTrail, p.trailX, p.trailY, p.vx, p.vy);
    gl.uniform1f(u.uPointerRadius, Math.max(p.radius, 1));
    // points are in shuffled order, so any leading run of them is an even sample of the whole
    if (frame.bloom > 0.01) {
      gl.uniform1f(u.uFade, frame.fade * frame.bloom);
      gl.uniform1f(u.uPass, 3); gl.drawArrays(gl.POINTS, 0, Math.min(n, Math.round(n / 20)));
      gl.uniform1f(u.uPass, 2); gl.drawArrays(gl.POINTS, 0, Math.floor(n / 5));
    }
    if (frame.reflection > 0.01) {
      gl.uniform1f(u.uFade, frame.fade * frame.reflection);
      gl.uniform1f(u.uPass, 1); gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.uniform1f(u.uFade, frame.fade);
    gl.uniform1f(u.uPass, 0); gl.drawArrays(gl.POINTS, 0, n);
  }
}
