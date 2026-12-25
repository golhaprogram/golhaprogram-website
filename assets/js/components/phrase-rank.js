// Puts programs that contain the query as a phrase ahead of those that only
// have its words somewhere. Fuse scores each word by itself, so «آتش دل»
// listed 171 programs, and the ones with that phrase came 18th or later.
import { normalizeFa } from './normalize-fa.js';

// Letters and digits only: a phrase may run over a comma or a line break, and
// «نمی بینم» should find «نمی‌بینم».
export const squash = s => normalizeFa(s).replace(/[^\p{L}\p{N}]/gu, '');

// One record of the index -> [{ key, text }], each text a place for a phrase.
export function phraseFields(rec) {
  const out = [{ key: 'program_number', text: squash(`${rec.program_type ?? ''} ${rec.program_number ?? ''}`) }];
  for (const key of ['title', 'singers', 'players', 'composers', 'poets', 'announcers', 'dastgah', 'content']) {
    for (const v of [rec[key]].flat()) if (v) out.push({ key, text: squash(v) });
  }
  return out;
}

// Stable: within each group Fuse's order is kept. A result that has the
// phrase gets phraseKey, the field it's in. fieldsOf(result) returns its
// phraseFields.
export function rankByPhrase(results, query, fieldsOf) {
  if (query.trim().split(/\s+/).length < 2) return results;
  const phrase = squash(query);
  const first = [];
  const rest = [];
  for (const r of results) {
    const hit = fieldsOf(r).find(f => f.text.includes(phrase));
    if (hit) first.push({ ...r, phraseKey: hit.key });
    else rest.push(r);
  }
  return [...first, ...rest];
}
