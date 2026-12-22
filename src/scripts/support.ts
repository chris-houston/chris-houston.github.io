/**
 * The support page's form (only in the page when SUPPORT_FORM_ENDPOINT is set in src/data/site.ts).
 * Its first field is the choice of app: a row of icons, each a toggle button. Nothing is chosen at
 * the start, choosing one again lets it go, and the line under the row names the app under the
 * pointer or the keyboard and carries the chosen app's links. The choice is kept in the address
 * (/support/?app=slug, which is also how an app's page links here); no choice is the bare address.
 * Without this script the page is the plain list of every app.
 *
 * The form is sent as JSON text to the endpoint (the relay in relay/apps-script, which answers
 * { ok: true } or { ok: false, error: code }). Nothing typed is stored anywhere; a draft lives in
 * the fields, so it survives a change of app and a failed send.
 */
import { SUPPORT_FORM_ENDPOINT } from '../data/site';
import { arrowScroll } from './arrow-scroll';

const GENERAL = 'general';
/** The endpoint accepts a page address of at most this many characters. */
const PAGE_LIMIT = 300;
/** Mail apps and browsers truncate long mailto links; stay well inside what they all accept. */
const MAILTO_LIMIT = 1800;
/** The message's character count shows once it is this close to the field's limit. */
const COUNT_FROM = 3500;

type Topic = { subject: string; app: string; appName: string };
const GENERAL_TOPIC: Topic = { subject: 'Houston Apps support', app: GENERAL, appName: 'Something else' };
type Outcome = 'sent' | 'offline' | 'busy' | 'failed';

/** A mailto link carrying as much of the message as fits in MAILTO_LIMIT characters. */
function mailtoWith(address: string, subject: string, message: string, tail: string): string {
  const head = `mailto:${address}?subject=${encodeURIComponent(subject)}&body=`;
  const chars = Array.from(message); // whole code points: half a surrogate pair cannot be encoded
  const full = chars.length;
  for (;;) {
    const body = encodeURIComponent(chars.join('') + (chars.length < full ? '…' : '') + tail);
    const over = head.length + body.length - MAILTO_LIMIT;
    if (over <= 0 || chars.length === 0) return head + body;
    chars.length = Math.max(0, chars.length - Math.max(1, Math.ceil(over / 12)));
  }
}

/**
 * Posts the message. 200 with { ok: true } is sent; 429 (or the code rate_limited) is busy; any
 * other answer, including 4xx codes and every 5xx, did not send; no answer at all is offline.
 */
async function send(payload: Record<string, string>): Promise<Outcome> {
  const timeout = new AbortController();
  const timer = window.setTimeout(() => timeout.abort(), 20000);
  try {
    const response = await fetch(SUPPORT_FORM_ENDPOINT, {
      method: 'POST',
      // sent as plain text so the browser makes no preflight request, which Apps Script cannot answer
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: timeout.signal
    });
    const result: unknown = await response.json().catch(() => null);
    const answer = typeof result === 'object' && result !== null ? (result as { ok?: unknown; error?: unknown }) : {};
    if (response.status === 429 || answer.error === 'rate_limited') return 'busy';
    return response.ok && answer.ok === true ? 'sent' : 'failed';
  } catch {
    return 'offline';
  } finally {
    window.clearTimeout(timer);
  }
}

/** What the notice says before the words "email it to me", which are a link carrying the message. */
const FAILURES: Record<Exclude<Outcome, 'sent'>, string> = {
  offline: 'That didn’t send. I couldn’t reach the form. Check your connection and try again, or ',
  busy: 'That didn’t send. Too many messages have come in just now. Try again in a few minutes, or ',
  failed: 'That didn’t send. Try again, or '
};

/** Runs the contact form. Returns the function that tells it which app is chosen. */
function contactForm(root: HTMLElement): ((topic: Topic, colour: string) => void) | null {
  const write = root.querySelector<HTMLElement>('[data-support-write]');
  const form = root.querySelector<HTMLFormElement>('[data-support-form]');
  const done = root.querySelector<HTMLElement>('[data-form-done]');
  const button = root.querySelector<HTMLButtonElement>('[data-form-send]');
  const orLink = root.querySelector<HTMLAnchorElement>('[data-form-or]');
  const again = root.querySelector<HTMLButtonElement>('[data-form-again]');
  const notice = root.querySelector<HTMLElement>('[data-form-notice]');
  const count = root.querySelector<HTMLElement>('[data-form-count]');
  const doneTitle = root.querySelector<HTMLElement>('[data-form-done-title]');
  const doneEmail = root.querySelector<HTMLElement>('[data-form-done-email]');
  if (!SUPPORT_FORM_ENDPOINT || !write || !form || !done || !button || !orLink || !again || !notice || !count || !doneTitle || !doneEmail) return null;

  const field = <T extends HTMLElement>(name: string) => form.elements.namedItem(name) as T;
  const message = field<HTMLTextAreaElement>('message');
  const email = field<HTMLInputElement>('email');
  const device = field<HTMLInputElement>('device');
  const trap = field<HTMLInputElement>('botcheck');
  const address = write.dataset.email ?? '';
  const sendLabel = button.textContent ?? 'Send message';
  let topic: Topic = GENERAL_TOPIC;
  let sending = false;
  // the way out of a failed send: an email link with the message already in it
  const fallbackLink = document.createElement('a');
  fallbackLink.className = 'text-link in-text';
  fallbackLink.textContent = 'email it to me';

  const problems = new Map<HTMLInputElement | HTMLTextAreaElement, () => string>([
    [message, () => (message.value.trim() ? '' : 'Write your message first.')],
    [email, () => {
      const value = email.value.trim();
      if (!value) return 'Add your email so I can reply.';
      return email.validity.valid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : 'That email address doesn’t look right.';
    }]
  ]);

  /** Shows or clears one field's error. Returns true when the field is fine. */
  const check = (control: HTMLInputElement | HTMLTextAreaElement): boolean => {
    const problem = problems.get(control)?.() ?? '';
    const note = document.getElementById(`${control.id}-error`);
    if (note) { note.textContent = problem; note.hidden = !problem; }
    if (problem) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
    return !problem;
  };
  for (const control of problems.keys()) {
    // once a field has been marked, clear the mark as soon as it is put right
    control.addEventListener('input', () => { if (control.hasAttribute('aria-invalid')) check(control); });
  }

  const limit = message.maxLength > 0 ? message.maxLength : 4000;
  const showCount = () => {
    const length = message.value.length;
    count.hidden = length <= COUNT_FROM;
    if (!count.hidden) count.textContent = `${length.toLocaleString('en-US')} of ${limit.toLocaleString('en-US')} characters`;
  };
  message.addEventListener('input', showCount);

  // text fields take the focus ring only from the keyboard; a click or tap just turns the border
  write.addEventListener('keydown', event => { if (event.key === 'Tab') write.classList.add('by-keys'); });
  write.addEventListener('keyup', event => { if (event.key === 'Tab') write.classList.add('by-keys'); });
  write.addEventListener('pointerdown', () => write.classList.remove('by-keys'));

  const clearFailure = () => { notice.replaceChildren(); notice.classList.remove('is-on'); };
  const showForm = () => { done.hidden = true; form.hidden = false; root.classList.remove('is-sent'); };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    const invalid = Array.from(problems.keys()).filter(control => !check(control));
    if (invalid.length) { clearFailure(); invalid[0].focus(); return; }

    const sentAbout = topic;
    const payload: Record<string, string> = {
      app: sentAbout.app,
      appName: sentAbout.appName,
      subject: sentAbout.subject,
      email: email.value.trim(),
      message: message.value.trim(),
      device: device.value.trim(),
      // the form no longer asks for a name; the relay still expects the key
      name: '',
      page: window.location.href.slice(0, PAGE_LIMIT),
      // the honeypot: empty for a person, who can neither see nor reach the box
      botcheck: trap.checked ? trap.value || 'on' : ''
    };

    sending = true;
    button.disabled = true;
    button.textContent = 'Sending…';
    clearFailure();
    const outcome = await send(payload);
    sending = false;
    button.disabled = false;
    button.textContent = sendLabel;

    if (outcome === 'sent') {
      message.value = '';
      showCount();
      doneEmail.textContent = payload.email;
      // The confirmation takes the page: the form and the sentence beside it go, and it is as short as it is.
      form.hidden = true;
      done.hidden = false;
      root.classList.add('is-sent');
      doneTitle.focus({ preventScroll: true });
      doneTitle.scrollIntoView({ block: 'nearest' });
      return;
    }
    const tail = payload.device ? `\n\nDevice: ${payload.device}` : '';
    fallbackLink.href = mailtoWith(address, sentAbout.subject, payload.message, tail);
    notice.replaceChildren(FAILURES[outcome], fallbackLink, '.');
    notice.classList.add('is-on');
    notice.scrollIntoView({ block: 'nearest' });
    if (document.activeElement === document.body) button.focus();
  });

  again.addEventListener('click', () => { showForm(); message.focus(); });

  return (next, colour) => {
    topic = next;
    orLink.href = `mailto:${address}?subject=${encodeURIComponent(next.subject)}`;
    if (colour) write.style.setProperty('--c', colour);
    else write.style.removeProperty('--c');
  };
}

const root = document.querySelector<HTMLElement>('[data-support]');
const setTopic = root && contactForm(root);
const row = root?.querySelector<HTMLElement>('[data-pick-row]');
const line = root?.querySelector<HTMLElement>('[data-pick-line]');
const lineName = root?.querySelector<HTMLElement>('[data-pick-name]');
const said = root?.querySelector<HTMLElement>('[data-pick-status]');
if (root && setTopic && row && line && lineName && said) {
  const items = Array.from(row.querySelectorAll<HTMLButtonElement>('.pick-item'));
  const links = Array.from(line.querySelectorAll<HTMLElement>('[data-links-for]'));
  let chosen: HTMLButtonElement | null = null;
  /** The icon under the pointer or holding keyboard focus, whose name the line shows meanwhile. */
  let pointed: HTMLButtonElement | null = null;
  root.classList.add('has-form');

  /** The line under the icons: the pointed-at app's name, or the chosen app's name and links. */
  const writeLine = () => {
    const shown = pointed ?? chosen;
    lineName.textContent = shown?.dataset.name ?? '';
    line.classList.toggle('is-empty', shown === null);
    line.classList.toggle('is-chosen', shown !== null && shown === chosen);
    // the chosen app's links stay in the tab order while another name is shown, only out of sight
    line.classList.toggle('is-pointing', shown !== chosen);
    for (const set of links) set.hidden = set.dataset.linksFor !== chosen?.dataset.app;
  };

  /** On a phone the row scrolls sideways: brings an icon to the middle of it. Only the row moves, never the page. */
  const reveal = (item: HTMLButtonElement, smooth: boolean) => {
    if (row.scrollWidth <= row.clientWidth + 1) return;
    const box = row.getBoundingClientRect(), at = item.getBoundingClientRect();
    const left = row.scrollLeft + at.left + at.width / 2 - (box.left + box.width / 2);
    row.scrollTo({ left, behavior: smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  };

  /** Chooses an app, or none, and tells the form what the message is about. */
  const choose = (item: HTMLButtonElement | null, smooth = true) => {
    chosen = item;
    for (const other of items) other.setAttribute('aria-pressed', String(other === item));
    // the row is one stop in the tab order: the chosen icon, or the first
    const stop = item ?? items.find(other => other === document.activeElement) ?? items[0];
    for (const other of items) other.tabIndex = other === stop ? 0 : -1;
    row.classList.toggle('has-chosen', item !== null);
    root.classList.toggle('has-choice', item !== null);
    const appName = item?.dataset.name ?? '';
    const slug = item?.dataset.app ?? '';
    setTopic(item ? { subject: `${appName} support`, app: slug, appName } : GENERAL_TOPIC, item?.style.getPropertyValue('--c') ?? '');
    writeLine();
    if (item) reveal(item, smooth);
  };

  const point = (item: HTMLButtonElement | null) => { pointed = item; writeLine(); };
  const pointedByKeys = () => items.find(item => item.matches(':focus-visible')) ?? null;

  items.forEach((item, index) => {
    item.addEventListener('click', () => {
      choose(chosen === item ? null : item);
      said.textContent = chosen ? `${item.dataset.name} chosen` : 'No app chosen';
      // the choice is kept in the address; no choice is the bare address
      const query = chosen ? `?app=${encodeURIComponent(item.dataset.app ?? '')}` : '';
      history.replaceState(history.state, '', window.location.pathname + query);
    });
    // arrow keys move along the row; Space and Enter press the button as usual
    item.addEventListener('keydown', event => {
      const to = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
      if (to === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const next = items[(to + items.length) % items.length];
      for (const other of items) other.tabIndex = other === next ? 0 : -1;
      next.focus();
    });
    // a finger has no hover: on a touch screen the name appears when the app is chosen
    item.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') point(item); });
    item.addEventListener('pointerleave', () => point(pointedByKeys()));
    item.addEventListener('focus', () => { if (item.matches(':focus-visible')) point(item); });
    item.addEventListener('blur', () => { if (pointed === item) point(null); });
  });

  // on a phone, where the row runs off the screen: two arrows at the right end of the question's line step through it
  const keys = root.querySelector<HTMLElement>('[data-pick-keys]');
  if (keys) arrowScroll(row, keys);

  const requested = new URLSearchParams(window.location.search).get('app');
  choose(items.find(item => item.dataset.app === requested) ?? null, false);
}
