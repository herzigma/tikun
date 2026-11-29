// "Read & print" view: the selected reading in any typeface, or two side by side.
import { versesIn, ALIYAH_HE, MAFTIR_HE } from './data.js';
import { FONTS, pieces, esc } from './text.js';
import { renderColumns } from './columns.js';

function markerHTML(n) {
  if (n === 'M') return `<span class="aliyah">Maftir <span class="he">${MAFTIR_HE}</span></span>`;
  return `<span class="aliyah">${n} <span class="he">${ALIYAH_HE[n - 1]}</span></span>`;
}

function markersAt(sel, c, v) {
  return sel.markers.filter(m => m.c === c && m.v === v).map(m => markerHTML(m.n)).join('');
}

function vnHTML(c, v, first) {
  if (v === 1 || first) return `<span class="vn ch">${c}:${v}</span>`;
  return `<span class="vn">${v}</span>`;
}

/** Flowing text, paragraph per petucha, gap per setuma (like a Chumash or scroll column). */
function flowHTML(sel, fontKey, safe) {
  const mode = FONTS[fontKey].mode;
  const paras = [];
  let cur = [];
  let first = true;
  for (const vs of versesIn(sel.bookData, sel.range)) {
    let html = markersAt(sel, vs.c, vs.v) + vnHTML(vs.c, vs.v, first);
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
  return `<div class="heb ${FONTS[fontKey].cls(safe)}">${paras.map(p => `<p>${p}</p>`).join('')}</div>`;
}

/** Side by side: one row per verse, Chumash on the right, the paired font on the left. */
function tikkunHTML(sel, pairKey, safe) {
  const rows = [];
  let first = true;
  for (const vs of versesIn(sel.bookData, sel.range)) {
    const mk = markersAt(sel, vs.c, vs.v);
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
  return `<table class="tikkun"><tbody>${rows.join('')}</tbody></table>`;
}

export async function renderRead(sel, state) {
  document.getElementById('read-title').innerHTML =
    `<span class="he" lang="he">${esc(sel.title.he)}</span><span>${esc(sel.title.en)}</span><span class="ref">${esc(sel.title.sub)}</span>`;
  const body = document.getElementById('read-body');
  body.classList.toggle('no-vn', !state.vn);
  if (state.font === 'columns') return renderColumns(sel, state, body);
  body.innerHTML = state.font === 'tikkun' ? tikkunHTML(sel, state.pair, state.safe) : flowHTML(sel, state.font, state.safe);
}
