// The program page's own audio controls, drawn over the same <audio> element
// (which keeps doing the playing, so LyricsSync, TimeLinks, MediaSession and
// the download/share row work as before).
//
//   ⏪ ۱۰  ▶  ۱۰ ⏩   ۳:۲۰ ━━━━━●───────── ۲۸:۰۳   ۱×   🔊
//
// - Play/pause, 10 s back and forward.
// - A progress bar, left to right like other players (the page is RTL, the
//   timeline isn't): what has loaded, what has played, and where each poem
//   starts (marks from LyricsSync.js, a reprise gets its own; dragging near
//   one snaps to it). Drag or tap it;
//   with the keyboard it's a slider (←/→ 5 s, PageUp/PageDown 30 s,
//   Home/End). While dragging, the time shows where you'd land; the audio
//   only seeks on release.
// - Times in Persian digits; a speed button (۱× → ۱٫۲۵× → ۱٫۵× → ۰٫۷۵×);
//   volume on devices with a mouse (phones use their buttons).
// - Resume: the position is saved in this browser per program, and a
//   «ادامه از ۲۳:۱۰» button offers to go back there (not done by itself).
// - Keys anywhere on the page, unless typing: ← / → 10 s. Space plays or
//   pauses when focus is in the player (elsewhere it keeps scrolling the
//   page, which readers of long lyrics use).
//
// Without JS, or if the audio fails to load, the browser's own controls stay
// (they're only hidden once this has started, and come back on an error).

const SKIP = 10;
const SNAP_PX = { mouse: 8, touch: 16 }; // how close to a poem mark snaps to it
const SPEEDS = [1, 1.25, 1.5, 0.75];
const RESUME_MIN = 30; // seconds: don't offer to resume the first half minute…
const RESUME_TAIL = 30; // …or the last half minute (that's finished)

const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/\./g, '٫');

function clock(t) {
  if (!isFinite(t) || t < 0) t = 0;
  t = Math.floor(t);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return fa(h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`);
}

function trackEvent(name) {
  try { window.umami?.track(name); } catch {}
}

const ICONS = {
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  // A circular arrow around «۱۰», as in podcast apps.
  back: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 3.5v3.7h3.7"/><text x="12.4" y="15.6" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" stroke="none" font-family="inherit">۱۰</text>',
  fwd: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v3.7h-3.7"/><text x="11.6" y="15.6" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" stroke="none" font-family="inherit">۱۰</text>',
  vol: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="m17 9 4 6m0-6-4 6"/>',
};
const svg = (name, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

function build() {
  const root = document.createElement('div');
  root.className = 'pc';
  root.dir = 'ltr';
  root.innerHTML = `
    <div class="pc-buttons">
      <button type="button" class="pc-btn pc-back" aria-label="۱۰ ثانیه عقب" title="۱۰ ثانیه عقب">${svg('back', 26)}</button>
      <button type="button" class="pc-btn pc-play" aria-label="پخش" title="پخش">${svg('play', 26)}</button>
      <button type="button" class="pc-btn pc-fwd" aria-label="۱۰ ثانیه جلو" title="۱۰ ثانیه جلو">${svg('fwd', 26)}</button>
    </div>
    <span class="pc-time pc-cur" aria-hidden="true">۰:۰۰</span>
    <div class="pc-bar" role="slider" tabindex="0" aria-label="موقعیت پخش" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-valuetext="۰:۰۰">
      <div class="pc-track">
        <div class="pc-loaded"></div>
        <div class="pc-played"></div>
        <div class="pc-marks"></div>
      </div>
      <div class="pc-thumb"></div>
    </div>
    <span class="pc-time pc-dur" aria-hidden="true">۰:۰۰</span>
    <div class="pc-extra">
      <button type="button" class="pc-btn pc-speed" aria-label="سرعت پخش" title="سرعت پخش">۱×</button>
      <button type="button" class="pc-btn pc-vol" aria-label="بی‌صدا" title="بی‌صدا">${svg('vol', 20)}</button>
      <input type="range" class="pc-volume" min="0" max="1" step="0.05" value="1" aria-label="بلندی صدا">
    </div>`;
  return root;
}

export function initializePlayerControls() {
  const player = document.querySelector('.program .audio-player');
  const audio = player?.querySelector('audio');
  if (!audio) return;
  const container = player.querySelector('.audio-container');

  const ui = build();
  const $ = (s) => ui.querySelector(s);
  const playBtn = $('.pc-play');
  const bar = $('.pc-bar');
  const played = $('.pc-played');
  const loaded = $('.pc-loaded');
  const thumb = $('.pc-thumb');
  const marks = $('.pc-marks');
  const cur = $('.pc-cur');
  const dur = $('.pc-dur');
  const speedBtn = $('.pc-speed');
  const volBtn = $('.pc-vol');
  const volume = $('.pc-volume');

  container.append(ui);
  audio.controls = false;
  player.classList.add('has-controls');

  // Back to the browser's controls if the audio can't be played.
  const fallBack = () => {
    audio.controls = true;
    player.classList.remove('has-controls');
    ui.remove();
  };
  audio.addEventListener('error', fallBack);
  audio.querySelector('source')?.addEventListener('error', fallBack);

  const duration = () => (isFinite(audio.duration) ? audio.duration : 0);
  const seek = (t) => {
    const d = duration();
    audio.currentTime = Math.max(0, d ? Math.min(t, d - 0.25) : t);
  };

  // --- play / pause, skip -------------------------------------------------
  const showPlaying = () => {
    const playing = !audio.paused;
    playBtn.innerHTML = svg(playing ? 'pause' : 'play', 26);
    playBtn.setAttribute('aria-label', playing ? 'توقف' : 'پخش');
    playBtn.title = playing ? 'توقف' : 'پخش';
  };
  const toggle = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
  playBtn.addEventListener('click', toggle);
  $('.pc-back').addEventListener('click', () => seek(audio.currentTime - SKIP));
  $('.pc-fwd').addEventListener('click', () => seek(audio.currentTime + SKIP));
  audio.addEventListener('play', showPlaying);
  audio.addEventListener('pause', showPlaying);
  audio.addEventListener('waiting', () => playBtn.classList.add('is-loading'));
  ['playing', 'pause', 'canplay'].forEach((e) => audio.addEventListener(e, () => playBtn.classList.remove('is-loading')));

  // --- progress -----------------------------------------------------------
  let dragging = null; // time shown while dragging

  const pct = (t) => (duration() ? `${(t / duration()) * 100}%` : '0%');
  const render = () => {
    const t = dragging ?? audio.currentTime;
    played.style.width = pct(t);
    thumb.style.left = pct(t);
    cur.textContent = clock(t);
    bar.setAttribute('aria-valuenow', String(Math.round(t)));
    bar.setAttribute('aria-valuetext', `${clock(t)} از ${clock(duration())}`);
  };
  const renderLoaded = () => {
    const b = audio.buffered;
    let end = 0;
    for (let i = 0; i < b.length; i++) {
      if (b.start(i) <= audio.currentTime + 1) end = Math.max(end, b.end(i));
    }
    loaded.style.width = pct(end);
  };
  const renderDuration = () => {
    dur.textContent = clock(duration());
    bar.setAttribute('aria-valuemax', String(Math.round(duration())));
    renderMarks();
    render();
  };
  audio.addEventListener('timeupdate', render);
  audio.addEventListener('seeked', render);
  audio.addEventListener('progress', renderLoaded);
  audio.addEventListener('timeupdate', renderLoaded);
  audio.addEventListener('loadedmetadata', renderDuration);
  audio.addEventListener('durationchange', renderDuration);

  // The time under the pointer, pulled onto a poem mark when it's within a
  // few pixels of one (more for a finger), so the start of a poem is easy to
  // hit. The mark lights up, and phones give a short buzz.
  let snapped = null;
  const timeAt = (x, pointerType = 'mouse') => {
    const r = bar.getBoundingClientRect();
    let t = Math.min(1, Math.max(0, (x - r.left) / r.width)) * duration();
    const reach = (SNAP_PX[pointerType] ?? SNAP_PX.touch) / r.width * duration();
    let best = null;
    for (const m of poemStarts) {
      if (Math.abs(m.t - t) <= reach && (!best || Math.abs(m.t - t) < Math.abs(best.t - t))) best = m;
    }
    if (best) t = best.t;
    if (best !== snapped) {
      snapped = best;
      marks.querySelectorAll('.pc-mark').forEach((el, i) => el.classList.toggle('is-snapped', poemStarts[i] === best));
      if (best && dragging != null) try { navigator.vibrate?.(8); } catch {}
    }
    return t;
  };
  bar.addEventListener('pointerdown', (e) => {
    if (!duration() || e.button > 0) return;
    e.preventDefault(); // no text selection, which would turn the drag into a drag-and-drop
    bar.focus({ preventScroll: true });
    bar.setPointerCapture(e.pointerId);
    bar.classList.add('is-dragging');
    dragging = 0;
    dragging = timeAt(e.clientX, e.pointerType);
    render();
  });
  bar.addEventListener('pointermove', (e) => {
    if (dragging == null) return;
    dragging = timeAt(e.clientX, e.pointerType);
    render();
  });
  const endDrag = (e) => {
    if (dragging == null) return;
    const t = e.type === 'pointercancel' ? null : timeAt(e.clientX, e.pointerType);
    dragging = null;
    snapped = null;
    marks.querySelectorAll('.is-snapped').forEach((el) => el.classList.remove('is-snapped'));
    bar.classList.remove('is-dragging');
    if (t != null) seek(t);
    render();
  };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
    if (step) seek(audio.currentTime + step);
    else if (e.key === 'Home') seek(0);
    else if (e.key === 'End') seek(duration());
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  // Where each poem starts (LyricsSync.js sends them once it has the cues).
  let poemStarts = [];
  const renderMarks = () => {
    marks.innerHTML = '';
    if (!duration()) return;
    for (const m of poemStarts) {
      const el = document.createElement('span');
      el.className = 'pc-mark';
      el.style.left = pct(m.t);
      el.title = m.label || '';
      marks.append(el);
    }
  };
  audio.addEventListener('golha:poems', (e) => {
    poemStarts = e.detail;
    renderMarks();
  });
  if (audio._golhaPoems) poemStarts = audio._golhaPoems;

  // --- speed, volume ------------------------------------------------------
  const showSpeed = () => {
    speedBtn.textContent = `${fa(audio.playbackRate)}×`;
    speedBtn.classList.toggle('is-changed', audio.playbackRate !== 1);
  };
  speedBtn.addEventListener('click', () => {
    const i = SPEEDS.indexOf(audio.playbackRate);
    audio.playbackRate = SPEEDS[(i + 1) % SPEEDS.length];
  });
  audio.addEventListener('ratechange', showSpeed);

  const showVolume = () => {
    const muted = audio.muted || audio.volume === 0;
    volBtn.innerHTML = svg(muted ? 'mute' : 'vol', 20);
    volBtn.setAttribute('aria-label', muted ? 'صدا' : 'بی‌صدا');
    volume.value = audio.muted ? 0 : audio.volume;
  };
  volBtn.addEventListener('click', () => {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.volume === 0) audio.volume = 1;
  });
  volume.addEventListener('input', () => {
    audio.volume = Number(volume.value);
    audio.muted = audio.volume === 0;
  });
  audio.addEventListener('volumechange', showVolume);

  // --- keys -----------------------------------------------------------------
  const typing = () => {
    const el = document.activeElement;
    return !!el && (el.tagName === 'IFRAME' || el.matches('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
  };
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || typing()) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (document.activeElement === bar) return; // the slider's own steps
      seek(audio.currentTime + (e.key === 'ArrowRight' ? SKIP : -SKIP));
      e.preventDefault();
    } else if (e.key === ' ' && ui.contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON') {
      toggle();
      e.preventDefault();
    }
  });

  // --- resume -------------------------------------------------------------
  const key = `golha:pos:${location.pathname}`;
  const offer = document.createElement('button');
  offer.type = 'button';
  offer.className = 'resume-from';
  offer.hidden = true;
  player.querySelector('.player-actions')?.after(offer);
  let saved = 0;
  try { saved = parseFloat(localStorage.getItem(key)) || 0; } catch {}
  const linked = /^#t=/.test(location.hash);
  if (saved >= RESUME_MIN && !linked) {
    offer.textContent = `▶ ادامه از ${clock(saved)}`;
    offer.hidden = false;
    offer.addEventListener('click', () => {
      seek(saved);
      audio.play().catch(() => {});
      trackEvent('resume');
    });
  }
  audio.addEventListener('play', () => { offer.hidden = true; });

  let lastSave = 0;
  const save = (force) => {
    const now = Date.now();
    if (!force && now - lastSave < 5000) return;
    lastSave = now;
    const t = audio.currentTime;
    try {
      if (t < RESUME_MIN || (duration() && t > duration() - RESUME_TAIL)) localStorage.removeItem(key);
      else localStorage.setItem(key, String(Math.round(t)));
    } catch {}
  };
  audio.addEventListener('timeupdate', () => { if (!audio.paused) save(false); });
  audio.addEventListener('pause', () => save(true));
  audio.addEventListener('ended', () => { try { localStorage.removeItem(key); } catch {} });
  window.addEventListener('pagehide', () => { if (audio.currentTime > 0) save(true); });

  showPlaying();
  showSpeed();
  showVolume();
  if (audio.readyState >= 1) renderDuration();
}
