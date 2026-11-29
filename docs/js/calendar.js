// Reading schedule: what is read on a given date (Diaspora or Israel, full
// kriyah or triennial), and triennial aliyot by parasha. Data: calendar.json,
// built from hebcal by tools/calendar/build_calendar.mjs.
import { getJSON } from './data.js';

export const calendar = () => getJSON('data/calendar.json');

const DAY = 86400000;
const toDate = iso => new Date(`${iso}T12:00:00`);
export const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => isoOf(new Date());

/** The Shabbat on or after a date. */
export function shabbatOnOrAfter(iso) {
  const d = toDate(iso);
  return isoOf(new Date(d.getTime() + ((6 - d.getDay() + 7) % 7) * DAY));
}

export function formatDate(iso) {
  return toDate(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/** First and last dates the calendar covers. */
export function span(cal) {
  const ys = Object.keys(cal.years).map(Number).sort((a, b) => a - b);
  const last = new Date(toDate(cal.years[ys[ys.length - 1]]).getTime() - DAY);
  return [cal.years[ys[0]], isoOf(last)];
}

/** Hebrew year that a date falls in (null outside the calendar). */
export function hebrewYear(cal, iso) {
  let y = null;
  for (const [hy, rh] of Object.entries(cal.years)) if (rh <= iso) y = +hy;
  const [, last] = span(cal);
  return iso > last ? null : y;
}

/** Year of the triennial cycle (1-3) and the year its cycle began; 5786 began a cycle. */
export const triennialYear = hy => ((hy - 5744) % 3) + 1;
export const cycleStart = hy => hy - ((hy - 5744) % 3);

/** The readings on a date: [] when there is no Torah reading. */
export function readingsOn(cal, iso, il, tri) {
  const v = cal.days[iso];
  if (!v) return [];
  const idx = !Array.isArray(v[0]) ? v : v.length === 2 ? v[tri ? 1 : 0] : v[(il ? 2 : 0) + (tri ? 1 : 0)];
  return idx.map(i => cal.readings[i]);
}

/** Nearest reading days before and after a date. */
export function nearestDays(cal, iso, il, tri) {
  const has = d => readingsOn(cal, d, il, tri).length > 0;
  const step = dir => {
    let d = toDate(iso);
    for (let i = 0; i < 14; i++) {
      d = new Date(d.getTime() + dir * DAY);
      const s = isoOf(d);
      if (has(s)) return s;
    }
    return null;
  };
  return { prev: step(-1), next: step(1) };
}

/**
 * Triennial reading of a parasha in year ty (1-3) of the cycle holding today.
 * When the parasha is read together with (or apart from) its neighbour that
 * year, returns the reading actually read, with a note saying so.
 */
export function triennialReading(cal, parashot, id, ty) {
  const hy = hebrewYear(cal, todayISO()) || +Object.keys(cal.years)[0];
  const cycles = Object.keys(cal.tri).map(Number).filter(c => c <= cycleStart(hy));
  const table = cal.tri[cycles.length ? cycles[cycles.length - 1] : Object.keys(cal.tri)[0]];
  const pick = pid => (table[pid] && table[pid][ty - 1] >= 0 ? cal.readings[table[pid][ty - 1]] : null);
  const own = pick(id);
  if (own) return { reading: own };
  const name = pid => parashot.find(p => p.id === pid)?.name || pid;
  // a single parasha read as part of a double one this year
  const together = Object.keys(table).find(pid =>
    (pid.startsWith(`${id}-`) || pid.endsWith(`-${id}`)) && pick(pid));
  if (together) return { reading: pick(together), note: `In triennial year ${ty}, ${name(id)} is read together as ${name(together)}.` };
  // a double parasha read as two separate portions this year: show the first
  const first = Object.keys(table).find(pid => id.startsWith(`${pid}-`) && pick(pid));
  if (first) return { reading: pick(first), note: `In triennial year ${ty}, ${name(id)} is read as two portions; this is ${name(first)}.` };
  return { reading: null, note: `${name(id)} has no triennial reading of its own in year ${ty}.` };
}

export const aliyahName = k => (k === 'M' ? 'Maftir' : `Aliyah ${k}`);
