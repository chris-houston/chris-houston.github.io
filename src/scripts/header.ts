/**
 * The site header's one behaviour: once the page has scrolled, the floor line becomes a solid band
 * that the page passes under (.is-stuck). Everything else, the load animation included, is CSS;
 * without this script the header scrolls away with the page (see the <noscript> in SiteLayout).
 */
const header = document.querySelector<HTMLElement>('[data-site-header]');
if (header) {
  const onScroll = () => header.classList.toggle('is-stuck', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
