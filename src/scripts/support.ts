/**
 * The support page. The message is about nothing in particular until an app's icon is chosen;
 * choosing one shows that app's name, guidance and links and puts the choice in the address
 * (/support/?app=slug, which is also how an app's page links here). Choosing the same icon again,
 * or Clear, goes back to no particular app. Without this script the page is the plain list of every app.
 *
 * When the page carries the contact form (SUPPORT_FORM_ENDPOINT is set in src/data/site.ts) this
 * also runs it: one form, always there, sent as JSON text to that endpoint (the relay in
 * relay/apps-script, which answers { ok: true } or { ok: false, error: code }). Nothing typed is
 * stored anywhere; a draft lives in the fields, so it survives a change of app and a failed send.
 */
import { SUPPORT_FORM_ENDPOINT } from '../data/site';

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

const FAILURES: Record<Exclude<Outcome, 'sent'>, string> = {
  offline: 'That didn’t send. I couldn’t reach the form service. Check your connection and try again, or email me instead.',
  busy: 'That didn’t send. The form has taken too many messages for now. Try again in a few minutes, or email me instead.',
  failed: 'That didn’t send. Something went wrong on the way. Try again, or email me instead.'
};

/** Runs the contact form. Returns the function that tells it which app is chosen. */
function contactForm(root: HTMLElement): ((topic: Topic, colour: string) => void) | null {
  const write = root.querySelector<HTMLElement>('[data-support-write]');
  const form = root.querySelector<HTMLFormElement>('[data-support-form]');
  const done = root.querySelector<HTMLElement>('[data-form-done]');
  const button = root.querySelector<HTMLButtonElement>('[data-form-send]');
  const status = root.querySelector<HTMLElement>('[data-form-status]');
  const fallback = root.querySelector<HTMLElement>('[data-form-fallback]');
  const fallbackLink = root.querySelector<HTMLAnchorElement>('[data-form-mailto]');
  const orLink = root.querySelector<HTMLAnchorElement>('[data-form-or]');
  const again = root.querySelector<HTMLButtonElement>('[data-form-again]');
  const notice = root.querySelector<HTMLElement>('[data-form-notice]');
  const count = root.querySelector<HTMLElement>('[data-form-count]');
  if (!SUPPORT_FORM_ENDPOINT || !write || !form || !done || !button || !status || !fallback || !fallbackLink || !orLink || !again || !notice || !count) return null;

  const field = <T extends HTMLElement>(name: string) => form.elements.namedItem(name) as T;
  const message = field<HTMLTextAreaElement>('message');
  const email = field<HTMLInputElement>('email');
  const device = field<HTMLInputElement>('device');
  const name = field<HTMLInputElement>('name');
  const trap = field<HTMLInputElement>('botcheck');
  const address = write.dataset.email ?? '';
  const sendLabel = button.textContent ?? 'Send message';
  let topic: Topic = GENERAL_TOPIC;
  let sending = false;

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

  const clearFailure = () => { status.textContent = ''; fallback.hidden = true; notice.classList.remove('is-on'); };
  const showForm = () => { done.hidden = true; done.style.minHeight = ''; form.hidden = false; };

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
      name: name.value.trim(),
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
      // the confirmation takes the form's place and its height, so nothing under it moves
      done.style.minHeight = `${form.offsetHeight}px`;
      form.hidden = true;
      done.hidden = false;
      done.focus();
      return;
    }
    const tail = (payload.device ? `\n\nDevice: ${payload.device}` : '') + (payload.name ? `\n\n${payload.name}` : '');
    fallbackLink.href = mailtoWith(address, sentAbout.subject, payload.message, tail);
    fallback.hidden = false;
    notice.classList.add('is-on');
    status.textContent = FAILURES[outcome];
    if (document.activeElement === document.body) button.focus();
  });

  again.addEventListener('click', () => { showForm(); message.focus(); });

  return (next, colour) => {
    topic = next;
    orLink.href = `mailto:${address}?subject=${encodeURIComponent(next.subject)}`;
    if (colour) write.style.setProperty('--c', colour);
    else write.style.removeProperty('--c');
    // a new choice after a sent message starts a new message; what is typed is never cleared here
    if (!done.hidden) showForm();
  };
}

const root = document.querySelector<HTMLElement>('[data-support]');
if (root) {
  const radios = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="app"]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-app]'));
  const row = root.querySelector<HTMLElement>('[data-support-row]');
  const clear = root.querySelector<HTMLButtonElement>('[data-support-clear]');
  const general = radios.find(radio => radio.value === GENERAL);
  const setTopic = contactForm(root);
  if (setTopic) root.classList.add('has-form');

  const show = (slug: string) => {
    for (const panel of panels) panel.classList.toggle('is-open', panel.dataset.app === slug);
    root.classList.toggle('has-choice', slug !== GENERAL);
    if (clear) clear.hidden = slug === GENERAL;
    if (!setTopic) return;
    const panel = panels.find(item => item.dataset.app === slug);
    const appName = panel?.querySelector('.panel-name')?.textContent?.trim() ?? '';
    setTopic(
      slug === GENERAL || !appName ? GENERAL_TOPIC : { subject: `${appName} support`, app: slug, appName },
      slug === GENERAL ? '' : panel?.style.getPropertyValue('--c') ?? ''
    );
  };

  /** Shows a choice and keeps it in the address; no particular app is the bare address. */
  const choose = (slug: string) => {
    show(slug);
    const query = slug === GENERAL ? '' : `?app=${encodeURIComponent(slug)}`;
    history.replaceState(history.state, '', window.location.pathname + query);
  };
  /** Back to no particular app. The focus follows only when it was on what is going away. */
  const reset = (focus: boolean) => {
    if (!general) return;
    general.checked = true;
    choose(GENERAL);
    if (focus) general.focus();
  };

  for (const radio of radios) {
    radio.addEventListener('change', () => choose(radio.value));
    if (radio === general) continue;
    // a click on the icon that is already chosen puts it back
    radio.labels?.forEach(label => label.addEventListener('click', event => {
      if (!radio.checked) return;
      event.preventDefault();
      reset(document.activeElement === radio);
    }));
  }
  clear?.addEventListener('click', () => reset(true));

  const requested = new URLSearchParams(window.location.search).get('app');
  const chosen = radios.find(radio => radio.value === requested) ?? general;
  if (chosen) {
    chosen.checked = true;
    show(chosen.value);
    // on a phone the row scrolls sideways: bring the chosen icon into it
    const cell = chosen.closest<HTMLElement>('.pick-cell');
    if (row && cell && row.scrollWidth > row.clientWidth) row.scrollLeft = cell.offsetLeft - (row.clientWidth - cell.offsetWidth) / 2;
  }
}
