/**
 * The homepage sections below the stage: each heading, line and shelf is revealed once, as it
 * first comes into view, and then stays. Nothing is ever hidden again and the wheel is never
 * taken over. All of it is optional: the waiting states sit under `.is-live`, which only this
 * script sets, so without it (and with reduced motion) the sections are simply complete.
 */
const page = document.querySelector<HTMLElement>('.home-sections');

if (page && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      // in view, or already scrolled past (a reload part-way down the page)
      if (!entry.isIntersecting && entry.boundingClientRect.bottom > 0) continue;
      entry.target.classList.add('is-shown');
      observer.unobserve(entry.target);
    }
  // (narrower than 1100px the first shelf's name shows at the foot of the first screen, under the hero's dock: it is revealed there)
  }, { rootMargin: window.matchMedia('(max-width: 1099px)').matches ? '0px' : '0px 0px -8% 0px' });
  page.classList.add('is-live');
  for (const el of page.querySelectorAll('[data-reveal]')) observer.observe(el);
}
