/* Arrr Matey! scoring
 *
 * The browser's listener turns speech into words, so it can't measure an R directly.
 * What it can do is tell "red" from "wed", "crown" from "clown", or "jar" from "jaw".
 * We check every guess it gives us against the word and against what the word sounds
 * like when the R slips, and grade from that.
 */
(function (root) {
  'use strict';

  const NUMBERS = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', '1st': 'first', '3rd': 'third' };

  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[‘’']/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((t) => NUMBERS[t] || t)
      .join(' ');
  }

  const tokens = (s) => norm(s).split(' ').filter(Boolean);

  function sameOrPlural(t, f) {
    return t === f || t === f + 's' || t === f + 'es' || (f.endsWith('y') && t === f.slice(0, -1) + 'ies');
  }

  // Does the transcript contain this word or phrase? Joined forms count too:
  // "fire truck" matches "firetruck", and "popcorn" matches "pop corn".
  function hasForm(transcript, form) {
    const t = tokens(transcript);
    const f = tokens(form);
    if (!t.length || !f.length) return false;

    for (let i = 0; i <= t.length - f.length; i++) {
      let ok = true;
      for (let j = 0; j < f.length; j++) {
        const last = j === f.length - 1;
        if (!(last ? sameOrPlural(t[i + j], f[j]) : t[i + j] === f[j])) { ok = false; break; }
      }
      if (ok) return true;
    }

    const joined = f.join('');
    for (let i = 0; i < t.length; i++) {
      let acc = '';
      for (let j = i; j < Math.min(t.length, i + 3); j++) {
        acc += t[j];
        if (sameOrPlural(acc, joined)) return true;
      }
    }
    return false;
  }

  // What a word tends to turn into when the R slips: R becomes W ("rabbit" → "wabbit"),
  // R becomes L ("grass" → "glass"), or the R drops out of a blend ("frog" → "fog").
  function autoSlips(word) {
    const w = norm(word);
    const out = new Set([
      w.replace(/r(?=[aeiouy])/g, 'w'),
      w.replace(/([bcdfgkpt])r/g, '$1w'),
      w.replace(/([bcdfgkpt])r/g, '$1l'),
      w.replace(/([bcdfgkpt])r/g, '$1'),
    ]);
    out.delete(w);
    return Array.from(out).filter((x) => x.replace(/ /g, '').length >= 2);
  }

  function lev(a, b) {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0)));
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] : 1 + Math.min(d[i - 1][j], d[i][j - 1], d[i - 1][j - 1]);
      }
    }
    return d[m][n];
  }

  const countR = (s) => (s.match(/r/g) || []).length;

  // A close spelling of a long word ("hampster" for "hamster") counts, but only
  // when every R is still there, so "wabbit" never sneaks through as "rabbit".
  function nearMiss(transcript, word) {
    const f = norm(word).replace(/ /g, '');
    if (f.length < 6) return false;
    const limit = f.length >= 9 ? 2 : 1;
    const candidates = tokens(transcript).concat(norm(transcript).replace(/ /g, ''));
    return candidates.some((t) => Math.abs(t.length - f.length) <= limit && countR(t) >= countR(f) && lev(t, f) <= limit);
  }

  /**
   * Grade one try.
   * entry: { word, alts, accept } from the word bank
   * heard: { finals: [{ t, c }], interims: [string] } from the listener
   * Returns { kind, stars, heard, reason?, slip? }
   *   great (3 stars): the listener heard the word, with no slip anywhere
   *   good  (2 stars): heard the word, but a slip also showed up in its guesses, or a close spelling
   *   oops  (0 stars): heard the slip, like "wed" for "red"
   *   miss  (0 stars): heard something else
   *   silence:         heard nothing (doesn't count as a try)
   */
  function grade(entry, heard) {
    heard = heard || {};
    const finals = (heard.finals || []).filter((x) => x && norm(x.t));
    const interims = (heard.interims || []).filter((t) => norm(t));
    const top = finals.length ? finals[0].t : interims.length ? interims[interims.length - 1] : '';
    if (!norm(top)) return { kind: 'silence', stars: 0, heard: '' };

    const targets = [entry.word].concat(entry.accept || []);
    const targetNorms = targets.map(norm);
    const slips = (entry.alts || []).concat(autoSlips(entry.word)).filter((s) => targetNorms.indexOf(norm(s)) === -1);
    const every = finals.map((x) => x.t).concat(interims);

    const hit = (t) => targets.some((f) => hasForm(t, f));
    const slipIn = (t) => slips.find((s) => hasForm(t, s)) || null;

    const said = norm(top);
    const topHit = hit(top);
    const topSlip = slipIn(top);
    const anySlip = topSlip || every.map(slipIn).find(Boolean) || null;

    // The listener's confidence number is about the whole word (and runs low for
    // kids' voices), not the R, so it never costs a star.
    if (topHit) {
      if (anySlip) return { kind: 'good', stars: 2, heard: said, reason: 'almost', slip: anySlip };
      return { kind: 'great', stars: 3, heard: said };
    }
    if (topSlip) return { kind: 'oops', stars: 0, heard: said, slip: topSlip };
    if (every.some(hit)) return { kind: 'good', stars: 2, heard: said, reason: 'unsure' };
    if (nearMiss(top, entry.word)) return { kind: 'good', stars: 2, heard: said, reason: 'unsure' };
    if (anySlip) return { kind: 'oops', stars: 0, heard: said, slip: anySlip };
    return { kind: 'miss', stars: 0, heard: said };
  }

  // What kind of slip was it? Used to pick the right tip.
  function slipType(word, slip) {
    const w = norm(word).replace(/ /g, '');
    const s = norm(slip).replace(/ /g, '');
    if (countR(s) < countR(w) && s.length < w.length) return 'dropped';
    if ((s.match(/w/g) || []).length > (w.match(/w/g) || []).length) return 'w';
    if ((s.match(/l/g) || []).length > (w.match(/l/g) || []).length) return 'l';
    return 'other';
  }

  const api = { grade, norm, hasForm, autoSlips, nearMiss, slipType };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Scoring = api;
})(typeof window !== 'undefined' ? window : globalThis);
