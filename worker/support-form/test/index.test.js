// Run from worker/support-form with: node --test
// Discord is replaced by a stub: nothing here touches the network.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';

const SITE = 'https://chris-houston.github.io';
const FAKE_WEBHOOK = 'https://discord.invalid/api/webhooks/TEST/TEST';
const env = { DISCORD_WEBHOOK_URL: FAKE_WEBHOOK, ALLOWED_ORIGINS: `${SITE}, https://example.test` };
const ENDPOINT = 'https://support-form.example.workers.dev/';

const realFetch = globalThis.fetch;
let calls;
let upstream;
let nextIp = 0;

beforeEach(() => {
  calls = [];
  upstream = () => new Response(JSON.stringify({ id: '1' }), { status: 200 });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return upstream();
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

const good = (extra = {}) => ({
  app: 'daily-llama', appName: 'Daily Llama', subject: 'Daily Llama support', email: 'someone@example.com',
  message: 'It will not open.', device: 'iPhone 15, iOS 18', name: 'Sam', page: `${SITE}/support/?app=daily-llama`, botcheck: '',
  ...extra
});

/** A request from a fresh IP address unless one is given, so tests do not share a rate limit. */
function post(body, { origin = SITE, headers = {}, ip = `203.0.113.${++nextIp}`, method = 'POST', raw } = {}) {
  const all = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...headers };
  if (origin) all.Origin = origin;
  return new Request(ENDPOINT, { method, headers: all, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body) });
}
const run = request => worker.fetch(request, env);

test('preflight from the site is allowed', async () => {
  const response = await run(new Request(ENDPOINT, {
    method: 'OPTIONS',
    headers: { Origin: SITE, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' }
  }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.match(response.headers.get('Access-Control-Allow-Methods'), /POST/);
  assert.match(response.headers.get('Access-Control-Allow-Headers'), /Content-Type/i);
  assert.equal(response.headers.get('Vary'), 'Origin');
  assert.equal(calls.length, 0);
});

test('preflight from another origin is refused', async () => {
  const response = await run(new Request(ENDPOINT, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }));
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('a forbidden origin is refused', async () => {
  for (const origin of ['https://evil.example', 'https://chris-houston.github.io.evil.example', 'http://chris-houston.github.io', 'https://localhost:4321', 'http://localhost.evil.example', 'null']) {
    const response = await run(post(good(), { origin }));
    assert.equal(response.status, 403, origin);
    assert.deepEqual(await response.json(), { ok: false, error: 'forbidden' });
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal(calls.length, 0);
});

test('a request without an Origin is refused', async () => {
  const response = await run(post(good(), { origin: null }));
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { ok: false, error: 'forbidden' });
  assert.equal(calls.length, 0);
});

test('listed and local origins are allowed and reflected', async () => {
  for (const origin of [SITE, 'https://example.test', 'http://localhost:4322', 'http://127.0.0.1:4322', 'http://localhost']) {
    const response = await run(post(good(), { origin }));
    assert.equal(response.status, 200, origin);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(response.headers.get('Vary'), 'Origin');
  }
});

test('only POST with a JSON content type is accepted', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const response = await run(post(good(), { method }));
    assert.equal(response.status, 405, method);
    assert.equal((await response.json()).ok, false);
  }
  const form = await run(post(null, { raw: 'message=hi', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }));
  assert.equal(form.status, 405);
  const plain = await run(post(null, { raw: JSON.stringify(good()), headers: { 'Content-Type': 'text/plain' } }));
  assert.equal(plain.status, 405);
  assert.equal(calls.length, 0);
});

test('an oversize body is refused, by its declared and by its real length', async () => {
  const declared = await run(post(good(), { headers: { 'Content-Length': '20000' } }));
  assert.equal(declared.status, 413);
  assert.deepEqual(await declared.json(), { ok: false, error: 'too_long' });

  const real = await run(post(good({ message: 'x'.repeat(17000) })));
  assert.equal(real.status, 413);
  assert.deepEqual(await real.json(), { ok: false, error: 'too_long' });
  assert.equal(calls.length, 0);
});

test('validation errors', async () => {
  const cases = [
    [null, 'invalid', 'not json', '{nope'],
    [null, 'invalid', 'json array', '[]'],
    [null, 'invalid', 'json string', '"hi"'],
    [good({ message: '' }), 'invalid', 'empty message'],
    [good({ message: '  \n\t ' }), 'invalid', 'blank message'],
    [good({ message: undefined }), 'invalid', 'missing message'],
    [good({ message: 42 }), 'invalid', 'message not text'],
    [good({ message: 'x'.repeat(4001) }), 'too_long', 'long message'],
    [good({ email: '' }), 'invalid', 'no email'],
    [good({ email: 'not-an-email' }), 'invalid', 'bad email'],
    [good({ email: 'a b@example.com' }), 'invalid', 'email with a space'],
    [good({ email: `${'a'.repeat(250)}@example.com` }), 'too_long', 'long email'],
    [good({ device: 'x'.repeat(121) }), 'too_long', 'long device'],
    [good({ name: 'x'.repeat(121) }), 'too_long', 'long name'],
    [good({ appName: 'x'.repeat(61) }), 'too_long', 'long app name'],
    [good({ page: `https://x.example/${'x'.repeat(300)}` }), 'too_long', 'long page'],
    [good({ app: 'Daily Llama' }), 'invalid', 'app is not a slug'],
    [good({ app: '../etc' }), 'invalid', 'app with a path'],
    [good({ app: 'x'.repeat(41) }), 'invalid', 'long app'],
    [good({ name: { a: 1 } }), 'invalid', 'name not text']
  ];
  for (const [body, code, label, raw] of cases) {
    const response = await run(post(body, { raw }));
    assert.equal(response.status, 400, label);
    assert.deepEqual(await response.json(), { ok: false, error: code }, label);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), SITE, label);
  }
  assert.equal(calls.length, 0);
});

test('limits are counted after trimming, and the edges pass', async () => {
  const response = await run(post(good({ message: `  ${'x'.repeat(4000)}  `, app: 'general', appName: '', device: '', name: '' })));
  assert.equal(response.status, 200);
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.embeds[0].description.length, 4000);
  assert.deepEqual(sent.embeds[0].fields.map(field => field.name), ['App', 'Email', 'Page']);
  assert.equal(sent.embeds[0].fields[0].value, 'Something else');
});

test('a filled honeypot gets a normal answer and goes nowhere', async () => {
  for (const botcheck of ['on', true, 'anything']) {
    const response = await run(post(good({ botcheck })));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  }
  // even when the rest would not pass validation
  const response = await run(post({ botcheck: 'on' }));
  assert.equal(response.status, 200);
  assert.equal(calls.length, 0);
});

test('a good message is forwarded once, with mentions disarmed and user text only in the embed', async () => {
  const nasty = '@everyone @here <@123456789012345678> <@&42> look';
  const response = await run(post(good({
    message: `${nasty}\r\nsecond line\u0000\u0007`, subject: `${nasty} subject`, name: `@everyone\u0000 Sam`, device: '@here phone'
  })));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });

  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url, `${FAKE_WEBHOOK}?wait=true`);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json');

  const sent = JSON.parse(init.body);
  assert.deepEqual(Object.keys(sent).sort(), ['allowed_mentions', 'embeds', 'username']);
  assert.deepEqual(sent.allowed_mentions, { parse: [] });
  assert.equal(sent.username, 'Houston Apps support');
  assert.equal(sent.content, undefined);
  assert.equal(sent.avatar_url, undefined);
  assert.equal(sent.embeds.length, 1);

  const [embed] = sent.embeds;
  assert.equal(embed.title, `${nasty} subject`);
  assert.equal(embed.description, `${nasty}\nsecond line`);
  assert.deepEqual(embed.fields.map(field => field.name), ['App', 'Email', 'Device', 'Name', 'Page']);
  const value = name => embed.fields.find(field => field.name === name).value;
  assert.equal(value('App'), 'Daily Llama (daily-llama)');
  assert.equal(value('Email'), 'someone@example.com');
  assert.equal(value('Name'), '@everyone Sam');
  assert.ok(!Number.isNaN(Date.parse(embed.timestamp)));

  // the mention text exists only inside the embed
  const { embeds, ...outside } = sent;
  assert.ok(JSON.stringify(embeds).includes('@everyone'));
  assert.ok(!JSON.stringify(outside).includes('@everyone'));
  assert.ok(!JSON.stringify(outside).includes('@here'));
  // no control characters survive
  assert.ok(!/[\u0000-\u0009\u000B-\u001F\u007F]/.test(embed.description + embed.title + value('Name')));
});

test('a Discord failure is a 502 that gives nothing away', async () => {
  const quiet = [];
  const realLog = console.log, realError = console.error, realWarn = console.warn;
  console.log = console.error = console.warn = (...args) => quiet.push(args.join(' '));
  try {
    upstream = () => new Response('{"message":"Unknown Webhook SECRET-DETAIL","code":10015}', { status: 404 });
    const refused = await run(post(good()));
    assert.equal(refused.status, 502);
    const refusedText = await refused.text();
    assert.deepEqual(JSON.parse(refusedText), { ok: false, error: 'upstream' });
    assert.ok(!refusedText.includes('SECRET-DETAIL') && !refusedText.includes('webhooks'));

    upstream = () => { throw new TypeError(`fetch failed for ${FAKE_WEBHOOK}`); };
    const threw = await run(post(good()));
    assert.equal(threw.status, 502);
    assert.deepEqual(await threw.json(), { ok: false, error: 'upstream' });
    assert.equal(calls.length, 2);
  } finally {
    console.log = realLog; console.error = realError; console.warn = realWarn;
  }
  assert.deepEqual(quiet, []);
});

test('a missing or unusable secret is a 502 and nothing is sent', async () => {
  for (const broken of [{ ALLOWED_ORIGINS: SITE }, { ALLOWED_ORIGINS: SITE, DISCORD_WEBHOOK_URL: '' }, { ALLOWED_ORIGINS: SITE, DISCORD_WEBHOOK_URL: 'not a url' }, { ALLOWED_ORIGINS: SITE, DISCORD_WEBHOOK_URL: 'http://discord.invalid/x' }]) {
    const response = await worker.fetch(post(good()), broken);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { ok: false, error: 'upstream' });
  }
  assert.equal(calls.length, 0);
});

test('the sixth message in ten minutes from one address is rate limited', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T00:00:00Z') });
  const ip = '198.51.100.7';
  for (let i = 0; i < 5; i++) assert.equal((await run(post(good(), { ip }))).status, 200, `message ${i + 1}`);

  const sixth = await run(post(good(), { ip }));
  assert.equal(sixth.status, 429);
  assert.deepEqual(await sixth.json(), { ok: false, error: 'rate_limited' });
  assert.equal(sixth.headers.get('Access-Control-Allow-Origin'), SITE);
  assert.equal(calls.length, 5);

  // another address is unaffected
  assert.equal((await run(post(good(), { ip: '198.51.100.8' }))).status, 200);
  // and the first address may write again once the window has passed
  t.mock.timers.tick(10 * 60 * 1000 + 1);
  assert.equal((await run(post(good(), { ip }))).status, 200);
});
