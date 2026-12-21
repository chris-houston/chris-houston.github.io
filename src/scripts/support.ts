/**
 * The support picker. Choosing an app's icon shows that app's details under the row and puts
 * the choice in the address (/support/?app=slug), which is also how an app's page links here.
 * Without this script the page is the plain list of every app.
 */
const root = document.querySelector<HTMLElement>('[data-support]');
if (root) {
  const radios = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="app"]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-app]'));
  const row = root.querySelector<HTMLElement>('[data-support-row]');

  const show = (slug: string) => {
    for (const panel of panels) panel.classList.toggle('is-open', panel.dataset.app === slug);
    root.classList.add('has-choice');
  };

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      show(radio.value);
      history.replaceState(history.state, '', `${window.location.pathname}?app=${encodeURIComponent(radio.value)}`);
    });
  }

  const requested = new URLSearchParams(window.location.search).get('app');
  const chosen = radios.find(radio => radio.value === requested);
  if (chosen) {
    chosen.checked = true;
    show(chosen.value);
    // on a phone the row scrolls sideways: bring the chosen icon into it
    const cell = chosen.parentElement;
    if (row && cell && row.scrollWidth > row.clientWidth) row.scrollLeft = cell.offsetLeft - (row.clientWidth - cell.offsetWidth) / 2;
  }
}
