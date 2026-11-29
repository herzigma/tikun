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
    else items.push({ out, html: word(u.q, 'qere') });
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

/** Margin: the first verse that starts on the line, and any aliyah that starts there. */
function marginHTML(line, ctx) {
  let label = '', mark = '';
  for (const h of line.slice(1)) for (const f of h) {
    if (!f.length) continue;
    const us = ctx.units[f[0]];
    for (let k = f[1]; k <= f[2]; k++) {
      if (!startsVerse(us, k)) continue;
      const u = us[k];
      if (!label) label = u.v === 1 ? `${u.c}:1` : String(u.v);
      const m = f[0] === ctx.bi && ctx.markers.find(x => x.c === u.c && x.v === u.v);
      if (m && !mark) mark = `<span class="tk-al" title="${m.n === 'M' ? 'Maftir' : `Aliyah ${m.n}`}">${m.n}</span>`;
    }
  }
  return `<div class="ln">${mark}${label ? `<span class="tk-vn${label.includes(':') ? ' ch' : ''}">${label}</span>` : ''}</div>`;
}

function spreadHTML(n, lines, ctx) {
  const pane = (key, mode) =>
    `<div class="tk-pane tk-${key} ${FONTS[key].cls(ctx.safe)}">${lines.map(l => lineHTML(l, ctx, mode)).join('')}</div>`;
  return `<section class="tk-spread" aria-label="Scroll column ${n}">
    <div class="tk-head">Column ${n} <span>of 245</span></div>
    <div class="tk-row">
      <div class="tk-margin" aria-hidden="true">${lines.map(l => marginHTML(l, ctx)).join('')}</div>
      ${pane('chumash', 'qere')}${pane('scroll', 'scroll')}
    </div></section>`;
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
async function bookColumnsHTML(data, parts, state) {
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
    bi, safe: state.safe, markers: parts.flatMap(p => p.markers), units: {},
    inRange: (b, u) => b === bi && inPart(u),
  };
  await Promise.all([...ids].map(async b => {
    const id = data.books[b];
    ctx.units[b] = units(id, id === bk.id ? bookData : await book(id));
  }));
  // another book's part (a maftir from a second scroll) gets a heading; same-book gaps show in place
  const head = parts[0].label ? `<h2 class="part-head">${esc(parts[0].label)}</h2>` : '';
  return head + picked.map(i => spreadHTML(i + 1, data.cols[i], ctx)).join('');
}

export async function renderColumns(sel, state, body) {
  const data = await columns();
  const byBook = new Map();
  for (const p of sel.parts) {
    if (!byBook.has(p.book.id)) byBook.set(p.book.id, []);
    byBook.get(p.book.id).push(p);
  }
  const html = [];
  for (const parts of byBook.values()) html.push(await bookColumnsHTML(data, parts, state));
  body.innerHTML = `<div class="tk">${html.join('')}</div>`;
  fit(body.firstElementChild);
}
