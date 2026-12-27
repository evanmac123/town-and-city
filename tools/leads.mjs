// Turns a week's collected events into a short, numbered, ranked list, and adds the chosen ones.
//   node tools/leads.mjs list 2027-01-11 [how many]     several Mondays: 2027-01-11,2027-01-18
//   node tools/leads.mjs add picks.txt
// picks.txt, one entry a line:
//   3 7 9 12                      add these as they are; their one-liners are filled in from the listing
//   5 A better one-line hook      add with this hook
//   8* The hook                   the same, as a top pick
//   8*:Talks The hook             the same, with another type (first word of the type is enough)
//   8 Short name :: The hook      the same, with a shorter name than the listing's
//   full lines with " | "         events found elsewhere, in the format add.mjs explains
// Anything listed once is not listed again. Venues that get chosen rank higher later, and ignored ones sink.
import {readFileSync as read, writeFileSync as write, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const here = new URL('.', import.meta.url).pathname, json = f => JSON.parse(read(here + f, 'utf8')), save = (f, x) => write(here + f, JSON.stringify(x, null, 1) + '\n');
const [, , job, arg, max = 70] = process.argv, taste = json('taste.json'), places = json('places.json');
const KINDS = ['Dancing', 'Music', 'EDM', 'Play sports', 'Art, film, plays', 'History and culture', 'Food and markets', 'Only here', 'Volunteer', 'Talks'];
const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').replace(/^the /, '').trim(), venue = s => norm(s.split(',')[0]).slice(0, 14);
const known = p => { const v = venue(p); return v.length > 2 && Object.keys(places).find(k => venue(k) === v); };
const TYPE = [[/volunteer|cleanup/, 'Volunteer'], [/\bauthor|lecture|\btalks?\b|panel|book/, 'Talks'], [/film|movie|museum|\bart|theater|theatre|gallery|drive-in/, 'Art, film, plays'], [/food|drink|market|beer|wine/, 'Food and markets'], [/bike|hike|sports|fitness|\brun\b/, 'Play sports'], [/history|heritage|cultur/, 'History and culture']];
const typeOf = e => /sfdance|salsavida/.test(e.url) ? 'Dancing' : /songkick/.test(e.url) ? 'Music' : !/funcheap/.test(e.url) ? 'EDM' : TYPE.find(([r]) => r.test((e.title + ' ' + e.tags).toLowerCase()))?.[1] || (/music|concert/.test(e.tags) ? 'Music' : 'Only here');

if (job === 'list') {
  const all = arg.split(',').flatMap(w => JSON.parse(execFileSync('node', [here + 'collect.mjs', w, '--json'], {maxBuffer: 5e7, stdio: ['ignore', 'pipe', 'inherit']})));
  const found = all.length, artists = process.env.ARTISTS ? read(process.env.ARTISTS, 'utf8').split('\n').filter(Boolean).map(a => a.toLowerCase()) : [];
  const words = e => new Set(norm(e.title + ' ' + e.tags).split(' ').filter(w => w.length > 3)), out = [];
  // the same venue, day and hour as something we have is the same event under another name
  const hour = (d, p, t) => d + venue(p) + Math.round((+t.slice(0, 2) * 60 + +t.slice(3)) / 60), DAY = d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d).getUTCDay()], have = readdirSync(here + '../data').filter(f => f.endsWith('.json')).flatMap(f => json('../data/' + f));
  const ours = new Set(have.filter(e => e.date).map(e => hour(e.date, e.place, e.start))), weekly = new Set(have.filter(e => e.days).flatMap(e => e.days.map(d => hour(d, e.place, e.start))));
  for (const e of all) {
    if (e.time && (ours.has(hour(e.date, e.place, e.time)) || weekly.has(hour(DAY(e.date), e.place, e.time)))) continue;
    if (/^free .*\bday\b.*residents/i.test(e.title)) e.title = e.title.replace(/[“”"]/g, '');
    // one show found on two sites, or one show over several nights, becomes one lead
    const twin = out.find(o => venue(o.place) === venue(e.place) && [...words(e)].some(w => words(o).has(w)) && (o.date === e.date || norm(o.title) === norm(e.title)));
    if (!twin) { out.push({...e, dates: [e.date]}); continue; }
    if (!twin.dates.includes(e.date)) twin.dates.push(e.date);
    if (!twin.price && e.price) Object.assign(twin, {price: e.price, url: e.url, tags: twin.tags + ', ' + e.tags}); else if (!twin.at && e.at) Object.assign(twin, {at: e.at, street: e.street});
  }
  for (const e of out) {
    const t = ` ${e.title} ${e.tags} `.toLowerCase(), k = known(e.place);
    e.city ||= k ? places[k].city : /oakland|berkeley|alameda/.exec(e.url)?.[0].replace(/^./, c => c.toUpperCase()) || 'San Francisco';
    e.heard = artists.some(a => `, ${e.title.toLowerCase()}, ${e.tags.toLowerCase()},`.includes(`, ${a},`));
    e.type = typeOf(e);
    e.score = Object.entries(taste.words).reduce((n, [w, v]) => n + (t.includes(w) ? v : 0), 0) + (e.heard ? 8 : 0) + (e.city === 'San Francisco' ? 0 : 2) + (e.type === 'Dancing' ? 2 : 0) + Math.max(-3, Math.min(4, taste.venues[venue(e.place)] || 0)) + (/funcheap/.test(e.url) ? 1 : 0);
  }
  const fresh = out.filter(e => !taste.seen[e.date + norm(e.title).slice(0, 24)]).sort((a, b) => b.score - a.score), show = fresh.slice(0, +max).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  save('leads.json', show);
  console.log(`${found} new listings, ${fresh.length} different, best ${show.length} below. * = East Bay, ♪ = Spotify`);
  const D = d => 'SuMoTuWeThFrSa'.substr(new Date(d).getUTCDay() * 2, 2);
  let day = '';
  show.forEach((e, i) => {
    if (e.date !== day) console.log(`${D(day = e.date)} ${+day.slice(8)}`);
    const more = (/funcheap/.test(e.url) ? '' : e.tags).split(',').map(s => s.trim()).filter(s => s && norm(s) !== norm(e.title)).slice(0, 2).join(',').slice(0, 34), price = /free/i.test(e.price) ? 'free' : e.price.match(/\$[\d.\-]+/)?.[0] || '';
    console.log([i + 1, (e.time || '?').replace(':00', ''), e.title.slice(0, 52) + (more ? ` (${more})` : ''), '@' + e.place.split(',')[0].slice(0, 20) + (e.city === 'San Francisco' ? '' : '*'), price, e.heard ? '♪' : '', e.dates.length > 1 ? '+' + e.dates.slice(1).map(D).join('') : ''].filter(Boolean).join(' '));
  });
} else if (job === 'add') {
  const leads = json('leads.json'), text = [], used = new Map();
  for (const l of read(arg, 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#')) {
    if (l.includes(' | ')) { text.push(l); continue; }
    if (/^[\d\s,]+$/.test(l)) { l.split(/[\s,]+/).forEach(n => used.set(+n, {})); continue; }
    const m = /^(\d+)(\*)?(?::(\w+))?\s+(.+)$/.exec(l);
    if (!m) throw Error('Can’t read this line: ' + l);
    used.set(+m[1], {pick: !!m[2], type: m[3] && KINDS.find(k => k.toLowerCase().startsWith(m[3].toLowerCase())), hook: m[4].split(' :: ').at(-1), name: m[4].includes(' :: ') ? m[4].split(' :: ')[0] : ''});
  }
  for (const [n, {pick, type, hook, name}] of used) {
    const e = leads[n - 1]; if (!e) throw Error('There is no lead ' + n);
    const k = known(e.place), bits = e.tags.split(',').map(s => s.trim()).filter(s => s && norm(s) !== norm(e.title)), music = /songkick/.test(e.url);
    const cap = s => s && s[0].toUpperCase() + s.slice(1), base = music ? (bits.length ? 'With ' + bits.slice(0, 3).join(', ') : '') : /funcheap/.test(e.url) ? '' : cap(bits.slice(0, 3).join(', ')) || '';
    const nums = e.price.replace(/b4 \d+/g, '').match(/\$\s?[\d.]+(?:\s?[-–]\s?\$?[\d.]+)?/)?.[0].replace(/[$\s]/g, '').replace('–', '-'), cost = nums ? nums : /free/i.test(e.price) ? '0' : '?';
    const where = k || `${e.place.split(',')[0] || 'See the event page'}${e.street ? ', ' + e.street.replace(/;.*|[.,]+$/g, '') : ''}; ${e.city}${e.at ? '; ' + e.at.join(',') : ''}`;
    const over = /21\+|18\+/.exec(e.price)?.[0];
    for (const d of e.dates) text.push([d, !e.time || e.time < '06:00' ? '?' : e.time, name || e.title, hook || base || type || e.type, `${hook && base ? base + '. ' : ''}${over ? `Ages ${over}.` : ''}`.trim(), type || e.type, where, cost, e.url, pick && d === e.date ? 'pick' : ''].map(x => x.replace(/ \| /g, ', ')).join(' | '));
  }
  write('/tmp/add-lines.txt', text.join('\n') + '\n');
  try { process.stdout.write(execFileSync('node', [here + 'add.mjs', '/tmp/add-lines.txt'], {stdio: 'pipe'})); } catch (e) { console.error(String(e.stderr)); process.exit(1); }
  const today = new Date().toISOString().slice(0, 10);
  leads.forEach((e, i) => { const v = venue(e.place); taste.seen[e.date + norm(e.title).slice(0, 24)] = 1; if (v) taste.venues[v] = Math.max(-3, Math.min(4, (taste.venues[v] || 0) + (used.has(i + 1) ? 1 : -.25))); });
  for (const k of Object.keys(taste.seen)) if (k.slice(0, 10) < today) delete taste.seen[k];
  save('taste.json', taste);
}
