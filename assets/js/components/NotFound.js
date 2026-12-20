// Umami: 404 { path, from } on the "not found" page, so broken links (old
// WordPress URLs, typos in links from other sites) show up with where they
// came from. from is the referring site's host, or '' when there is none.
import { track } from './track.js';

export function initializeNotFound() {
  if (document.body.dataset.page !== '404') return;
  let from = '';
  try { from = document.referrer ? new URL(document.referrer).host : ''; } catch {}
  track('404', { path: decodeURIComponent(location.pathname), from });
}
