// Turns short lines into full event records in that week's file: node tools/add.mjs new.txt
// One event a line, fields split by " | ":
//   2027-01-15 | 21:00-02:00 | Title | One-line hook | Longer text | Type | Place | Price | Link | in reserve pick
// Time: a start, a start and an end, or "?" when it isn't listed
// Type: Dancing, Music, EDM, Play sports, Art, film, plays, History and culture, Food and markets, Only here, Volunteer, Talks
// Place: the start of a name in tools/places.json, or "Name, address; City; 37.80,-122.27" the first time (it is then remembered)
// Price: 0, "15", "15-20", "20-30 sliding scale", "?" when it isn't listed
// Last field, any of: in or out, drop or reserve, pick. Leave a word out when the listing doesn't say.
// An event with the same date and title is replaced.
import {readFileSync as read, writeFileSync as write, existsSync} from 'node:fs';
const here = new URL('.', import.meta.url).pathname, data = here + '../data/', places = JSON.parse(read(here + 'places.json', 'utf8'));
const clock = t => { const [h, m] = t.split(':').map(Number); return h === 12 && !m ? 'noon' : `${(h + 11) % 12 + 1}${m ? ':' + String(m).padStart(2, 0) : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const monday = d => { const t = new Date(d); return new Date(t - (t.getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10); };
const files = {}, bad = [];
for (const [n, raw] of read(process.argv[2], 'utf8').split('\n').entries()) {
  if (!raw.trim() || raw.startsWith('#')) continue;
  const f = (raw + ' ').split(' | ').map(s => s.trim()), say = t => bad.push(`line ${n + 1}: ${t}`);
  if (f.length !== 10) { say(`has ${f.length} fields, not 10`); continue; }
  const [date, times, title, line, text, type, where, cost, url, flags] = f, timed = times !== '?', [start, end] = (timed ? times : '20:00').split('-');
  let name = where, spot;
  if (where.includes(';')) { const [a, city, at] = where.split(';').map(s => s.trim()); name = a; spot = places[a] = {city, at: at ? at.split(',').map(Number) : null}; }
  else { const hits = Object.keys(places).filter(p => p.toLowerCase().startsWith(where.toLowerCase())); if (hits.length !== 1) { say(`"${where}" matches ${hits.length} known places`); continue; } spot = places[name = hits[0]]; }
  const nums = cost.match(/\d+(\.\d+)?/g)?.map(Number), low = nums ? Math.min(...nums) : null, money = nums ? nums.map(x => '$' + x) : [];
  const late = end && end <= start, has = w => flags.split(' ').includes(w);
  const e = {date, start, end: !end ? `${String(Math.min(23, +start.slice(0, 2) + 2)).padStart(2, 0)}:${start.slice(3)}` : late ? '23:59' : end, when: !timed ? 'Time not listed' : (end ? `${clock(start)} to ${clock(end)}` : clock(start)).replace(/^n/, 'N').replace(/^(\S+) ([AP]M) to (\S+) \2$/, '$1 to $3 $2'), title, line, text, type, place: name, city: spot.city, ...(spot.at ? {at: spot.at} : {}),
    price: low, priceLabel: low === null ? 'Not listed' : low === 0 && nums.length === 1 ? 'Free' : '$' + nums.join('–'), priceText: low === null ? 'Price not listed' : low === 0 && nums.length === 1 ? 'Free' : money.join(' to ') + cost.replace(/^[\d.\-\s]+/, ' ').trimEnd(), url, indoors: has('in') ? true : has('out') ? false : null, entry: has('drop') ? 'drop in' : has('reserve') ? 'reserve' : null, ...(has('pick') ? {pick: true} : {})};
  const w = monday(date), all = files[w] ??= existsSync(`${data}${w}.json`) ? JSON.parse(read(`${data}${w}.json`, 'utf8')) : [], i = all.findIndex(x => x.date === date && x.title === title);
  i < 0 ? all.push(e) : all.splice(i, 1, e);
}
if (bad.length) { console.error('Nothing saved.\n' + bad.join('\n')); process.exit(1); }
const rows = a => '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]\n';
for (const [w, all] of Object.entries(files)) { all.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)); write(`${data}${w}.json`, rows(all)); console.log(w, all.length, 'one-time events'); }
write(here + 'places.json', '{\n' + Object.entries(places).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
