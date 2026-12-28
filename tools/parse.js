// Reads event listings out of a page's HTML. Plain functions, so they run in Node and in a browser alike.
const clean = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
const list = x => x == null ? [] : Array.isArray(x) ? x : [x];
const to24 = t => { const m = /(\d+)(?::(\d+))?\s*([ap])m/i.exec(t || ''); return m ? `${String(m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0)).padStart(2, 0)}:${m[2] || '00'}` : ''; };

function pull(html, url) {
  const out = [];
  if (/19hz\.info/.test(url)) {
    for (const row of html.split(/<tr>/).slice(1)) {
      const day = /(20\d\d)\/(\d\d)\/(\d\d)/.exec(row), c = row.split(/<td>/).slice(1);
      if (!day || c.length < 4) continue;
      const [, title, place, city] = /^(.*?)\s*@\s*(.*?)\s*\(([^()]*)\)\s*$/.exec(clean(c[1])) || [, clean(c[1]), '', ''];
      out.push({date: day.slice(1).join('-'), time: to24(clean(c[0]).split('(')[1]), title, place, city, price: clean(c[3]), tags: clean(c[2]), url: /href='([^']+)'/.exec(c[1])?.[1] || url});
    }
  } else if (/funcheap\.com/.test(url)) {
    for (const x of html.split('<div id="post-').slice(1).concat(html.split('class="tanbox left ').slice(1))) {
      const d = /data-event-date="(\S+) (\S+)"/.exec(x), a = /entry-title"><a href="([^"]+)"[^>]*>(.*?)<\/a>/s.exec(x);
      if (!d || !a) continue;
      const kinds = [...x.slice(0, 900).matchAll(/category-([a-z-]+)/g)].map(m => m[1]).map(k => k.replace('-event-types-event', '')).filter(k => !/top-pick|sponsored|in-person|promo|select-one|event-types/.test(k)).slice(0, 4).join(' ');
      const [, title, city] = /^(.*?)\s*(?:\(([^()]*)\))?$/.exec(clean(a[2]));
      const tail = clean(x.slice(x.indexOf('Cost:') + 5, x.indexOf('Cost:') + 700)).split('|');
      out.push({date: d[1], time: d[2], title, place: (tail[1] || '').split('<')[0].trim(), city: /oakland|berkeley|alameda|emeryville|richmond|san jose|^sf$|san francisco/i.test(city || '') ? city.replace(/^SF$/, 'San Francisco') : '', price: x.includes('Cost:') ? tail[0].trim().slice(0, 40) : '', tags: kinds, url: a[1]});
    }
  } else if (/^BEGIN:VCALENDAR/.test(html)) { // a calendar feed, one entry per date
    const say = t => clean((t || '').replace(/\\n/g, ' ').replace(/\\([,;\\])/g, '$1'));
    for (const x of html.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
      const get = k => new RegExp(`^${k}[^:\\r\\n]*:(.*)$`, 'm').exec(x)?.[1].trim() || '', d = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d))?/.exec(get('DTSTART'));
      if (!d || /CANCELLED/.test(get('STATUS'))) continue;
      const at = say(get('LOCATION')).split(',').map(t => t.trim());
      out.push({date: d.slice(1, 4).join('-'), time: d[4] ? d[4] + ':' + d[5] : '', title: say(get('SUMMARY')), place: at[0] || '', city: (at.length > 2 ? at.at(-2) : at[1]) || '', price: say(/\\nPrice: (.*?)(\\n|$)/.exec(get('DESCRIPTION'))?.[1]), tags: /bayareafusion/.test(x) ? 'fusion dance' : '', url: get('URL') || url});
    }
  } else {
    const walk = x => { // schema.org events, wherever they sit in the page's data
      if (Array.isArray(x)) return x.forEach(walk);
      if (!x || typeof x !== 'object') return;
      if (/Event$/.test(list(x['@type'])[0] || '') && x.startDate) {
        const p = list(x.location)[0] || {}, o = list(x.offers)[0] || {}, low = o.lowPrice ?? o.price;
        out.push({date: x.startDate.slice(0, 10), time: x.startDate.slice(11, 16), title: clean(x.name).replace(/ @ .*/, ''), place: clean(p.name), city: clean(p.address?.addressLocality), price: low == null ? '' : +low ? '$' + low : 'free', tags: list(x.performer).map(a => clean(a.name)).slice(0, 4).join(', '), url: (x.url || o.url || url).split('?utm')[0], street: clean(p.address?.streetAddress), at: p.geo?.latitude ? [+p.geo.latitude, +p.geo.longitude] : null});
      }
      Object.values(x).forEach(walk);
    };
    for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try { walk(JSON.parse(m[1])); } catch {}
  }
  return out;
}

// Same day and the same first words count as the same event
const key = e => e.date + e.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(' ').filter(w => w && !/^(the|a|an|at|in|of|and|with|free|w)$/.test(w)).slice(0, 2).join('');
const FAR = /san jose|sacramento|santa cruz|santa rosa|petaluma|sebastopol|napa|sonoma|fresno|reno|chico|arcata|eureka|stockton|modesto|monterey|livermore|san mateo|redwood city|palo alto|mountain view|saratoga|campbell|sunnyvale|santa clara|san rafael|mill valley|novato|davis|felton|half moon bay|orinda|pacifica|fairfax|bolinas|sausalito|walnut creek|concord|los gatos|menlo|menlo park|cupertino|pleasanton|online|virtual/i;
const NO = /\btechno\b|comedy|comedian|sketchfest|elementary school|stand-?up|\bkids?\b|toddler|storytime|webinar| vs\.? /i;

function sift(all, from, to, known = []) {
  const seen = new Set(known), out = [], left = {range: 0, far: 0, rule: 0, price: 0, known: 0};
  for (const e of all.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const cost = (e.price.match(/\$\s?\d+(\.\d+)?/g) || []).map(p => +p.replace(/[$\s]/g, '')), k = key(e);
    const why = e.date < from || e.date > to ? 'range' : FAR.test(e.city) ? 'far' : NO.test([e.title, e.tags].join(' ')) ? 'rule' : cost.length && Math.min(...cost) > 75 && !/free/i.test(e.price) ? 'price' : seen.has(k) ? 'known' : '';
    if (why) { left[why]++; continue; }
    seen.add(k); out.push(e);
  }
  return {out, left};
}
// Pass a list of artists to flag their shows
const line = (e, artists = []) => [e.date.slice(5), e.time, e.title.slice(0, 70), e.place.slice(0, 40), e.city, e.price, e.tags.slice(0, 50), e.url.replace(/^https?:\/\/(www\.)?/, ''), artists.find(a => (', ' + e.title + ', ' + e.tags + ',').toLowerCase().includes(', ' + a.toLowerCase() + ',')) ? 'SPOTIFY' : ''].join('|');
