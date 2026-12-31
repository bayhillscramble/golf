# Bay Hill Scramble

A golf scoring app for phones: solo, scramble, best ball and alternate shot, with expected scores and stats.

Plain HTML, CSS and JavaScript with no build step.

- `index.html`, `app.css`, `app.js`: the app
- `golf.js`: scoring, handicap and game rules
- `draw.js`: pictures and charts
- `store.js`: saving on the phone first, then to the account
- `cloud.js`: accounts, live rounds and weather on the public site (Supabase and Open-Meteo)
- `starters.js`: the courses every new player starts with
- `maps.js`: the real hole shapes, from OpenStreetMap; `photos.js`: photos of a hole
- `fit.js`: checks every screen for text that spills, overlaps or is cut short
- `supabase/schema.sql`: the database and its access rules
- `sw.js`, `manifest.webmanifest`: opening without a signal, and the home screen icon
- `supabase.js`: the Supabase library, unchanged
- `test.js`, `shot.js`, `audit.js`, `sample.js`: tests, with made-up players (`bash run.sh <output folder>`)
- `door.jpg`, `card.jpg`: course photos from Unsplash
- `signin.js`: text sign-in, with stand-in replies
- `live.js`: several phones in one live round, on the real database, with test accounts

No player data, passwords or private keys belong in this repository. It is public.
