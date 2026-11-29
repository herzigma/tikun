// Practice view: real trope combinations in the reading, and chantable drills.
import { versesOfSel } from './data.js';
import { FONTS, comboSlice, phraseText, placeholderSeq, namesHe, namesEn, esc, rng } from './text.js';

let drillSeed = Date.now() % 100000;
let drillOffset = 0;
let drillReading = '';

export function occurrences(sel) {
  const occ = [];
  for (const vs of versesOfSel(sel)) {
    if (!vs.combos) continue;
    for (const [s, e, k] of vs.combos) occ.push({ c: vs.c, v: vs.v, s, e, k, toks: vs.toks, ref: `${vs.bookName} ${vs.c}:${vs.v}` });
  }
  return occ;
}

function tropeMap(T) { return Object.fromEntries(T.tropes.map(t => [t.id, t])); }

function comboRow(T, TM, k, n, safe) {
  const cb = T.combos[k];
  const card = cb.card != null ? `<span class="oncard" title="Card ${cb.card + 1} in your deck">#${cb.card + 1}</span>` : '';
  return `<div class="combo" role="button" tabindex="0" aria-expanded="false" data-k="${k}">
    <div class="pat" aria-hidden="true">${placeholderSeq(cb.seq)}</div>
    <div class="names"><span class="he ${safe ? 'f-chumash-safe' : ''}">${namesHe(cb.seq, TM)}</span><span class="en">${esc(namesEn(cb.seq, TM))}${card}</span></div>
    <div class="n">${n}<small>here</small></div>
    <div class="n">${cb.n.toLocaleString()}<small>in Torah</small></div>
  </div>`;
}

function occList(occ, k, safe) {
  const rows = occ.filter(o => o.k === k);
  const shown = rows.slice(0, 40).map(o => {
    const toks = comboSlice(o.toks, o.s, o.e);
    return `<div class="occ-row"><span class="ref">${o.ref}</span>
      <span class="heb ${safe ? 'f-chumash-safe' : 'f-chumash'}">${phraseText(toks, 'qere')}</span>
      <span class="heb f-trope">${phraseText(toks, 'trope')}</span></div>`;
  }).join('');
  const more = rows.length > 40 ? `<div class="more">…and ${rows.length - 40} more</div>` : '';
  return `<div class="occ">${shown}${more}</div>`;
}

export function renderCombos(sel, T, state) {
  const TM = tropeMap(T);
  const occ = occurrences(sel);
  const count = new Map();
  for (const o of occ) count.set(o.k, (count.get(o.k) || 0) + 1);
  let html = '<div class="combo-head"><span>Trope</span><span>Names</span><span>Here</span><span>Torah</span></div>';
  for (const fam of T.families) {
    const ks = [...count.keys()].filter(k => T.combos[k].fam === fam.id).sort((a, b) => count.get(b) - count.get(a));
    if (!ks.length) continue;
    html += `<div class="fam">${esc(fam.en)} <span class="he">${fam.he}</span></div>`;
    html += ks.map(k => comboRow(T, TM, k, count.get(k), state.safe)).join('');
  }
  if (!occ.length) html = '<p class="hint">No trope statistics for this selection (the Ten Commandments carry two accent systems and are left out).</p>';
  const box = document.getElementById('combo-table');
  box.innerHTML = html;
  box.onclick = box.onkeydown = ev => {
    if (ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== ' ') return;
    const row = ev.target.closest('.combo');
    if (!row) return;
    ev.preventDefault();
    const open = row.getAttribute('aria-expanded') === 'true';
    row.setAttribute('aria-expanded', String(!open));
    if (open) row.nextElementSibling?.classList.contains('occ') && row.nextElementSibling.remove();
    else row.insertAdjacentHTML('afterend', occList(occ, +row.dataset.k, state.safe));
  };
}

// ---------------------------------------------------------------------------
// Drills

function pickWeighted(opts, rnd) {
  const total = opts.reduce((s, [, n]) => s + n, 0);
  let x = rnd() * total;
  for (const [k, n] of opts) { x -= n; if (x <= 0) return k; }
  return opts[opts.length - 1][0];
}

/** A new, never-seen verse whose every step is a transition found in the Torah. */
function generateVerse(T, allowed, rnd) {
  const ok = k => k === 'E' || !allowed || allowed.has(k);
  for (let attempt = 0; attempt < 40; attempt++) {
    const seq = [];
    let cur = 'S';
    for (let i = 0; i < 10; i++) {
      let opts = (T.trans[cur] || []).filter(([k]) => ok(k));
      if (!opts.length) break;
      const nxt = pickWeighted(opts, rnd);
      if (nxt === 'E') return seq;
      seq.push(nxt);
      cur = String(nxt);
    }
  }
  return null;
}

function lineHTML(i, line, TM, T, fontCls, safe) {
  const names = line.combos.map(k => `<span class="phr">${namesHe(T.combos[k].seq, TM)}</span>`).join(' <span aria-hidden="true">|</span> ');
  const en = line.combos.map(k => esc(namesEn(T.combos[k].seq, TM))).join(' &nbsp;|&nbsp; ');
  const words = line.words ? `<div class="words ${safe ? 'f-chumash-safe' : 'f-chumash'}">${line.words}</div><div class="ref">${esc(line.ref)}</div>` : '';
  return `<div class="drill-line" data-i="${i}">
    <div class="num">${i + 1}</div>
    <div><div class="heb ${fontCls}">${line.trope}</div>
      <div class="ans"><div class="names-he ${safe ? 'f-chumash-safe' : ''}">${names}</div><div class="names-en">${en}</div>${words}</div></div>
  </div>`;
}

export function renderDrill(sel, T, state, opts = {}) {
  if (opts.newSet) { drillSeed = (drillSeed * 7 + 13) % 1000003; drillOffset += +document.getElementById('drill-count').value; }
  const readingKey = JSON.stringify(sel.parts.map(p => [p.book.id, p.range]));
  if (opts.reset || readingKey !== drillReading) drillOffset = 0;
  drillReading = readingKey;
  const TM = tropeMap(T);
  const source = document.getElementById('drill-source').value;
  const n = +document.getElementById('drill-count').value;
  const fontKey = document.getElementById('drill-font').value;
  const fontCls = FONTS[fontKey].cls(false);
  const rnd = rng(drillSeed + 1);
  const verses = [...versesOfSel(sel)].filter(v => v.combos && v.combos.length);
  let lines = [];
  if (source === 'gen') {
    const allowed = new Set(verses.flatMap(v => v.combos.map(c => c[2])));
    for (let i = 0; i < n; i++) {
      const combos = generateVerse(T, allowed.size >= 6 ? allowed : null, rnd) || generateVerse(T, null, rnd);
      if (!combos) continue;
      lines.push({ combos, trope: combos.map(k => placeholderSeq(T.combos[k].seq, rnd)).join(' ') });
    }
  } else {
    let vs = verses;
    if (source === 'shuffle') {
      vs = verses.map(v => [rnd(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    } else if (verses.length) {
      const start = drillOffset % verses.length;
      vs = verses.slice(start).concat(verses.slice(0, start));
    }
    lines = vs.slice(0, n).map(v => ({
      combos: v.combos.map(c => c[2]),
      trope: phraseText(v.toks, 'trope'),
      words: phraseText(v.toks, 'qere'),
      ref: `${v.bookName} ${v.c}:${v.v}`,
    }));
  }
  const html = lines.map((l, i) => lineHTML(i, l, TM, T, fontCls, state.safe)).join('');
  const box = document.getElementById('drill-lines');
  box.classList.toggle('reveal-all', document.getElementById('drill-reveal').checked);
  box.innerHTML = `<div class="print-only sheet-title">Trope drill: ${esc(sel.title.en)} <span class="ref">${esc(sel.title.sub)}</span></div>`
    + html
    + `<div class="answer-key print-only"><div class="sheet-title">Answer key</div>${html}</div>`;
  box.onclick = ev => {
    const line = ev.target.closest('.drill-line');
    if (line) line.classList.toggle('open');
  };
}

export function renderPractice(sel, T, state) {
  document.getElementById('practice-title').innerHTML =
    `<span class="he" lang="he">${esc(sel.title.he)}</span><span>${esc(sel.title.en)}</span><span class="ref">${esc(sel.title.sub)}</span>`;
  if (!sel.parts.length) {
    document.getElementById('combo-table').innerHTML = `<p class="hint">${esc(sel.note || 'Nothing to practice.')}</p>`;
    document.getElementById('drill-lines').innerHTML = '';
    return;
  }
  renderCombos(sel, T, state);
  renderDrill(sel, T, state);
}
