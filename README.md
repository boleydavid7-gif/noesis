# Noesis

Noesis is a reader-first learning space for books and study material. It keeps
the useful ideas from IT PATH—Second Brain capture, source-grounded AI help,
notes, progress, and learning paths—without assuming that the learner is
studying IT, cybersecurity, or automotive repair.

The product centers on four things:

- Read EPUBs and other study material in a focused reader.
- Highlight passages, write notes, and connect every note to its source.
- Ask Noema about the selected passage, chapter, book, or library.
- Group books into learning paths and track real reading and review progress.
- Turn notes into review questions you approve, then study them on a schedule.

## Icon and design

- The icon is the owner's artwork, `scripts/icons/noesis-artwork.png` (a blue tile with an open book and sprout in
  white). `python3 scripts/icons/from-artwork.py` cuts the tile out and writes `public/favicon.svg`,
  `public/noesis-mark.svg` and every PNG in `public/icons/` (the maskable one with the book smaller, inside the circle a
  launcher keeps). After changing it, bump `CACHE` in `public/sw.js`. `build.mjs` drew the earlier icon and is no longer
  run. Noesis Notes's icon (`node scripts/icons/notes.mjs`) matches it: the same tile in green, a page with Noesis's
  sprout growing from its top.
- Inside the app `NoesisMark` shows the same icon in the manner of a Fluent app icon: the blue tile with a light along
  its top edge and a hairline, and the glyph traced from the artwork (`src/lib/markGlyph.ts`, written by
  `python3 -I scripts/icons/trace-glyph.py`, which needs `pip install potracer`). No "by Proairetos" in Noesis's own
  header.
- Every picture is a flat drawn scene in the Proairetos family's style, drawn by `scripts/scenes/noesis.mjs`
  (`engine.mjs` is the family's kit in a richer cut: one light at `LAMP_X` with its faint ring, no clouds or second
  sun or moon, ridges shaded from a lit crest with light along their tops, soft mist, a vignette, drawn at twice the
  size and scaled down): the default reading view (`noesis-hero.jpg`, `noesis-header.webp`,
  `noesis-sidebar.webp`: a lake at sunset from a sill with an open book) and every choosable scene in `public/scenes/`,
  at the same names and sizes. Run `node scripts/scenes/noesis.mjs [part of a file name]` (needs ffmpeg), then bump
  `CACHE` in `public/sw.js`.
- Noema's sign is the speech bubble with a question mark (`MessageCircleQuestionMark` as `NoemaIcon`), never a sparkle.
- The design block at the end of `src/App.css`: no glow under buttons or around Noema; choices and Noema's options are
  grouped rows; labels are sentence case; the serif is for page titles, book titles, quotes and highlights.

## Development

```sh
npm install
npm run dev
```

The app imports EPUB and PDF files locally, reads EPUB title, author, cover, and
table of contents, and stores local files in IndexedDB so they can be opened
again. The reader saves its CFI and percentage as you move through a book.
Explore searches Open Library, Project Gutenberg, OpenAlex, and Internet
Archive. Downloadable files are imported locally; borrowed or hosted items open
their official reader inside Noesis with a source-page fallback. Notes persist
in the browser and sync to Supabase after sign-in. Settings can
connect a signed-in learner's own Google Drive, OneDrive, or Dropbox through
OAuth. Noesis stores a manifest plus separate book files in that provider and
merges changes when the learner signs in on another device. A backup file (a ZIP,
or the same locked with a passphrase) is an optional manual export. Noesis
keeps `GEMINI_API_KEY` on the Worker.

## Direction

The universal data model will treat a book as a source rather than turning it
into a fixed course:

`books` → `book_chapters` → `reading_progress` → `highlights` and `notes`

Learning paths will organize books around a goal. Practice and review can be
generated when useful, but the original book remains the primary reading
experience.

## Reference

The existing IT PATH repository is the reference implementation for the
Second Brain, AI runtime, authentication, and learner-state patterns. Noesis
is intentionally a separate application so its universal reading model can
develop without changing the production IT PATH app.

## Cloudflare setup

This repository uses a static-assets Worker. Keep the build command as
`npm run build` and the deploy command as `npx wrangler deploy`. Add the
`GEMINI_API_KEY` Worker secret before asking Noema a question. Noema's model is fixed in
`src/worker.ts` (`GEMINI_MODELS`: Gemini 3.5 Flash-Lite, the balance of quality and cost, then the cheaper 2.5 Flash-Lite);
no setting or person chooses it. Set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as build variables and
enable email/password accounts in Supabase. Guests keep everything on the device; an
anonymous session is made only when a guest asks Noema and agrees, so anonymous
sign-in is needed only for that. Apply every migration in `supabase/migrations/`, in order,
**before** deploying the Worker that goes with it.

For personal cloud sync, add these public build variables in Cloudflare when
you configure the corresponding OAuth apps: `VITE_GOOGLE_DRIVE_CLIENT_ID`,
`VITE_ONEDRIVE_CLIENT_ID`, and `VITE_DROPBOX_APP_KEY`. Noesis never receives the
provider password. The Worker holds the client secrets (`GOOGLE_DRIVE_CLIENT_SECRET`,
`ONEDRIVE_CLIENT_SECRET`) and exchanges and renews codes with them for signed-in people
(`/api/cloud-token`); it stores no tokens, which stay in the browser. Google is asked for
`drive.file`, and `drive.readonly` only when someone chooses a library folder; Microsoft for
`Files.ReadWrite.AppFolder offline_access`, and `Files.Read` in the same case.

### OAuth redirect URIs

Each provider redirects back to a clean path with no query string (Microsoft
rejects query strings for apps that allow personal accounts). Register these
exact URLs in each provider, replacing the host with your live Noesis URL and
adding your local one (for example `http://localhost:5173`) as well:

| Provider     | Redirect URI                                  |
| ------------ | --------------------------------------------- |
| Google Drive | `https://YOUR-NOESIS-HOST/oauth/google-drive` |
| OneDrive     | `https://YOUR-NOESIS-HOST/oauth/onedrive`     |
| Dropbox      | `https://YOUR-NOESIS-HOST/oauth/dropbox`      |

For OneDrive, register it in Microsoft Entra under Authentication as a "Web"
platform URI when `ONEDRIVE_CLIENT_SECRET` is set (otherwise as a "Single-page
application"). Leave the implicit grant off: Noesis uses the code flow with PKCE.

### Security

`docs/SECURITY_REPORT.md` has the audit, its evidence, what remains, and the production steps.

- **Headers** (`public/_headers`): Content-Security-Policy, HSTS, nosniff, referrer and permissions policies. Only
  Noesis itself and `https://proairetos.com` may frame it. A new outside script, worker or frame needs an entry there.
- **Limits**: `API_LIMIT` and `STRICT_LIMIT` in `wrangler.jsonc` (Cloudflare rate limiting), plus limits kept in the
  database for sign-in and guests.
- **Noema** always needs a session, and refuses when the allowance cannot be checked. `/api/models` returns 404 unless
  `ADMIN_TOKEN` is set and sent as `x-admin-token`.
- **Outside addresses** go through `fetchPublic` in `src/workerSafe.ts`, never plain `fetch`, when a person or a page
  supplied them.
- **Accounts on one device** each have their own storage (`src/lib/profile.ts`). Use `store` from there, not
  `localStorage`, and `profileDatabase()` for IndexedDB names.

### Passkeys and review reminders

Both need the migration `supabase/migrations/20261013000000_passkeys_and_review_push.sql` (run it in the Supabase
SQL editor) and the Worker secret `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API keys → the
service role / secret key). The Worker uses it only for the passkey and reminder tables and for making a one-time
sign-in; it is never sent to the app.

- **Passkeys** (Account): sign in with Face ID, a fingerprint or the device's PIN. A passkey is offered in the email
  field's suggestions and by "Sign in with a passkey". Signed in, Account lists them with Add a passkey and Remove.
  The Worker makes the challenges and verifies both registration (`register-begin`, `register-finish`) and sign-in
  (`begin`, `finish`) with SimpleWebAuthn, then returns a one-time sign-in; no email is sent. Passkeys added before the
  server verified registration must be added again. Passkeys belong to the site they were made on.
- **Review reminders with Noesis closed**: generate keys once with `npx web-push generate-vapid-keys`, then add the
  Worker variable `VAPID_PUBLIC_KEY`, and the secrets `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (for example
  `mailto:you@example.com`). `wrangler.jsonc` runs the Worker every 15 minutes (`triggers.crons`); it sends one
  plain push ("Review cards are ready.") to each device whose next card has come due, at most once a day. Turn on
  Settings → Notifications → Review reminders while signed in, in the installed app.

### Noesis Plus and Noema's allowance

Everyone signed in may ask Noema 15 times a month; Noesis Plus ($5.99 a month or $49.99 a year, the first 7 days
free) raises that to 300. Every AI route counts one use (`takeNoema` in `src/workerPlus.ts`, called by `guardAi`).
Prices, the free week and the two allowances are fixed in `workerPlus.ts`; the app reads them from `GET /api/plus`.
Until the first step below is done Noema refuses to answer, and until the rest are Subscribe says subscriptions aren't
available yet.

1. Apply `supabase/migrations/20261029000000_noesis_plus.sql` (tables `noesis_plus`, `noesis_noema_use` and the
   counting function, callable only with the service role). `SUPABASE_SERVICE_ROLE_KEY` must already be a Worker secret.
2. In Stripe, add a webhook endpoint `https://<your site>/api/plus/webhook` for `checkout.session.completed`,
   `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`.
3. Add the Worker secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` (the endpoint's signing secret).
4. In Stripe's settings, turn on the customer portal (Billing > Customer portal) so "Manage subscription" can change
   the plan, the card or cancel.

The owner's accounts have Plus without paying: the Worker secret `NOESIS_OWNERS` lists their sign-in addresses,
comma-separated (a secret, so no address is in this public repository), and an address counts once Supabase says it
was confirmed (`isOwner`). Settings then shows Noesis Plus as Included, with no subscription to manage.

No products need setting up in Stripe: checkout names "Noesis Plus" and its price itself. The first subscription on an
account gets the free week; a later one does not.

The Stripe account can also take the Proairetos Store's payments. Stripe sends every event to every endpoint, so
Noesis's checkouts and subscriptions carry `metadata.app = noesis-plus` (`PLUS_APP`) and the webhook ignores any event
without it.

### Device features (no setup)

- Reader: the screen stays on while a book is open (Settings → Reading → Keep the screen on); Listen shows the
  chapter and book on the lock screen with play, pause and next or previous chapter (Android and computers; on
  iPhone the built-in voice stops when the screen locks).
- Open with Noesis (computers, Chrome or Edge, installed app): EPUB, PDF, Kindle (DRM-free), Word, text, Markdown,
  web pages, FictionBook and CBZ files (`file_handlers`). Share into Noesis (Android, computers): files go through
  `POST /share` in the service worker to the ordinary import; shared words and links still become a note.
- Scanned PDFs: "Read this page's text" in the PDF toolbar reads a scanned page on the device (Tesseract; the
  worker, core and English data are copied into `dist/ocr/` by the build, about 7 MB fetched the first time).
  Keep it as a note, ask Noema about it, or copy it.
- Translate a selected passage on the device (Chrome's built-in Translator), from the reader's more menu.
- Pages cross-fade (View Transitions), unless motion is turned down. Reduce transparency and Increase contrast in
  the device's settings make panels solid and muted text stronger. Highlighting and grading a review card give a
  light tap (Android; iPhone with iOS 18 and later). Account and cloud syncs run one tab or window at a time.
