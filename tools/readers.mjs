// Who to send the newsletter to. In the sign-up form's sheet choose File, Download, CSV, then:
//   node tools/readers.mjs ~/Downloads/responses.csv
// It prints one "email, style" line for each person, using their latest answer, and leaves out anyone who unsubscribed.
// The list is people's private data: never commit it. This repository is public.
import {readFileSync as read} from 'node:fs';
const text = read(process.argv[2], 'utf8').replace(/^\ufeff/, ''), rows = [[]]; let cell = '', quoted = false;
for (let i = 0; i < text.length; i++) {
  const c = text[i];
  if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += c; i++; } else if (c === '"') quoted = false; else cell += c; }
  else if (c === '"') quoted = true;
  else if (c === ',' || c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); }
  else cell += c;
}
rows.at(-1).push(cell.trim());
const [head, ...rest] = rows, col = w => { const i = head.findIndex(h => h.toLowerCase().includes(w)); if (i < 0) throw Error(`No "${w}" column in the sheet`); return i; };
const mail = col('email'), likes = col('interests'), style = col('color'), people = new Map();
for (const r of rest) if (r[mail]) people.set(r[mail].toLowerCase(), r); // the sheet is oldest first, so the last answer wins
const on = [...people].filter(([, r]) => r[likes] !== 'UNSUBSCRIBE');
for (const [who, r] of on) console.log(`${who}, ${r[style]}`);
console.error(`${on.length} to send to, ${people.size - on.length} unsubscribed`);
