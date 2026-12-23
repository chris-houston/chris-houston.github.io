/**
 * Houston Apps support relay (Google Apps Script web app).
 *
 * The support form on the site posts here. This script checks the message and forwards it to a
 * private Discord channel. The Discord webhook URL is a secret: it lives only in this project's
 * Script Properties (DISCORD_WEBHOOK_URL) and must never be pasted into this file or the site.
 *
 * Answers are always HTTP 200 with JSON: { ok: true } or { ok: false, error: code }.
 */

var LIMITS = { message: 4000, email: 254, device: 120, name: 120, appName: 60, subject: 150, page: 300 };
var MAX_PER_WINDOW = 30;          // messages allowed in each ten-minute window, all visitors together
var WINDOW_SECONDS = 600;

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!raw || raw.length > 16000) return answer({ ok: false, error: 'too_long' });

    var data;
    try { data = JSON.parse(raw); } catch (err) { return answer({ ok: false, error: 'invalid' }); }
    if (!data || typeof data !== 'object') return answer({ ok: false, error: 'invalid' });

    // a filled honeypot is a bot: say thanks and forward nothing
    if (clean(data.botcheck, 100)) return answer({ ok: true });

    var message = clean(data.message, LIMITS.message + 1);
    var email = clean(data.email, LIMITS.email + 1);
    if (!message || message.length > LIMITS.message) return answer({ ok: false, error: message ? 'too_long' : 'invalid' });
    if (!email || email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return answer({ ok: false, error: 'invalid' });

    var app = clean(data.app, 41);
    if (app && app !== 'general' && !/^[a-z0-9-]{1,40}$/.test(app)) return answer({ ok: false, error: 'invalid' });

    if (overLimit()) return answer({ ok: false, error: 'rate_limited' });

    var webhook = PropertiesService.getScriptProperties().getProperty('DISCORD_WEBHOOK_URL');
    if (!webhook) return answer({ ok: false, error: 'upstream' });

    var fields = [];
    addField(fields, 'App', clean(data.appName, LIMITS.appName) || app || 'General');
    addField(fields, 'Email', email);
    addField(fields, 'Device', clean(data.device, LIMITS.device));
    addField(fields, 'Name', clean(data.name, LIMITS.name));
    addField(fields, 'Page', clean(data.page, LIMITS.page));

    // visitor text only ever goes into the embed, and allowed_mentions stops any @ from pinging
    var body = {
      username: 'Houston Apps support',
      allowed_mentions: { parse: [] },
      embeds: [{
        title: clean(data.subject, LIMITS.subject) || 'Houston Apps support',
        description: message,
        fields: fields,
        timestamp: new Date().toISOString()
      }]
    };

    var response = UrlFetchApp.fetch(webhook, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });
    var code = response.getResponseCode();
    return answer(code >= 200 && code < 300 ? { ok: true } : { ok: false, error: 'upstream' });
  } catch (err) {
    return answer({ ok: false, error: 'upstream' });
  }
}

/** Opening the address in a browser shows that the relay is alive, and nothing else. */
function doGet() {
  return answer({ ok: true, service: 'Houston Apps support relay' });
}

function answer(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

/** Text only, without control characters, trimmed and cut to a length. */
function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function addField(fields, name, value) {
  if (value) fields.push({ name: name, value: value.slice(0, 1024), inline: name !== 'Page' });
}

/** A shared counter: Apps Script cannot see who is calling, so the limit is for everyone together. */
function overLimit() {
  var cache = CacheService.getScriptCache();
  var lock = LockService.getScriptLock();
  try { lock.waitLock(3000); } catch (err) { return false; }
  try {
    var count = Number(cache.get('count') || 0);
    if (count >= MAX_PER_WINDOW) return true;
    // the window starts with its first message; later messages keep the time that is left
    if (count === 0) cache.put('started', String(Date.now()), WINDOW_SECONDS);
    var started = Number(cache.get('started') || Date.now());
    var left = Math.max(1, WINDOW_SECONDS - Math.floor((Date.now() - started) / 1000));
    cache.put('count', String(count + 1), left);
    return false;
  } finally {
    lock.releaseLock();
  }
}

/** Run this once from the editor (Run button) to check the webhook: it posts one test message. */
function sendTestMessage() {
  var result = doPost({ postData: { contents: JSON.stringify({
    app: 'general', appName: 'Test', subject: 'Relay test', email: 'test@example.com',
    message: 'If you can read this in Discord, the relay works.', device: '', name: '', page: '', botcheck: ''
  }) } });
  Logger.log(result.getContent());
}
