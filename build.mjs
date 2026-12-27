// Builds the whole site into _site/. No packages needed: node build.mjs
//   node build.mjs --prune   also deletes data files for weeks that are over
import {readFileSync as read, writeFileSync as write, readdirSync, rmSync, mkdirSync, cpSync} from 'node:fs';
const cfg = JSON.parse(read('site.json', 'utf8'));
const [fromLat, fromLng] = (process.env.FROM_AT || cfg.fromAt.join()).split(',').map(Number);
const from = process.env.FROM_NAME || cfg.fromName, out = process.env.OUT || '_site';
const today = process.env.TODAY || new Date().toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const plus = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

// Keep this week and the next one, and on a Sunday the week after too, so the page always has today on it. A week is over once its Sunday has passed.
let weeks = readdirSync('data').filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map(f => f.slice(0, 10)).sort();
const over = weeks.filter(w => plus(w, 6) < today);
weeks = weeks.filter(w => !over.includes(w));
if (process.argv.includes('--prune')) for (const w of over) { rmSync(`data/${w}.json`); console.log('Removed the week of', w); }
// With nothing left to show, the page says the next list is on its way.
const monday = plus(today, -((new Date(today).getUTCDay() + 6) % 7)), start = weeks[0] || monday, use = weeks.filter(w => w <= plus(today, 8)), span = use.length ? (Date.parse(use.at(-1)) - Date.parse(start)) / 6048e5 + 1 : 1;

const rad = Math.PI / 180, miles = (a, b) => { const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2; return 7917.5 * Math.asin(Math.sqrt(h)); };
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const clock = m => m === 720 ? 'Noon' : `${(m / 60 + 11 | 0) % 12 + 1}${m % 60 ? ':' + String(m % 60).padStart(2, 0) : ''} ${m < 720 ? 'AM' : 'PM'}`;
const KINDS = ['Dancing', 'Music', 'EDM', 'Play sports', 'Art, film, plays', 'History and culture', 'Food and markets', 'Only here', 'Volunteer', 'Talks'];
const problems = [], full = [];
// The base map: tools/map.py draws it. One map unit is about 10 metres.
const map = JSON.parse(read('src/map.json', 'utf8'));
const spot = at => { if (!at) return null; const x = Math.round((at[1] - map.west) * Math.cos(37.8 * Math.PI / 180) * 11132), y = Math.round((map.north - at[0]) * 11132); return x > 0 && y > 0 && x < map.w && y < map.h ? [x, y] : null; };
// Weekly events live once in weekly.json. An event in a week's own file with the same title, place and date replaces that date.
const series = JSON.parse(read('data/weekly.json', 'utf8')), DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const repeats = (w, own) => series.flatMap(({days, from = '', until = '9', skip = [], only, checked, ...e}) => days.map(d => plus(w, DAYS.indexOf(d)))
  .filter(date => date >= from && date <= until && !skip.includes(date) && (!only || only.includes(Math.ceil(+date.slice(8) / 7))) && !own.some(o => o.date === date && o.title === e.title && o.place === e.place))
  .map(date => ({...e, date, weekly: true})));
for (const s of series) {
  if (!s.days?.length || s.days.some(d => !DAYS.includes(d))) problems.push(`weekly.json, "${s.title}": days must be like ["Mon", "Wed"]`);
  if (!s.until && plus(s.checked, 42) < today) console.warn(`weekly.json, "${s.title}" was last checked ${s.checked}. Check it still runs.`);
}
const week = w => { const own = JSON.parse(read(`data/${w}.json`, 'utf8')); return [...own, ...repeats(w, own)]; };
for (const w of use) for (const e of week(w)) {
  const say = t => problems.push(`${w}.json, "${e.title}": ${t}`);
  if (e.date < w || e.date > plus(w, 6)) say('the date is outside this week');
  if (!KINDS.includes(e.type)) say('unknown type ' + e.type);
  if (!/^https?:\/\//.test(e.url)) say('the link must start with http:// or https://');
  for (const k of ['start', 'end', 'when', 'line', 'place', 'priceLabel', 'priceText']) if (!e[k]) say('missing ' + k);
  if (e.entry && !['drop in', 'reserve'].includes(e.entry)) say('entry must be "drop in", "reserve" or null');
  if (e.pick && e.weekly) say('a weekly event can\'t be a top pick');
  if (e.price > 75) say('costs more than $75');
  if (e.date >= today) full.push(e);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const picks = {}; for (const e of full) picks[e.date] = (picks[e.date] || 0) + !!e.pick;
const few = Object.entries(picks).filter(([, n]) => n < 3).map(([d, n]) => `${d.slice(5)} (${n})`);
if (few.length) console.warn('Fewer than three top picks: ' + few.join(', '));
full.sort((a, b) => a.date.localeCompare(b.date) || mins(a.start) - mins(b.start));
// The Recommended sort. Each event gets points for the tastes in tools/taste.json, then every day is laid out so one kind of event doesn't fill the top.
const taste = JSON.parse(read('tools/taste.json', 'utf8')), heard = (process.env.ARTISTS ? read(process.env.ARTISTS, 'utf8') : '').split('\n').map(a => a.trim().toLowerCase()).filter(a => a.length > 3);
const points = e => {
  const t = `${e.title} ${e.line}`.toLowerCase(), has = w => new RegExp(`(^|[^a-z])${w.replace(/[^a-z0-9 ]/g, '.')}`).test(t);
  const words = Object.entries(taste.words).reduce((n, [w, v]) => n + (has(w) ? v : 0), 0);
  return (e.pick ? 6 : 0) + (e.weekly ? -3 : 0) + Math.max(-4, Math.min(5, words)) + (has('west coast swing') ? 2 : 0) + (heard.some(a => new RegExp(`(^|[^a-z])${a.replace(/[^a-z0-9 ]/g, '.')}($|[^a-z])`).test(e.title.toLowerCase())) ? 5 : 0)
    + ({'Only here': 3, 'Play sports': 1, Talks: 1, EDM: 1, Dancing: 1}[e.type] || 0) + (e.price === null ? -.5 : e.price === 0 ? 1.5 : e.price <= 20 ? .75 : 0) + (e.when === 'Time not listed' ? -1 : 0) - (e.at ? Math.min(2, miles([fromLat, fromLng], e.at) / 8) : .5);
};
const rank = new Map();
for (const day of new Set(full.map(e => e.date))) for (const sf of [true, false]) {
  const left = full.filter(e => e.date === day && (e.city === 'San Francisco') === sf).map(e => ({e, n: points(e)})), used = {};
  for (let i = left.length; i; i--) { const worth = x => x.n - 1.5 * (used[x.e.type] || 0), best = left.reduce((a, b) => worth(b) > worth(a) ? b : a); rank.set(best.e, i); used[best.e.type] = (used[best.e.type] || 0) + 1; left.splice(left.indexOf(best), 1); }
}
const ev = full.map(e => {
  const m = mins(e.start), end = mins(e.end), free = end - m <= 180 ? end : m + 120;
  // next stops: same day, starts within 2.5 hours of this one finishing, at most 2 miles away
  const n = !e.at ? [] : full.map((f, j) => ({f, j, far: f.at ? miles(e.at, f.at) : 99})).filter(({f, far}) => f.date === e.date && f.title !== e.title && far <= 2 && mins(f.start) >= free && mins(f.start) <= free + 150)
    .sort((a, b) => (a.f.type === e.type) - (b.f.type === e.type) || !!b.f.pick - !!a.f.pick || a.far - b.far).slice(0, 2).map(x => [x.j, Math.max(.1, +x.far.toFixed(1))]);
  return {d: Math.round((Date.parse(e.date) - Date.parse(start)) / 864e5), m, e: end, s: e.when === 'Time not listed' ? 'Time?' : clock(m), w: e.when, t: e.title, o: e.line, x: e.text, k: e.type === 'Only here' ? 'Unique' : e.type, // the site's name for it since Dec 27; the data keeps the old one
     pl: e.place, c: e.city, mi: e.at ? +miles([fromLat, fromLng], e.at).toFixed(1) : null, xy: spot(e.at), p: e.price, ps: e.priceLabel, pt: e.priceText, u: e.url, top: e.pick ? 1 : 0, wk: e.weekly ? 1 : 0, r: rank.get(e), in: e.indoors === true ? 1 : e.indoors === false ? 0 : null, en: e.entry || '', fu: (e.fusion ?? (e.type === 'Dancing' && /\bfusion\b/i.test(`${e.title} ${e.line} ${e.text}`))) ? 1 : 0, ph: e.photo, n};
});
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const repo = process.env.GITHUB_REPOSITORY?.split('/'), base = cfg.url || (repo ? `https://${repo[0].toLowerCase()}.github.io/${repo[1].toLowerCase() === repo[0].toLowerCase() + '.github.io' ? '' : repo[1] + '/'}` : '');
const share = base ? `<link rel="canonical" href="${base}"><meta property="og:type" content="website"><meta property="og:title" content="The Town and City"><meta property="og:description" content="Two weeks of things to do in Oakland and San Francisco."><meta property="og:url" content="${base}"><meta property="og:image" content="${base}share.png"><meta name="twitter:card" content="summary_large_image">` : '';
const plain = `<noscript>${full.filter(e => e.pick).map(e => `<p><a href="${esc(e.url)}">${esc(e.title)}</a><br>${e.date}, ${esc(e.when)}. ${esc(e.line)}. ${esc(e.place)}</p>`).join('')}</noscript>`;
const long = new Date(cfg.checked + 'T12:00Z').toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const credits = JSON.parse(read('photo-credits.json', 'utf8')).map(c => `<a href="${esc(c.page)}">${esc(c.title)}</a> by ${esc(c.by)}`).join(', ') + '.';
const put = {'<!--SHARE-->': share, '/*CREDITS*/': credits, '/*NOSCRIPT*/': plain, '/*FROM*/': from, '/*CHECKED*/': long, '/*START*/': start, '/*WEEKS*/': span, '/*SIGNUP*/': JSON.stringify(cfg.signup || {}).replace(/</g, '\\u003c'), '/*MAP*/': JSON.stringify(map), '/*EV*/': JSON.stringify(ev).replace(/</g, '\\u003c')};
let page = read('src/template.html', 'utf8');
for (const [k, v] of Object.entries(put)) { if (!page.includes(k)) throw Error('The template lost ' + k); page = page.split(k).join(v); }
rmSync(out, {recursive: true, force: true}); mkdirSync(out, {recursive: true}); cpSync('static', out, {recursive: true});
write(`${out}/index.html`, page); write(`${out}/.nojekyll`, '');
write(`${out}/404.html`, `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Not here</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{color-scheme:light dark}body{font:22px/1.5 Optima,Calibri,sans-serif;margin:12vh 8vw}</style><p>This page isn’t here.</p><p><a href="${base || './'}">See what’s on in Oakland and San Francisco</a></p></html>`);
if (base) { write(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}</loc><lastmod>${today}</lastmod></url></urlset>`); write(`${out}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`); }
console.log(`Built ${ev.length} events, ${start} to ${plus(start, span * 7 - 1)}, ${Math.round(page.length / 1024)} KB`);
