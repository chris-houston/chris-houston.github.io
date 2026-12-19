/**
 * The homepage sections below the stage: scroll reveals, the light that follows the pointer
 * along the shelves, and shelf items that put their app on the stage. All of it is optional:
 * without this script the sections are complete and every item is a plain link.
 */

/* ---------- reveals ---------- */
function initReveals(page: HTMLElement): void {
  const viewport = window.innerHeight || 800;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      observer.unobserve(el);
      el.classList.add('reveal-in'); el.classList.remove('reveal-wait');
      setTimeout(() => { el.classList.remove('reveal-in'); el.style.removeProperty('--reveal-delay'); }, 2200);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  const siblings = new Map<ParentNode | null, number>();
  for (const el of page.querySelectorAll<HTMLElement>('[data-reveal]')) {
    if (el.getBoundingClientRect().top < viewport * 0.9) continue;   // already on screen: leave it be
    // siblings that arrive together are staggered a little
    const order = siblings.get(el.parentNode) ?? 0;
    siblings.set(el.parentNode, order + 1);
    if (!el.classList.contains('app-shelf')) el.style.setProperty('--reveal-delay', `${order * 90}ms`);
    el.classList.add('reveal-wait');
    observer.observe(el);
  }
}

/* ---------- shelves ---------- */
function initShelves(section: HTMLElement): void {
  const glow = section.querySelector<HTMLElement>('.all-apps-glow');
  let offTimer = 0;
  for (const item of section.querySelectorAll<HTMLAnchorElement>('.shelf-item')) {
    const on = () => {
      clearTimeout(offTimer);
      section.classList.add('is-hovering');
      const art = item.querySelector('.shelf-item-art');
      if (!glow || !art) return;
      const r = art.getBoundingClientRect(), s = section.getBoundingClientRect();
      glow.style.transform = `translate3d(${(r.left + r.width / 2 - s.left).toFixed(1)}px,${(r.bottom - s.top).toFixed(1)}px,0)`;
      glow.style.setProperty('--glow-colour', `rgb(${item.style.getPropertyValue('--c')})`);
      glow.classList.add('is-on');
    };
    const off = () => { offTimer = window.setTimeout(() => { section.classList.remove('is-hovering'); glow?.classList.remove('is-on'); }, 90); };
    item.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') on(); });
    item.addEventListener('pointerleave', off);
    item.addEventListener('focus', () => { if (item.matches(':focus-visible')) on(); });
    item.addEventListener('blur', off);
    item.addEventListener('click', event => {
      // a plain click shows the app on the stage; modified clicks and a stage that never
      // started keep the link's own behaviour and open the app's page
      const stageReady = document.querySelector<HTMLElement>('[data-stage]')?.dataset.ready === 'true';
      if (!stageReady || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      item.blur();
      document.dispatchEvent(new CustomEvent('stage:show', { detail: { index: Number(item.dataset.index) } }));
    });
  }
}

const page = document.querySelector<HTMLElement>('.home-sections');
if (page) {
  initReveals(page);
  const shelves = page.querySelector<HTMLElement>('[data-all-apps]');
  if (shelves) initShelves(shelves);
}
