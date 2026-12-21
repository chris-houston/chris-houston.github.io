/**
 * WebGL for the name made of light: one program, three buffers, up to four passes of points.
 * Everything per-point happens in the vertex shader (see reveal.ts); this file only uploads
 * buffers when the name changes and sets a handful of uniforms per frame.
 */
import { COLOUR_STRIDE, MOTION_STRIDE, REVEAL_GLSL, type Change } from './reveal';

const VERTEX_SHADER = `
attribute vec4 aFrom, aTo;
attribute vec2 aWhen;
attribute vec3 aColour0, aColour1;
attribute float aSeed;
uniform vec2 uResolution, uOrigin;
uniform float uUnit, uSweep, uPass, uFade, uDot, uSpillGain, uTime;
varying vec4 vColour;
varying float vRadius, vSoft, vAdditive;
${REVEAL_GLSL}
void main() {
  vec2 p; float size, alpha; vec3 base;
  float heat = lit(p, size, alpha, base);
  float ph = aSeed * 6.2831853;
  float shimmer = .5 + .5 * sin(uTime * (.7 + aSeed * 1.3) + ph * 7.);              /* a slow, slight breathing of each point's brightness */
  float sweep = exp(-pow((p.x + p.y * .5 - uSweep) / 52., 2.));                     /* the light that travels over the letters now and then */
  vec3 colour = mix(base * (.95 + .05 * shimmer), vec3(1.), min(1., sweep * .62 + heat * .8));
  float d = size * uDot * (1. + sweep * .14 + heat * .2);
  float a = alpha * uFade;
  float additive = 0.;
  float soft = 0.;
  if (uPass > .5 && uPass < 1.5) {                                                 /* floor reflection */
    float h = max(-p.y, 0.); p.y = h; float fall = clamp(1. - h / 128., 0., 1.); a *= .36 * fall * fall; d *= 1.35; soft = .75;
  } else if (uPass > 1.5 && uPass < 2.5) {                                         /* bloom */
    d = d * 5. + 9.; a *= .05 * (1. + heat); soft = 1.; additive = 1.;
  } else if (uPass > 2.5) {                                                        /* spill on the floor */
    float h = max(-p.y, 0.); p.y = 2. + h * .10; p.x += sin(ph * 9.) * 14.; d = 66.; a *= .017 * uSpillGain * clamp(1. - h / 330., 0., 1.); soft = 1.; additive = 1.;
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

const UNIFORMS = ['uResolution', 'uOrigin', 'uUnit', 'uSweep', 'uPass', 'uFade', 'uDot', 'uSpillGain', 'uTime', 'uAge', 'uOffFade', 'uOnFade'] as const;
type UniformName = (typeof UNIFORMS)[number];
const ATTRIBUTES = ['aFrom', 'aTo', 'aWhen', 'aColour0', 'aColour1', 'aSeed'] as const;

export interface FrameUniforms {
  /** Canvas pixels. */
  width: number; height: number;
  /** Canvas pixels of the name's origin (left edge, floor line), and per design unit. */
  originX: number; originY: number; unit: number;
  /** Seconds on the clock, and into the change in progress. */
  time: number; age: number;
  fade: number; sweep: number;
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
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, k < 2 ? 4 : 2, gl.FLOAT, false, stride, k * 4 * floatBytes); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colourBuffer);
    if (resized) gl.bufferData(gl.ARRAY_BUFFER, colour, gl.DYNAMIC_DRAW); else gl.bufferSubData(gl.ARRAY_BUFFER, 0, colour);
    for (let k = 0; k < 2; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 3, gl.UNSIGNED_BYTE, true, COLOUR_STRIDE, k * 4); }
    if (resized) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.seedBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, floatBytes, 0);
    }
  }

  setChange(change: Change): void {
    const gl = this.gl, u = this.uniforms;
    gl.uniform1f(u.uOffFade, change.offFade); gl.uniform1f(u.uOnFade, change.onFade);
  }

  draw(frame: FrameUniforms): void {
    const gl = this.gl, u = this.uniforms, n = this.count;
    gl.viewport(0, 0, frame.width, frame.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!n) return;
    gl.uniform2f(u.uResolution, frame.width, frame.height);
    gl.uniform2f(u.uOrigin, frame.originX, frame.originY);
    gl.uniform1f(u.uUnit, frame.unit);
    gl.uniform1f(u.uTime, frame.time);
    gl.uniform1f(u.uAge, frame.age);
    gl.uniform1f(u.uSweep, frame.sweep);
    gl.uniform1f(u.uDot, frame.unit < 1.5 ? 1.15 : 1);   // on a 1x screen the dots are too small to resolve, so they close up
    gl.uniform1f(u.uSpillGain, 14000 / n);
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
