// Data loading and reading-range resolution.

const cache = new Map();
export function getJSON(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then(r => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(url);
}
export const meta = () => getJSON('data/parashot.json');
export const tropeData = () => getJSON('data/trope.json');
export const book = id => getJSON(`data/books/${id}.json`);

export const ALIYAH_HE = ['רִאשׁוֹן', 'שֵׁנִי', 'שְׁלִישִׁי', 'רְבִיעִי', 'חֲמִישִׁי', 'שִׁשִּׁי', 'שְׁבִיעִי'];
export const MAFTIR_HE = 'מַפְטִיר';

const fmt = r => (r[0] === r[2] ? `${r[0]}:${r[1]}–${r[3]}` : `${r[0]}:${r[1]}–${r[2]}:${r[3]}`);
export const rangeLabel = (bookName, r) => `${bookName} ${fmt(r)}`;
export { fmt as fmtRange };

/** Iterate verses of a book in [c1, v1, c2, v2] (inclusive). */
export function* versesIn(bk, r) {
  const [c1, v1, c2, v2] = r;
  for (let c = c1; c <= c2; c++) {
    const ch = bk.chapters[c - 1];
    if (!ch) break;
    const vs = c === c1 ? v1 : 1;
    const ve = c === c2 ? Math.min(v2, ch.length) : ch.length;
    for (let v = vs; v <= ve; v++) {
      yield { c, v, toks: ch[v - 1], combos: bk.combos[c - 1][v - 1] };
    }
  }
}

/** Parse "5", "5-10", "3:5-4:2", "3:5" relative to chapter c. Returns [c1,v1,c2,v2] or null. */
export function parseVerseRange(text, c, chapterLens) {
  const t = (text || '').replace(/\s+/g, '').replace(/[–—]/g, '-');
  const len = ch => chapterLens[ch - 1] || 0;
  if (!t) return [c, 1, c, len(c)];
  let m = t.match(/^(\d+)(?:-(\d+))?$/);
  if (m) {
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || a > len(c)) return null;
    return [c, a, c, Math.min(b, len(c))];
  }
  m = t.match(/^(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/);
  if (m) {
    const c1 = +m[1], v1 = +m[2];
    const c2 = m[3] ? +m[3] : c1, v2 = m[4] ? +m[4] : v1;
    if (!len(c1) || !len(c2) || v1 < 1 || v2 < 1 || v1 > len(c1) || c2 < c1 || (c2 === c1 && v2 < v1)) return null;
    return [c1, v1, c2, Math.min(v2, len(c2))];
  }
  return null;
}

/** Every verse of a selection, across its parts, tagged with its book name. */
export function* versesOfSel(sel) {
  for (const part of sel.parts) {
    for (const vs of versesIn(part.bookData, part.range)) yield { ...vs, part, bookName: part.book.name };
  }
}

const cmp = (c1, v1, c2, v2) => (c1 - c2) || (v1 - v2);

/**
 * Aliyot [[key, bookId, c1, v1, c2, v2, note?], ...] -> continuous spans. Aliyot that
 * run on (or overlap, like a maftir repeating the last verses) in the same book share
 * a span; a jump or another book starts a new one.
 */
export function aliyotSpans(m, list) {
  const spans = [];
  for (const x of list) {
    const [, bid, c1, v1, c2, v2] = x;
    const bk = m.books.find(b => b.id === bid);
    const last = spans[spans.length - 1];
    if (last && last.book.id === bid) {
      const [s1, t1, lc, lv] = last.range;
      const next = lv < bk.verses[lc - 1] ? [lc, lv + 1] : [lc + 1, 1];
      if (cmp(c1, v1, ...next) <= 0 && cmp(c1, v1, s1, t1) >= 0) {
        if (cmp(c2, v2, lc, lv) > 0) last.range = [s1, t1, c2, v2];
        last.items.push(x);
        continue;
      }
    }
    spans.push({ book: bk, range: [c1, v1, c2, v2], items: [x] });
  }
  return spans;
}

/** Aliyot -> parts to show; the second and later parts get a heading. */
async function partsFromAliyot(m, list, markAll) {
  const parts = aliyotSpans(m, list).map((s, i) => {
    const [k, , c1, v1, c2, v2, note] = s.items[0];
    return {
      book: s.book, range: s.range,
      markers: markAll ? s.items.map(([key, , c, v]) => ({ c, v, n: key })) : [],
      label: i ? `${aliyahLabel(k)} · ${rangeLabel(s.book.name, [c1, v1, c2, v2])}${note ? ` · ${note}` : ''}` : '',
    };
  });
  await Promise.all(parts.map(async p => { p.bookData = await book(p.book.id); }));
  return parts;
}

const aliyahLabel = k => (k === 'M' ? 'Maftir' : `Aliyah ${k}`);

/** Resolve UI state into { parts: [{ book, bookData, range, markers, label }], title }. */
export async function resolve(state) {
  const m = await meta();
  if (state.pick === 'chapter') {
    const bk = m.books.find(b => b.id === state.b) || m.books[0];
    const c = Math.min(Math.max(1, +state.c || 1), bk.verses.length);
    const range = parseVerseRange(state.r, c, bk.verses) || [c, 1, c, bk.verses[c - 1]];
    return {
      parts: [{ book: bk, bookData: await book(bk.id), range, markers: [], label: '' }],
      title: { he: bk.he, en: bk.name, sub: rangeLabel(bk.name, range) },
    };
  }
  if (state.pick === 'date') return resolveDate(state, m);
  const p = m.parashot.find(x => x.id === state.p) || m.parashot[0];
  const bk = m.books.find(b => b.id === p.book);
  const a = state.a || 'all';
  if (state.cy === 'tri' && !/^w[1-3]$/.test(a)) return resolveTriennial(state, m, p, a);
  let range = p.range, sub = 'Whole parasha', markers = [];
  if (a === 'all') {
    markers = p.aliyot.map((r, i) => ({ c: r[0], v: r[1], n: i + 1 }));
    if (p.maftir) markers.push({ c: p.maftir[0], v: p.maftir[1], n: 'M' });
  } else if (/^[1-7]$/.test(a)) {
    range = p.aliyot[+a - 1];
    sub = `Aliyah ${a} · ${ALIYAH_HE[+a - 1]}`;
  } else if (a === 'm' && p.maftir) {
    range = p.maftir;
    sub = `Maftir · ${MAFTIR_HE}`;
  } else if (/^w[1-3]$/.test(a) && p.weekday) {
    range = p.weekday[+a[1] - 1];
    sub = `Weekday (Mon/Thu) aliyah ${a[1]}`;
  }
  return {
    parts: [{ book: bk, bookData: await book(bk.id), range, markers, label: '' }],
    title: { he: `פרשת ${p.he}`, en: p.name, sub: `${sub} · ${rangeLabel(bk.name, range)}` },
  };
}

/** Pick the aliyot to show: all of them, or one ("1".."7", "M"; parasha mode uses "m"). */
function chosenAliyot(list, a) {
  if (!a || a === 'all') return { list, sub: '' };
  const key = a === 'm' ? 'M' : a;
  const one = list.filter(x => x[0] === key);
  return one.length ? { list: one, sub: aliyahLabel(key) } : { list, sub: '' };
}

/** "Exodus 32:11–14, 34:1–10" or "Genesis 41:1–44:17 · Numbers 7:54–8:4". */
function partsText(parts) {
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && prev.book === p.book.name) prev.ranges.push(fmt(p.range));
    else out.push({ book: p.book.name, ranges: [fmt(p.range)] });
  }
  return out.map(x => `${x.book} ${x.ranges.join(', ')}`).join(' · ');
}

async function resolveTriennial(state, m, p, a) {
  const { triennialReading, calendar, hebrewYear, triennialYear, todayISO } = await import('./calendar.js');
  const cal = await calendar();
  const ty = +state.ty || triennialYear(hebrewYear(cal, todayISO()) || 5786);
  const { reading, note } = triennialReading(cal, m.parashot, p.id, ty);
  const he = `פרשת ${p.he}`;
  if (!reading) return { parts: [], note, title: { he, en: p.name, sub: `Triennial year ${ty}` } };
  const { list, sub } = chosenAliyot(reading.a, a);
  const parts = await partsFromAliyot(m, list, a === 'all' || !a);
  const what = [`Triennial year ${ty}`, sub || 'Whole reading', partsText(parts)].filter(Boolean).join(' · ');
  return { parts, note, title: { he, en: p.name, sub: what } };
}

async function resolveDate(state, m) {
  const C = await import('./calendar.js');
  const cal = await C.calendar();
  const iso = state.d || C.shabbatOnOrAfter(C.todayISO());
  const il = state.il === '1', tri = state.cy === 'tri';
  const day = C.formatDate(iso);
  const [first, last] = C.span(cal);
  if (iso < first || iso > last) {
    return { parts: [], date: iso, note: `The calendar covers ${C.formatDate(first)} to ${C.formatDate(last)}.`, title: { he: '', en: day, sub: 'Outside the calendar' } };
  }
  const rs = C.readingsOn(cal, iso, il, tri);
  if (!rs.length) {
    return { parts: [], date: iso, near: C.nearestDays(cal, iso, il, tri), note: `There is no Torah reading on ${day}.`, title: { he: '', en: day, sub: 'No Torah reading' } };
  }
  const r = rs[Math.min(+state.rd || 0, rs.length - 1)];
  const { list, sub } = chosenAliyot(r.a, state.a);
  const parts = await partsFromAliyot(m, list, !state.a || state.a === 'all');
  const kind = r.kind === 'weekday' ? `Weekday reading for ${r.en}` : r.kind === 'shabbat' ? `Shabbat ${r.en}` : r.en;
  const he = r.kind === 'holiday' ? r.he : `פרשת ${r.he}`;
  const what = [day, r.ty ? `Triennial year ${r.ty}` : '', sub || (r.kind === 'weekday' ? 'All three aliyot' : 'Whole reading'), partsText(parts)];
  return { parts, date: iso, reading: r, title: { he, en: kind, sub: what.filter(Boolean).join(' · ') } };
}
