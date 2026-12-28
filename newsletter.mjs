// Writes the weekly email: top picks only, day by day, each day linking to its full list on the site.
//   node newsletter.mjs 2026-12-28 "Rain likely Monday to Friday. Highs 56 to 61."
// The date is that week's Monday. The second part is an optional line under the dates.
// It writes newsletters/<date>-bay.html, -oak.html and -sf.html: the same email in the site's three styles.
//   --preview also writes _preview/, one page with all three to look at. Set SITE to point its links somewhere else.
import {readFileSync as read, writeFileSync as write, mkdirSync, cpSync} from 'node:fs';
const args = process.argv.slice(2), preview = args.includes('--preview'), [week, note = ''] = args.filter(a => a !== '--preview');
if (!/^\d{4}-\d\d-\d\d$/.test(week || '')) { console.error('Give the week\'s Monday, like: node newsletter.mjs 2026-12-28'); process.exit(1); }
const cfg = JSON.parse(read('site.json', 'utf8'));
if (!cfg.url) { console.error('Set "url" in site.json first. The email\'s links and pictures need the full address.'); process.exit(1); }

const own = JSON.parse(read(`data/${week}.json`, 'utf8')), picks = own.filter(e => e.pick);
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const plus = n => new Date(Date.parse(week) + n * 864e5).toISOString().slice(0, 10);
const say = (day, o) => new Date(day + 'T12:00Z').toLocaleDateString('en-US', {timeZone: 'UTC', ...o});
const date = day => say(day, {month: 'long', day: 'numeric'});
const slug = day => say(day, {month: 'short', day: 'numeric'}).toLowerCase().replace(' ', '-'); // the site's own link words, such as jan-2
// how many events the site shows that day: the week's own, plus the weekly ones it doesn't replace (the same rules as build.mjs)
const weekly = JSON.parse(read('data/weekly.json', 'utf8')), wd = day => say(day, {weekday: 'short'});
const count = day => { const mine = own.filter(e => e.date === day); return mine.length + weekly.filter(s => s.days.includes(wd(day)) && day >= (s.from || '') && day <= (s.until || '9') && !s.skip?.includes(day) && (!s.only || s.only.includes(Math.ceil(+day.slice(8) / 7))) && !mine.some(o => o.title === s.title && o.place === s.place)).length; };
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const title = `The Town and City, ${date(week)} to ${date(plus(6))}`;

const SERIF = "Literata,Georgia,'Times New Roman',serif", SANS = "Geist,'Helvetica Neue',Helvetica,Arial,sans-serif";
// days: the seven date bands, Monday to Sunday
const STYLES = {
  bay: {name: 'The Bay', ink: '#1d1c22', bg: '#ffffff', dim: '#5b5963', line: '#e6e4ea', on: '#1d1c22', days: ['#ffe5d2', '#fddfda', '#fcdae1', '#fad5e8', '#ebd7f0', '#dcd9f7', '#ccdbff']},
  oak: {name: 'The Town', ink: '#ffffff', bg: '#000000', dim: '#c6c6c6', line: '#2f2f2f', on: '#ffffff', days: ['#47360e', '#3f3812', '#373917', '#2f3a1b', '#263b1e', '#1d3b21', '#133b25']},
  sf: {name: 'SF', ink: '#1d428a', bg: '#ffffff', dim: '#4d608c', line: '#dfe5f1', on: '#1d428a', days: ['#ffe08b', '#ffe59d', '#ffeaae', '#ffefc0', '#ece6d1', '#d8dde1', '#c5d5f2']},
};
const place = e => { const p = e.place.split(',')[0], city = e.city === 'San Francisco' ? 'SF' : e.city; return p.endsWith(city) || p.includes(e.city) ? p : `${p}, ${city}`; };
const clock = e => e.when === 'Time not listed' ? 'Time?' : (m => m === 720 ? 'Noon' : `${(m / 60 + 11 | 0) % 12 + 1}${m % 60 ? ':' + String(m % 60).padStart(2, 0) : ''} ${m < 720 ? 'AM' : 'PM'}`)(mins(e.start));
const link = (e, c, size) => `<a href="${esc(e.url)}" style="font:400 ${size}px/1.22 ${SERIF};letter-spacing:-.02em;color:${c.ink};text-decoration:none">${esc(e.title)}</a>`;
const price = e => e.priceLabel === 'Not listed' ? '' : esc(e.priceLabel.replace('–', ' to '));

const event = (e, c) => `<tr><td width="82" valign="top" style="padding:21px 0 19px;border-bottom:1px solid ${c.line};font:600 16px/1.4 ${SANS};color:${c.ink};white-space:nowrap">${clock(e)}</td>
<td valign="top" style="padding:16px 0 18px;border-bottom:1px solid ${c.line};font:400 16px/1.4 ${SANS};color:${c.ink}">${link(e, c, 23)}
<div style="padding-top:4px">${esc(e.line)}</div><div style="padding-top:5px;color:${c.dim}">${price(e) ? `<strong style="font-weight:600;color:${c.ink}">${price(e)}</strong> &nbsp;·&nbsp; ` : ''}${esc(place(e))}</div></td></tr>`;

const body = (c, key, site, art) => {
  const stars = picks.filter(e => e.star);
  const start = !stars.length ? '' : `<tr><td style="padding:0 20px 38px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid ${c.ink};border-radius:14px;border-collapse:separate">
<tr><td style="padding:18px 20px 2px;font:600 17px/1.3 ${SANS};color:${c.ink}">Short on time? Start with these</td></tr>
${stars.map((e, i) => `<tr><td style="padding:12px 20px ${i === stars.length - 1 ? 20 : 12}px;${i ? `border-top:1px solid ${c.line};` : ''}font:400 16px/1.4 ${SANS};color:${c.dim}">${link(e, c, 27)}<div style="padding-top:3px;color:${c.ink}">${esc(e.line)}</div><div style="padding-top:3px"><strong style="font-weight:600;color:${c.ink}">${say(e.date, {weekday: 'long'})}, ${clock(e)}</strong> &nbsp;·&nbsp; ${esc(place(e))}</div></td></tr>`).join('\n')}
</table></td></tr>`;
  const days = [0, 1, 2, 3, 4, 5, 6].map(plus).map((day, i) => {
    const list = picks.filter(e => e.date === day).sort((a, b) => mins(a.start) - mins(b.start)), name = say(day, {weekday: 'long'}), n = count(day);
    return `<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${c.days[i]};border-radius:14px;border-collapse:separate"><tr>
<td style="padding:9px 0 11px 18px;color:${c.on}"><h2 style="margin:0;font:600 21px/44px ${SANS}"><span style="font:300 44px/44px ${SERIF};letter-spacing:-.05em;vertical-align:-6px">${+day.slice(8)}</span>&nbsp; ${name}</h2></td>
<td align="right" style="padding:0 18px 0 0;font:400 16px/1.4 ${SANS};color:${c.on}">${say(day, {month: 'long'})}</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${list.map(e => event(e, c)).join('\n')}
</table></td></tr>
<tr><td style="padding:12px 20px 38px"><a href="${esc(site)}#${slug(day)}" style="display:inline-block;padding:9px 0;color:${c.ink};font:600 17px/26px ${SANS};text-decoration:none"><span style="display:inline-block;margin-right:8px;font:500 24px/26px ${SANS};vertical-align:-2px">+</span><span style="text-decoration:underline;text-underline-offset:5px">See all ${n} ${name} events</span></a></td></tr>`;
  }).join('\n');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${c.bg}"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:${c.bg};text-align:left">
<tr><td><img src="${esc(art)}${key}.jpg" width="600" alt="The Town and City. The best Bay Area events." style="display:block;width:100%;height:auto;border:0;font:400 40px/1.1 ${SERIF};color:${c.ink}"></td></tr>
<tr><td align="center" style="padding:0 22px 28px;text-align:center"><h1 style="margin:0;font:300 28px/1.25 ${SERIF};letter-spacing:-.025em;color:${c.ink}">${date(week)} to ${date(plus(6))}</h1>${note ? `<p style="margin:0;font:400 16px/1.4 ${SANS};color:${c.dim}">${esc(note)}</p>` : ''}</td></tr>
${start}
${days}
<tr><td align="center" style="padding:4px 20px 34px;font:400 15px/1.5 ${SANS};color:${c.dim};text-align:center">Times and prices can change, so check the event’s page before you go.<br>Listings checked ${say(cfg.checked, {month: 'long', day: 'numeric', year: 'numeric'})}<br><br>You’re getting this because you signed up on The Town and City.${cfg.address ? '<br>' + esc(cfg.address) : ''}<br><a href="${esc(cfg.url)}unsubscribe.html" style="color:${c.ink};text-decoration:underline">Unsubscribe</a></td></tr>
</table></td></tr></table>`;
};
const fonts = at => `@font-face{font-family:Literata;src:url(${at}literata.woff2) format("woff2");font-weight:300 500}@font-face{font-family:Geist;src:url(${at}geist.woff2) format("woff2");font-weight:400 600}`;
const head = (more, css) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>${more}<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>`;

for (let i = 0; i < 7; i++) { const n = picks.filter(e => e.date === plus(i)).length; if (n < 3) console.warn(`${plus(i)} has only ${n} top picks`); }
mkdirSync('newsletters', {recursive: true});
for (const [key, c] of Object.entries(STYLES)) write(`newsletters/${week}-${key}.html`, `${head('', fonts(cfg.url))}<body style="margin:0;background-color:${c.bg}">
<div style="display:none;max-height:0;overflow:hidden">${esc((picks.some(e => e.star) ? picks.filter(e => e.star) : picks.slice(0, 3)).map(e => e.title).join(', '))}</div>
${body(c, key, cfg.url, cfg.url + 'newsletter/')}
</body></html>
`);
if (preview) {
  mkdirSync('_preview', {recursive: true});
  for (const f of ['literata.woff2', 'geist.woff2']) cpSync('static/' + f, '_preview/' + f);
  for (const k in STYLES) cpSync(`static/newsletter/${k}.jpg`, `_preview/${k}.jpg`);
  const find = `<meta name="claude:search" content="A weekly events email for Oakland and San Francisco. It lists only the top picks, grouped by day under colored date bands, and each day has a plus link to that day's full list. Buttons at the top switch between three color styles.">`;
  write('_preview/index.html', `${head(find, fonts('') + `body{margin:0}nav{position:sticky;top:0;z-index:1;display:flex;justify-content:center;gap:6px;padding:8px;background:#ececef}button{height:44px;padding:0 16px;border:1px solid #85828f;border-radius:99px;background:#fff;color:#1d1c22;font:500 16px ${SANS};cursor:pointer}[aria-pressed=true]{background:#1d1c22;color:#fff}[hidden]{display:none}`)}<body>
<nav aria-label="Style">${Object.entries(STYLES).map(([k, c], i) => `<button type="button" data-k="${k}" aria-pressed="${!i}">${c.name}</button>`).join('')}</nav>
${Object.entries(STYLES).map(([k, c], i) => `<main id="${k}"${i ? ' hidden' : ''}>${body(c, k, process.env.SITE || cfg.url, '')}</main>`).join('\n')}
<script>{const back=${JSON.stringify(Object.fromEntries(Object.entries(STYLES).map(([k, c]) => [k, c.bg])))};const show=k=>{document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===k));document.querySelectorAll('main').forEach(m=>m.hidden=m.id!==k);document.body.style.background=back[k]};document.querySelector('nav').addEventListener('click',e=>{if(e.target.dataset.k)show(e.target.dataset.k)});show('bay')}</script>
</body></html>
`);
}
console.log(`Wrote ${picks.length} top picks for ${title}`);
if (!cfg.address) console.warn('site.json has no "address". US law asks for a postal address (a PO box is fine) at the bottom of a newsletter.');
