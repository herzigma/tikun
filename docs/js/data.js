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

/** Resolve UI state into { book, bookData, range, title, markers }. */
export async function resolve(state) {
  const m = await meta();
  if (state.pick === 'chapter') {
    const bk = m.books.find(b => b.id === state.b) || m.books[0];
    const c = Math.min(Math.max(1, +state.c || 1), bk.verses.length);
    const range = parseVerseRange(state.r, c, bk.verses) || [c, 1, c, bk.verses[c - 1]];
    return {
      book: bk, bookData: await book(bk.id), range, markers: [],
      title: { he: bk.he, en: bk.name, sub: rangeLabel(bk.name, range) },
    };
  }
  const p = m.parashot.find(x => x.id === state.p) || m.parashot[0];
  const bk = m.books.find(b => b.id === p.book);
  const a = state.a || 'all';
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
    book: bk, bookData: await book(bk.id), range, markers, parasha: p,
    title: { he: `פרשת ${p.he}`, en: p.name, sub: `${sub} · ${rangeLabel(bk.name, range)}` },
  };
}
