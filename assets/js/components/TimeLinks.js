// Links to a moment in a program: …/programs/golhaye-rangarang/206/#t=598.2
//
// Opening one sets the player to that time (on every program page, timed
// lyrics or not). Browsers don't let audio start by itself on page load, so
// if play() is refused, a «پخش از ۹:۵۸» button appears in the player; one tap
// plays. A #t= link followed later on the same page (say, from a comment)
// works the same. The time also accepts m:ss or h:mm:ss.
//
// The share button in the player shares the current moment; LyricsSync.js
// adds one to the line being sung, which shares that line's start. Sharing
// uses the system share sheet where there is one (phones), and otherwise
// copies the link.
//
// LyricsSync.js learns about an opened link from audio.dataset.linkedTime
// (if it's still loading the lyrics) or the 'golha:timelink' event, and then
// shows the line, even with «همراهی با شعر» off.

import { track } from './track.js';
const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);


// "598.2", "9:58", "1:02:03" → seconds, or null.
export function parseTime(s) {
  if (!s || !/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s)) return null;
  return s.split(':').reduce((acc, part) => acc * 60 + parseFloat(part), 0);
}

// 598.24 → "۹:۵۸"
export function clock(t) {
  t = Math.floor(t);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return fa(h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`);
}

// A shared link carries ?utm_source=share&utm_medium=line|moment, so Umami's
// UTM report and journeys show visits that came from a share (messaging apps
// usually send no referrer). The page's canonical URL has no query, so search
// engines still see one page.
export function linkAt(t, medium) {
  const url = location.origin + location.pathname + (medium ? `?utm_source=share&utm_medium=${medium}` : '');
  return t >= 1 ? `${url}#t=${Math.round(t * 10) / 10}` : url;
}

let toastTimer = 0;
function toast(msg) {
  const el = document.querySelector('.share-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2500);
}

// Share a moment: the system share sheet if there is one, else copy the link.
// text: what's shared with the link (the line, or the program's title).
// kind: 'line' or 'moment'. Sends share-<kind> once the outcome is known,
// with { t: seconds, result: shared | cancelled | copied | shown }.
export async function shareMoment(t, text, kind) {
  const url = linkAt(t, kind);
  const done = (result) => track(`share-${kind}`, { t: Math.round(t), result });
  if (navigator.share) {
    try {
      await navigator.share({ title: document.title, text, url });
      return done('shared');
    } catch (err) {
      if (err.name === 'AbortError') return done('cancelled'); // the reader closed the sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('پیوند کپی شد');
    done('copied');
  } catch {
    window.prompt('پیوند این لحظه:', url);
    done('shown');
  }
}

function programTitle(player) {
  return player.querySelector('.player-title')?.textContent.trim() || document.title;
}

function seekTo(audio, t) {
  const go = () => {
    audio.currentTime = Math.min(t, isFinite(audio.duration) ? Math.max(0, audio.duration - 1) : t);
    audio.dataset.linkedTime = String(t);
    audio.dispatchEvent(new CustomEvent('golha:timelink', { detail: { t } }));
  };
  if (audio.readyState >= 1) go();
  else audio.addEventListener('loadedmetadata', go, { once: true });
}

export function initializeTimeLinks() {
  const player = document.querySelector('.program .audio-player');
  const audio = player?.querySelector('audio');
  if (!audio) return;

  const prompt = player.querySelector('.play-from');
  const hidePrompt = () => { if (prompt) prompt.hidden = true; };
  audio.addEventListener('play', hidePrompt);
  prompt?.addEventListener('click', () => audio.play().catch(() => {}));

  const open = (first) => {
    const m = /^#t=([\d:.]+)$/.exec(location.hash);
    const t = m && parseTime(m[1]);
    if (t == null) return;
    seekTo(audio, t);
    if (first) {
      const via = new URLSearchParams(location.search).get('utm_source') === 'share' ? 'share' : 'other';
      track('time-link-open', { t: Math.round(t), via });
    }
    audio.play().catch(() => {
      // Not allowed to start by itself: one tap will.
      if (!prompt) return;
      prompt.textContent = `▶ پخش از ${clock(t)}`;
      prompt.hidden = false;
    });
  };
  open(true);
  window.addEventListener('hashchange', () => open(false));

  const share = player.querySelector('.share-button');
  if (share) {
    share.hidden = false;
    share.addEventListener('click', () => shareMoment(audio.currentTime, programTitle(player), 'moment'));
  }
}

export { programTitle };
