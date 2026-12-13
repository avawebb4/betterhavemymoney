# Better Have My Money

A shared tracker for who owes who among a group of friends.

- Everyone signs in with one shared group passcode, then picks their name.
- Anyone can charge one or more friends (or split a bill evenly).
- Friends see what they owe, with a "Pay on Venmo" button filled in with the amount.
- "Remind" opens a short pre-written text with a private pay link (`/p/CODE`). The link opens a pay page with a Venmo button and "I already paid", no passcode needed, and shows as a preview card in Messages.
- After someone taps a Venmo button and comes back, the app asks "Did you send it?"
- When you owe someone several charges, checkboxes let you pay just some of them (in the app and on the pay page).
- When two people owe each other, "Net it out" clears both sides and leaves one charge for the difference.
- Paying or confirming sets off a little burst of snowflakes, petals, seeds or leaves.
- Everyone can pick an animal avatar.
- Quill the hedgehog is the face of the app: he's the logo, appears in every season's footer dressed for the season or holiday, and shows up on welcome screens, empty screens and pop-ups.
- It can be added to the home screen as an app ("BHMM"), with a hedgehog icon. The Group tab explains how.
- Holiday surprises on New Year's, Valentine's, St. Patrick's, Earth Day, July 4, Halloween, Thanksgiving and Christmas (preview with `?holiday=halloween`).
- The friend taps "I paid", and the person owed confirms it.
- The look changes with the seasons, with falling snow, blossoms, dandelion seeds or leaves, and animals in the footer.
- The owner page at `/admin` (owner password only) can change the season, edit or remove people, delete charges, and change passwords.

## How it's built

- `public/app/index.html`: the main app page, at `/app`.
- `public/admin.html`: the owner page.
- `public/pay.html`: the pay page behind each pay link. `src/pages.js` fills in its preview card.
- `public/og-*.png`: the preview card pictures, one per season.
- `public/manifest.webmanifest`, `public/icon-*.png`, `public/apple-touch-icon.png`: the home screen app settings and icons.
- `public/style.css`: the shared look.
- `public/theme.js`: seasons, the moving background and the winter animals. Add `?season=spring` (or summer, fall, winter) to any link to preview a season.
- `src/worker.js`: the Cloudflare Worker that serves the page and the API.
- `src/api.js`: the API logic. Data lives in a Cloudflare Durable Object with SQLite, so everyone shares one list.
- `wrangler.jsonc`: Cloudflare settings.

Pushing to `main` deploys the site to https://betterhavemymoney.awebb4.workers.dev.

## Class project page (BMIS 235)

For the class, the main link shows a project page (`public/project/`) with the problem, the solution and "Did it work?". The app itself is at `/app`.

To remove the class page after presenting:

1. Delete the `public/project` folder.
2. In `src/worker.js`, delete the lines between `CLASS PROJECT: delete from here` and `...to here after presenting`.
3. In `public/app/index.html`, delete the `backlink.js` script line marked `CLASS PROJECT`.

After that, the main link goes straight to the app. Pay links, the owner page and home screen icons keep working.
