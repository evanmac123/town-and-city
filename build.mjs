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
  .map(date => ({...e, date, weekly: true, repeats: timing({days, until, only})})));
// When a weekly event happens, in words: "Every Monday", "Every Mon, Wed and Fri", "4th Friday of the month"
const FULL = {Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday'}, TH = ['', '1st', '2nd', '3rd', '4th', '5th'], and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const brief = d => new Date(d + 'T12:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const timing = ({days, until, only}) => (only ? `${and(only.map(n => TH[n]))} ${and(days.map(d => FULL[d]))} of the month` : days.length === 7 ? 'Every day' : 'Every ' + (days.length > 1 ? days.join() === 'Mon,Tue,Wed,Thu,Fri' ? 'weekday' : and(days) : FULL[days[0]])) + (until && until !== '9' ? `, until ${brief(until)}` : '');
for (const s of series) {
  if (!s.days?.length || s.days.some(d => !DAYS.includes(d))) problems.push(`weekly.json, "${s.title}": days must be like ["Mon", "Wed"]`);
  if (!s.until && plus(s.checked, 42) < today) console.warn(`weekly.json, "${s.title}" was last checked ${s.checked}. Check it still runs.`);
}
const week = w => { const own = JSON.parse(read(`data/${w}.json`, 'utf8')); for (const e of own) if (e.weekly && !e.repeats) { const s = series.find(s => s.title === e.title && s.place === e.place); e.repeats = s ? timing(s) : `Every ${FULL[DAYS[(new Date(e.date).getUTCDay() + 6) % 7]]}`; } return [...own, ...repeats(w, own)]; };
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
// Something on for several dates, without being weekly, says when else it's on
for (const e of full) if (!e.weekly) { const run = e.text.match(/daily through (January|February|March|April|May|June|July|August|September|October|November|December) (\d+)/); if (run) { e.repeats = 'Every day through ' + run[1].slice(0, 3) + ' ' + run[2]; continue; } const more = [...new Set(full.filter(o => o !== e && !o.weekly && o.title === e.title && o.place === e.place && o.date > e.date).map(o => o.date))].sort(); if (more.length) e.repeats = 'Also ' + (more.length < 4 ? and(more.map(brief)) : `${brief(more[0])} and ${more.length - 1} more dates`); }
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
     pl: e.place, c: e.city, mi: e.at ? +miles([fromLat, fromLng], e.at).toFixed(1) : null, xy: spot(e.at), p: e.price, ps: e.priceLabel, pt: e.priceText, u: e.url, top: e.pick ? 1 : 0, wk: e.weekly ? 1 : 0, rp: e.repeats, r: rank.get(e), in: e.indoors === true ? 1 : e.indoors === false ? 0 : null, en: e.entry || '', fu: (e.fusion ?? (e.type === 'Dancing' && /\bfusion\b/i.test(`${e.title} ${e.line} ${e.text}`))) ? 1 : 0, ph: e.photo, n};
});
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const repo = process.env.GITHUB_REPOSITORY?.split('/'), base = cfg.url || (repo ? `https://${repo[0].toLowerCase()}.github.io/${repo[1].toLowerCase() === repo[0].toLowerCase() + '.github.io' ? '' : repo[1] + '/'}` : '');
const share = base ? `<link rel="canonical" href="${base}"><meta property="og:type" content="website"><meta property="og:title" content="The Town and City"><meta property="og:description" content="Two weeks of things to do in Oakland and San Francisco."><meta property="og:url" content="${base}"><meta property="og:image" content="${base}share.png"><meta name="twitter:card" content="summary_large_image">` : '';
const plain = `<noscript>${full.filter(e => e.pick).map(e => `<p><a href="${esc(e.url)}">${esc(e.title)}</a><br>${e.date}, ${esc(e.when)}. ${esc(e.line)}. ${esc(e.place)}</p>`).join('')}</noscript>`;
const long = new Date(cfg.checked + 'T12:00Z').toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const credits = JSON.parse(read('photo-credits.json', 'utf8')).map(c => `<a href="${esc(c.page)}">${esc(c.title)}</a> by ${esc(c.by)}`).join(', ') + '.';
// Every day gets its own photo, so there have to be at least as many photos as days
const photos = readdirSync('static/photos').filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)).sort();
if (photos.length < span * 7) throw Error(`${span * 7} days need ${span * 7} photos, and static/photos has ${photos.length}`);
const put = {'/*PHOTOS*/': JSON.stringify(photos), '<!--SHARE-->': share, '/*CREDITS*/': credits, '/*NOSCRIPT*/': plain, '/*FROM*/': from, '/*CHECKED*/': long, '/*START*/': start, '/*WEEKS*/': span, '/*SIGNUP*/': JSON.stringify(cfg.signup || {}).replace(/</g, '\\u003c'), '/*MAP*/': JSON.stringify(map), '/*EV*/': JSON.stringify(ev).replace(/</g, '\\u003c')};
let page = read('src/template.html', 'utf8');
for (const [k, v] of Object.entries(put)) { if (!page.includes(k)) throw Error('The template lost ' + k); page = page.split(k).join(v); }
rmSync(out, {recursive: true, force: true}); mkdirSync(out, {recursive: true}); cpSync('static', out, {recursive: true});
write(`${out}/index.html`, page);
// The same page with search and filters in a fixed sidebar: sidebar.html
let side = page;
for (const [a, b] of [['<html', '<html data-layout="side"'], ['<div id="bar"', '<div id="cols"><aside id="rail" aria-label="Search and filters"><div id="r1"></div><p class="rh">Type of event</p><div id="r2"></div><div id="r3"></div></aside><div id="col"><div id="bar"'], ['<div id="ways" role="group" aria-label="Ways to go"></div>', '<div id="ways" role="group" aria-label="City"></div><div id="det" role="group" aria-labelledby="deth"><p class="rh" id="deth">Event details</p><div id="detb"></div></div>'], ['</main>', '</main></div></div>']]) { if (side.split(a).length !== 2) throw Error('The sidebar version needs exactly one ' + a); side = side.replace(a, () => b); }
write(`${out}/sidebar.html`, side);
 write(`${out}/.nojekyll`, '');
write(`${out}/404.html`, `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Not here</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{color-scheme:light dark}body{font:22px/1.5 Optima,Calibri,sans-serif;margin:12vh 8vw}</style><p>This page isn’t here.</p><p><a href="${base || './'}">See what’s on in Oakland and San Francisco</a></p></html>`);
// Google only reads event data from a page about one event, so each gets a small page of its own: event/<name>.html
const byEvent = new Map(), names = new Map(), slugOf = t => t.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
for (const e of full) { const k = `${e.title}|${e.place}`; byEvent.set(k, [...(byEvent.get(k) || []), e]); }
const longDay = d => new Date(d + 'T12:00Z').toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'});
const shell = (title, desc, url, more, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="viewport" content="width=device-width,initial-scale=1">${base ? `<link rel="canonical" href="${base}${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${base}${url}"><meta property="og:image" content="${base}share.png">` : ''}<link rel="icon" href="${url.includes('/') ? '../' : ''}icon.svg" type="image/svg+xml"><style>@font-face{font-family:Literata;src:url(${url.includes('/') ? '../' : ''}literata.woff2) format("woff2");font-weight:300 500}@font-face{font-family:Geist;src:url(${url.includes('/') ? '../' : ''}geist.woff2) format("woff2");font-weight:400 600}:root{color-scheme:light dark;--ink:#1d1c22;--bg:#fff;--dim:#5b5963;--line:#d9d6de}@media(prefers-color-scheme:dark){:root{--ink:#f3f2f5;--bg:#0e0f10;--dim:#b9b6c0;--line:#3a3941}}*{box-sizing:border-box}body{max-width:680px;margin:0 auto;padding:32px 20px 60px;background:var(--bg);color:var(--ink);font:17px/1.5 Geist,Helvetica,Arial,sans-serif}h1{margin:44px 0 10px;font:300 clamp(34px,8vw,52px)/1.08 Literata,Georgia,serif;letter-spacing:-.035em;text-wrap:balance}a{color:inherit;text-underline-offset:4px}.s{color:var(--dim)}.go{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}.go a,button{display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border:1px solid var(--ink);border-radius:99px;background:none;color:var(--ink);font:500 16px Geist,Helvetica,Arial,sans-serif;text-decoration:none;cursor:pointer}.go a:first-child,button{background:var(--ink);color:var(--bg)}input{display:block;width:100%;height:50px;margin:8px 0 18px;padding:0 14px;border:1px solid var(--dim);border-radius:12px;background:var(--bg);color:var(--ink);font:16px Geist,Helvetica,Arial,sans-serif}ul{padding:0;list-style:none}li{padding:9px 0;border-bottom:1px solid var(--line)}</style>${more}</head><body><a href="${url.includes('/') ? '../' : './'}">The Town and City</a>${body}</body></html>`;
mkdirSync(`${out}/event`, {recursive: true});
for (const list of byEvent.values()) {
  const e = list[0]; let name = slugOf(e.title) || 'event'; if (names.has(name)) name = `${name}-${slugOf(e.place.split(',')[0])}`; if (names.has(name)) throw Error('Two events want the page ' + name); names.set(name, e);
  const url = `event/${name}.html`, hidden = /shared with|with ticket|^all over|^a bar|^(east )?bay( area)?$/i.test(e.place), parts = e.place.split(', '), street = parts.find(x => /\d/.test(x) || /\b(St|Ave|Blvd|Way|Rd)\b/.test(x)), timed = e.when !== 'Time not listed';
  const ld = hidden ? [] : list.map(o => ({'@context': 'https://schema.org', '@type': 'Event', name: o.title, description: o.text || o.line, url: base + url, startDate: timed ? `${o.date}T${o.start}` : o.date, ...(timed && / to /.test(o.when) && o.end > o.start && o.end !== '23:59' ? {endDate: `${o.date}T${o.end}`} : {}), eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {'@type': 'Place', name: parts[0], address: {'@type': 'PostalAddress', ...(street ? {streetAddress: street} : {}), addressLocality: o.city, addressRegion: 'CA', addressCountry: 'US'}}, ...(o.price === null ? {} : {offers: {'@type': 'Offer', price: o.price, priceCurrency: 'USD', url: o.url}})}));
  const link = new Date(e.date + 'T12:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}).toLowerCase().replace(' ', '-');
  write(`${out}/${url}`, shell(`${e.title}, ${longDay(e.date).replace(/^\w+, /, '')}, ${e.city}`, `${e.line}. ${longDay(e.date)}, ${e.when}, ${e.place}, ${e.city}.`, url, ld.length ? `<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>` : '',
    `<h1>${esc(e.title)}</h1><p>${esc(e.line)}</p>${e.text ? `<p>${esc(e.text)}</p>` : ''}<p>${list.map(o => `<strong>${longDay(o.date)}</strong>, ${esc(o.when)}`).join('<br>')}${e.weekly ? `<br><span class="s">${esc(e.repeats)}</span>` : ''}</p><p>${esc(e.place)}, ${esc(e.city)}<br>${esc(e.priceText)}</p><div class="go"><a href="${esc(e.url)}">Event page</a><a href="../#everything-${link}">Everything on ${brief(e.date)}</a></div><p class="s">Listings checked ${long}. Times and prices can change, so check the event’s page before you go.</p>`));
}
write(`${out}/event/index.html`, shell('All listings, The Town and City', 'Every event on The Town and City, A to Z.', 'event/', '', `<h1>All listings</h1><ul>${[...names].sort((a, b) => a[1].title.localeCompare(b[1].title)).map(([n, e]) => `<li><a href="${n}.html">${esc(e.title)}</a> <span class="s">${brief(e.date)}, ${esc(e.city)}</span></li>`).join('')}</ul>`));
// Unsubscribing goes to the same Google Form as signing up, with UNSUBSCRIBE as the interest. tools/readers.mjs leaves those people out.
const sign = cfg.signup || {};
write(`${out}/unsubscribe.html`, shell('Unsubscribe, The Town and City', 'Stop getting the weekly newsletter.', 'unsubscribe.html', '<meta name="robots" content="noindex">', `<h1>Unsubscribe</h1><div id="u"><p>Enter the address the newsletter comes to. You won’t get another one after this week’s.</p><form><label>Email address<input type="email" name="email" required autocomplete="email"></label><button>Unsubscribe</button></form></div><script>const f=document.querySelector('form'),S=${JSON.stringify(sign).replace(/</g, '\\u003c')};f.addEventListener('submit',async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{await fetch(S.form+'/formResponse',{method:'POST',mode:'no-cors',body:new URLSearchParams({[S.email]:f.email.value.trim(),[S.area]:'Unsubscribe',[S.likes]:'UNSUBSCRIBE',[S.color]:'Bay'})});document.getElementById('u').innerHTML='<p role="status">You’re unsubscribed.</p>'}catch{b.disabled=false;if(!document.getElementById('x'))f.insertAdjacentHTML('beforeend','<p id="x" role="alert">That didn’t go through. Check your connection and try again.</p>')}})</script>`));
if (base) { write(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}</loc><lastmod>${today}</lastmod></url>${['event/', ...[...names.keys()].map(n => `event/${n}.html`)].map(u => `<url><loc>${base}${u}</loc></url>`).join('')}</urlset>`); write(`${out}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`); }
console.log(`Built ${ev.length} events, ${start} to ${plus(start, span * 7 - 1)}, ${Math.round(page.length / 1024)} KB`);
