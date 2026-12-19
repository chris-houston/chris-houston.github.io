/**
 * A small readout for testing on real devices. It is only loaded when the address contains
 * `?perf`, and shows what the name made of light is doing: tier, point count, pixel ratio,
 * frame rate and the 90th-percentile frame time the governor is acting on.
 */
type Stats = Record<string, unknown> & { fps: number; p90: number };

export function mountPerfOverlay(stats: () => Stats, gl: WebGLRenderingContext): void {
  const panel = document.createElement('div');
  panel.className = 'light-perf';
  panel.setAttribute('aria-hidden', 'true');
  document.body.appendChild(panel);
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 46);
  const update = () => {
    const s = stats();
    panel.textContent = [
      `tier      ${s.tier}${s.forced ? ' (forced)' : ` (ceiling ${s.ceiling})`}`,
      `points    ${s.particles}  in shape ${s.shapePoints}`,
      `canvas    ${s.canvas}  dpr ${s.dpr}`,
      `passes    bloom ${s.bloom ? 'on' : 'off'}  reflection ${s.reflection ? 'on' : 'off'}`,
      `frames    ${s.fps ? s.fps.toFixed(0) : '--'} fps  p90 ${s.p90 ? s.p90.toFixed(1) : '--'} ms`,
      `cpu       ${s.cpuMs} ms per frame`,
      `state     ${s.state} (${s.mode})  drawn ${s.framesDrawn}`,
      `gpu       ${gpu}${s.softwareRendering ? ' (software)' : ''}`,
    ].join('\n');
  };
  update();
  window.setInterval(update, 500);
}
