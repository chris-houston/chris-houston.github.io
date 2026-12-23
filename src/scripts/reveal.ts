/**
 * Sections below a page's first screen (the homepage's, an app page's pictures and next app): each arrives once and then
 * stays. Its light and its words come first, when a little of it is on the screen (.is-shown); what rises out of its floor
 * waits until the floor is about to be seen (.is-standing), or it would rise where nobody is looking. The floor is the
 * section's [data-floor], or its own lower edge. Nothing is ever hidden again and the wheel is never taken over. All of it
 * is optional: the waiting states sit under `.is-live`, which only this script sets, so without it (and with reduced
 * motion) the sections are simply complete.
 */
const page = document.querySelector<HTMLElement>('.reveals');

if (page && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  /** Marks `section` once `target` is seen, or is already above the screen (a return part-way down the page). */
  const watch = (name: string, rootMargin: string, targetOf: (section: Element) => Element) => {
    const sections = new Map<Element, Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) continue;
        sections.get(entry.target)?.classList.add(name);
        observer.unobserve(entry.target);
      }
    }, { rootMargin });
    for (const section of page.querySelectorAll('[data-reveal]')) {
      const target = targetOf(section);
      sections.set(target, section);
      observer.observe(target);
    }
  };
  page.classList.add('is-live');
  watch('is-shown', '0px 0px -12% 0px', section => section);
  watch('is-standing', '0px 0px 200px 0px', section => section.querySelector('[data-floor]') ?? section);
}
