/**
 * The support page's form (only in the page when SUPPORT_FORM_ENDPOINT is set in src/data/site.ts).
 * Which app it is about is chosen on the big icon beside it (big-icon.ts); nothing is chosen at the
 * start, and a message about no app in particular is a general one. The choice is kept in the address
 * (/support/?app=slug, which is also how an app's page links here); no choice is the bare address.
 * Without this script the page is the plain list of every app.
 *
 * The form is sent as JSON text to the endpoint (the relay in relay/apps-script, which answers
 * { ok: true } or { ok: false, error: code }). Nothing typed is stored anywhere; a draft lives in
 * the fields, so it survives a change of app and a failed send.
 */
import { SUPPORT_FORM_ENDPOINT } from '../data/site';
import { bigIcon } from './big-icon';

const GENERAL = 'general';
/** The endpoint accepts a page address of at most this many characters. */
const PAGE_LIMIT = 300;
/** Mail apps and browsers truncate long mailto links; stay well inside what they all accept. */
const MAILTO_LIMIT = 1800;
/** The message's character count shows once it is this close to the field's limit. */
const COUNT_FROM = 3500;

type Topic = { subject: string; app: string; appName: string };
const GENERAL_TOPIC: Topic = { subject: 'Houston Apps support', app: GENERAL, appName: 'Something else' };
type Outcome = 'sent' | 'offline' | 'slow' | 'busy' | 'failed';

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
 * other answer, including 4xx codes and every 5xx, did not send; no answer at all is offline, and none
 * within twenty seconds is slow (it may have arrived all the same).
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
    return timeout.signal.aborted ? 'slow' : 'offline';
  } finally {
    window.clearTimeout(timer);
  }
}

/** What the notice says before the words "email it to me", which are a link carrying the message. */
const FAILURES: Record<Exclude<Outcome, 'sent'>, string> = {
  offline: 'That didn’t send. I couldn’t reach the form. Check your connection and try again, or ',
  slow: 'This is taking too long, so it may or may not have sent. Try again, or ',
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
    root.classList.add('is-sending'); // (the app cannot be changed under a message on its way)
    button.disabled = true;
    button.textContent = 'Sending…';
    clearFailure();
    const outcome = await send(payload);
    sending = false;
    root.classList.remove('is-sending');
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
    // choosing another app after a message was sent starts a new one
    if (next.app !== topic.app && !done.hidden) showForm();
    topic = next;
    orLink.href = `mailto:${address}?subject=${encodeURIComponent(next.subject)}`;
    if (colour) write.style.setProperty('--c', colour);
    else write.style.removeProperty('--c');
  };
}

const root = document.querySelector<HTMLElement>('[data-support]');
const setTopic = root && contactForm(root);
const requested = new URLSearchParams(window.location.search).get('app');
if (root && setTopic) {
  const said = root.querySelector<HTMLElement>('[data-big-status]');
  bigIcon(root, requested, (app, byHand) => {
    root.classList.toggle('has-choice', app !== null);
    setTopic(app ? { subject: `${app.name} support`, app: app.slug, appName: app.name } : GENERAL_TOPIC, app?.rgb ?? '');
    if (!byHand) return;
    if (said) said.textContent = app ? `${app.name} chosen` : 'No app chosen';
    // the choice is kept in the address; no choice is the bare address
    history.replaceState(history.state, '', window.location.pathname + (app ? `?app=${encodeURIComponent(app.slug)}` : ''));
  });
  root.classList.add('has-form');
}
