/**
 * Support form relay for Houston Apps.
 *
 * The support page posts a JSON message here; this Worker checks it and forwards it to a Discord
 * channel through a webhook. The webhook URL is a secret (DISCORD_WEBHOOK_URL) that lives only in
 * Cloudflare: it is never sent to the browser, never logged and never part of this repository.
 *
 * Settings:
 *   DISCORD_WEBHOOK_URL  secret     the Discord webhook to post to
 *   ALLOWED_ORIGINS      plain var  comma separated origins that may use the form
 *
 * Nothing a visitor types is logged or stored.
 */

const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAP_MAX = 5000;
const UPSTREAM_TIMEOUT_MS = 10000;

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const APP_SLUG = /^[a-z0-9-]{1,40}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Longest accepted value of each text field, counted after trimming. */
const LIMITS = { message: 4000, email: 254, device: 120, name: 120, appName: 60, subject: 150, page: 300 };

/**
 * Best-effort rate limit: submission times per IP address, held in this isolate's memory only.
 * Cloudflare runs many isolates and restarts them freely, so this slows a burst from one address
 * but is not a guarantee. A Cloudflare rate limiting rule is the dependable version.
 */
const recent = new Map();

function rateLimited(ip, now) {
  const times = (recent.get(ip) ?? []).filter(time => now - time < RATE_WINDOW_MS);
  if (times.length >= RATE_LIMIT) {
    recent.set(ip, times);
    return true;
  }
  times.push(now);
  recent.set(ip, times);
  if (recent.size > RATE_MAP_MAX) {
    for (const [key, list] of recent) {
      if (list.every(time => now - time >= RATE_WINDOW_MS)) recent.delete(key);
    }
    // still too many live entries: drop the oldest (a Map keeps insertion order)
    for (const key of recent.keys()) {
      if (recent.size <= RATE_MAP_MAX) break;
      recent.delete(key);
    }
  }
  return false;
}

function allowedOrigin(origin, env) {
  if (!origin) return false;
  if (LOCAL_ORIGIN.test(origin)) return true;
  return String(env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(item => item.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .includes(origin);
}

function reply(status, body, origin) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin'
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return new Response(JSON.stringify(body), { status, headers });
}

const fail = (status, error, origin) => reply(status, { ok: false, error }, origin);

/** Reads the body as text, giving up as soon as it passes the size limit. Returns null when too big. */
async function readBody(request) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Removes control characters. Multi-line text keeps its line breaks and tabs. */
function clean(value, multiline) {
  const text = multiline
    ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '')
    : value.replace(/[\t\n\r]+/g, ' ').replace(/[\u0000-\u001F\u007F-\u009F]/g, '');
  return text.trim();
}

/** Returns { fields } with cleaned values, or { error } with the code to answer with. */
function validate(data) {
  const fields = {};
  for (const key of Object.keys(LIMITS)) {
    const value = data[key];
    if (value === undefined || value === null) { fields[key] = ''; continue; }
    if (typeof value !== 'string') return { error: 'invalid' };
    fields[key] = clean(value, key === 'message');
    if (fields[key].length > LIMITS[key]) return { error: 'too_long' };
  }
  if (!fields.message) return { error: 'invalid' };
  if (!fields.email || !EMAIL.test(fields.email)) return { error: 'invalid' };

  const app = data.app === undefined || data.app === null || data.app === '' ? 'general' : data.app;
  if (typeof app !== 'string' || !APP_SLUG.test(app)) return { error: 'invalid' };
  fields.app = app;
  return { fields };
}

const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The Discord message. Everything a visitor typed goes into the embed and nowhere else. */
function discordMessage(fields, now) {
  const appLabel = fields.app === 'general' ? 'Something else' : fields.appName ? `${fields.appName} (${fields.app})` : fields.app;
  const embedFields = [
    ['App', appLabel],
    ['Email', fields.email],
    ['Device', fields.device],
    ['Name', fields.name],
    ['Page', fields.page]
  ]
    .filter(([, value]) => value)
    .map(([name, value]) => ({ name, value: cut(value, 1024), inline: name !== 'Page' }));

  return {
    username: 'Houston Apps support',
    // no mention in what a visitor typed may ever ping anyone
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: cut(fields.subject || 'Houston Apps support', 256),
        description: cut(fields.message, 4096),
        fields: embedFields,
        timestamp: new Date(now).toISOString()
      }
    ]
  };
}

/** Posts to Discord. Returns true when Discord accepted it. Says nothing about why it failed. */
async function forward(env, message) {
  let target;
  try {
    target = new URL(String(env.DISCORD_WEBHOOK_URL ?? ''));
  } catch {
    return false;
  }
  if (target.protocol !== 'https:') return false;
  target.searchParams.set('wait', 'true');
  try {
    const response = await fetch(target.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
    return response.ok;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!allowedOrigin(origin, env)) return fail(403, 'forbidden', null);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Accept',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin'
        }
      });
    }

    const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (request.method !== 'POST' || type !== 'application/json') {
      const response = fail(405, 'method_not_allowed', origin);
      response.headers.set('Allow', 'POST, OPTIONS');
      return response;
    }

    const declared = Number(request.headers.get('Content-Length'));
    if (declared > MAX_BODY_BYTES) return fail(413, 'too_long', origin);
    const text = await readBody(request);
    if (text === null) return fail(413, 'too_long', origin);

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return fail(400, 'invalid', origin);
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return fail(400, 'invalid', origin);

    // the honeypot: a filled trap gets the same answer as a real send, and goes nowhere
    if (data.botcheck !== undefined && data.botcheck !== null && data.botcheck !== '' && data.botcheck !== false) {
      return reply(200, { ok: true }, origin);
    }

    const { fields, error } = validate(data);
    if (error) return fail(400, error, origin);

    const now = Date.now();
    if (rateLimited(request.headers.get('CF-Connecting-IP') ?? 'unknown', now)) {
      const response = fail(429, 'rate_limited', origin);
      response.headers.set('Retry-After', String(RATE_WINDOW_MS / 1000));
      return response;
    }

    if (!(await forward(env, discordMessage(fields, now)))) return fail(502, 'upstream', origin);
    return reply(200, { ok: true }, origin);
  }
};
