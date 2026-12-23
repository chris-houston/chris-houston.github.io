import { STACKED } from './stage/modes';
/**
 * Upright, the stage keeps a set height for its words (--copy-h in stage.css) and the phones stand right under it. A visitor
 * who has text set wider or looser needs more: this watches the words and gives them what they take (--copy-more).
 */
export function copyRoom(stage: HTMLElement, changed?: () => void): (words: HTMLElement) => void {
  let more = 0;
  const watch = new ResizeObserver(entries => {
    const words = entries[entries.length - 1].target as HTMLElement;
    if (!words.isConnected || words.classList.contains('is-out')) return;
    const kept = (parseFloat(getComputedStyle(stage).getPropertyValue('--copy-h')) || 0) - more;
    const wanted = window.matchMedia(STACKED).matches && words.offsetHeight > kept + 4 ? words.offsetHeight - kept : 0;
    if (Math.abs(wanted - more) < 1) return;
    more = wanted;
    stage.style.setProperty('--copy-more', `${more}px`);
    changed?.();
  });
  return words => { watch.disconnect(); watch.observe(words); };
}
