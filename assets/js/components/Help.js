// The help panel (layouts/partials/help-panel.html), opened by the «؟»
// beside the search box. That button is a plain link to /help/, so it also works without
// JavaScript, in a new tab, or in a browser without <dialog>.
//
// A dot shows on the button until this visitor has opened the help since
// `version` in data/help.yaml last changed.
import { track } from './track.js';

const SEEN_KEY = 'golha:helpSeen';

export function initializeHelp() {
  const button = document.querySelector('.help-button');
  const panel = document.getElementById('help-panel');
  if (!button) return;

  const version = button.dataset.version;
  let seen = null;
  let stored = true;
  try { seen = localStorage.getItem(SEEN_KEY); } catch { stored = false; }

  function markSeen() {
    button.classList.remove('has-news');
    try { localStorage.setItem(SEEN_KEY, version); } catch { /* storage unavailable */ }
  }

  if (document.querySelector('.help-page')) markSeen();
  // Without storage the dot could never go away, so leave it out.
  else if (stored && seen !== version) button.classList.add('has-news');

  // A search to try: fill the box and let Search.js run it.
  document.addEventListener('click', (e) => {
    const example = e.target.closest?.('.help-example');
    const input = document.getElementById('search-input');
    if (!example || !input) return;
    if (panel?.open) panel.close();
    input.value = example.textContent.trim();
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: 'center' });
    input.dispatchEvent(new Event('input', { bubbles: true }));
    track('help-example', { q: input.value });
  });

  if (!panel || typeof panel.showModal !== 'function') return;

  button.addEventListener('click', (e) => {
    // Let "open in a new tab" work as on any link.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    track('help-open', {
      page: panel.dataset.page,
      dot: button.classList.contains('has-news') ? 'yes' : 'no',
    });
    // Wider screens: just under the button (phones: a sheet, see _help.scss).
    const box = button.getBoundingClientRect();
    panel.style.setProperty('--help-top', `${Math.max(8, box.bottom + 8)}px`);
    panel.style.setProperty('--help-left', `${Math.max(8, box.left)}px`);
    panel.showModal();
    markSeen();
  });

  panel.querySelector('.help-close').addEventListener('click', () => panel.close());
  // The dialog's own area is covered by its children and padding, so check the
  // position: a tap outside the box is a tap on the backdrop.
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
  });
}
