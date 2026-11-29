// Tikun app: state, routing, controls.
import { meta, tropeData, resolve, fmtRange, ALIYAH_HE, MAFTIR_HE } from './data.js';
import { FAMILY_NAME } from './text.js';
import { renderRead } from './read.js';
import { renderPractice, renderDrill } from './practice.js';
import { renderCards } from './cards.js';
import { renderFonts, renderAbout } from './pages.js';

const DEFAULTS = { view: 'read', pick: 'parasha', p: 'bereshit', a: '1', b: 'genesis', c: '1', r: '', font: 'chumash', pair: 'scroll', safe: '0', vn: '1', size: '28' };
const KEYS = Object.keys(DEFAULTS).filter(k => k !== 'view');
const $ = id => document.getElementById(id);

function loadSaved() {
  try { return JSON.parse(localStorage.getItem('tikun') || '{}'); } catch { return {}; }
}
function save(state) {
  try { localStorage.setItem('tikun', JSON.stringify(state)); } catch { /* private mode */ }
}

function parseHash() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const q = new URLSearchParams(query || '');
  const st = { ...DEFAULTS, ...loadSaved() };
  st.view = ['read', 'practice', 'cards', 'fonts', 'about'].includes(path) ? path : 'read';
  for (const k of KEYS) if (q.has(k)) st[k] = q.get(k);
  // a chapter link without a verse range means the whole chapter, not a saved range
  if (q.has('c') && !q.has('r')) st.r = '';
  return st;
}

let state = parseHash();
const S = () => ({ ...state, safe: state.safe === '1', vn: state.vn === '1', size: +state.size });

function writeHash(replace = true) {
  const q = new URLSearchParams();
  const relevant = state.pick === 'parasha' ? ['pick', 'p', 'a'] : ['pick', 'b', 'c', 'r'];
  for (const k of [...relevant, 'font', 'pair', 'safe', 'vn', 'size']) if (state[k] !== '' && state[k] != null) q.set(k, state[k]);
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
// controls

async function buildSelectors() {
  const m = await meta();
  const ps = $('sel-parasha');
  ps.innerHTML = m.books.map(b => `<optgroup label="${b.name} · ${b.he}">${
    m.parashot.filter(p => p.book === b.id).sort((x, y) => x.num[0] - y.num[0] || x.num.length - y.num.length)
      .map(p => `<option value="${p.id}">${p.name}${p.num.length > 1 ? ' (combined)' : ''} · ${p.he}‎</option>`).join('')}</optgroup>`).join('');
  $('sel-book').innerHTML = m.books.map(b => `<option value="${b.id}">${b.name} · ${b.he}</option>`).join('');
}

async function syncAliyot() {
  const m = await meta();
  const p = m.parashot.find(x => x.id === state.p) || m.parashot[0];
  const opts = [`<option value="all">Whole parasha (${fmtRange(p.range)})</option>`];
  p.aliyot.forEach((r, i) => opts.push(`<option value="${i + 1}">Aliyah ${i + 1} · ${ALIYAH_HE[i]}‎ (${fmtRange(r)})</option>`));
  if (p.maftir) opts.push(`<option value="m">Maftir · ${MAFTIR_HE}‎ (${fmtRange(p.maftir)})</option>`);
  (p.weekday || []).forEach((r, i) => opts.push(`<option value="w${i + 1}">Weekday ${i + 1} (${fmtRange(r)})</option>`));
  $('sel-aliyah').innerHTML = opts.join('');
  if (![...$('sel-aliyah').options].some(o => o.value === state.a)) state.a = 'all';
  $('sel-aliyah').value = state.a;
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
  document.body.dataset.font = state.font;
  document.querySelectorAll('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.dataset.view === state.view));
  document.querySelectorAll('.tabs a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
  document.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === state.pick)));
  document.querySelector('.pick-parasha').hidden = state.pick !== 'parasha';
  document.querySelector('.pick-chapter').hidden = state.pick !== 'chapter';
  $('sel-parasha').value = state.p;
  $('sel-book').value = state.b;
  $('sel-range').value = state.r;
  document.querySelectorAll('[data-font]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.font === state.font)));
  document.querySelector('.pair-pick').hidden = state.font !== 'tikkun';
  $('sel-pair').value = state.pair;
  $('opt-safe').checked = state.safe === '1';
  $('opt-vn').checked = state.vn === '1';
  $('opt-size').value = state.size;
  document.documentElement.style.setProperty('--text-size', `${state.size}px`);
}

function wire() {
  window.addEventListener('hashchange', () => {
    const prev = state.view;
    state = parseHash(); writeHash(); syncControls(); syncAliyot(); syncChapters(); render();
    if (state.view !== prev) window.scrollTo(0, 0);
  });
  document.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => set({ pick: b.dataset.pick })));
  $('sel-parasha').addEventListener('change', async e => { state.p = e.target.value; state.a = 'all'; await syncAliyot(); set({}); });
  $('sel-aliyah').addEventListener('change', e => set({ a: e.target.value }));
  $('sel-book').addEventListener('change', async e => { state.b = e.target.value; state.c = '1'; state.r = ''; await syncChapters(); set({}); });
  $('sel-chapter').addEventListener('change', e => set({ c: e.target.value, r: '' }));
  $('sel-range').addEventListener('change', e => set({ r: e.target.value.trim() }));
  document.querySelectorAll('[data-font]').forEach(b => b.addEventListener('click', () => set({ font: b.dataset.font })));
  $('sel-pair').addEventListener('change', e => set({ pair: e.target.value }));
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
  $('drill-print').addEventListener('click', () => window.print());
  // cards
  for (const id of ['card-deck', 'card-front', 'card-layout']) $(id).addEventListener('change', () => render());
  $('cards-print').addEventListener('click', () => window.print());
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
      const st = S();
      // wait for the fonts this view uses so trope views never flash raw letters
      const cls = { chumash: st.safe ? 'f-chumash-safe' : 'f-chumash', scroll: st.safe ? 'f-scroll-safe' : 'f-scroll', trope: 'f-trope', tropeL: 'f-tropeL' };
      const fams = state.view !== 'read' ? ['f-chumash', 'f-chumash-safe', 'f-trope', 'f-tropeL']
        : state.font === 'columns' ? [cls.chumash, cls.scroll]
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
