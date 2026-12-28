# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Local Development
- `npm run dev` - Start Hugo development server at http://localhost:1313
- `npm run dev:beta` - Start development server with beta environment
- `hugo server --bind 0.0.0.0 --baseURL http://10.0.10.108:1313 --disableFastRender --noHTTPCache --disableLiveReload` - Advanced local server with network access

### Build Commands
- `npm run build` - Build production site with minification (`hugo --gc --minify`)
- `npm run build:beta` - Build with beta environment configuration

### Dependencies
- `npm install` - Install Node.js dependencies (only fuse.js, used by search). Sass and JS bundling are done by Hugo Extended itself.

## Architecture Overview

This is a Hugo-based static site for golhaprogram.com, a Persian classical music archive featuring radio programs from Iran. The site uses:

### Core Technologies
- **Hugo Extended v0.139+** - Static site generator with Sass support
- **PaperMod Theme** - Located in `themes/PaperMod/`
- **Persian (RTL) Language** - Default content language with RTL support
- **Netlify Deployment** - Automatic deployment via `netlify.toml`

### Content Architecture
- **Programs**: Each radio program is a markdown file in `content/programs/{series-name}/{episode-number}.md`
- **Series Types**:
  - `golhaye-rangarang` (گل‌های رنگارنگ) - Main series with 570+ episodes
  - `golhaye-tazeh`, `golhaye-javidan`, `yek-shakhe-gol`, `golhaye-sahraee`, `barge-sabz`
- **Audio Files**: Hosted externally at `music.golhaprogram.com` with pattern `{PREFIX}_{NUMBER}.mp3`
- **Metadata**: Rich front matter including singers, poets, players, announcers, dastgah (musical mode)

### URL Structure & Routing
- Programs: `/programs/{series}/{episode-number}/` (e.g., `/programs/golhaye-rangarang/570/`)
- Taxonomies: `/singers/{name}/`, `/poets/{name}/`, `/players/{name}/`, etc.
- Persian characters preserved in URLs (`disablePathToLower = true`)

### Key Layout Templates
- `layouts/programs/single.html` - Individual program pages
- `layouts/programs/section.html` - Series listing pages (e.g., all Golhaye Rangarang)
- `layouts/programs/list.html` - Main programs index

### Critical Partial Templates
- `layouts/partials/audio-url.html` - Generates audio URLs based on program type and number
- `layouts/partials/program-title.html` - Formats Persian program titles consistently
- `layouts/partials/episode-schema.html` - Rich structured data (schema.org) for episodes
- `layouts/partials/program-meta-description.html` - SEO-optimized meta descriptions
- `layouts/partials/seo.html` - SEO tags for OpenGraph, Twitter, and search engines
- `layouts/partials/fa-number.html` - Converts numbers to Persian digits
- `layouts/partials/audio-player.html` - HTML5 audio player integration
- `layouts/partials/comments.html` - Remark42 commenting system

### Audio System
Audio URLs are automatically generated using program metadata:
- `golhaye-rangarang` → `GR_` prefix
- `golhaye-tazeh` → `GT_` prefix
- `golhaye-javidan` → `GJ_` prefix
- `yek-shakhe-gol` → `YSG_` prefix
- `golhaye-sahraee` → `GS_` prefix

### Environment Configuration
- **Production**: Uses `config/production/config.toml`, deployed to golhaprogram.com
- **Beta** (test environment): `config/beta/config.toml`, used by Netlify deploy previews and branch deploys: noindex, comments from `comments-beta.golhaprogram.com`. There is no standalone beta site anymore.
- **Development**: Uses `config/development/config.toml` for local work

### Content Structure Pattern
Each program markdown file follows this front matter structure:
```yaml
date: "2025-09-09"
program_type: "گل‌های-رنگارنگ"
program_number: "۵۷۰"
dastgah: "شور"
singers: ["حمیرا"]
players: ["پرویز یاحقی"]
poets: ["حافظ", "مجمر زواره‌ای"]
announcers: ["فیروزه امیرمعز"]
audio_bytes: 23456789    # added automatically, see below
audio_duration: 1834     # seconds, added automatically
```

`audio_bytes` and `audio_duration` describe the program's MP3 and are filled in by `scripts/audio_metadata.py`, never by hand. On a PR that adds or changes a program, `.github/workflows/audio-metadata.yml` measures the MP3 (HEAD request + ffprobe) and commits the two lines to the PR branch; it fails if a newly added program's MP3 isn't on `music.golhaprogram.com` yet (an edited program only gets a warning). `audio-metadata-backfill.yml` (run by hand) does the same for every program and opens a PR. Both get each program's MP3 URL from `audio-index.json`, built with `hugo -e audioindex` (config/audioindex) from `layouts/partials/audio-url.html`, so the naming rule stays in one place.

### Who sang what
In Golha one singer often sings the taraneh (a composed song) and another the avaz (free-rhythm singing of a ghazal). `singers` lists everyone and creates the `/singers/…` pages; its order says nothing about who sang what. Two optional lists record that per program:
```yaml
taraneh:
  - title: "قسم به خدا"          # its name, or the line people know it by
    singers: ["ناهید دایی‌جواد"]
    guess: true
avaz:
  - beyt: ["هزار شکر که دیدم به کام خویش‌ات باز", "تو را به کام خود و با تو خویش را دم‌ساز"]   # first beyt of the ghazal sung
    singers: ["حسین قوامی"]
    guess: true
```
- `guess: true` means nobody has checked it yet, by listening or against the Golha Project's listing. Delete the line once the entry is right. List what's left: `grep -rl "guess: true" content/programs`. Don't show guesses on the site as facts.
- The Golha Project (Jane Lewisohn) lists who sings the taraneh and the avaz in each program, minute by minute: `https://golha.co.uk/fa/programme/<id>/Golha-yi-Rangarang-<n>`. From 419 to 579 the id was n + 937 in every program checked (Dec 2026; not B/C parts); check the number in the page's heading. Take only the facts from there, not its text.
- The entries still marked `guess: true` were compared (Dec 2026) with a collector's list of Golha-ye Rangarang, https://manarefam.blogfa.com/post/146 (avaz and taraneh opening lines and singers; https://ghadimiya.rozblog.com/page/gr1 looks like a copy of it), and their singers with https://iranvocals.blogfa.com/post/582. Where they disagreed with a guess the list won, but the list has mistakes too, so `guess` stays.
- When a poem's label in our lyrics names a poet and the Golha Project says unknown (ناشناخته / Anon.), our label is right (Amir); don't change it or flag it.
- Leave `singers` out of an entry when it isn't known who sang it. Use several names for a duet.
- The poet is not stored: it is the name above the poem that contains the title or beyt. Add `poet:` only when that fails (the title's words aren't in the lyrics, or the poem has no name or «؟» above it).
- The lyricist (ترانه‌سرا) is not stored either. `layouts/partials/taraneh-lyricists.html` works it out the same way (the `poet`, or the name above the poem holding the title, matched to the program's `poets`, also by the other names in `data/tag_aliases.yaml`), only for entries without `guess: true`. Program pages show it as «ترانه‌سرا» in the credits (and under «شاعران» only if they also have another poem in that program); a poet's page lists those programs first, under «ترانه‌ها». Everyone who wrote words, classical poets included (Hafez for a taraneh on his ghazal), goes in `poets`; there is no `lyricists` field (folded into `poets` in Dec 2026, `/lyricists/*` redirects to `/poets/*`).
- `scripts/check_content.py` checks all of this: the singers must be in the program's `singers`, the beyt must be in the lyrics, and a `poet` must not contradict them.

### Content checks
`scripts/check_content.py` checks program files; `.github/workflows/content-check.yml` runs it on every PR that adds or changes one. It fixes formatting by itself (trailing spaces in front matter, blank lines in front matter, line endings, final newline) and commits that to the PR. It fails on real problems: invalid front matter; missing `program_type`, `program_number`, `dastgah` or `singers`; a `program_number` that doesn't match the file name (`209B.md` ↔ `۲۰۹ب`, `275C.md` ↔ `۲۷۵ث`); a `program_type` that doesn't match the series folder; unknown fields; and names that are listed twice or have extra spaces or a stray nim-fasele. A missing `date` is only a warning. Run it locally with `python3 scripts/check_content.py [--fix] [FILE...]`. Allowed fields are the roles in `data/roles.yaml` plus those listed at the top of the script.

### Air dates (Golha-ye Rangarang)
No archive has broadcast dates, so they are estimated. `data/air_dates.yaml` lists the evidence: programs tied to a datable occasion (`aired`), composition dates (`not_before`), record releases (`released_by`) and when performers joined Golha, each with `basis` (English notes) and `basis_fa` (shown on the site). `scripts/estimate_air_dates.py --write` places the other programs between them in number order on a smooth monotone curve (PCHIP) (B/C parts are separate programs, the following week; at most 5 programs a month), writes `data/air_date_estimates.yaml`, and sets `date_aired: "YYYY-MM"` (Solar Hijri) in each program file. `.github/workflows/air-dates.yml` runs it on PRs that touch the evidence or add Rangarang programs. Program pages show the month with an asterisk linking to `/blog/air-dates/`, which explains the method and renders the chart, evidence table and per-year list from the data files (shortcodes `air-dates-chart`, `air-dates-evidence`, `air-dates-by-year`). To add evidence, edit `data/air_dates.yaml` only.

### Podcast
Each series can have a podcast feed at `/programs/<series>/podcast.xml` (only Golha-ye Rangarang so far): its `_index.md` has `outputs: ["HTML", "Podcast"]` and a `podcast:` block (prefix, title, cover text and colour theme). `layouts/programs/section.podcast.xml` builds a serial show: episodes in number order (`itunes:episode`), dated by the estimated air date (`data/air_date_estimates.yaml`), with `audio_bytes`/`audio_duration` for the enclosure; programs without `audio_bytes` are left out. Owner email and author are in `[params.podcast]`. `/podcast/` (content/podcast.md) tells listeners how to subscribe.

Cover images (one for the show, one per episode) are rendered by `scripts/podcast_art.py` (Chrome via Playwright, Sahel font) and stored on B2 under `music.golhaprogram.com/art/`. `layouts/partials/podcast-art.html` decides what's drawn and names each image with a fingerprint of that text (singers, number, aired month, `artVersion`), so a changed program gets a new image URL and apps refresh it. `.github/workflows/podcast-art.yml` runs on pushes to main and renders and uploads only images not online yet (needs B2 secrets). To redesign every cover, change the script and bump `params.podcast.artVersion`. Old images are not deleted automatically: a few days later, run the workflow by hand on main with `prune: list` to see the images the feed no longer uses, then `prune: delete` to remove them with all their B2 versions (`podcast_art.py --prune [--delete]`; it refuses while any current image is missing from the bucket).

### Timed lyrics
A program can have a WebVTT file next to its Markdown file (`content/programs/golhaye-rangarang/100.vtt` for `100.md`), made with [Hamahang](https://github.com/golhaprogram/hamahang). `layouts/partials/lyrics-vtt.html` finds it as a resource of the series section; `audio-player.html` then adds it to the `<audio>` as a `kind="metadata"` track and shows the «همراهی با شعر» toggle. `assets/js/components/LyricsSync.js` wraps each rendered lyric line in `span.lyric-line`, matches cues to lines by text (ignoring spacing, nim-fasele, diacritics and punctuation, so spelling fixes in the `.md` don't break it); a line can have several cues (a reprise, a refrain, a line the announcer reads again), so poems are written once in the `.md` and the VTT lists everything as performed; if a text is written more than once, the k-th time it's sung goes to its k-th copy, extras to the last copy; cues that match no line are logged with `console.warn`, highlights and scrolls to the line being sung (after a manual scroll it waits 5 s, then returns only if the lyrics fill at least 40% of the screen below the player and nobody is typing, i.e. focus isn't in a text field or the remark42 iframe; if the reader scrolls down until the comments reach the middle of the screen, nothing pulls them back, not even a new line, until they scroll back up, seek or tap a line; seeking always jumps), and plays from a line when it's tapped (from its first time). Between lines, while only music plays, a thin `.music-gap` bar sits before the next line (or after the last one sung, when the next is a line that came earlier, e.g. a reprise) and fills as the gap passes. Labels like «(مولوی)» are not in the VTT and match nothing. The `.md` is the only source of the text: a VTT's cue texts are copies of its lines. `scripts/sync_vtt.py` keeps them so: it pairs each cue with its line (by text as above; a cue whose text no longer matches goes to the one untimed line that is clearly the most similar, e.g. after a spelling fix), rewrites the cue texts from the `.md`, and adds a missing line break (two trailing spaces) to a lyric line, since Markdown would otherwise join it with the next line and neither would match. It changes only cue texts, never times or ids, and fails on a cue it can't place (a line removed or rewritten: that program needs timing again in Hamahang). The "Normalize Persian Text" workflow runs it with `--fix` after the spelling fixes, on PRs that change a program's `.md` or `.vtt`, and commits the result. Run it locally with `python3 scripts/sync_vtt.py [--fix] [FILE...]` (no files: every `.vtt`). `netlify.toml` serves `/*.vtt` as `text/vtt` with `X-Robots-Tag: noindex`. To time a program, open `/programs/<series>/<n>/hamahang` (or pick it from the list at `/hamahang/`): it redirects to Hamahang with the MP3, the lyrics, any existing timings, and the repo path for the pull request filled in. `content/programs/_index.md` cascades two extra outputs to every program: `lyrics.txt` (the lyrics as plain text) and `hamahang.html` (that redirect), both built from `layouts/partials/hamahang-url.html` and `[params.hamahang]`. Hamahang fetches `lyrics.txt` and `.vtt` cross-origin from production (deploy previews and branch deploys point it at themselves via `HUGO_PARAMS_HAMAHANG_SITE=$DEPLOY_PRIME_URL` in `netlify.toml`, and pass their branch with `HUGO_PARAMS_HAMAHANG_BRANCH=$HEAD`, so Hamahang adds the `.vtt` to that branch and its open PR instead of opening a new one), so `netlify.toml` gives them `Access-Control-Allow-Origin: *` (and `noindex`). `/hamahang/` (`layouts/hamahang-list.html`) lists every program with whether it's timed; it is noindex and left out of the sitemap (`layouts/sitemap.xml` honours `sitemap: disable`). Umami events (see Analytics below): `lyrics-follow-off`/`lyrics-follow-on` (the switch), `lyrics-line-tap`, and `lyrics-pulled-back` (auto-scroll brought back a reader who had scrolled away; at most 5 per page). The player's download button sends `audio-download` (a tap on it, not finished downloads; the browser's own download in the audio controls' menu isn't counted). Links to a moment: `#t=598.2` (or `#t=9:58`, `#t=1:02:03`) on any program page sets the player to that time (`assets/js/components/TimeLinks.js`, also on `hashchange`); browsers won't start audio by themselves, so when `play()` is refused a «▶ پخش از ۹:۵۸» button (`.play-from`) appears in the player. With timed lyrics, the line at that time (or the next one) is scrolled to and outlined (`.is-linked`, 4 s) whether «همراهی با شعر» is on or not; following itself still obeys the toggle. Sharing uses the system share sheet (`navigator.share`) or copies the link (toast «لینک کپی شد»): the player's «اشتراک» (`.share-button`, every program) shares the current moment, and while following, the line being sung gets a small share button (`.line-share`) that shares that line's start (this occurrence of it). Shared links carry `?utm_source=share&utm_medium=line|moment` (the canonical URL has no query). Under the audio controls, `.player-actions` holds «همراهی با شعر», «اشتراک» and «دانلود» (`.player-action`) on one line (tighter under 420px) as matching outlined pills, so play stays the one solid shape; «همراهی با شعر» is a toggle pill: tinted, bold and glowing while on, grey while off (about one visit in seven uses «دانلود», so it stays a clear button). Being under the controls rather than beside them gives the controls the full width. The stuck player hides «ادامه از …». Listening: `assets/js/components/ListenEvents.js` sends `audio-play` (the first play per page view), `audio-half` (playback past 50%, once) and `audio-finished` (playback past 90%, once). Lock screen / notification: `assets/js/components/MediaSession.js` sets the Media Session from `data-media-*` on the player (`audio-player.html`): title «گل‌های رنگارنگ ۱۰۳», singers · dastgah, the program's podcast cover (series with a `podcast:` block, from `podcast-art.html`) or else the site icon, and handlers for play/pause, ±10 s (`seekbackward`/`seekforward`, also headphone buttons where the device maps them) and `seekto`. Player controls: `assets/js/components/PlayerControls.js` hides the browser's controls and draws its own over the same `<audio>` (so everything above keeps working): play/pause, ±10 s, a left-to-right progress bar (loaded, played, drag or tap, a keyboard slider) with marks where each poem starts (sent by LyricsSync.js as the `golha:poems` event: a poem is what lies between two `---` rules, a reprise gets its own mark); tapping or dragging within 8px of a mark (16px with a finger) snaps to it: the mark lights up and phones buzz briefly, times in Persian digits, volume with a mouse only (no speed control: it's music); ←/→ skip 10 s anywhere on the page unless typing, Space plays/pauses with focus in the player. Resume: the position is saved per program in `localStorage` (`golha:pos:<path>`, not the first or last 30 s) and a quiet «▶ ادامه از …» link under the controls (`.resume-from`) offers it; not with a `#t=` link.  If the audio fails to load, or the script throws, the browser's own controls come back. Layout: one row on wide screens; under 600px the bar has its own row; stuck under 600px, one row of ±10/play, bar and current time. The audio player is sticky on all program pages; once stuck, `assets/js/components/StickyPlayer.js` adds `.is-stuck` (compact, with a one-line title: series and number · singers · dastgah); `html, body` use `overflow-x: clip` (not `hidden`, which breaks `position: sticky`).

### Help
The «؟» beside the search box opens a small panel of tips (a `<dialog>`: a bottom sheet on phones, a panel under the button from 600px); it never opens by itself. All tips are in `data/help.yaml`, each with `where`: `all`, `program` or `timed` (programs with a .vtt). `layouts/partials/help-panel.html` shows a page only the tips that apply to it, the most specific first; `/help/` (`content/help.md`, `layouts/help.html`) lists them all, and is where the «؟» link goes without JavaScript. When you add or change a feature visitors use, update its tip. Changing `version` in that file puts a dot on the button until the visitor opens the help (`localStorage` `golha:helpSeen`, `assets/js/components/Help.js`).

### Artist pages
`layouts/_default/taxonomy.html` renders `/singers/<name>/` and the other roles; each program is `layouts/partials/taxonomy-item.html`: what it's known by (`program-song.html`), a «پخش» button (programs with `audio_bytes`; one shared player, `assets/js/components/ListPlayer.js`) and its credits. On a singer's page, «ترانه» and «آواز» are that singer's own parts from the `taraneh` and `avaz` entries (see "Who sang what"); on other pages, the program's taranehs; entries with `guess: true` are left out, and without any the first line of the poems is shown («آغاز شعر»). A singer's `<title>` and every artist page's meta description are built by `term-title.html` and `term-description.html`. To add a biography, create `content/singers/<name>/_index.md` with `title` exactly as in the programs, the text as the body, and `sources` (a list of `title`/`url`); optional `description`, `image` (a path under `static/`) and `image_credit` (Markdown: author, license, source). Only use photos whose license is known.

### Analytics
Umami, self-hosted at `s.golhaprogram.com`, with Umami Cloud alongside until the migration (`[params.umami]` in `config/production/config.toml`, `layouts/partials/analytics.html`). Page views and `data-umami-event` clicks go to both (but don't use `data-umami-event` on the download button: umami's click handler missed about a third of its taps, Dec 2026); custom events sent with `track()` (`assets/js/components/track.js`) only reach the first script, the self-hosted one, which has no event limits, so events may carry a few short properties (seconds as whole numbers, a word for a choice). Events:
- Listening: `audio-play` (first play per page view), `audio-half` (past 50%), `audio-finished` (past 90%), `audio-download` (the button's own `onclick`, self-hosted only), `resume` {t}, `skip` {dir: back|forward, via: button|key}, `poem-jump` {poem, t} (the bar snapped to a poem mark).
- Artist pages: `list-play` {program}, once per program per page view.
- Lyrics: `lyrics-follow-on`/`-off`, `lyrics-line-tap`, `lyrics-pulled-back` (at most 5 per page).
- Sharing: `share-moment` / `share-line` {t, result: shared|cancelled|copied|shown}, sent once the outcome is known; `time-link-open` {t, via: share|other} when a page opens with `#t=` (via share when the link has `utm_source=share`).
- Search (`Search.js`): `search` {q, results, artists} once the reader stops typing for 2.5 s, leaves the box or opens a result (results 0: maybe another name of an artist, to add to `data/tag_aliases.yaml`); `search-click` {q, kind: program|artist|series, rank}. One-letter queries aren't sent. Above the results, search links up to 3 series, people or dastgahs from `search-terms.json` (`layouts/_default/home.searchterms.json`), matched ignoring spaces, so «سه گاه» finds «سه‌گاه». Filler words («شماره», «برنامه», «دانلود», «صوتی»…; `dropFillerWords` in `normalize-fa.js`) are ignored, since every word of a query must match; `q` is still what was typed. Programs with the whole query as a phrase come first, and from 8 letters on spaces don't matter: «ازسرکوی توگیرم» finds «از سر کوی تو گیرم» (`phrase-rank.js`).
- Help (`Help.js`): `help-open` {page: timed|program|other, dot: yes|no}, `help-example` {q} (a tap on an example search).
- `404` {path, from: referring host} on the not-found page (`data-page="404"` on `<body>` in `baseof.html`; `NotFound.js`).

### Persian Language Features
- RTL text direction support
- Persian number conversion utilities
- Preserves Persian characters in URLs
- Other names of artists for the search box (pen names like «سایه» → هوشنگ ابتهاج) in `data/tag_aliases.yaml`; the name in the programs stays the same

### Persian spelling
Text follows the Farhangestan's دستور خط فارسی:
- ZWNJ (nim-fasele), never a space: گل‌ها، می‌رود، نمی‌شود، خانه‌ها، افتاده‌ام، خانه‌ای، بزرگ‌تر.
- Ezafe after a silent ه is «هٔ» (ه + U+0654): برنامهٔ ۵۷۰، گوشهٔ میخانه. Not «ه‌ی».
- Hamza seat by the preceding vowel: تأثیر، مؤثر، سؤال، رئیس، مسئله، جرئت.
- In lyrics, «می» meaning wine stays a separate word (می نوش، می باید خورد), and so do the negative imperatives (میارید، میامیز). Only the verb prefix is joined.
- «ز» (short for «از») before a noun stands apart, like «ز دست»: «ز آتش دل», not «زآتش». Only the merged words are joined, without the madda: «زان»، «زانکه»، «زانچه»، «زین»، «کز»، «وز» (not «زآن», «ز آن», «زان که», «زان‌که»). A noun after «زان» stays apart: «زان دم»، «زان شرر».
- Renaming a performer changes their taxonomy URL: add a 301 to `static/_redirects`.

`scripts/persian_spelling.py` holds these rules. On every PR that changes content, `.github/workflows/normalize-persian.yml` runs it on the changed files: the unambiguous fixes (Arabic ك/ي/ة and digits, گلها، ه‌ی/ۀ → هٔ، زآتش → ز آتش، زآن → زان، زان که → زانکه، ها/‌اند/نمی with a space, a list of hamza words, double spaces, a nim-fasele next to a space, a space before ، ؛ ؟ and none after ، ؛) are committed to the PR; «می» + space and «می» written solid get a warning on the changed line, since only a person can tell the verb prefix from می (wine). Word-level fixes never touch front matter names (that would move a taxonomy page). Run it locally with `python3 scripts/persian_spelling.py [--fix] FILE...`.

### Deployment
- **Netlify**: Production deploys on push to `main`; every PR gets a deploy preview
- **Hugo Version**: Pinned to v0.147.0 in production
- **Build Context**: Different Hugo environments for production, beta, and preview deployments

## Important Notes
- Audio files are NOT stored in this repository - they are hosted separately
- The site is optimized for Persian content with proper RTL support
- Program numbers use Persian digits in content but may use English digits in file names
- Content is organized by radio program series, not by artist or musical style