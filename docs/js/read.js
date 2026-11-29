// "Read & print" view: the selected reading in any typeface, or two side by side.
import { versesIn, ALIYAH_HE, MAFTIR_HE } from './data.js';
import { FONTS, pieces, esc } from './text.js';
import { renderColumns } from './columns.js';

function markerHTML(n) {
  if (n === 'M') return `<span class="aliyah">Maftir <span class="he">${MAFTIR_HE}</span></span>`;
  const he = ALIYAH_HE[n - 1];
  return `<span class="aliyah">${n}${he ? ` <span class="he">${he}</span>` : ''}</span>`;
}

function markersAt(part, c, v) {
  return part.markers.filter(m => m.c === c && m.v === v).map(m => markerHTML(m.n)).join('');
}

function vnHTML(c, v, first) {
  if (v === 1 || first) return `<span class="vn ch">${c}:${v}</span>`;
  return `<span class="vn">${v}</span>`;
}

/** Heading for the second and later parts of a reading (e.g. a maftir from another book). */
const partHead = part => (part.label ? `<h2 class="part-head">${esc(part.label)}</h2>` : '');

/** Flowing text, paragraph per petucha, gap per setuma (like a Chumash or scroll column). */
function flowHTML(part, fontKey, safe) {
  const mode = FONTS[fontKey].mode;
  const paras = [];
  let cur = [];
  let first = true;
  for (const vs of versesIn(part.bookData, part.range)) {
    let html = markersAt(part, vs.c, vs.v) + vnHTML(vs.c, vs.v, first);
    first = false;
    const words = [];
    for (const p of pieces(vs.toks, mode)) {
      if (typeof p === 'string') { words.push(p); continue; }
      html += words.splice(0).join(' ') + ' ';
      if (p.brk === 'P') { cur.push(html); paras.push(cur.join('')); cur = []; html = ''; }
      else html += '<span class="setuma"></span>';
    }
    html += words.join(' ') + ' ';
    if (html.trim()) cur.push(html);
  }
  if (cur.length) paras.push(cur.join(''));
  return `${partHead(part)}<div class="heb ${FONTS[fontKey].cls(safe)}">${paras.map(p => `<p>${p}</p>`).join('')}</div>`;
}

/** Side by side: one row per verse, Chumash on the right, the paired font on the left. */
function tikkunHTML(part, pairKey, safe) {
  const rows = [];
  let first = true;
  if (part.label) rows.push(`<tr class="part-row"><td colspan="2">${partHead(part)}</td></tr>`);
  for (const vs of versesIn(part.bookData, part.range)) {
    const mk = markersAt(part, vs.c, vs.v);
    if (mk) rows.push(`<tr class="aliyah-row"><td colspan="2" class="heb f-chumash">${mk}</td></tr>`);
    const cell = key => {
      const ps = pieces(vs.toks, FONTS[key].mode);
      const txt = ps.map(p => (typeof p === 'string' ? p : p.brk === 'S' ? '<span class="setuma"></span>' : '')).join(' ');
      return `<td class="heb ${FONTS[key].cls(safe)}">${vnHTML(vs.c, vs.v, first)}${txt}</td>`;
    };
    first = false;
    const brk = vs.toks.some(t => Array.isArray(t) && t[0] === 'b');
    rows.push(`<tr${brk ? ' class="brk"' : ''}>${cell('chumash')}${cell(pairKey)}</tr>`);
  }
  return rows.join('');
}

/** No reading to show (a day without Torah reading, or outside the calendar). */
export function emptyHTML(sel) {
  const btn = (iso, label) => (iso ? `<button type="button" class="btn" data-go-date="${iso}">${label}</button>` : '');
  const near = sel.near ? `<p>${btn(sel.near.prev, '← Previous reading day')} ${btn(sel.near.next, 'Next reading day →')}</p>` : '';
  return `<div class="panel note"><p>${esc(sel.note || 'Nothing to show.')}</p>${near}</div>`;
}

export async function renderRead(sel, state) {
  document.getElementById('read-title').innerHTML =
    `<span class="he" lang="he">${esc(sel.title.he)}</span><span>${esc(sel.title.en)}</span><span class="ref">${esc(sel.title.sub)}</span>`;
  const body = document.getElementById('read-body');
  body.classList.toggle('no-vn', !state.vn);
  const note = sel.parts.length && sel.note ? `<p class="hint">${esc(sel.note)}</p>` : '';
  if (!sel.parts.length) { body.innerHTML = emptyHTML(sel); return; }
  // Scroll text always keeps the scroll's own line breaks: on its own, or (Side by side)
  // with the Chumash line for line beside it, as in a tikun
  const solo = state.font === 'scroll';
  if (solo || (state.font === 'tikkun' && state.pair === 'scroll')) {
    await renderColumns(sel, state, body, solo);
    body.insertAdjacentHTML('afterbegin', note);
    return;
  }
  const pair = state.pair === 'scrollrows' ? 'scroll' : state.pair;
  body.innerHTML = note + (state.font === 'tikkun'
    ? `<table class="tikkun"><tbody>${sel.parts.map(p => tikkunHTML(p, pair, state.safe)).join('')}</tbody></table>`
    : sel.parts.map(p => flowHTML(p, state.font, state.safe)).join(''));
}
