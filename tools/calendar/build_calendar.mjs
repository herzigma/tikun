// Writes docs/data/calendar.json: what is read on every Torah-reading day from
// Rosh Hashana FIRST_YEAR to the end of LAST_YEAR, in the Diaspora and in
// Israel, on the full-kriyah (annual) and the triennial cycle, plus each
// parasha's triennial aliyot in each 3-year cycle (for the Parasha picker).
//
// Build-time only: hebcal's libraries run here and never ship in the site.
//   npm ci --prefix tools/calendar && node tools/calendar/build_calendar.mjs
//
// calendar.json:
//   years:    { "5786": "2025-09-23", ... }   Rosh Hashana of each Hebrew year (one past the last)
//   readings: [ { en, he, kind: "shabbat"|"weekday"|"holiday"|"tri", p?, ty?, a } ]
//             p = parasha id (parashot.json), ty = triennial year 1-3,
//             a = [[aliyah, book, c1, v1, c2, v2, note?], ...]  aliyah is "1".."7" or "M"
//   days:     { "YYYY-MM-DD": [diaspora-full, diaspora-triennial, israel-full, israel-triennial] }
//             each a list of reading indices; just [full, triennial] when Israel agrees,
//             and a single list when all four agree
//   tri:      { "<cycle start year>": { "<parasha id>": [year1, year2, year3] } }
//             reading indices, or -1 when the parasha isn't read on its own that year
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {HDate, months, getSedra, ParshaEvent} from '@hebcal/core';
import {getLeyningOnDate} from '@hebcal/leyning';
import {getTriennial, getTriennialForParshaHaShavua} from '@hebcal/triennial';

const FIRST_YEAR = 5786;
const LAST_YEAR = 5805;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'docs', 'data');
const BOOKS = {Genesis: 'genesis', Exodus: 'exodus', Leviticus: 'leviticus', Numbers: 'numbers', Deuteronomy: 'deuteronomy'};

const parashot = JSON.parse(fs.readFileSync(path.join(OUT, 'parashot.json'), 'utf8')).parashot;
const ids = new Set(parashot.map(p => p.id));
// same slug as tools/build_data.py
const slug = name => name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
function parashaId(names) {
  const id = slug(names.join('-'));
  if (!ids.has(id)) throw new Error(`unknown parasha ${names.join('-')} (${id})`);
  return id;
}

const order = k => (k === 'M' ? 100 : /^\d+$/.test(k) ? +k : 50);
function aliyot(map) {
  return Object.keys(map).sort((x, y) => order(x) - order(y)).map(k => {
    const a = map[k];
    const book = BOOKS[a.k];
    if (!book) throw new Error(`aliyah ${k} is not in the Torah: ${a.k}`);
    const [c1, v1] = a.b.split(':').map(Number);
    const [c2, v2] = a.e.split(':').map(Number);
    return a.reason ? [k, book, c1, v1, c2, v2, a.reason] : [k, book, c1, v1, c2, v2];
  });
}

const readings = [];
const index = new Map();
function add(r) {
  const key = JSON.stringify(r);
  if (!index.has(key)) {
    index.set(key, readings.length);
    readings.push(r);
  }
  return index.get(key);
}

function reading(r) {
  const base = {en: r.name.en, he: r.name.he};
  if (r.type === 'weekday') return add({...base, kind: 'weekday', p: parashaId(r.parsha), a: aliyot(r.weekday)});
  if (r.type === 'shabbat') return add({...base, kind: 'shabbat', p: parashaId(r.parsha), a: aliyot(r.fullkriyah)});
  return add({...base, kind: 'holiday', a: aliyot(r.fullkriyah)});
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---- every day -------------------------------------------------------------
const days = {};
const start = new HDate(1, months.TISHREI, FIRST_YEAR).abs();
const end = new HDate(1, months.TISHREI, LAST_YEAR + 1).abs();
let triCount = 0;
for (let abs = start; abs < end; abs++) {
  const hd = new HDate(abs);
  const lists = [];
  for (const il of [false, true]) {
    // a megillah-only "reading" (Erev Purim) has no Torah aliyot
    const rs = getLeyningOnDate(hd, il, true).filter(r => r.fullkriyah || r.weekday);
    const full = rs.map(reading);
    const tri = full.slice();
    const at = rs.findIndex(r => r.type === 'shabbat');
    if (at >= 0) {
      const ev = new ParshaEvent(getSedra(hd.getFullYear(), il).lookup(hd));
      const t = getTriennialForParshaHaShavua(ev, il);
      const r = rs[at];
      tri[at] = add({en: r.name.en, he: r.name.he, kind: 'shabbat', p: parashaId(r.parsha), ty: t.yearNum + 1, a: aliyot(t.aliyot)});
      triCount++;
    }
    lists.push(full, tri);
  }
  if (lists.every(l => !l.length)) continue;
  const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  days[iso(hd.greg())] = lists.every(l => eq(l, lists[0])) ? lists[0]
    : eq(lists.slice(0, 2), lists.slice(2)) ? lists.slice(0, 2) : lists;
}

// ---- triennial aliyot by parasha, for each cycle --------------------------
const tri = {};
for (let cy = getTriennial(FIRST_YEAR).getStartYear(); cy <= LAST_YEAR; cy += 3) {
  const t = getTriennial(cy, false);
  tri[cy] = {};
  for (const p of parashot) {
    tri[cy][p.id] = [0, 1, 2].map(y => {
      let r;
      try {
        r = t.getReading(p.name, y);
      } catch {
        return -1;                       // e.g. Vezot Haberakhah: read on Simchat Torah
      }
      if (!r.aliyot) return -1;          // read together with its neighbour this year
      return add({en: p.name, he: p.he, kind: 'tri', p: p.id, ty: y + 1, a: aliyot(r.aliyot)});
    });
  }
}

const years = {};
for (let y = FIRST_YEAR; y <= LAST_YEAR + 1; y++) years[y] = iso(new HDate(1, months.TISHREI, y).greg());

fs.writeFileSync(path.join(OUT, 'calendar.json'), JSON.stringify({years, readings, days, tri}));
console.log(`calendar: ${Object.keys(days).length} reading days, ${readings.length} distinct readings, ` +
  `${triCount} triennial Shabbatot, cycles ${Object.keys(tri).join(', ')}`);
