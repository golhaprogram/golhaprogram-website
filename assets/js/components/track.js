// Umami custom events, in one place.
//
// window.umami is only there in production, and window.umami.track() reaches
// only the first umami script on the page: the self-hosted one (see
// [params.umami] in config/production/config.toml). That one has no event
// limits, so events may carry properties (shown under the event in Umami, and
// usable in its funnel, journey and breakdown reports). Keep property values
// short and few: a time in whole seconds, a word for a choice.
export function track(name, data) {
  try {
    if (data) window.umami?.track(name, data);
    else window.umami?.track(name);
  } catch {}
}
