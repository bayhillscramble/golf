# Bay Hill Scramble

A golf scoring app for phones: stroke play, scramble, best ball and alternate shot, alone or live with friends, with
expected scores and insights. Live at https://bayhillscramble.github.io/golf/.

Plain HTML, CSS and JavaScript modules, with no build step. Run `npm run release`, then push to `main` to publish the site.

## Where things are

| | |
|---|---|
| `index.html`, `css/app.css` | The page, and every style, grouped by screen |
| `js/main.js` | Starts everything, in order |
| `js/golf.js` | The model: handicaps, expected scores, strokes, match play. No page, no network |
| `js/store.js` | Saves on the phone first, then to the account |
| `js/state.js`, `js/actions.js`, `js/screen.js` | What is open, what each button does, and drawing the page |
| `js/cloud/` | Accounts, saved rounds, live rounds, photos and the Clubhouse (Supabase), and weather (Open-Meteo) |
| `js/data/` | The courses every player starts with, and their hole shapes |
| the rest of `js/` | One file for each screen or feature, named after it |
| `supabase/schema.sql` | The database, with its access rules |
| `sw.js`, `files.json` | Keeps one complete version on the phone, and moves to the next when every file has arrived |

## Working on it

Serve the folder with any static server, such as `npx serve`, and open it at phone width.

```
npm install
npm test                       # everything that needs no account, about two minutes
node tests/screens.test.js full setup   # only some screens, at one phone size
npm run test:live -- scramble  # four phones in one live round, on the real database, with accounts it deletes
npm run lint
```

A new module goes in the `modulepreload` list in `index.html`; `tests/files.test.js` checks.

## Credits

Typeface: Libre Franklin (`fonts/font-license.txt`). Animal pictures: see `img/animals-license.txt`. Hole shapes:
© OpenStreetMap contributors; aerial photos: US Geological Survey (public domain). Weather: Open-Meteo.

This repository is public: no player data, passwords or private keys belong in it.
