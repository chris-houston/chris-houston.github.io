/**
 * The two arrow buttons of a row that scrolls sideways (the screenshots on an app's page): they stand at the right end of the line over the row whenever the row is wider than its window, step
 * through it by as many whole items as the window shows, and the one with nothing more that way is dimmed. `changed` is told which
 * sides have more to show.
 */
export function arrowScroll(row: HTMLElement, keys: HTMLElement, changed?: (before: boolean, after: boolean) => void): void {
  const [back, forward] = Array.from(keys.querySelectorAll<HTMLButtonElement>('button'));
  if (!back || !forward) return;
  const update = () => {
    const room = row.scrollWidth - row.clientWidth, more = room > 4;
    keys.hidden = !more;
    const focused = document.activeElement;
    back.disabled = row.scrollLeft <= 4;
    forward.disabled = row.scrollLeft >= room - 4;
    // (the keyboard stays on the arrows when the one it is on has nothing more to show)
    if (more && focused === back && back.disabled) forward.focus({ preventScroll: true });
    if (more && focused === forward && forward.disabled) back.focus({ preventScroll: true });
    changed?.(more && row.scrollLeft > 4, more && row.scrollLeft < room - 4);
  };
  const step = (direction: number) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const [first, second] = Array.from(row.children) as HTMLElement[];
    const pitch = second ? second.offsetLeft - first.offsetLeft : row.clientWidth, items = Math.max(1, Math.floor(row.clientWidth / pitch));
    row.scrollTo({ left: (Math.round(row.scrollLeft / pitch) + direction * items) * pitch, behavior: reduced ? 'auto' : 'smooth' });
  };
  back.addEventListener('click', () => step(-1));
  forward.addEventListener('click', () => step(1));
  row.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  update();
}
