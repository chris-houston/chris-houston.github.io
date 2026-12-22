/**
 * The two arrow buttons of a row that scrolls sideways (the screenshots on an app's page, the icons on /support/ on a
 * phone): they stand at the right end of the line over the row whenever the row is wider than its window, step
 * through it most of a window at a time, and the one with nothing more that way is dimmed. `changed` is told which
 * sides have more to show, for the row's fades.
 */
export function arrowScroll(row: HTMLElement, keys: HTMLElement, changed?: (before: boolean, after: boolean) => void): void {
  const [back, forward] = Array.from(keys.querySelectorAll<HTMLButtonElement>('button'));
  if (!back || !forward) return;
  const update = () => {
    const room = row.scrollWidth - row.clientWidth, more = room > 4;
    keys.hidden = !more;
    back.disabled = row.scrollLeft <= 4;
    forward.disabled = row.scrollLeft >= room - 4;
    changed?.(more && row.scrollLeft > 4, more && row.scrollLeft < room - 4);
  };
  const step = (direction: number) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: reduced ? 'auto' : 'smooth' });
  };
  back.addEventListener('click', () => step(-1));
  forward.addEventListener('click', () => step(1));
  row.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  update();
}
