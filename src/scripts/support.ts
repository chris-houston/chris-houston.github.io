/**
 * The support picker. Choosing an app's icon shows that app's details under the row and puts
 * the choice in the address (/support/?app=slug), which is also how an app's page links here.
 * Without this script the page is the plain list of every app.
 *
 * When the page carries the contact form (a Web3Forms key is set in src/data/site.ts) this also
 * runs it: one form for whichever app is chosen, sent as JSON to Web3Forms. Nothing typed is
 * stored anywhere; a draft lives in the fields, so it survives a change of app and a failed send.
 */
import { WEB3FORMS_ACCESS_KEY } from '../data/site';

const ENDPOINT = 'https://api.web3forms.com/submit';
const GENERAL = 'general';
/** Mail apps and browsers truncate long mailto links; stay well inside what they all accept. */
const MAILTO_LIMIT = 1800;

type Topic = { subject: string; app: string };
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

async function send(payload: Record<string, string | boolean>): Promise<Outcome> {
  const timeout = new AbortController();
  const timer = window.setTimeout(() => timeout.abort(), 20000);
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: timeout.signal
    });
    if (response.status === 429) return 'busy';
    if (!response.ok) return 'failed';
    const result: unknown = await response.json().catch(() => null);
    return typeof result === 'object' && result !== null && (result as { success?: unknown }).success === true ? 'sent' : 'failed';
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
  if (!WEB3FORMS_ACCESS_KEY || !write || !form || !done || !button || !status || !fallback || !fallbackLink || !orLink || !again) return null;

  const field = <T extends HTMLElement>(name: string) => form.elements.namedItem(name) as T;
  const message = field<HTMLTextAreaElement>('message');
  const email = field<HTMLInputElement>('email');
  const device = field<HTMLInputElement>('device');
  const name = field<HTMLInputElement>('name');
  const trap = field<HTMLInputElement>('botcheck');
  const address = write.dataset.email ?? '';
  const sendLabel = button.textContent ?? 'Send message';
  let topic: Topic = { subject: 'Houston Apps support', app: 'Something else' };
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

  const clearFailure = () => { status.textContent = ''; fallback.hidden = true; };
  const showForm = () => { done.hidden = true; form.hidden = false; };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    const invalid = Array.from(problems.keys()).filter(control => !check(control));
    if (invalid.length) { clearFailure(); invalid[0].focus(); return; }

    const sentAbout = topic;
    const payload: Record<string, string | boolean> = {
      access_key: WEB3FORMS_ACCESS_KEY,
      subject: sentAbout.subject,
      from_name: 'Houston Apps support form',
      app: sentAbout.app,
      email: email.value.trim(),
      message: message.value.trim()
    };
    if (device.value.trim()) payload.device = device.value.trim();
    if (name.value.trim()) payload.name = name.value.trim();
    if (trap.checked) payload.botcheck = true;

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
      form.hidden = true;
      done.hidden = false;
      done.focus();
      return;
    }
    const tail = (payload.device ? `\n\nDevice: ${payload.device}` : '') + (payload.name ? `\n\n${payload.name}` : '');
    fallbackLink.href = mailtoWith(address, sentAbout.subject, String(payload.message), tail);
    fallback.hidden = false;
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
  const setTopic = contactForm(root);
  if (setTopic) root.classList.add('has-form');

  const show = (slug: string) => {
    for (const panel of panels) panel.classList.toggle('is-open', panel.dataset.app === slug);
    root.classList.add('has-choice');
    if (!setTopic) return;
    const panel = panels.find(item => item.dataset.app === slug);
    const appName = panel?.querySelector('.panel-name')?.textContent?.trim() ?? '';
    setTopic(
      slug === GENERAL || !appName ? { subject: 'Houston Apps support', app: 'Something else' } : { subject: `${appName} support`, app: appName },
      panel?.style.getPropertyValue('--c') ?? ''
    );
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
    const cell = chosen.closest<HTMLElement>('.pick-cell');
    if (row && cell && row.scrollWidth > row.clientWidth) row.scrollLeft = cell.offsetLeft - (row.clientWidth - cell.offsetWidth) / 2;
  }
}
