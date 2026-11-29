// "Scroll columns" view: the reading set in the columns of a standard Torah
// scroll (42 lines, each line broken where a scribe breaks it; layout from
// tikkun.io, MIT), with the Chumash text line for line beside each column, as
// in a printed tikun.
import { getJSON, book } from './data.js';
import { FONTS, word } from './text.js';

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

export async function renderColumns(sel, state, body) {
  const data = await columns();
  const bi = data.books.indexOf(sel.book.id);
  const ids = new Set();
  const [c1, v1, c2, v2] = sel.range;
  const lo = c1 * 1000 + v1, hi = c2 * 1000 + v2;
  const own = units(sel.book.id, sel.bookData);
  const r0 = own.findIndex(u => u.c * 1000 + u.v >= lo);
  let r1 = own.length - 1;
  while (r1 > 0 && own[r1].c * 1000 + own[r1].v > hi) r1--;
  // the columns that hold any of the reading
  const picked = [];
  data.cols.forEach((col, i) => {
    const hit = col.some(l => l.slice(1).some(h => h.some(f => f.length && f[0] === bi && f[1] <= r1 && f[2] >= r0)));
    if (hit) picked.push(i);
  });
  for (const i of picked) for (const l of data.cols[i]) for (const h of l.slice(1)) for (const f of h) if (f.length) ids.add(f[0]);
  const ctx = {
    bi, safe: state.safe, markers: sel.markers, units: {},
    inRange: (b, u) => b === bi && u.c * 1000 + u.v >= lo && u.c * 1000 + u.v <= hi,
  };
  await Promise.all([...ids].map(async b => {
    const id = data.books[b];
    ctx.units[b] = units(id, id === sel.book.id ? sel.bookData : await book(id));
  }));
  body.innerHTML = `<div class="tk">${picked.map(i => spreadHTML(i + 1, data.cols[i], ctx)).join('')}</div>`;
  fit(body.firstElementChild);
}
