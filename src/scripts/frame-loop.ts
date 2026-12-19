/**
 * One requestAnimationFrame loop shared by the small effects around the page (sparks, counters,
 * magnetic buttons, scroll-driven sections). A subscriber is called once per frame with the
 * time step in seconds and stays subscribed for as long as it returns true; when nobody is
 * subscribed the loop stops, so an idle page schedules no frames at all.
 */
type Subscriber = (dt: number, now: number) => boolean;

const subscribers = new Set<Subscriber>();
let frameId = 0, last = 0;

function frame(now: number): void {
  frameId = 0;
  const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 0.016;
  last = now;
  for (const subscriber of [...subscribers]) {
    let keep = false;
    try { keep = subscriber(dt, now); } catch { /* a broken effect is dropped, never the loop */ }
    if (!keep) subscribers.delete(subscriber);
  }
  if (subscribers.size && !document.hidden) frameId = requestAnimationFrame(frame); else last = 0;
}

/** Runs `subscriber` every frame until it returns false. Adding one that is already running is a no-op. */
export function onFrame(subscriber: Subscriber): void {
  subscribers.add(subscriber);
  if (!frameId && !document.hidden) frameId = requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && subscribers.size && !frameId) { last = 0; frameId = requestAnimationFrame(frame); }
});

/** Calls `task` at most once per frame, however often the returned function is called. */
export function oncePerFrame(task: () => void): () => void {
  let queued = false;
  const run = () => { queued = false; task(); return false; };
  return () => { if (!queued) { queued = true; onFrame(run); } };
}
