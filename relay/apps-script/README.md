# Support form relay (Google Apps Script)

The support page's contact form posts to this script, and the script forwards each message to a private Discord channel. The site is static and public, so the Discord webhook URL cannot live in it: anyone holding that URL can post to, rename or delete the webhook. Here it is kept in the script's properties, in the owner's Google account.

`Code.gs` is the whole relay. It is not part of the site build.

## Set up

1. Open <https://script.google.com> and choose **New project**. Name it "Houston Apps support relay".
2. Delete the sample code, paste all of `Code.gs`, and save.
3. Open **Project Settings** (the gear in the left bar). Under **Script Properties**, add a property named `DISCORD_WEBHOOK_URL` with the webhook URL as its value, and save.
4. Back in the editor, pick `sendTestMessage` in the function list and press **Run**. Google asks you to authorize the script the first time (it is your own, unverified script: **Advanced**, then **Go to … (unsafe)**, then **Allow**). A test message should arrive in Discord.
5. **Deploy** > **New deployment**. Choose the type **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Press **Deploy** and copy the web app URL (it ends in `/exec`).
6. Put that URL in `SUPPORT_FORM_ENDPOINT` in `src/data/site.ts` and deploy the site. The URL is not a secret.

## Change the script later

Edit, save, then **Deploy** > **Manage deployments** > edit (pencil) > **Version: New version** > **Deploy**. This keeps the same URL. A brand-new deployment gets a new URL.

## Replace the webhook

Make a new webhook in Discord, put its URL in the `DISCORD_WEBHOOK_URL` property, and delete the old webhook. No redeploy is needed.

## What it does and does not do

- Checks length and shape of every field, drops messages that fill the hidden honeypot field, and puts visitor text only inside a Discord embed with mentions disabled.
- Allows 30 messages every ten minutes in total. Apps Script does not show the caller's address or origin, so the limit is shared by everyone and the relay cannot tell which site sent a request. Someone could still send junk to the relay URL; they cannot reach the webhook itself.
- Always answers HTTP 200 with `{ "ok": true }` or `{ "ok": false, "error": "invalid" | "too_long" | "rate_limited" | "upstream" }`.
