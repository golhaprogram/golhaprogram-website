import Fuse from 'fuse.js';
import { normalizeFa, dropFillerWords, highlight, firstMatchIndex } from './normalize-fa.js';
import { phraseFields, rankByPhrase } from './phrase-rank.js';
import { track } from './track.js';

// Fields that are searched. Each is normalized (see normalize-fa.js) into a
// parallel copy of the index, so "حبیب‌الله" matches "حبیبالله", "ياحقي"
// matches "یاحقی", "465" matches "۴۶۵", and so on. Results are mapped back to
// the original records for display.
const SEARCH_KEYS = [
  { name: 'program_number', weight: 1.0 },
  { name: 'title', weight: 1.0 },
  { name: 'program_type', weight: 0.8 },
  { name: 'singers', weight: 0.7 },
  { name: 'players', weight: 0.7 },
  { name: 'composers', weight: 0.7 },
  { name: 'arrangers', weight: 0.7 },
  { name: 'poets', weight: 0.7 },
  { name: 'announcers', weight: 0.7 },
  { name: 'dastgah', weight: 0.6 },
  { name: 'content', weight: 0.5 },
];

const FIELD_LABELS = {
  title: 'عنوان',
  program_type: 'نوع برنامه',
  program_number: 'شماره برنامه',
  dastgah: 'دستگاه',
  singers: 'خواننده',
  players: 'نوازنده',
  announcers: 'گوینده',
  composers: 'آهنگساز',
  arrangers: 'تنظیم‌کننده',
  poets: 'شاعر',
  content: 'محتوا',
};

const MAX_RESULTS = 10;
const MAX_ARTISTS = 3;
const MAX_SNIPPETS = 3;
const DEBOUNCE_MS = 150;
// Umami: a search counts once the reader stops typing for this long, leaves
// the box, or clicks a result; the half-typed queries in between don't.
const SEARCH_SETTLED_MS = 2500;

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function normalizeRecord(rec) {
  const out = {};
  for (const { name } of SEARCH_KEYS) {
    const v = rec[name];
    out[name] = Array.isArray(v) ? v.map(normalizeFa) : (v == null ? v : normalizeFa(v));
  }
  return out;
}

function renderSnippet(item, match, query) {
  const key = match.key;
  const label = FIELD_LABELS[key] || key;
  const original = item[key];
  if (original == null) return null;

  // Array fields (singers, poets, …): show the full list, highlight the hit.
  if (Array.isArray(original)) {
    return `<div class="match-snippet"><strong>${label}:</strong> ${highlight(original.join('، '), query)}</div>`;
  }

  let text = String(original);
  if (key === 'content' && text.length > 150) {
    const pos = Math.max(0, firstMatchIndex(text, query));
    const start = Math.max(0, pos - 40);
    const end = Math.min(text.length, pos + 100);
    text = text.substring(start, end);
    return `<div class="match-snippet"><strong>${label}:</strong> ${start > 0 ? '...' : ''}${highlight(text, query).replace(/\n/g, '<br>')}${end < String(original).length ? '...' : ''}</div>`;
  }
  return `<div class="match-snippet"><strong>${label}:</strong> ${highlight(text, query).replace(/\n/g, '<br>')}</div>`;
}

function renderResult(result, query) {
  const item = result.item;
  const seen = new Set();
  const snippets = [];
  // The field with the whole phrase comes first: it's why the result is here.
  const matches = [...(result.matches || [])]
    .sort((a, b) => (b.key === result.phraseKey) - (a.key === result.phraseKey));
  for (const match of matches) {
    if (seen.has(match.key)) continue; // one snippet per field
    seen.add(match.key);
    const html = renderSnippet(item, match, query);
    if (html) snippets.push(html);
    if (snippets.length >= MAX_SNIPPETS) break;
  }

  // Blog posts have a title instead of a series and number.
  const heading = item.program_type
    ? `${item.program_type.replace(/-/g, ' ')} ${item.program_number || ''}`
    : item.title;
  return `
                  <div class="search-result-item">
                  <a href="${escapeHtml(item.permalink)}">
                  <h3>${escapeHtml(heading)}</h3>
                  <div class="search-meta">
                  ${item.dastgah ? `<span>دستگاه: ${escapeHtml(item.dastgah)}</span>` : ''}
                  ${item.singers && item.singers.length ? `<span>خواننده: ${escapeHtml(item.singers.join('، '))}</span>` : ''}
                  </div>
                  ${snippets.length
                    ? `<div class="match-highlights">${snippets.join('')}</div>`
                    : '<div class="match-highlights">محل تطابق جستجو نشان داده نشد</div>'}
                  </a>
                  </div>
`;
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const faNum = n => String(n).replace(/\d/g, d => FA_DIGITS[d]);

// Artist (and dastgah) pages whose name matches the query, shown as links
// above the program results. A name matches when the whole query is the
// start of the name or of one of its words ("هاید" → هایده, "یاحقی" →
// پرویز یاحقی), or, for a multi-word query, when one of its words is a whole
// name ("حمیرا یاحقی" → حمیرا). Exact names come first, then the most
// programs.
// Spaces are ignored when comparing, since people often type a space where
// the name has a nim-fasele: «سه گاه» finds «سه‌گاه», «گل های رنگارنگ» finds
// «گل‌های رنگارنگ» (normalizeFa drops the nim-fasele but keeps spaces).
// Another name of the artist (data/tag_aliases.yaml: «سایه» → هوشنگ ابتهاج)
// counts only when it's the whole query, as it can be an everyday word too.
const noSpace = s => s.replace(/ /g, '');

function findArtists(terms, query) {
  const q = normalizeFa(query).trim().replace(/\s+/g, ' ');
  if (q.length < 3) return [];
  const q0 = noSpace(q);
  const words = new Set(q.split(' ').filter(w => w.length > 1));
  const hits = [];
  for (const t of terms) {
    if (!t.c) continue; // a series with no programs yet (see findEmptySeries)
    const alias = t.aliases.find(a => noSpace(normalizeFa(a)) === q0);
    const exact = t.norm0 === q0 || !!alias;
    if (exact || t.norm0.startsWith(q0) || t.norm.includes(' ' + q) ||
        (words.size > 1 && words.has(t.norm))) {
      hits.push({ t: alias ? { ...t, alias } : t, exact });
    }
  }
  hits.sort((a, b) => (b.exact - a.exact) || (b.t.c - a.t.c));
  return hits.slice(0, MAX_ARTISTS).map(h => h.t);
}

// A series named in the query that has no programs on the site yet, like
// «برگ سبز ۲۷۵»: when nothing is found, the reader is told that's why.
function findEmptySeries(terms, query) {
  const q0 = noSpace(normalizeFa(query));
  return terms.find(t => t.k === 'series' && !t.c && q0.includes(t.norm0));
}

function renderNoResults(series) {
  const text = series
    ? `هنوز برنامه‌ای از «${escapeHtml(series.n)}» در سایت نیست`
    : 'نتیجه‌ای یافت نشد';
  return `<div class="no-results">${text}</div>`;
}

function renderArtists(artists) {
  if (!artists.length) return '';
  return `<div class="search-artists">${artists.map(t => `
    <a class="search-artist" href="${escapeHtml(t.u)}"${t.k ? ` data-kind="${escapeHtml(t.k)}"` : ''}>
      <span class="search-artist-role">${escapeHtml(t.r)}</span>
      <span class="search-artist-name">${escapeHtml(t.n)}${t.alias && !/[a-z]/i.test(t.alias) ? ` (${escapeHtml(t.alias)})` : ''}</span>
      <span class="search-artist-count">${faNum(t.c)} برنامه</span>
    </a>`).join('')}</div>`;
}

// Optional dismissible tip above the search box (see params.searchTip).
function setupSearchTip(searchInput) {
  const tip = document.querySelector('.search-tip');
  if (!tip) return;
  const key = 'searchTipDismissed:' + tip.dataset.tipId;
  const expires = Date.parse(tip.dataset.expires);
  let dismissed = false;
  try { dismissed = localStorage.getItem(key) === '1'; } catch (e) { /* storage unavailable */ }
  if (dismissed || (expires && Date.now() > expires)) return;
  tip.hidden = false;

  tip.querySelector('.search-tip-close')?.addEventListener('click', () => {
    tip.hidden = true;
    try { localStorage.setItem(key, '1'); } catch (e) { /* storage unavailable */ }
  });
  tip.querySelector('.search-tip-example')?.addEventListener('click', (e) => {
    searchInput.value = e.currentTarget.textContent.trim();
    searchInput.dispatchEvent(new Event('input'));
    searchInput.focus();
  });
}

export function initializeSearch() {
  const searchInput = document.getElementById('search-input');
  const searchResults = document.getElementById('search-results');

  // If elements don't exist, return early
  if (!searchInput || !searchResults) {
    return;
  }

  setupSearchTip(searchInput);

  let searchData = [];
  let phraseData = [];
  let terms = [];
  let fuse;

  // The index (~1.1 MB, ~260 KB compressed) is only downloaded once the
  // visitor shows interest in searching, not on every page view.
  let loading = null;
  function loadIndex() {
    if (loading) return loading;
    // Artist links are a bonus: if this small file fails, search still works.
    fetch('/search-terms.json')
      .then(r => (r.ok ? r.json() : []))
      .then(data => {
        terms = data.map(t => {
          const norm = normalizeFa(t.n);
          return { ...t, norm, norm0: noSpace(norm), aliases: t.a || [] };
        });
        if (fuse && searchInput.value.trim()) runSearch();
      })
      .catch(() => {});
    loading = fetch('/index.json')
      .then(response => {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(data => {
        searchData = data;
        phraseData = data.map(phraseFields);
        fuse = new Fuse(data.map(normalizeRecord), {
          keys: SEARCH_KEYS,
          includeScore: true,
          includeMatches: true,
          // Token search: each word of the query is matched separately, in
          // any field, and every word must match (tokenMatch: 'all'). So
          // "حمیرا شور" finds Homeyra's programs in Shur, and
          // "گل‌های رنگارنگ ۴۶۵" finds program 465.
          useTokenSearch: true,
          tokenMatch: 'all',
          threshold: 0.15,
          minMatchCharLength: 2,
        });
        // If the visitor typed while the index was loading, run it now.
        if (searchInput.value.trim()) runSearch();
      })
      .catch(err => {
        console.error('Error fetching search index:', err);
        loading = null; // allow a retry on the next interaction
      });
    return loading;
  }

  // Start loading as early as possible in the interaction: on touch/click
  // or keyboard focus, before the first character is typed.
  searchInput.addEventListener('pointerdown', loadIndex, { passive: true });
  searchInput.addEventListener('focus', loadIndex);
  // A browser may restore the box's text on back/forward navigation.
  if (searchInput.value.trim()) loadIndex();

  // Umami: search { q, results, artists } (results: 0 is a search that found
  // nothing: a spelling or name to add), and search-click { q, kind: program |
  // artist, rank } when a result is opened.
  let pending = null;
  let lastSent = '';
  let settleTimer;
  function sendSearch() {
    clearTimeout(settleTimer);
    if (!pending || pending.q === lastSent) return;
    // A single letter is a query still being typed, not a search.
    if ([...pending.q.replace(/\s/g, '')].length < 2) return;
    lastSent = pending.q;
    track('search', pending);
  }
  searchInput.addEventListener('blur', sendSearch);
  searchResults.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    sendSearch();
    const artist = a.closest('.search-artist');
    const items = [...searchResults.querySelectorAll(artist ? '.search-artist' : '.search-result-item')];
    const rank = items.indexOf(a.closest(artist ? '.search-artist' : '.search-result-item')) + 1;
    const kind = artist ? (artist.dataset.kind || 'artist') : 'program';
    track('search-click', { q: pending ? pending.q : lastSent, kind, rank });
  });

  function runSearch() {
    const typed = searchInput.value.trim();
    // «دانلود», «شماره» and the like are ignored (see dropFillerWords).
    // Quotation marks aren't needed: a phrase comes first anyway.
    const query = dropFillerWords(typed.replace(/["«»“”]/g, ' '));

    if (!query) {
      searchResults.innerHTML = '';
      searchResults.style.display = 'none';
      return;
    }
    if (!fuse) return;

    const results = rankByPhrase(fuse.search(normalizeFa(query)), query, phraseData)
      .slice(0, MAX_RESULTS)
      .map(r => ({ ...r, item: searchData[r.refIndex] }));

    const found = findArtists(terms, query);
    const artists = renderArtists(found);
    pending = { q: typed, results: results.length, artists: found.length };
    clearTimeout(settleTimer);
    settleTimer = setTimeout(sendSearch, SEARCH_SETTLED_MS);
    if (results.length > 0) {
      searchResults.innerHTML = artists + results.map(r => renderResult(r, query)).join('');
    } else {
      searchResults.innerHTML = artists + renderNoResults(findEmptySeries(terms, query));
    }
    searchResults.style.display = 'block';
  }

  let timer;
  searchInput.addEventListener('input', function () {
    loadIndex();
    clearTimeout(timer);
    timer = setTimeout(runSearch, DEBOUNCE_MS);
  });

  // Hide search results when clicking outside
  document.addEventListener('click', function (e) {
    if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
      searchResults.style.display = 'none';
    }
  });
}
