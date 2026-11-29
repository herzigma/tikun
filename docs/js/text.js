// Turning data tokens into Hebrew text for each view, plus trope helpers.

export const FONTS = {
  chumash: { label: 'Chumash', cls: safe => (safe ? 'f-chumash-safe' : 'f-chumash'), mode: 'pointed' },
  scroll: { label: 'Scroll', cls: safe => (safe ? 'f-scroll-safe' : 'f-scroll'), mode: 'scroll' },
  trope: { label: 'Trope', cls: () => 'f-trope', mode: 'trope' },
  tropeL: { label: 'Trope letters', cls: () => 'f-tropeL', mode: 'trope' },
};
export const FAMILY_NAME = {
  'f-chumash': 'Tikun Chumash', 'f-chumash-safe': 'Tikun Chumash Safe', 'f-scroll': 'Tikun Scroll',
  'f-scroll-safe': 'Tikun Scroll Safe', 'f-trope': 'Tikun Trope', 'f-tropeL': 'Tikun Trope Letters',
};

const SOF = '׃', PASEQ = '׀', INVNUN = '׆';

export function word(w, mode) {
  if (mode === 'trope') return w.replace(/<\/?(big|small)>/g, '');
  return w.replace(/<big>/g, '<span class="lg">').replace(/<small>/g, '<span class="sm">')
    .replace(/<\/(big|small)>/g, '</span>');
}

/**
 * Tokens -> array of pieces. Strings are words (HTML); {brk:'P'|'S'} are
 * petucha/setuma breaks. mode: 'pointed' (qere + ketiv note), 'qere'
 * (pointed, no note), 'scroll' (ketiv), 'trope' (qere, no big/small letters).
 */
export function pieces(toks, mode) {
  const out = [];
  for (const t of toks) {
    if (typeof t === 'string') out.push(word(t, mode));
    else if (t[0] === '|') out.push(PASEQ);
    else if (t[0] === 'k') {
      const pre = t[3] || '';
      if (mode === 'scroll') out.push(pre + t[1].replace(SOF, ''));
      else if (mode === 'pointed') {
        const q = t[2].endsWith(SOF) ? t[2].slice(0, -1) : t[2];
        const k = t[1].replace(SOF, '');
        out.push(`${pre}${q}<span class="ketiv" title="Written (ketiv) form in the scroll">&nbsp;(${k})</span>${t[2].endsWith(SOF) ? SOF : ''}`);
      } else out.push(pre + t[2]);
    } else if (t[0] === 'b') out.push({ brk: t[1] });
    else if (t[0] === 'n') { if (mode !== 'trope') out.push(INVNUN); }
  }
  return out;
}

/** Plain text of a token slice (no breaks), for phrases. */
export function phraseText(toks, mode) {
  return pieces(toks, mode).filter(p => typeof p === 'string').join(' ');
}

/** Token slice for a combination [s, e], including a trailing legarmeh/paseq. */
export function comboSlice(toks, s, e) {
  let end = e;
  if (toks[e + 1] && Array.isArray(toks[e + 1]) && toks[e + 1][0] === '|') end = e + 1;
  return toks.slice(s, end + 1);
}

// ---------------------------------------------------------------------------
// Trope placeholders: Unicode "words" that the trope fonts draw as blocks with
// the right mark in the right place. (In the Chumash font they'd read "בבב".)
const MARK = {
  etnachta: '֑', segol: '֒', shalshelet: '֓', zakef_katan: '֔', zakef_gadol: '֕',
  tipcha: '֖', revia: '֗', zarka: '֮', pashta: '֙', yetiv: '֚', tevir: '֛',
  geresh: '֜', azla: '֜', gershayim: '֞', karnei_parah: '֟', telisha_gedola: '֠',
  pazer: '֡', legarmeh: '֣', sof_pasuk: 'ֽ', munach: '֣', mahpach: '֤',
  mercha: '֥', mercha_kefula: '֦', darga: '֧', kadma: '֨', telisha_ketana: '֩',
  yerach: '֪',
};
const POSITION = { segol: 'post', zarka: 'post', pashta: 'post', telisha_ketana: 'post', yetiv: 'pre', telisha_gedola: 'pre' };

export function placeholderWord(id, n = 3, stress = null) {
  const L = Array(n).fill('ב');
  const st = stress ?? Math.max(0, n - 2);
  const pos = POSITION[id];
  const at = pos === 'post' ? n - 1 : pos === 'pre' ? 0 : st;
  L[at] += MARK[id];
  if (id === 'pashta' && st !== n - 1) L[st] += MARK.pashta;      // doubled pashta
  let w = L.join('');
  if (id === 'sof_pasuk') w += SOF;
  if (id === 'legarmeh' || id === 'shalshelet') w += ' ' + PASEQ;
  return w;
}

/** Placeholder text for a trope sequence. rnd() -> [0,1) varies word length. */
export function placeholderSeq(seq, rnd = null) {
  return seq.map(id => {
    if (!rnd) return placeholderWord(id, 3);
    const n = 2 + Math.floor(rnd() * 4);
    const stress = rnd() < 0.7 ? n - 1 : Math.max(0, n - 2);
    return placeholderWord(id, n, stress);
  }).join(' ');
}

export function namesHe(seq, T) { return seq.map(id => T[id].he).join(' '); }
export function namesEn(seq, T) { return seq.map(id => T[id].en).join(' · '); }

export function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/** Small seeded PRNG so a "set" stays stable until the user asks for a new one. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return ((s >>> 0) % 1e9) / 1e9;
  };
}
