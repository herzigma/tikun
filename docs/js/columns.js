// "Scroll columns" view: the reading set in the columns of a standard Torah
// scroll (42 lines, each line broken where a scribe breaks it; layout from
// tikkun.io, MIT), with the Chumash text line for line beside each column, as
// in a printed tikun.
import { getJSON, book } from './data.js';
import { FONTS, word, esc } from './text.js';

const columns = () => getJSON('data/columns.json');
const splitMaqaf = s => s.split(/(?<=־)/).filter(Boolean);

/** A book's scroll words ("units"), enumerated exactly as tools/build_columns.py does. */
const unitCache = new Map();
function units(id, bk) {
  if (unitCache.has(id)) return unitCache.get(id);
  const out = [];
  bk.chapters.forEach((ch, ci) => ch.forEach((toks, vi) => toks.forEach((t, ti) => {
    const u = (s, q) => out.push({ c: ci + 1, v: vi + 1, t: ti, s, q });
    if (typeof t === 'string') splitMaqaf(t).forEach(p => u(p, p));
    else if (t[0] === 'k') {
      if (t.length > 3) splitMaqaf(t[3]).forEach(p => u(p, p));
      u(t[1], t[2]);                       // the scroll has the ketiv, the Chumash the qere
    } else if (t[0] === '|') u(null, '׀'); // a paseq is not written in a scroll
    else if (t[0] === 'n') u('׆', '׆');
  })));
  unitCache.set(id, out);
  return out;
}

const startsVerse = (us, k) => k === 0 || us[k - 1].c !== us[k].c || us[k - 1].v !== us[k].v;

/**
 * Chumash side: a verse number (and an aliyah badge) in front of the word that
 * opens the verse, as in a printed Chumash. The scroll side has none, as in a scroll.
 */
function verseMark(b, us, k, ctx) {
  if (!startsVerse(us, k)) return '';
  const u = us[k];
  const first = !ctx.shown;
  ctx.shown = true;
  const m = b === ctx.bi && ctx.markers.find(x => x.c === u.c && x.v === u.v);
  const al = m ? `<span class="tk-al" title="${m.n === 'M' ? 'Maftir' : `Aliyah ${m.n}`}">${m.n === 'M' ? 'M' : m.n}</span>` : '';
  const ch = u.v === 1 || first;
  return `${al}<span class="vn${ch ? ' ch' : ''}">${ch ? `${u.c}:${u.v}` : u.v}</span>`;
}

/** One fragment's words. Scroll: one item per written word. Chumash: maqaf groups stay joined. */
function fragHTML(f, ctx, mode) {
  if (!f.length) return '<span class="fr"></span>';
  const us = ctx.units[f[0]];
  const items = [];
  let tok = null;
  for (let k = f[1]; k <= f[2]; k++) {
    const u = us[k];
    const out = !ctx.inRange(f[0], u);
    if (mode === 'scroll') {
      if (u.s != null) items.push({ out, html: word(u.s.replace(/־$/, '').replace(/׃/g, ''), 'scroll') });
      continue;
    }
    const id = `${u.c}:${u.v}:${u.t}`;
    if (id === tok) items[items.length - 1].html += word(u.q, 'qere');
    else items.push({ out, html: verseMark(f[0], us, k, ctx) + word(u.q, 'qere') });
    tok = id;
  }
  return `<span class="fr">${items.map(i => `<span class="w${i.out ? ' out' : ''}">${i.html}</span>`).join('')}</span>`;
}

function lineHTML(line, ctx, mode) {
  if (line.length === 1) return '<div class="ln"></div>';
  const halves = line.slice(1).map(h =>
    `<span class="hf${h.length === 1 ? ' solo' : ''}">${h.map(f => fragHTML(f, ctx, mode)).join('')}</span>`);
  return `<div class="ln${line[0] ? ' open' : ''}${halves.length > 1 ? ' two' : ''}">${halves.join('')}</div>`;
}

/** Scroll on its own: a margin beside each line with the verses (and aliyot) that begin on it. */
function marginHTML(line, ctx) {
  let label = '', mark = '';
  for (const h of line.slice(1)) for (const f of h) {
    if (!f.length) continue;
    const us = ctx.units[f[0]];
    for (let k = f[1]; k <= f[2]; k++) {
      if (!startsVerse(us, k)) continue;
      const u = us[k];
      if (!label) {
        const ch = u.v === 1 || !ctx.shown;
        label = `<span class="vn${ch ? ' ch' : ''}">${ch ? `${u.c}:${u.v}` : u.v}</span>`;
        ctx.shown = true;
      }
      const m = !mark && f[0] === ctx.bi && ctx.markers.find(x => x.c === u.c && x.v === u.v);
      if (m) mark = `<span class="tk-al" title="${m.n === 'M' ? 'Maftir' : `Aliyah ${m.n}`}">${m.n}</span>`;
    }
  }
  return `<div class="ln">${mark}${label}</div>`;
}

/**
 * One scroll column (or the part of it that holds the reading): Chumash right and
 * scroll left, or (solo) the scroll alone with a verse-number margin.
 */
function spreadHTML(n, lines, ctx, whole) {
  const pane = (key, mode) =>
    `<div class="tk-pane tk-${key} ${FONTS[key].cls(ctx.safe)}">${lines.map(l => lineHTML(l, ctx, mode)).join('')}</div>`;
  const row = ctx.solo
    ? `<div class="tk-margin" aria-hidden="true">${lines.map(l => marginHTML(l, ctx)).join('')}</div>${pane('scroll', 'scroll')}`
    : pane('chumash', 'qere') + pane('scroll', 'scroll');
  return `<section class="tk-spread${whole ? ' whole' : ''}" aria-label="Scroll column ${n}">
    <div class="tk-head"><span>Column ${n}</span></div>
    <div class="tk-row">${row}</div></section>`;
}

/**
 * Every column has the same width (--ws / --wc, in the pane's em), as in a scroll.
 * Like a scribe, widen the letters of a short line a little (the rest of the gap
 * goes between words) and narrow the letters of a crowded one until it fits.
 */
const MAX_STRETCH = 1.05;
function fit(root) {
  root.classList.add('measure');
  const jobs = [];
  for (const pane of root.querySelectorAll('.tk-pane')) {
    const em = parseFloat(getComputedStyle(pane).fontSize);
    const W = parseFloat(getComputedStyle(pane).getPropertyValue(pane.classList.contains('tk-scroll') ? '--ws' : '--wc'));
    for (const ln of pane.children) {
      const hs = ln.children;
      if (!hs.length) continue;
      const n = (hs.length === 2
        ? 2 * Math.max(hs[0].offsetWidth, hs[1].offsetWidth) + parseFloat(getComputedStyle(ln).columnGap)
        : ln.offsetWidth) / em;
      const fills = hs.length === 1 && hs[0].classList.contains('solo') && !ln.classList.contains('open');
      const sx = n > W ? W / n : fills ? Math.min(W / n, MAX_STRETCH) : 1;
      if (sx !== 1) jobs.push([ln, sx]);
    }
  }
  root.classList.remove('measure');
  for (const [ln, sx] of jobs) ln.style.setProperty('--sx', sx.toFixed(4));
}

/** The columns holding one book's parts of the reading (a reading can draw on two books). */
async function bookColumnsHTML(data, parts, state, solo) {
  const { book: bk, bookData } = parts[0];
  const bi = data.books.indexOf(bk.id);
  const key = (c, v) => c * 1000 + v;
  const spans = parts.map(p => [key(p.range[0], p.range[1]), key(p.range[2], p.range[3])]);
  const own = units(bk.id, bookData);
  const inPart = u => spans.some(([lo, hi]) => key(u.c, u.v) >= lo && key(u.c, u.v) <= hi);
  const hits = own.map(inPart);
  // the columns that hold any of these parts
  const picked = [];
  data.cols.forEach((col, i) => {
    const hit = col.some(l => l.slice(1).some(h => h.some(f => {
      if (!f.length || f[0] !== bi) return false;
      for (let k = f[1]; k <= f[2]; k++) if (hits[k]) return true;
      return false;
    })));
    if (hit) picked.push(i);
  });
  const ids = new Set();
  for (const i of picked) for (const l of data.cols[i]) for (const h of l.slice(1)) for (const f of h) if (f.length) ids.add(f[0]);
  const ctx = {
    bi, safe: state.safe, solo, markers: parts.flatMap(p => p.markers), units: {}, shown: false,
    inRange: (b, u) => b === bi && inPart(u),
  };
  await Promise.all([...ids].map(async b => {
    const id = data.books[b];
    ctx.units[b] = units(id, id === bk.id ? bookData : await book(id));
  }));
  // keep only the lines that hold the reading (and the lines between them), as an online tikun does
  const lineHit = l => l.slice(1).some(h => h.some(f => {
    if (!f.length || f[0] !== bi) return false;
    for (let k = f[1]; k <= f[2]; k++) if (hits[k]) return true;
    return false;
  }));
  // another book's part (a maftir from a second scroll) gets a heading; same-book gaps show in place
  const head = parts[0].label ? `<h2 class="part-head">${esc(parts[0].label)}</h2>` : '';
  return head + picked.map(i => {
    const col = data.cols[i];
    const from = col.findIndex(lineHit);
    const to = col.length - 1 - [...col].reverse().findIndex(lineHit);
    return spreadHTML(i + 1, col.slice(from, to + 1), ctx, from === 0 && to === col.length - 1);
  }).join('');
}

/** Lay the reading out in scroll lines; solo = the scroll alone (no Chumash beside it). */
export async function renderColumns(sel, state, body, solo = false) {
  const data = await columns();
  const byBook = new Map();
  for (const p of sel.parts) {
    if (!byBook.has(p.book.id)) byBook.set(p.book.id, []);
    byBook.get(p.book.id).push(p);
  }
  const html = [];
  for (const parts of byBook.values()) html.push(await bookColumnsHTML(data, parts, state, solo));
  body.innerHTML = `<div class="tk${solo ? ' solo' : ''}">${html.join('')}</div>`;
  fit(body.firstElementChild);
}
