// Printable flash cards.
import { FONTS, comboSlice, phraseText, placeholderSeq, placeholderWord, namesHe, namesEn, esc } from './text.js';
import { occurrences } from './practice.js';

const PAGE = {
  index: '@page { size: 5in 3in; margin: 0; }',
  duplex: '@page { size: letter; margin: 0; }',
  fold: '@page { size: letter; margin: 0; }',
};
const HINT = {
  index: 'Prints one card per page: front, back, front, back… Load 5 × 3 index cards and print two-sided (flip on short edge), or print single-sided and glue.',
  duplex: 'Prints a page of fronts, then a page of backs arranged to line up when printed two-sided (flip on long edge). Cut on the dashed lines.',
  fold: 'Front on the left, back on the right. Print single-sided, cut each row out, and fold along the middle line.',
};

function deckItems(deck, sel, T, TM, safe) {
  const chumash = safe ? 'f-chumash-safe' : 'f-chumash';
  if (deck === 'mine') {
    return T.cards.map((c, i) => ({ seq: c.seq, tag: `#${i + 1}`, note: '' }));
  }
  if (deck === 'symbols') {
    return T.tropes.filter(t => t.n > 0 && t.id !== 'azla')
      .sort((a, b) => b.n - a.n)
      .map(t => ({ seq: [t.id], single: true, tag: '', note: `${t.n.toLocaleString()}× in the Torah` }));
  }
  const occ = occurrences(sel);
  if (deck === 'reading') {
    const count = new Map();
    for (const o of occ) count.set(o.k, (count.get(o.k) || 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({
      seq: T.combos[k].seq, tag: T.combos[k].card != null ? `#${T.combos[k].card + 1}` : '', note: `${n}× in this reading`,
    }));
  }
  // real phrases, in order (first 96)
  return occ.slice(0, 96).map(o => {
    const toks = comboSlice(o.toks, o.s, o.e);
    return {
      seq: T.combos[o.k].seq, tag: '', note: `${sel.book.name} ${o.c}:${o.v}`,
      trope: phraseText(toks, 'trope'), words: `<div class="c-words ${chumash}">${phraseText(toks, 'qere')}</div>`,
    };
  });
}

function faces(item, front, TM, safe) {
  const chumash = safe ? 'f-chumash-safe' : 'f-chumash';
  const tropeText = item.trope || (item.single ? placeholderWord(item.seq[0], 3) : placeholderSeq(item.seq));
  const tropeHTML = key => `<div class="c-${key}">${tropeText}</div>`;
  const names = `<div class="c-names ${chumash}">${namesHe(item.seq, TM)}</div><div class="c-en">${esc(namesEn(item.seq, TM))}</div>`;
  const note = item.note ? `<div class="c-ref">${esc(item.note)}</div>` : '';
  const tag = item.tag ? `<span class="c-tag" style="top:.12in;left:.15in">${esc(item.tag)}</span>` : '';
  if (front === 'names') {
    return [tag + names, tropeHTML('trope') + (item.words || '') + note];
  }
  return [tag + tropeHTML(front), names + (item.words || '') + note];
}

const card = (html, cls = '') => `<div class="card ${cls}">${html}</div>`;

export function renderCards(sel, T, state) {
  const TM = Object.fromEntries(T.tropes.map(t => [t.id, t]));
  const deck = document.getElementById('card-deck').value;
  const front = document.getElementById('card-front').value;
  const layout = document.getElementById('card-layout').value;
  document.getElementById('page-style').textContent = PAGE[layout];
  const readingNote = deck === 'reading' || deck === 'phrases' ? ` Reading: ${sel.title.en}, ${sel.title.sub}.` : '';
  const items = deckItems(deck, sel, T, TM, state.safe);
  document.getElementById('card-hint').textContent = `${items.length} cards. ${HINT[layout]}${readingNote}`;
  const pairs = items.map(it => faces(it, front, TM, state.safe));
  let html = '';
  if (layout === 'index') {
    for (const [f, b] of pairs) {
      html += `<div class="sheet index">${card(f)}</div><div class="sheet index">${card(b)}</div>`;
    }
  } else if (layout === 'duplex') {
    for (let i = 0; i < pairs.length; i += 8) {
      const chunk = pairs.slice(i, i + 8);
      while (chunk.length < 8) chunk.push(['', '']);
      html += `<div class="sheet letter duplex">${chunk.map(p => card(p[0])).join('')}</div>`;
      // backs: swap left/right in every row so they land behind their fronts
      const backs = [];
      for (let r = 0; r < 4; r++) backs.push(chunk[r * 2 + 1][1], chunk[r * 2][1]);
      html += `<div class="sheet letter duplex">${backs.map(b => card(b)).join('')}</div>`;
    }
  } else {
    for (let i = 0; i < pairs.length; i += 4) {
      const chunk = pairs.slice(i, i + 4);
      html += `<div class="sheet letter fold">${chunk.map(([f, b]) => card(f) + card(b, 'back')).join('')}</div>`;
    }
  }
  const box = document.getElementById('card-sheets');
  box.innerHTML = html;
  fitCards(box);
}

/** Shrink text that overflows its card. */
export function fitCards(root) {
  document.fonts.ready.then(() => {
    for (const c of root.querySelectorAll('.card')) {
      let scale = 1;
      const kids = [...c.children].filter(k => !k.classList.contains('c-tag'));
      const base = kids.map(k => parseFloat(getComputedStyle(k).fontSize));
      while ((c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1) && scale > 0.45) {
        scale -= 0.07;
        kids.forEach((k, i) => { k.style.fontSize = `${base[i] * scale}px`; });
      }
    }
  });
}
