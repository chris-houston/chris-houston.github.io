/**
 * Site-wide settings.
 *
 * SUPPORT_FORM_ENDPOINT turns on the contact form on the support page. It is the web app address of
 * the Google Apps Script relay in relay/apps-script (it ends in /exec), which forwards each message
 * to a private Discord channel. The address is public by design: the visitor's browser posts to it.
 * The Discord webhook itself is a secret kept in the script's properties and must never appear in
 * this repository.
 * While it is the empty string the form is not rendered at all and support is by email link only.
 */
export const SUPPORT_FORM_ENDPOINT: string = 'https://script.google.com/macros/s/AKfycbzgkhh2IPP4ir9DQQG0Xz0GqvzqvoYUHpWNd4DogwRFQPVHKT8W0HEUesheAXddTJOmcg/exec';
