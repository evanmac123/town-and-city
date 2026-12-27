// Collects next week's listings into one short line per new event.
//   node tools/collect.mjs 2027-01-11              fetches here, when this computer's network allows the sites
//   node tools/collect.mjs 2027-01-11 --json       full records, for tools/leads.mjs
//   node tools/collect.mjs 2027-01-11 --browser    prints a script to run in the built-in browser instead
// Put ARTISTS=some/file.txt (one name a line) in front to flag shows by those artists.
// Skips what data/ already has, places too far away, prices over $75, and what the rules leave out.
import {readFileSync as read, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const here = new URL('.', import.meta.url).pathname, data = here + '../data/', from = process.argv[2];
if (!/^\d{4}-\d\d-\d\d$/.test(from || '')) throw Error('Give the Monday, such as 2027-01-11');
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), to = plus(from, 6);
const code = read(here + 'parse.js', 'utf8'), {pull, sift, line, key} = new Function(code + ';return {pull, sift, line, key}')();
const urls = JSON.parse(read(here + 'sources.json', 'utf8')).scripted.flatMap(u => !u.includes('{D}') ? u : [0, 1, 2, 3, 4, 5, 6].map(n => { const [Y, M, D] = plus(from, n).split('-'); return u.replaceAll('{Y}', Y).replaceAll('{M}', M).replaceAll('{D}', D); }));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const known = readdirSync(data).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(read(data + f, 'utf8'))).flatMap(e => e.date ? key(e) : e.days.map(d => key({...e, date: plus(from, DAYS.indexOf(d))}))).filter(k => k >= from && k < to + '~');
const artists = process.env.ARTISTS ? read(process.env.ARTISTS, 'utf8').split('\n').filter(Boolean) : [];
if (process.argv.includes('--browser')) {
  console.log(`// Paste into the built-in browser. While it says pages are left, run: await GO()
{
${code}
globalThis.JOB = {urls: ${JSON.stringify(urls)}, all: []};
globalThis.GO = async () => {
  globalThis.CT ??= await browser.tabs.create();
  const end = Date.now() + 33000, p = CT.page;
  while (JOB.urls.length && Date.now() < end) {
    const u = JOB.urls.shift();
    try {
      await p.goto(u, {waitUntil: 'domcontentloaded', timeout: 15000});
      const got = pull(await p.evaluate(async () => (await fetch(location.href)).text()), u);
      JOB.all.push(...got); console.log(got.length, u.slice(8, 60));
    } catch (e) { console.log('failed', u); }
  }
  if (JOB.urls.length) return console.log(JOB.urls.length, 'pages left');
  const {out, left} = sift(JOB.all, '${from}', '${to}', ${JSON.stringify(known)});
  console.log(out.length + ' new', JSON.stringify(left)); console.log(out.map(e => line(e, ${JSON.stringify(artists)})).join('\\n'));
};
}
await GO();`);
} else {
  const all = [];
  for (const u of urls) try { const got = pull(execFileSync('curl', ['-sfL', '-m', '25', u], {maxBuffer: 5e7}).toString(), u); if (!got.length) console.error('nothing read from', u); all.push(...got); } catch { console.error('failed', u); }
  const {out, left} = sift(all, from, to, known);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(out)); process.exit(); }
  console.log(`${out.length} new for ${from} to ${to}. Left out: ${JSON.stringify(left)}`); console.log(out.map(e => line(e, artists)).join('\n'));
}
