/**
 * The site header's behaviour: once the page has scrolled, the floor line becomes a solid band that the page passes
 * under (.is-stuck). On a phone on its side, where that band is a good part of the screen, it goes while the page is
 * scrolled down and comes back with the first move up, or when the keyboard reaches it (.is-away). Everything else, the
 * load animation included, is CSS; without this script the header scrolls away with the page (see the <noscript> in SiteLayout).
 */
const header = document.querySelector<HTMLElement>('[data-site-header]');
if (header) {
  const low = window.matchMedia('(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)');
  let last = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY, moved = y - last;
    header.classList.toggle('is-stuck', y > 8);
    if (!low.matches || y < 80) header.classList.remove('is-away');
    else if (Math.abs(moved) > 6) header.classList.toggle('is-away', moved > 0 && !header.contains(document.activeElement));
    if (Math.abs(moved) > 6 || y < 80) last = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('is-away'));
  low.addEventListener('change', onScroll);
  onScroll();
}
