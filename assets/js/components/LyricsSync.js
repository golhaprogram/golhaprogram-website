// «همراهی با شعر»: highlights the line being sung while the program plays.
//
// A program with timed lyrics has a WebVTT file next to its Markdown file
// (e.g. 100.vtt for 100.md, made with https://github.com/golhaprogram/hamahang).
// layouts/partials/audio-player.html adds it to the <audio> as a metadata
// <track>, so the browser parses it and fires cuechange as the audio plays.
//
// Here each rendered lyric line (a <p>, split at its <br>s) is wrapped in a
// <span class="lyric-line">, and the cues are matched to those lines by text,
// so a line sung twice lights up twice. Labels such as «(مولوی)» simply match
// no cue.
//
// While following is on: the current line is highlighted and kept in view.
// If the reader scrolls by hand, following waits 5 seconds, then brings the
// current line back, but only if the lyrics still fill a good part of the
// screen (not if they've gone off to the credits or comments). Once the
// comments reach the middle of the screen, nothing pulls the reader back, not
// even a new line starting, and never while they're typing (a comment in the remark42 iframe, the search box).
// Seeking always jumps to the line, even while paused. And
// tapping a line plays from it. Between lines, while only the music plays,
// a thin bar sits where the text is waiting (before the next line, or after
// the last one, also when the next is a line sung before) and fills up as
// the gap goes by. The choice is remembered in
// localStorage.
//
// Links (TimeLinks.js): while following, the line being sung has a small
// share button, which shares a link to that line's start (this time it's
// sung, if it's sung more than once). A link opened to a time shows its line
// (scrolls to it and marks it for a few seconds) whether following is on or
// not: whoever sent it wanted that line seen.

import { shareMoment, programTitle } from './TimeLinks.js';

const STORAGE_KEY = 'golha:lyricsFollow';

// Umami custom events (production only; window.umami is absent elsewhere).
// Umami bills every event and every stored property, so these carry no data:
// the page URL already says which program, and the state is in the name.
//   lyrics-follow-off / lyrics-follow-on  the reader flipped the switch
//   lyrics-line-tap                       the reader tapped a line to play it
//   share-line                            the reader shared the line being sung
//                                         (share-moment, time-link-open: TimeLinks.js)
//   lyrics-pulled-back                    the page scrolled the reader back to
//                                         the current line after they had
//                                         scrolled away (at most 5 per page)
function trackEvent(name) {
  try { window.umami?.track(name); } catch {}
}
const MANUAL_SCROLL_PAUSE_MS = 5000;

// Compare lines ignoring spacing, nim-fasele, punctuation, diacritics and
// Arabic ي/ك, so small spelling fixes in the .md don't break the match.
function norm(s) {
  return String(s)
    .normalize('NFC')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

// Wrap each line of the lyrics in a span; returns the spans in order.
function wrapLines(container) {
  const lines = [];
  container.querySelectorAll(':scope > p').forEach((p) => {
    const groups = [[]];
    [...p.childNodes].forEach((node) => {
      if (node.nodeName === 'BR') groups.push([]);
      else groups[groups.length - 1].push(node);
    });
    groups.forEach((nodes) => {
      if (!nodes.some((n) => n.textContent.trim())) return;
      const span = document.createElement('span');
      span.className = 'lyric-line';
      nodes[0].before(span);
      nodes.forEach((n) => span.append(n));
      lines.push(span);
    });
  });
  return lines;
}

// Pair each cue with the line that has its text. A line can be sung more
// than once (a reprise, a refrain, a line the announcer reads again): all its
// cues light the same line. If a text is written more than once in the .md,
// the k-th time it's sung goes to its k-th copy, and any extra times to the
// last copy. Tapping a line plays it from its first time.
function matchCues(cues, lines) {
  const byText = new Map(); // text -> lines with that text, in page order
  lines.forEach((line) => {
    const k = norm(line.textContent);
    if (!k) return;
    if (!byText.has(k)) byText.set(k, []);
    byText.get(k).push(line);
  });
  const pairs = new Map(); // cue -> line
  const seen = new Map(); // text -> times sung so far
  const unmatched = [];
  for (const cue of [...cues].sort((a, b) => a.startTime - b.startTime)) {
    const k = norm(cue.text);
    if (!k) continue;
    const copies = byText.get(k);
    if (!copies) {
      unmatched.push(cue.text);
      continue;
    }
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    const line = copies[Math.min(n, copies.length - 1)];
    pairs.set(cue, line);
    if (line.dataset.start === undefined) line.dataset.start = cue.startTime;
  }
  if (unmatched.length) console.warn('Lyrics: cues that match no line of the text:', unmatched);
  return pairs;
}

function whenCuesReady(trackEl) {
  const track = trackEl.track;
  track.mode = 'hidden'; // load and fire cuechange, but draw nothing
  if (track.cues && track.cues.length) return Promise.resolve(track);
  return new Promise((resolve, reject) => {
    trackEl.addEventListener('load', () => resolve(track), { once: true });
    trackEl.addEventListener('error', () => reject(new Error('Could not load ' + trackEl.src)), { once: true });
  });
}

export async function initializeLyricsSync() {
  const player = document.querySelector('.audio-player[data-lyrics-sync]');
  const content = document.querySelector('.program .content');
  if (!player || !content) return;
  const audio = player.querySelector('audio');
  const trackEl = audio.querySelector('track');
  const toggle = player.querySelector('.lyrics-follow');

  const track = await whenCuesReady(trackEl);
  const lines = wrapLines(content);
  const pairs = matchCues([...track.cues], lines);
  if (pairs.size === 0) return;

  // Matched cues in time order, for finding the gap the music is in.
  const timeline = [...pairs]
    .map(([cue, line]) => ({ start: cue.startTime, end: cue.endTime, line }))
    .sort((a, b) => a.start - b.start);

  // Where each poem starts, for the marks on the progress bar
  // (PlayerControls.js): a poem is what lies between two --- rules, and its
  // label is the first «(…)» line in it. A reprise starts a poem again.
  const sectionOf = new Map(); // <p> -> section { n, label }
  {
    let sec = { n: 0, label: '' };
    for (const el of content.children) {
      if (el.tagName === 'HR') { sec = { n: sec.n + 1, label: '' }; continue; }
      if (el.tagName !== 'P') continue;
      const t = el.textContent.trim();
      if (!sec.label && /^\(.*\)$/.test(t)) sec.label = t.slice(1, -1);
      sectionOf.set(el, sec);
    }
  }
  const poems = [];
  let lastSection = null;
  for (const c of timeline) {
    const sec = sectionOf.get(c.line.closest('p'));
    if (sec && sec.n !== lastSection) poems.push({ t: c.start, label: sec.label });
    if (sec) lastSection = sec.n;
  }
  audio._golhaPoems = poems;
  audio.dispatchEvent(new CustomEvent('golha:poems', { detail: poems }));

  const gap = document.createElement('span');
  gap.className = 'music-gap';
  gap.setAttribute('aria-hidden', 'true');
  gap.innerHTML = '<span class="music-gap-bar"><span class="music-gap-fill"></span></span>';
  const gapFill = gap.querySelector('.music-gap-fill');

  // Share button on the line being sung.
  const lineShare = document.createElement('button');
  lineShare.type = 'button';
  lineShare.className = 'line-share';
  lineShare.title = 'اشتراک این بیت';
  lineShare.setAttribute('aria-label', 'اشتراک این بیت');
  lineShare.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
  let activeStart = 0;
  lineShare.addEventListener('click', (e) => {
    e.stopPropagation(); // not a tap on the line (which would play it)
    const text = `«${active?.textContent.trim() ?? ''}»\n${programTitle(player)}`;
    shareMoment(activeStart, text, 'share-line');
  });

  let follow = true;
  try { follow = localStorage.getItem(STORAGE_KEY) !== 'off'; } catch {}
  let active = null;
  let started = false;
  let manualScrollAt = 0;
  let lastPullBack = 0;
  let pullBacks = 0;

  const setFollow = (on) => {
    follow = on;
    toggle.setAttribute('aria-pressed', String(on));
    content.classList.toggle('lyrics-following', on);
    try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch {}
    if (!on) {
      setActive(null);
      gap.remove();
    } else update();
  };

  const setActive = (line) => {
    if (line === active) return;
    active?.classList.remove('is-active');
    active = line;
    if (!line) return lineShare.remove();
    line.classList.add('is-active');
    line.append(lineShare);
    autoScroll(line);
  };

  const handsOff = () => Date.now() - manualScrollAt > MANUAL_SCROLL_PAUSE_MS;

  const autoScroll = (el) => {
    if (!audio.paused && handsOff() && !typing() && !inComments()) scrollToLine(el);
  };

  // The line being sung, or the music bar while the text waits.
  const target = () => active || (gap.isConnected ? gap : null);

  // Do the lyrics fill at least 40% of the screen below the player? If the
  // reader went off to the credits or the comments, don't pull them back.
  const lyricsOnScreen = () => {
    const r = content.getBoundingClientRect();
    const top = Math.max(0, player.getBoundingClientRect().bottom);
    const bottom = window.innerHeight;
    const shown = Math.min(r.bottom, bottom) - Math.max(r.top, top);
    return shown >= (bottom - top) * 0.4;
  };

  // Did the reader scroll down to the comments themselves (the comments reach
  // above the middle of the screen when their scrolling stops)? Then nothing,
  // not even a new line starting, pulls them back up until they scroll back,
  // seek or tap a line. Only the reader's own scrolling counts: following the
  // last lines can bring the comments up too.
  const comments = document.querySelector('.comments-section');
  const commentsUp = () => {
    if (!comments) return false;
    const top = Math.max(0, player.getBoundingClientRect().bottom);
    return comments.getBoundingClientRect().top < (top + window.innerHeight) / 2;
  };
  let parked = false;
  window.addEventListener('scroll', () => {
    if (Date.now() - manualScrollAt < 1500) parked = commentsUp();
  }, { passive: true });
  const inComments = () => parked;

  // Focus in a text field, or in an iframe (the remark42 comment box lives in
  // one, so its keystrokes never reach this page): the reader is typing.
  const typing = () => {
    const el = document.activeElement;
    return !!el && (el.tagName === 'IFRAME' || el.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
  };

  // Music only: put the bar where the text is waiting and fill it by how far
  // through the gap we are.
  const showGap = (t) => {
    if (!started) return gap.remove();
    const i = timeline.findIndex((c) => c.start > t);
    const next = i === -1 ? null : timeline[i];
    const prev = i === -1 ? timeline[timeline.length - 1] : timeline[i - 1];
    const from = prev ? Math.min(prev.end, t) : 0;
    const to = next ? next.start : (isFinite(audio.duration) ? audio.duration : t);
    const frac = to > from ? (t - from) / (to - from) : 1;
    gapFill.style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`;
    // Usually the bar waits before the next line. But if the next line comes
    // back to one already on the page (a line read again, a reprise), it
    // stays after the last one sung until the voice returns.
    const ahead = next && (!prev || (prev.line.compareDocumentPosition(next.line) & Node.DOCUMENT_POSITION_FOLLOWING));
    const moved = ahead ? gap.nextElementSibling !== next.line : gap.previousElementSibling !== prev.line;
    if (moved) {
      if (ahead) next.line.before(gap);
      else prev.line.after(gap);
      autoScroll(gap);
    }
  };

  // Put the line about a third of the way down the space under the sticky player.
  const scrollToLine = (line) => {
    const playerBottom = Math.max(0, player.getBoundingClientRect().bottom);
    const free = window.innerHeight - playerBottom;
    const r = line.getBoundingClientRect();
    if (r.top > playerBottom + free * 0.15 && r.bottom < window.innerHeight - free * 0.25) return false;
    const target = window.scrollY + r.top - playerBottom - free / 3;
    window.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
    return true;
  };

  const update = () => {
    if (!follow) return;
    const t = audio.currentTime;
    const cue = [...track.activeCues].find((c) => pairs.has(c));
    if (cue) activeStart = cue.startTime;
    setActive(cue ? pairs.get(cue) : null);
    if (cue) gap.remove();
    else showGap(t);
    // Bring the current line back after a manual scroll (scrollToLine does
    // nothing if it's already comfortably in view).
    const el = target();
    if (el && !audio.paused && handsOff() && !typing() && !inComments() && lyricsOnScreen() && scrollToLine(el)) {
      // Count it only if the reader had scrolled away since we last moved them.
      if (manualScrollAt > lastPullBack && pullBacks < 5) {
        pullBacks++;
        trackEvent('lyrics-pulled-back');
      }
      lastPullBack = Date.now();
    }
  };

  track.addEventListener('cuechange', update);
  audio.addEventListener('timeupdate', update);
  audio.addEventListener('play', () => {
    started = true;
    content.classList.add('is-playing');
    update();
  });
  audio.addEventListener('pause', () => content.classList.remove('is-playing'));
  // Seeking (the progress bar, or tapping a line) always shows where you are.
  audio.addEventListener('seeked', () => {
    if (!follow) return;
    started = true;
    manualScrollAt = 0;
    parked = false;
    update();
    const el = target();
    if (el) scrollToLine(el);
  });

  ['wheel', 'touchmove', 'keydown'].forEach((type) =>
    window.addEventListener(type, (e) => {
      if (type === 'keydown' && !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) return;
      manualScrollAt = Date.now();
    }, { passive: true })
  );

  content.addEventListener('click', (e) => {
    if (!follow) return;
    const line = e.target.closest('.lyric-line[data-start]');
    if (!line || e.target.closest('a')) return;
    audio.currentTime = parseFloat(line.dataset.start);
    manualScrollAt = 0;
    trackEvent('lyrics-line-tap');
    audio.play().catch(() => {});
  });

  // A link to a time: show its line (the one sung then, or the next one).
  const showLinked = (t) => {
    const entry = timeline.find((c) => t >= c.start && t < c.end) || timeline.find((c) => c.start > t);
    if (!entry) return;
    manualScrollAt = 0;
    parked = false;
    content.querySelectorAll('.lyric-line.is-linked').forEach((l) => l.classList.remove('is-linked'));
    entry.line.classList.add('is-linked');
    setTimeout(() => entry.line.classList.remove('is-linked'), 4000);
    // Once more after the smooth scroll: by then the player has stuck to the
    // top and shrunk, and the web fonts may have moved the text.
    scrollToLine(entry.line);
    setTimeout(() => (document.fonts?.ready ?? Promise.resolve()).then(() => scrollToLine(entry.line)), 700);
  };
  audio.addEventListener('golha:timelink', (e) => showLinked(e.detail.t));

  toggle.addEventListener('click', () => {
    setFollow(!follow);
    trackEvent(follow ? 'lyrics-follow-on' : 'lyrics-follow-off');
  });
  toggle.hidden = false;
  setFollow(follow);
  // A link opened while the lyrics were still loading.
  if (audio.dataset.linkedTime) showLinked(parseFloat(audio.dataset.linkedTime));
}
