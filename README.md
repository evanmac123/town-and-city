# The Town and City

Two weeks of things to do in Oakland and San Francisco. One static page: no trackers, no outside requests, no packages to install.

## Put it on GitHub Pages
1. Put these files in a repository, on the `main` branch.
2. Open Settings, then Pages, and set Source to "GitHub Actions".
3. Open Actions, choose "Build and put online", and press "Run workflow".

The page is public once it is online. On a free GitHub plan the repository has to be public too.

## Each week
1. `node tools/collect.mjs 2027-01-11` (that week's Monday) reads the calendars in `tools/sources.json` and prints one short line per event that `data/` doesn't have yet. Add `--browser` to get a script for a browser instead.
2. Write the good ones into a text file, one line each, and run `node tools/add.mjs new.txt`. The top of `tools/add.mjs` shows the format. Known places fill in their own address and map point.
3. Update `checked` in `site.json`, then `node build.mjs`. The page rebuilds itself on every push.

For a shorter ranked list, use `node tools/leads.mjs list 2027-01-11 80`, write the numbers you want in a file, and run `node tools/leads.mjs add picks.txt` (format at the top of the file).

Weekly events live once in `data/weekly.json` and repeat by themselves. Each has `days`, and can have `from`, `until`, `skip` (dates it's off), `only` (such as `[1]` for the first of the month) and `checked`. The build warns when one hasn't been checked for six weeks. For a week that differs, add an event with the same title, place and date to that week's file, with `"weekly": true`.

Each event also has:
- `pick`: true for top picks. Choose the rarest, strangest, one-night things. A weekly event can't be a pick. Every day needs at least three; the build warns if one is short.
- `type`: Dancing, Music, EDM, Play sports, Art, film, plays, History and culture, Food and markets, Only here, Volunteer or Talks.
- `indoors`: true, false, or null if the listing doesn't say.
- `entry`: "drop in", "reserve", or null if the listing doesn't say.
- `fusion`: optional. The Fusion filter finds dances that say "fusion" by itself; use true to add one that doesn't say it, or false to keep one out (such as a solo salsa class).
- Subcategories (Salsa, Jazz, Soccer, Museums and so on) are found by the page from each event's title and line. The word lists are `SUBS` in `src/template.html`. One with nothing on isn't shown.
- `photo`: optional, a file name from `static/photos/` without `.webp`. Without it, the photo follows the event's type. The big photo beside each day is chosen by the page so that no two days match.

How it behaves:
- Every filter has its own link, such as `#dancing-oakland-free`, `#talks-sf`, `#weekly` or `#jan-2`. Words can be combined, and searches end in `-search-` and the words.
- The page shows this week and the next one.
- Each day is in time order. Recommended is still in the sort menu.
- Repeating events say when they repeat, such as "Every Monday". The words come from `days`, `only` and `until`.
- Every event also gets a small page in `event/`, made by the build. Google only reads event details from pages about a single event.
- Events disappear from the page as they finish.
- Early every Monday, last week's file is deleted and the page is rebuilt. Git history still holds the old file.
- The build stops, and the live page stays as it was, if an event has a missing field, a wrong date or costs more than $75.

## The newsletter
`node newsletter.mjs 2026-12-28 "Rain likely Monday to Friday. Highs 56 to 61."` writes that week's email to `newsletters/`, in the site's three styles. The line about the weather is optional.

- It holds only events with `"pick": true`, day by day. Each day has a + link to its full list on the site.
- Add `"star": true` to three picks to put them in the box at the top.
- Its links and pictures come from the site, so the site has to be online before you send it.
- Its Unsubscribe link opens `unsubscribe.html`, which adds a row saying UNSUBSCRIBE to the same sheet as the sign-ups. Before each send, download that sheet as a CSV and run `node tools/readers.mjs responses.csv`: it lists who to send to, without the people who left. Never commit that file.
- Put a postal address in `site.json` as `"address"` and it is printed at the bottom. US law asks for one.
- Add `--preview` to see all three styles in `_preview/index.html`.

## Try it on your computer
`node build.mjs`, then open `_site/index.html`.

## Distances
They are measured from Lake Merritt, set in `site.json`. Don't put a home address or its coordinates there: distances to a dozen venues are enough to work out where someone lives.

## Files
- `data/`: one file per week, plus `weekly.json`
- `tools/`: collecting and adding events
- `src/template.html`: the page
- `sidebar.html` (made by the build): the same page with search and filters in a fixed sidebar. Its styles are in the template under "Sidebar version"
- `static/`: fonts, photos, icon and sharing picture, copied as they are
- `photo-credits.json`: where each photo came from. All are CC BY 2.0, so keep the credits.
- `build.mjs`: puts it together
- `newsletter.mjs`: writes the weekly email into `newsletters/`
