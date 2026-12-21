/**
 * Site-wide settings.
 *
 * WEB3FORMS_ACCESS_KEY turns on the contact form on the support page. It is the access key of a
 * Web3Forms form (https://web3forms.com), which forwards each message to the inbox the key was
 * created for. The key is public by design: it is sent from the visitor's browser.
 * While it is the empty string the form is not rendered at all and support is by email link only.
 */
export const WEB3FORMS_ACCESS_KEY: string = '';
