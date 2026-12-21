# support-form

A small Cloudflare Worker behind the contact form on the support page. The form posts a JSON
message to the Worker; the Worker checks it and forwards it to a Discord channel through a webhook.

It exists because the site is static and public. A Discord webhook URL is a secret: anyone who has
it can post to the channel or delete the webhook. So the URL lives only in Cloudflare, as a secret
named `DISCORD_WEBHOOK_URL`. Never put it in this repository, in `wrangler.toml`, in an issue or in
a commit message.

This folder is not part of the Astro build. Nothing in it is published with the site.

## What you need

- A free Cloudflare account (https://dash.cloudflare.com/sign-up). No domain and no card needed.
- The Discord webhook URL for the channel the messages should land in
  (Discord: channel settings > Integrations > Webhooks > New Webhook > Copy Webhook URL).

Set it up one of two ways. Both end with the same Worker.

## A. In the Cloudflare dashboard (no tools to install)

Cloudflare renames its menus from time to time; the names below may differ slightly.

1. Sign in at https://dash.cloudflare.com and open **Workers & Pages**.
2. Choose **Create**, then **Create Worker** (the "Hello World" starter). Name it `support-form`
   and choose **Deploy**.
3. Choose **Edit code**. Delete everything in the editor, paste the whole of
   [`src/index.js`](src/index.js), and choose **Deploy**.
4. Go back to the Worker and open **Settings > Variables and Secrets**. Add two entries:
   - Type **Secret**, name `DISCORD_WEBHOOK_URL`, value: the Discord webhook URL.
   - Type **Text**, name `ALLOWED_ORIGINS`, value: `https://chris-houston.github.io`
   Then **Deploy** so they take effect.
5. Copy the Worker's address from its overview page. It looks like
   `https://support-form.<your-account>.workers.dev`.

## B. From the command line

Needs Node.js 20 or newer. Run these in this folder (`worker/support-form`).

```sh
npx wrangler login                            # opens the browser to sign in to Cloudflare
npx wrangler deploy                           # publishes the Worker and prints its address
npx wrangler secret put DISCORD_WEBHOOK_URL   # asks for the webhook URL; paste it and press Enter
```

`ALLOWED_ORIGINS` is already set in `wrangler.toml`. The secret is typed at a prompt so it never
lands in a file or in your shell history.

## C. Switch the form on

Put the Worker's address in `src/data/site.ts` at the root of the repository:

```ts
export const SUPPORT_FORM_ENDPOINT: string = 'https://support-form.<your-account>.workers.dev';
```

That address is public (every visitor's browser sends to it), so it is fine to commit. Build and
deploy the site as usual. While the constant is the empty string the support page has no form.

## D. Test it

Replace the address with your Worker's. The `Origin` header matters: the Worker refuses requests
that do not come from an allowed origin.

```sh
curl -i https://support-form.<your-account>.workers.dev \
  -H 'Origin: https://chris-houston.github.io' \
  -H 'Content-Type: application/json' \
  -d '{"app":"general","subject":"Test","email":"me@example.com","message":"Hello from curl"}'
```

Expect `HTTP/2 200` and `{"ok":true}`, and the message in the Discord channel a moment later.

- Without the `Origin` line, or with another origin: `403` and `{"ok":false,"error":"forbidden"}`.
- `502` and `{"ok":false,"error":"upstream"}`: the secret is missing or mistyped, or Discord
  refused the message. Set the secret again.

The unit tests run without Cloudflare or Discord (Node.js 22):

```sh
node --test
```

## What the Worker accepts

`POST` with `Content-Type: application/json`, at most 16 KB:

| Field      | Rule                                                        |
| ---------- | ----------------------------------------------------------- |
| `message`  | required, 1 to 4000 characters                              |
| `email`    | required, an email address, at most 254 characters          |
| `app`      | an app slug (`a-z`, `0-9`, `-`, at most 40) or `general`     |
| `appName`  | optional, at most 60                                        |
| `subject`  | optional, at most 150                                       |
| `device`   | optional, at most 120                                       |
| `name`     | optional, at most 120                                       |
| `page`     | optional, at most 300                                       |
| `botcheck` | a honeypot: must be empty. A filled one is answered as sent and dropped. |

Answers: `200 {"ok":true}`, or `{"ok":false,"error":"..."}` with `400` (`invalid`, `too_long`),
`403` (`forbidden`), `405` (`method_not_allowed`), `413` (`too_long`), `429` (`rate_limited`) or
`502` (`upstream`).

In Discord each message is one embed: the subject as its title, the message as its text, and the
app, email, device, name and page as fields. What a visitor types only ever goes into that embed,
and the Worker sends `allowed_mentions: { parse: [] }`, so `@everyone`, `@here` and user or role
mentions in a message cannot ping anyone. The Worker does not log or store messages or addresses.

## Limits and abuse

- Cloudflare's free plan allows 100,000 Worker requests a day at the time of writing; check
  Cloudflare's pricing page for the current number. Past the limit the Worker stops answering
  until the next day and the form tells people to email instead.
- The Worker has a built-in limit of 5 messages per 10 minutes per IP address. It is best-effort
  only: the count is kept in memory, Cloudflare runs many copies of a Worker and restarts them
  whenever it likes, and none of them share the count. It slows a burst from one address; it does
  not stop a determined sender.
- For a dependable limit, add a Cloudflare rate limiting rule (Security > WAF > Rate limiting
  rules) on the Worker's path, for example 10 requests per minute per IP. Those rules belong to a
  domain you have added to Cloudflare, so this needs the Worker on a custom domain or route rather
  than only on `workers.dev`; check Cloudflare's documentation for what your plan includes.
- The `Origin` check keeps other websites from using the form. It does not stop a script, which
  can send any header it likes. If the channel is ever flooded, rotate the webhook (below) or set
  `SUPPORT_FORM_ENDPOINT` back to `''` and redeploy the site.

## Rotating the webhook

Do this if the webhook URL may have leaked, or whenever you like.

1. In Discord, open the channel's settings > Integrations > Webhooks, create a new webhook and
   copy its URL.
2. Store it: run `npx wrangler secret put DISCORD_WEBHOOK_URL` here and paste the new URL, or in
   the dashboard edit `DISCORD_WEBHOOK_URL` under Settings > Variables and Secrets and deploy.
3. Send a test (section D).
4. Delete the old webhook in Discord. From then on the old URL does nothing.

The site needs no change: the Worker's address stays the same.
