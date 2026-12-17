// Listening, counted in Umami (production only; window.umami is absent
// elsewhere). Events carry no properties; the page says which program.
//
//   audio-play      the first play on this page view (pausing and playing
//                   again, or seeking, don't count again)
//   audio-half      playback reached 50% of the program, once per page view
//   audio-finished  playback reached 90% of the program, once per page view
//
// Both marks go by the playback position, so seeking past one counts it.
//
// window.umami.track() reaches only the first umami script on the page, the
// self-hosted one (see [params.umami] in config/production/config.toml).

const MARKS = [
  [0.5, 'audio-half'],
  [0.9, 'audio-finished'],
];

function trackEvent(name) {
  try { window.umami?.track(name); } catch {}
}

export function initializeListenEvents() {
  const audio = document.querySelector('.program .audio-player audio');
  if (!audio) return;

  audio.addEventListener('play', () => trackEvent('audio-play'), { once: true });

  const pending = [...MARKS];
  const check = () => {
    if (!pending.length || !isFinite(audio.duration) || audio.duration <= 0) return;
    while (pending.length && audio.currentTime >= audio.duration * pending[0][0]) {
      trackEvent(pending.shift()[1]);
    }
    if (!pending.length) {
      audio.removeEventListener('timeupdate', check);
      audio.removeEventListener('ended', check);
    }
  };
  audio.addEventListener('timeupdate', check);
  audio.addEventListener('ended', check);
}
