// Puts programs that contain the query as a phrase ahead of those that only
// have its words somewhere. Fuse scores each word by itself, so «آتش دل»
// listed 171 programs, and the ones with that phrase came 18th or later.
import { normalizeFa, ignoresSpaces } from './normalize-fa.js';

// Letters and digits only: a phrase may run over a comma or a line break, and
// «نمی بینم» should find «نمی‌بینم».
export const squash = s => normalizeFa(s).replace(/[^\p{L}\p{N}]/gu, '');

// One record of the index -> [{ key, text }], each text a place for a phrase.
export function phraseFields(rec) {
  const out = [{ key: 'program_number', text: squash(`${rec.program_type ?? ''} ${rec.program_number ?? ''}`) }];
  for (const key of ['title', 'singers', 'players', 'composers', 'arrangers', 'poets', 'announcers', 'dastgah', 'content']) {
    for (const v of [rec[key]].flat()) if (v) out.push({ key, text: squash(v) });
  }
  return out;
}

// Programs with the whole query as a phrase first, including, for a long query,
// ones Fuse missed because of the spacing; then the rest. Otherwise each
// group keeps Fuse's order. fields[refIndex] is a program's phraseFields. A
// result that has the phrase gets phraseKey, the field it's in.
export function rankByPhrase(results, query, fields) {
  const phrase = squash(query);
  const oneWord = query.trim().split(/\s+/).length < 2;
  const long = ignoresSpaces(query);
  if (oneWord && !long) return results;

  const find = i => fields[i].find(f => f.text.includes(phrase))?.key;
  const first = [];
  const rest = [];
  for (const r of results) {
    const phraseKey = find(r.refIndex);
    if (phraseKey) first.push({ ...r, phraseKey });
    else rest.push(r);
  }
  if (long) {
    const known = new Set(results.map(r => r.refIndex));
    fields.forEach((_, refIndex) => {
      const phraseKey = known.has(refIndex) ? null : find(refIndex);
      if (phraseKey) first.push({ refIndex, phraseKey, matches: [{ key: phraseKey }] });
    });
  }
  return [...first, ...rest];
}
