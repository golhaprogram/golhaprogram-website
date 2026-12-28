// Artist pages (layouts/_default/taxonomy.html): a «پخش» button on each program,
// all sharing one player fixed to the bottom of the screen. Nothing is loaded
// until a button is tapped. Umami: list-play {program}, sent once per program
// per page view (audio-play stays for program pages).

import { track } from './track.js';

export function initializeListPlayer() {
  const bar = document.querySelector('.list-player');
  const buttons = [...document.querySelectorAll('.list-play')];
  if (!bar || !buttons.length) return;
  const audio = bar.querySelector('audio');
  const title = bar.querySelector('.list-player-title');
  const error = bar.querySelector('.list-player-error');
  const counted = new Set();
  let current = null;

  const sync = () => {
    buttons.forEach((b) => {
      const on = b === current && !audio.paused;
      b.setAttribute('aria-pressed', String(on));
      b.querySelector('.list-play-label').textContent = on ? 'مکث' : 'پخش';
    });
  };

  const start = () => audio.play().catch((e) => {
    // AbortError: another program was tapped before this one started.
    if (e.name !== 'AbortError') error.hidden = false;
    sync();
  });

  buttons.forEach((b) => {
    b.hidden = false;
    b.addEventListener('click', () => {
      if (b === current && !audio.paused) { audio.pause(); return; }
      error.hidden = true;
      if (b !== current || audio.error) {
        current = b;
        audio.src = b.dataset.src;
        title.textContent = b.dataset.title;
        title.href = b.dataset.href;
        bar.hidden = false;
        document.body.classList.add('has-list-player');
        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: b.dataset.title,
            artist: document.querySelector('.taxonomy-header h1')?.textContent || '',
            album: 'برنامهٔ گل‌ها',
          });
        }
      }
      start();
    });
  });

  audio.addEventListener('play', sync);
  audio.addEventListener('pause', sync);
  audio.addEventListener('ended', sync);
  audio.addEventListener('playing', () => {
    error.hidden = true;
    const program = current?.dataset.href;
    if (program && !counted.has(program)) {
      counted.add(program);
      track('list-play', { program });
    }
  });
}
