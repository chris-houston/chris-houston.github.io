/**
 * Sections below a page's first screen (the homepage's, an app page's pictures and next app): each arrives once, when about a third of it is on the screen, and then stays.
 * Nothing is ever hidden again and the wheel is never taken over. All of it is optional: the waiting states sit under
 * `.is-live`, which only this script sets, so without it (and with reduced motion) the sections are simply complete.
 */
const page = document.querySelector<HTMLElement>('.reveals');

if (page && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // far enough in view, or already scrolled past (a reload or a return part-way down the page)
      if (entry.intersectionRatio < 0.3 && entry.boundingClientRect.top > 0) continue;
      entry.target.classList.add('is-shown');
      observer.unobserve(entry.target);
    }
  }, { threshold: [0, 0.3] });
  page.classList.add('is-live');
  for (const section of page.querySelectorAll('[data-reveal]')) observer.observe(section);
}
