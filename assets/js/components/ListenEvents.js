// Listening, counted in Umami (production only; window.umami is absent
// elsewhere). Events carry no properties; the page says which program.
//
//   audio-play      the first play on this page view (pausing and playing
//                   again, or seeking, don't count again)
//   audio-finished  playback reached 90% of the program, once per page view
//
// window.umami.track() reaches only the first umami script on the page, the
// self-hosted one (see [params.umami] in config/production/config.toml).

const FINISHED = 0.9;

function trackEvent(name) {
  try { window.umami?.track(name); } catch {}
}

export function initializeListenEvents() {
  const audio = document.querySelector('.program .audio-player audio');
  if (!audio) return;

  audio.addEventListener('play', () => trackEvent('audio-play'), { once: true });

  let finished = false;
  const check = () => {
    if (finished || !isFinite(audio.duration) || audio.duration <= 0) return;
    if (audio.currentTime >= audio.duration * FINISHED) {
      finished = true;
      trackEvent('audio-finished');
      audio.removeEventListener('timeupdate', check);
    }
  };
  audio.addEventListener('timeupdate', check);
  audio.addEventListener('ended', check);
}
