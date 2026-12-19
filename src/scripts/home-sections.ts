/**
 * The homepage sections below the stage: scroll reveals (letters, shelves standing up, the
 * rating counting up), the light that follows the pointer
 * along the shelves, and shelf items that put their app on the stage. All of it is optional:
 * without this script the sections are complete and every item is a plain link.
 */

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- headings: split into letters that stand up off the floor ----------
   The heading keeps its text as its accessible name; the letter boxes are hidden from
   assistive technology. A heading painted with a gradient gets its colours letter by letter. */
function splitLetters(heading: HTMLElement): void {
  heading.setAttribute('aria-label', (heading.textContent ?? '').replace(/\s+/g, ' ').trim());
  let index = 0;
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const fragment = document.createDocumentFragment();
        for (const part of (child.textContent ?? '').split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { fragment.append(' '); continue; }
          const word = document.createElement('span');
          word.className = 'h-word'; word.setAttribute('aria-hidden', 'true');
          for (const char of Array.from(part)) {
            const letter = document.createElement('span');
            letter.className = 'h-char'; letter.textContent = char;
            letter.style.setProperty('--ci', String(index++));
            word.append(letter);
          }
          fragment.append(word);
        }
        child.replaceWith(fragment);
      } else if (child.nodeType === Node.ELEMENT_NODE && child.nodeName !== 'BR') walk(child);
    }
  };
  walk(heading);
  if (getComputedStyle(heading).backgroundImage !== 'none') {
    // Chromium drops the text clip on some letters of a reflected heading, so each letter
    // takes its own solid colour from the heading's gradient at its centre instead
    const place = () => {
      const width = heading.scrollWidth || 1, left = heading.offsetLeft;
      heading.querySelectorAll<HTMLElement>('.h-char').forEach(letter => {
        const centre = (letter.offsetLeft - left + letter.offsetWidth / 2) / width;
        letter.style.setProperty('--gp', `${Math.round(Math.max(0, (centre - 0.25) / 0.75) * 100)}%`);
      });
    };
    heading.classList.add('is-gradient-split');
    place();
    document.fonts?.ready.then(place);
  }
}

/** Counts a number up from zero the first time it is seen. */
function countUp(el: HTMLElement): void {
  const finalText = el.textContent ?? '';
  const target = parseFloat(finalText);
  if (!Number.isFinite(target)) return;
  const decimals = (finalText.split('.')[1] ?? '').length, start = performance.now(), duration = 1300;
  el.style.minWidth = `${el.offsetWidth}px`;
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - k, 4);
    el.textContent = k < 1 ? (target * eased).toFixed(decimals) : finalText;
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = (0).toFixed(decimals);
  requestAnimationFrame(step);
}

/* ---------- reveals ---------- */
function initReveals(page: HTMLElement): void {
  const viewport = window.innerHeight || 800;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      observer.unobserve(el);
      el.classList.add('reveal-in'); el.classList.remove('reveal-wait');
      const score = el.matches('.lead-score') ? el.querySelector<HTMLElement>('b') : null;
      if (score && !reducedMotion) countUp(score);
      setTimeout(() => { el.classList.remove('reveal-in'); el.style.removeProperty('--reveal-delay'); }, 2600);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  const siblings = new Map<ParentNode | null, number>();
  for (const el of page.querySelectorAll<HTMLElement>('[data-reveal]')) {
    if (el.getBoundingClientRect().top < viewport * 0.9) continue;   // already on screen: leave it be
    // siblings that arrive together are staggered a little
    const order = siblings.get(el.parentNode) ?? 0;
    siblings.set(el.parentNode, order + 1);
    if (!el.classList.contains('app-shelf')) el.style.setProperty('--reveal-delay', `${order * 90}ms`);
    if (el.tagName === 'H2' && !reducedMotion) splitLetters(el);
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
