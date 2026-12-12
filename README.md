# Better Have My Money

A shared tracker for who owes who among a group of friends.

- Everyone signs in with one shared group passcode, then picks their name.
- Anyone can charge one or more friends (or split a bill evenly).
- Friends see what they owe, with a "Pay on Venmo" button filled in with the amount.
- "Remind" opens a pre-written text to the friend who owes you.
- The friend taps "I paid", and the person owed confirms it.
- The look changes with the seasons, with falling snow, blossoms, dandelion seeds or leaves (and winter animals).
- The owner page at `/admin` (owner password only) can change the season, edit or remove people, delete charges, and change passwords.

## How it's built

- `public/index.html`: the main app page.
- `public/admin.html`: the owner page.
- `public/style.css`: the shared look.
- `public/theme.js`: seasons, the moving background and the winter animals. Add `?season=spring` (or summer, fall, winter) to any link to preview a season.
- `src/worker.js`: the Cloudflare Worker that serves the page and the API.
- `src/api.js`: the API logic. Data lives in a Cloudflare Durable Object with SQLite, so everyone shares one list.
- `wrangler.jsonc`: Cloudflare settings.

Pushing to `main` deploys the site to https://betterhavemymoney.awebb4.workers.dev.
