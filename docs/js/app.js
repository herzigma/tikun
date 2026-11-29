// Tikun app: state, routing, controls.
import { meta, tropeData, resolve, fmtRange, aliyotSpans, ALIYAH_HE, MAFTIR_HE } from './data.js';
import { FAMILY_NAME, esc } from './text.js';
import { renderRead } from './read.js';
import { renderPractice, renderDrill } from './practice.js';
import { renderCards } from './cards.js';
import { renderFonts, renderAbout } from './pages.js';
import * as Cal from './calendar.js';

// d: date (YYYY-MM-DD), rd: which of the day's readings, il: Israel schedule,
// cy: full kriyah or triennial, ty: triennial year (blank = this year).
// A first visit opens Side by side with Scroll (the tikun layout), with God's names substituted.
const DEFAULTS = { view: 'read', pick: 'parasha', p: 'bereshit', a: '1', b: 'genesis', c: '1', r: '', d: '', rd: '0', il: '0', cy: 'full', ty: '', font: 'tikkun', pair: 'scroll', safe: '1', vn: '1', size: '28' };
const KEYS = Object.keys(DEFAULTS).filter(k => k !== 'view');
const $ = id => document.getElementById(id);

// Settings v2: God's names are substituted by default. Older saved settings drop their
// "safe" choice once, so everyone starts with it on; after that the checkbox is remembered.
const SETTINGS_VERSION = 2;
function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem('tikun') || '{}');
    if ((saved.v || 1) < SETTINGS_VERSION) delete saved.safe;
    delete saved.v;
    return saved;
  } catch { return {}; }
}
function save(state) {
  try { localStorage.setItem('tikun', JSON.stringify({ ...state, v: SETTINGS_VERSION })); } catch { /* private mode */ }
}

function parseHash() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const q = new URLSearchParams(query || '');
  const st = { ...DEFAULTS, ...loadSaved() };
  st.view = ['read', 'practice', 'cards', 'fonts', 'about'].includes(path) ? path : 'read';
  // substituting God's names is a personal preference, not part of a link (old links carried safe=0)
  for (const k of KEYS) if (k !== 'safe' && q.has(k)) st[k] = q.get(k);
  // a chapter link without a verse range means the whole chapter, not a saved range
  if (q.has('c') && !q.has('r')) st.r = '';
  // the tikun layout used to be its own button, then a "columns" pairing; it is now Side by side + Scroll
  if (st.font === 'columns') { st.font = 'tikkun'; st.pair = 'scroll'; }
  if (st.pair === 'columns') st.pair = 'scroll';
  return st;
}

let state = parseHash();
const S = () => ({ ...state, safe: state.safe === '1', vn: state.vn === '1', size: +state.size });

function writeHash(replace = true) {
  const q = new URLSearchParams();
  const relevant = { parasha: ['pick', 'p', 'a', 'cy', 'ty'], chapter: ['pick', 'b', 'c', 'r'], date: ['pick', 'd', 'rd', 'a', 'cy', 'il'] }[state.pick];
  for (const k of [...relevant, 'font', 'pair', 'vn', 'size']) if (state[k] !== '' && state[k] != null) q.set(k, state[k]);
  const h = `#/${state.view}?${q}`;
  if (location.hash !== h) (replace ? history.replaceState : history.pushState).call(history, null, '', h);
  save(Object.fromEntries(KEYS.map(k => [k, state[k]])));
}

function set(patch, rerender = true) {
  Object.assign(state, patch);
  writeHash();
  syncControls();
  if (rerender) render();
}

// ---------------------------------------------------------------------------
// color theme: Auto (follow the device) -> Light -> Dark, remembered per browser.
// index.html applies a saved choice before the page draws.

const THEMES = ['auto', 'light', 'dark'];
function savedTheme() {
  try { const t = localStorage.getItem('tikun-theme'); return THEMES.includes(t) ? t : 'auto'; } catch { return 'auto'; }
}
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  try { if (t === 'auto') localStorage.removeItem('tikun-theme'); else localStorage.setItem('tikun-theme', t); } catch { /* private mode */ }
  pressed('[data-theme-pick]', b => b.dataset.themePick === t);
}

/** Mark the buttons matching a selector as pressed (or not). */
function pressed(selector, test) {
  document.querySelectorAll(selector).forEach(b => b.setAttribute('aria-pressed', String(test(b))));
}

// ---------------------------------------------------------------------------
// menus (the reading picker, "Aa" and Settings): native popovers, placed under their button.
// On a phone they span the screen; otherwise they hang from the button that opens them.

const POP_ANCHOR = { 'pop-reading': 'reading-btn', 'pop-view': 'view-btn', 'pop-settings': 'settings-btn' };
function placePop(pop) {
  const r = $(POP_ANCHOR[pop.id]).getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const top = Math.round(r.bottom + 6);
  Object.assign(pop.style, { top: `${top}px`, maxHeight: `${innerHeight - top - 12}px`, left: 'auto', right: 'auto' });
  if (vw <= 700) Object.assign(pop.style, { left: '8px', right: '8px' });
  else if (pop.id === 'pop-reading') pop.style.left = `${Math.max(8, Math.round(r.left))}px`;
  else pop.style.right = `${Math.max(8, Math.round(vw - r.right))}px`;
}

// ---------------------------------------------------------------------------
// controls

async function buildSelectors() {
  const m = await meta();
  const ps = $('sel-parasha');
  ps.innerHTML = m.books.map(b => `<optgroup label="${b.name} · ${b.he}">${
    m.parashot.filter(p => p.book === b.id).sort((x, y) => x.num[0] - y.num[0] || x.num.length - y.num.length)
      .map(p => `<option value="${p.id}">${p.name}${p.num.length > 1 ? ' (combined)' : ''} · ${p.he}‎</option>`).join('')}</optgroup>`).join('');
  $('sel-book').innerHTML = m.books.map(b => `<option value="${b.id}">${b.name} · ${b.he}</option>`).join('');
}

/** "Aliyah 3 · שְׁלִישִׁי (34:13–17)"; a part from another book names the book. */
function aliyahOption(x, mainBook, m, value = x[0]) {
  const [k, bid, c1, v1, c2, v2] = x;
  const name = k === 'M' ? `Maftir · ${MAFTIR_HE}‎` : `Aliyah ${k}${ALIYAH_HE[k - 1] ? ` · ${ALIYAH_HE[k - 1]}‎` : ''}`;
  const where = bid === mainBook ? fmtRange([c1, v1, c2, v2]) : `${m.books.find(b => b.id === bid).name} ${fmtRange([c1, v1, c2, v2])}`;
  return `<option value="${value}">${name} (${where})</option>`;
}

/** Whole-reading verses in the reading's main book: "41:1–44:17" or "32:11–14, 34:1–10". */
function wholeSpan(list, m) {
  return aliyotSpans(m, list).filter(s => s.book.id === list[0][1]).map(s => fmtRange(s.range)).join(', ');
}

/** Fill the reading / triennial-year / aliyah pickers for the current state. */
async function syncAliyot() {
  const m = await meta();
  const tySel = $('sel-tyear'), rdSel = $('sel-reading'), al = $('sel-aliyah');
  $('f-tyear').hidden = !(state.pick === 'parasha' && state.cy === 'tri');
  $('f-reading').hidden = true;
  const opts = [];
  if (state.pick === 'date') {
    const cal = await Cal.calendar();
    if (!state.d) state.d = Cal.shabbatOnOrAfter(Cal.todayISO());
    $('sel-date').value = state.d;
    const rs = Cal.readingsOn(cal, state.d, state.il === '1', state.cy === 'tri');
    if (+state.rd >= rs.length) state.rd = '0';
    if (rs.length > 1) {
      rdSel.innerHTML = rs.map((r, i) => `<option value="${i}">${esc(r.en)}</option>`).join('');
      rdSel.value = state.rd;
      $('f-reading').hidden = false;
    }
    const r = rs[+state.rd];
    if (r) {
      const span = wholeSpan(r.a, m);
      opts.push(`<option value="all">${r.kind === 'weekday' ? 'All three aliyot' : 'Whole reading'}${span ? ` (${span})` : ''}</option>`);
      for (const x of r.a) opts.push(aliyahOption(x, r.a[0][1], m));
    }
  } else if (state.pick === 'parasha') {
    const p = m.parashot.find(x => x.id === state.p) || m.parashot[0];
    if (state.cy === 'tri') {
      const cal = await Cal.calendar();
      const cur = Cal.triennialYear(Cal.hebrewYear(cal, Cal.todayISO()) || 5786);
      tySel.innerHTML = [1, 2, 3].map(y => `<option value="${y}">Triennial year ${y}${y === cur ? ' (this year)' : ''}</option>`).join('');
      tySel.value = String(+state.ty || cur);
      const { reading } = Cal.triennialReading(cal, m.parashot, p.id, +tySel.value);
      if (reading) {
        opts.push(`<option value="all">Whole reading (${wholeSpan(reading.a, m)})</option>`);
        for (const x of reading.a) opts.push(aliyahOption(x, reading.a[0][1], m, x[0] === 'M' ? 'm' : x[0]));
      } else opts.push('<option value="all">Whole reading</option>');
    } else {
      opts.push(`<option value="all">Whole parasha (${fmtRange(p.range)})</option>`);
      p.aliyot.forEach((r, i) => opts.push(`<option value="${i + 1}">Aliyah ${i + 1} · ${ALIYAH_HE[i]}‎ (${fmtRange(r)})</option>`));
      if (p.maftir) opts.push(`<option value="m">Maftir · ${MAFTIR_HE}‎ (${fmtRange(p.maftir)})</option>`);
    }
    (p.weekday || []).forEach((r, i) => opts.push(`<option value="w${i + 1}">Weekday ${i + 1} (${fmtRange(r)})</option>`));
  }
  al.innerHTML = opts.join('');
  al.closest('.field').hidden = !opts.length;
  if (![...al.options].some(o => o.value === state.a)) state.a = 'all';
  al.value = state.a;
}

async function syncChapters() {
  const m = await meta();
  const b = m.books.find(x => x.id === state.b) || m.books[0];
  $('sel-chapter').innerHTML = b.verses.map((n, i) => `<option value="${i + 1}">Chapter ${i + 1} (${n} verses)</option>`).join('');
  if (+state.c > b.verses.length) state.c = '1';
  $('sel-chapter').value = state.c;
}

function syncControls() {
  document.body.dataset.view = state.view;
  document.body.dataset.layout = state.font === 'scroll' || (state.font === 'tikkun' && state.pair === 'scroll') ? 'columns' : '';
  document.querySelectorAll('a[data-view]').forEach(a => {
    if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  pressed('[data-pick]', b => b.dataset.pick === state.pick);
  const show = (sel, on) => document.querySelectorAll(sel).forEach(el => { el.hidden = !on; });
  show('.pick-parasha', state.pick === 'parasha');
  show('.pick-chapter', state.pick === 'chapter');
  show('.pick-date', state.pick === 'date');
  if (state.pick === 'chapter') show('.pick-aliyah, #f-tyear, #f-reading', false);
  show('.pick-cycle', state.pick !== 'chapter');
  // the reading picker says which cycle (and calendar) its aliyot follow; Settings changes it
  const cycle = state.cy === 'tri' ? 'Triennial cycle' : 'Full kriyah';
  $('cycle-note').innerHTML = `${cycle}${state.pick === 'date' ? (state.il === '1' ? ' · Israel' : ' · Diaspora') : ''}. `
    + '<button type="button" class="link" popovertarget="pop-settings">Change</button>';
  pressed('[data-cy]', b => b.dataset.cy === state.cy);
  pressed('[data-il]', b => b.dataset.il === state.il);
  if (state.d) $('sel-date').value = state.d;
  $('sel-parasha').value = state.p;
  $('sel-book').value = state.b;
  $('sel-range').value = state.r;
  const look = state.font === 'tikkun' ? `tikkun/${state.pair}` : state.font;
  pressed('[data-look]', b => b.dataset.look === look);
  $('print-label').textContent = { practice: 'Print worksheet', cards: 'Print cards' }[state.view] || 'Print';
  $('btn-print').title = { practice: 'Print the drill as a worksheet, with an answer key', cards: 'Print the flash cards' }[state.view] || 'Print this reading';
  $('opt-safe').checked = state.safe === '1';
  $('opt-vn').checked = state.vn === '1';
  $('opt-size').value = state.size;
  document.documentElement.style.setProperty('--text-size', `${state.size}px`);
}

function wire() {
  applyTheme(savedTheme());
  document.querySelectorAll('[data-theme-pick]').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.themePick)));
  for (const id of Object.keys(POP_ANCHOR)) $(id).addEventListener('beforetoggle', e => { if (e.newState === 'open') placePop(e.target); });
  window.addEventListener('resize', () => document.querySelectorAll('.pop:popover-open').forEach(placePop));
  window.addEventListener('hashchange', () => {
    const prev = state.view;
    state = parseHash(); writeHash(); syncControls(); syncAliyot(); syncChapters(); render();
    if (state.view !== prev) window.scrollTo(0, 0);
  });
  // changes that alter which aliyot exist: update state, rebuild the pickers, then render
  const reselect = async patch => { Object.assign(state, patch); await syncAliyot(); set({}); };
  document.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => reselect({ pick: b.dataset.pick })));
  $('sel-parasha').addEventListener('change', e => reselect({ p: e.target.value, a: 'all' }));
  $('sel-date').addEventListener('change', e => { if (e.target.value) reselect({ d: e.target.value, rd: '0', a: 'all' }); });
  $('sel-reading').addEventListener('change', e => reselect({ rd: e.target.value, a: 'all' }));
  document.querySelectorAll('[data-cy]').forEach(b => b.addEventListener('click', () => reselect({ cy: b.dataset.cy })));
  $('sel-tyear').addEventListener('change', e => reselect({ ty: e.target.value }));
  document.querySelectorAll('[data-il]').forEach(b => b.addEventListener('click', () => reselect({ il: b.dataset.il, rd: '0' })));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-go-date]');
    if (b) reselect({ d: b.dataset.goDate, rd: '0', a: 'all' });
  });
  $('sel-aliyah').addEventListener('change', e => set({ a: e.target.value }));
  $('sel-book').addEventListener('change', async e => { state.b = e.target.value; state.c = '1'; state.r = ''; await syncChapters(); set({}); });
  $('sel-chapter').addEventListener('change', e => set({ c: e.target.value, r: '' }));
  $('sel-range').addEventListener('change', e => set({ r: e.target.value.trim() }));
  // one choice of look sets the typeface and, beside the Chumash, what it's paired with
  document.querySelectorAll('[data-look]').forEach(b => b.addEventListener('click', () => {
    const [font, pair] = b.dataset.look.split('/');
    set(pair ? { font, pair } : { font });
  }));
  $('opt-safe').addEventListener('change', e => set({ safe: e.target.checked ? '1' : '0' }));
  $('opt-vn').addEventListener('change', e => set({ vn: e.target.checked ? '1' : '0' }));
  $('opt-size').addEventListener('input', e => set({ size: e.target.value }, false));
  $('btn-print').addEventListener('click', () => window.print());
  // practice
  const redrill = opts => async () => renderDrill(await resolve(state), await tropeData(), S(), opts);
  $('drill-source').addEventListener('change', redrill({ reset: true }));
  $('drill-count').addEventListener('change', redrill());
  $('drill-font').addEventListener('change', redrill());
  $('drill-new').addEventListener('click', redrill({ newSet: true }));
  $('drill-reveal').addEventListener('change', e => $('drill-lines').classList.toggle('reveal-all', e.target.checked));
  // cards
  for (const id of ['card-deck', 'card-front', 'card-layout']) $(id).addEventListener('change', () => render());
}

// ---------------------------------------------------------------------------

let renderToken = 0;
async function render() {
  const token = ++renderToken;
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.id !== `view-${state.view}`; });
  if (state.view !== 'cards') $('page-style').textContent = '@page { size: letter; margin: 0.6in; }';
  const loading = $('loading');
  loading.hidden = false;
  try {
    if (state.view === 'fonts') await renderFonts();
    else if (state.view === 'about') renderAbout();
    else {
      const [sel, T] = await Promise.all([resolve(state), tropeData()]);
      if (token !== renderToken) return;
      $('rb-main').textContent = sel.title.en;
      $('rb-sub').textContent = sel.title.sub;
      const st = S();
      // wait for the fonts this view uses so trope views never flash raw letters
      const cls = { chumash: st.safe ? 'f-chumash-safe' : 'f-chumash', scroll: st.safe ? 'f-scroll-safe' : 'f-scroll', trope: 'f-trope', tropeL: 'f-tropeL' };
      cls.scrollrows = cls.scroll;
      const fams = state.view !== 'read' ? ['f-chumash', 'f-chumash-safe', 'f-trope', 'f-tropeL']
        : [state.font === 'tikkun' ? cls.chumash : null, cls[state.font === 'tikkun' ? state.pair : state.font]];
      await Promise.all(fams.filter(Boolean).map(c => document.fonts.load(`20px "${FAMILY_NAME[c]}"`, 'א֑')));
      if (token !== renderToken) return;
      if (state.view === 'read') await renderRead(sel, st);
      else if (state.view === 'practice') renderPractice(sel, T, st);
      else if (state.view === 'cards') renderCards(sel, T, st);
      document.title = `${sel.title.en}: ${state.view === 'read' ? 'Read' : state.view === 'practice' ? 'Practice' : 'Flash cards'} · Tikun`;
    }
  } catch (err) {
    console.error(err);
    $(`view-${state.view}`).insertAdjacentHTML('afterbegin', `<p class="panel">Something went wrong loading this page: ${String(err.message || err)}</p>`);
  } finally {
    if (token === renderToken) loading.hidden = true;
  }
}

(async function init() {
  wire();
  await buildSelectors();
  syncControls();
  await Promise.all([syncAliyot(), syncChapters()]);
  writeHash();
  render();
})();
