/**
 * Site-wide settings.
 *
 * SUPPORT_FORM_ENDPOINT turns on the contact form on the support page. It is the address of the
 * Cloudflare Worker in worker/support-form (for example https://support-form.<account>.workers.dev),
 * which forwards each message to a private Discord channel. The address is public by design: it is
 * sent to from the visitor's browser. The Discord webhook itself is a secret kept in Cloudflare and
 * must never appear in this repository.
 * While it is the empty string the form is not rendered at all and support is by email link only.
 */
export const SUPPORT_FORM_ENDPOINT: string = '';
