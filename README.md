# Better Have My Money

A shared tracker for who owes who among a group of friends.

- Everyone signs in with one shared group passcode, then picks their name.
- Anyone can charge one or more friends (or split a bill evenly).
- Friends see what they owe, with a "Pay on Venmo" button filled in with the amount.
- "Remind" opens a pre-written text to the friend who owes you.
- The friend taps "I paid", and the person owed confirms it.

## How it's built

- `public/index.html`: the whole web page (HTML, CSS and JavaScript).
- `src/worker.js`: the Cloudflare Worker that serves the page and the API.
- `src/api.js`: the API logic. Data lives in a Cloudflare Durable Object with SQLite, so everyone shares one list.
- `wrangler.jsonc`: Cloudflare settings.

Pushing to `main` deploys the site to https://betterhavemymoney.awebb4.workers.dev.
