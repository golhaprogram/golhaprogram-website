// What the phone shows for the program on the lock screen, in the
// notification and on a watch or car screen, and what their buttons do.
//
// Without this, Chrome guesses: the page title, the URL as the second line,
// the site icon, and only play/pause. Here: «گل‌های رنگارنگ ۱۰۳», singers ·
// dastgah, the program's podcast cover, and ±10 s buttons (also headphone
// buttons, where the device maps them; on Android, as the previous/next
// track buttons, see below). The values come from data-media-*
// on the player (layouts/partials/audio-player.html).

const SKIP = 10; // seconds, when the system doesn't say how far

export function initializeMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const player = document.querySelector('.program .audio-player');
  const audio = player?.querySelector('audio');
  if (!audio) return;
  const ms = navigator.mediaSession;
  const d = player.dataset;

  const setMetadata = () => {
    ms.metadata = new MediaMetadata({
      title: d.mediaTitle || document.title,
      artist: d.mediaArtist || '',
      album: 'برنامهٔ گل‌ها',
      artwork: d.mediaArt ? [{ src: d.mediaArt, sizes: d.mediaArtSize || '512x512', type: 'image/' + (d.mediaArt.endsWith('.png') ? 'png' : 'jpeg') }] : [],
    });
  };

  const seekTo = (t) => {
    const end = isFinite(audio.duration) ? audio.duration : t;
    audio.currentTime = Math.min(Math.max(0, t), end);
    updatePosition();
  };

  const updatePosition = () => {
    if (!ms.setPositionState || !isFinite(audio.duration)) return;
    try {
      ms.setPositionState({
        duration: audio.duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(audio.currentTime, audio.duration),
      });
    } catch {}
  };

  const handlers = {
    play: () => audio.play().catch(() => {}),
    pause: () => audio.pause(),
    seekbackward: (e) => seekTo(audio.currentTime - (e.seekOffset || SKIP)),
    seekforward: (e) => seekTo(audio.currentTime + (e.seekOffset || SKIP)),
    seekto: (e) => {
      if (e.fastSeek && 'fastSeek' in audio) audio.fastSeek(e.seekTime);
      else seekTo(e.seekTime);
    },
  };
  // Android (13+) builds the buttons beside play/pause only from previous/next
  // track; Chrome doesn't show seekbackward/seekforward there. So on Android
  // the track buttons skip ±10 s too (with track icons: the best it offers).
  // Not elsewhere: iOS would show track buttons instead of its ±skip ones.
  if (/Android/i.test(navigator.userAgent)) {
    handlers.previoustrack = () => seekTo(audio.currentTime - SKIP);
    handlers.nexttrack = () => seekTo(audio.currentTime + SKIP);
  }
  for (const [action, fn] of Object.entries(handlers)) {
    try { ms.setActionHandler(action, fn); } catch {} // an action this browser doesn't know
  }

  // Chrome only shows the session once playback starts; set it then too, in
  // case another tab's session replaced ours.
  setMetadata();
  audio.addEventListener('play', () => { setMetadata(); ms.playbackState = 'playing'; updatePosition(); });
  audio.addEventListener('pause', () => { ms.playbackState = 'paused'; updatePosition(); });
  ['loadedmetadata', 'seeked', 'ratechange'].forEach((type) => audio.addEventListener(type, updatePosition));
}
