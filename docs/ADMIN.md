# BADDIE admin guide

How to run the shop from the admin panel, who can do what, and how the sign-in flow keeps strangers out. For how the code is organised see [ARCHITECTURE.md](ARCHITECTURE.md).

The panel lives at `/admin`. It is a separate area from the customer site with its own accounts: a shopper's login can never open it, and a staff login is not a shopper account.

## 1. First time: create the owner

There is deliberately **no public "set up the admin" page**. Anything reachable from the internet could be used by a stranger to claim the shop first. The first owner is created by someone who controls the server, in either of two ways:

```bash
npm run admin:create          # asks for email, name and password (typing is hidden)
```

or through the environment, once, at start-up (only when there are no staff yet):

```bash
ADMIN_EMAIL=you@yourshop.com ADMIN_NAME="Your Name" ADMIN_PASSWORD="a long passphrase" npm start
```

Remove `ADMIN_PASSWORD` from the environment afterwards. A staff password needs at least 12 characters and is refused if it is a very common one, a single repeated character, contains the person's email address or is just their first name.

Then sign in at `/admin`. The dashboard opens with a short "Before you open the doors" checklist: set the shop email, add a WhatsApp number (or leave it off), check the delivery fees, put a fragrance on sale and invite a second person.

### Other command-line helpers

```bash
npm run admin:list                     # every staff account, role and whether it is switched on
npm run admin:reset -- ana@shop.com    # choose a new password for an account (also switches it on and signs it out everywhere)
```

These are the recovery path when the only owner is locked out and email is not connected yet: whoever can run them already controls the server and its data. Each one is written to the audit log.

## 2. Roles

Every page, form and download is checked on the server against the person's role. Hiding a button is only a courtesy. Pages a role may not open answer "No access".

| | Owner | Manager | Support |
| --- | :---: | :---: | :---: |
| Dashboard | yes | yes | yes |
| Orders: view, update status, add tracking and notes | yes | yes | yes |
| Orders: take payment, cancel (with refund note) | yes | yes | no |
| Customers: view | yes | yes | yes |
| Customers: switch an account off or on | yes | yes | no |
| Messages (contact form inbox) | yes | yes | yes |
| Products, collections, categories, inventory | yes | yes | view only |
| Pictures (uploads) | yes | yes | no |
| Coupons | yes | yes | no |
| Newsletter list and CSV download | yes | yes | no |
| Testimonials, FAQ, policy pages | yes | yes | no |
| Settings (contact, delivery, payment, announcement bar, home page, social) | yes | no | no |
| Team (invite, change role, switch off, reset access) | yes | no | no |
| Audit log and the email outbox | yes | no | no |

The permission names live in `src/server/auth/rbac.ts`. To change who can do what, edit that one file.

Safeguards: nobody can change their own role or switch themselves off, there is always at least one active owner, and changing someone's role or switching them off signs them out at once.

## 3. The sign-in flow

1. **Sign in** at `/admin/login` with email and password. Asking for a page while signed out sends you to sign-in first and brings you back to that page afterwards (only to paths inside `/admin`, never to an address someone put in a link).
2. **Wrong details** always give the same answer ("That email and password do not match") whether or not the email exists. After **5 failed attempts for one email in 15 minutes** that account is locked for 15 minutes; **20 failures from one address** lock that address. Every attempt is in the audit log.
3. **A switched-off account** that gives the correct password is told it has been disabled, so the person knows to ask the owner. Open sessions of a switched-off account end immediately.
4. **Choosing your own password.** An account made by an invitation, or reset by an owner, has no usable password at all until its one-time link is opened and the person chooses one. Nobody else ever knows it, and until then the account can do nothing else.
5. **Forgot your password?** `/admin/forgot-password` emails a link valid for 1 hour. The page says the same thing whether or not the address has an account, so it cannot be used to find out who works here. Using a link signs the person out of every other device.
6. **Sessions.** The cookie holds a random token; the database keeps only its SHA-256 hash, so a leaked database cannot be replayed. A staff session ends after 8 hours without activity or 7 days in total; at most 10 are open at once. The cookie is `HttpOnly`, `SameSite=Lax` and, over HTTPS, `Secure` with the `__Host-` prefix. **Sign out** ends the session on the server, not only in the browser, so a copy of the old cookie is dead.
7. **Account page** (`/admin/account`): change your name, change your password (needs the current one; other sessions are signed out), see where you are signed in and sign out the others.

### Inviting a colleague

Team, then Invite someone: name, email and a role. The person gets an email with a link valid for 72 hours to choose a password. Until real email is connected, the link is shown once on screen after you invite (copy it and send it yourself) and the email itself is in the Outbox. An invitation link works once. To start someone over (lost access, left the company and came back), use **Reset access** on their page, which issues a fresh link and signs them out everywhere.

## 4. Day-to-day

**Orders.** The list filters by stage (to do, placed, confirmed, boxed, shipped, out for delivery, delivered, cancelled) and by payment, and searches number, name, email, phone, city and tracking number. An order page moves it along with a note the customer sees on their tracking page, optionally emails them, takes payment (cash on delivery: the order turns "Paid" by itself when you mark it delivered, or use "Mark as paid" once the money reaches you), adds courier tracking (a tracking link must start with `http://` or `https://`; anything else, such as `javascript:`, is refused), keeps private internal notes, prints a packing slip and resends the confirmation. Cancelling puts the stock back and records whether a refund is due.

**Products.** New products start as drafts and stay hidden until put on sale ("Hide" and "Publish" are one click in the list). Each has a name, optional web address, tagline, kind, line, gender, concentration, SKU, price and optional sale price, sizes with their own stock, notes (top, heart, base), colours for the bottle, badges, pictures (upload, reorder, alt text) and, for sets, what is inside. Archived products disappear from the shop but keep their order history; a product with orders cannot be deleted, only archived.

**Pictures** (owners and managers) is the library of every picture the shop uses, the starting ones the import stored as well as the ones you upload: a thumbnail, the size in pixels and bytes, where each picture is used (a product, or Site photos), and a Delete button that is offered only for a picture nothing uses. Uploads go where `STORAGE_DRIVER` says: this server's disk while developing, or Cloudinary (see ARCHITECTURE.md section 6.2). If the storage service cannot be reached, the panel says the picture could not be saved or removed right now and changes nothing, so try again in a moment.

**Inventory** shows stock size by size and flags anything at or below the low-stock level (5 to begin with, changed under Settings). Each size has its own form: add, remove or set a count, with a reason (new stock arrived, returned by a customer, damaged or lost, count correction) recorded in the stock history. A reason has to match the change, so "new stock arrived" cannot be used to take stock away.

**Collections and categories** are the groupings on the home page and in the menus. A collection or category can be switched off without deleting it.

**Coupons.** Percentage, fixed amount or free standard delivery; optional minimum spend, cap, start and end date, and a total usage limit. At most two coupons marked "On the home page" show in the offers strip. Codes are upper-case and unique. A coupon that customers have used cannot be deleted, only switched off, so old orders keep their history.

**Customers.** Search, open a profile to see orders and addresses, and switch an account off (their session ends at once). Passwords are never shown to anyone.

**Messages and newsletter.** Contact-form messages arrive in Messages (new, read, replied, archived) and a badge shows how many are new. Newsletter sign-ups can be downloaded as CSV.

**Content.** Testimonials (a quote flagged "sample" shows a "Sample" label on the shop until you untick it), the FAQ and the policy pages (shipping, returns, privacy, terms) are edited in plain text with simple formatting, and testimonials and FAQ entries can be moved up and down. The policy pages ship as template text and say so on the panel until you have had them checked and untick "template text".

**Settings** (owner only), one card per topic, each saved on its own and live on the shop straight away:

* **Shop and contact details**: shop name, tagline, a few words on what you sell, about text, email, phone, WhatsApp, address, opening hours.
* **Brand principles**: the short rules on the home page and the story page (up to six).
* **Announcement bar**: a bar above the header with a message and an optional link. Placeholders such as `{{freeShippingThreshold}}` are filled in from the settings, so the text never goes out of date. Visitors can close it; changing the message opens it again for them.
* **Delivery**: standard and express (fee, estimate, note) and the free-delivery threshold.
* **Payment**: cash on delivery is the only way to pay, so only its wording (name, one-line summary, details) can be changed here. Nothing is charged online.
* **Taking orders**: a switch to pause checkout, with your own message.
* **Returns and stock**: the return window in days and the low-stock level.
* **Home page**: the hero fragrance and the featured picks.
* **Site photos**: the five photographs around the shop (the home collage and manifesto, the story page, the unboxing). Upload a new one or choose from the pictures already in the library, and give each a short description for screen readers. A place you empty is simply left out of the page, and nothing is drawn in its place. Only pictures kept in the shop's own storage are accepted.
* **Social links**: Instagram, TikTok and YouTube (`https://` addresses only; empty ones are hidden).

**Audit log** (owner only) records who changed what, and every sign-in and failed attempt, newest first, with a search and filters. Entries cannot be edited or removed from the panel.

**Email outbox** (owner only) shows every email the shop would send (order confirmations, password resets, verification links, staff invitations). Until a mail provider is connected, nothing is sent; this is where to read them.

## 5. Security model in one page

* Passwords are hashed with scrypt and a per-password salt; never stored or logged in readable form. Staff need 12 characters, shoppers 8.
* The server checks the session and the role on every admin page, every form submission and every download. The small gate in `src/proxy.ts` only saves signed-out visitors a round trip; it is not the check.
* Forms are Server Actions, which Next.js already protects with an origin check. The routes under `/api/admin/` apply the same rule to every request that is not a plain read: one that comes from another site is refused.
* Uploaded pictures are checked by their content (PNG, JPEG, WebP or GIF only, 5 MB at most; SVG is refused because it can carry script) and stored under random names, on this server's disk or on Cloudinary when that is switched on.
* Sign-in, password reset, registration and the contact form are rate limited, and the counters live in the database, so they hold across restarts.
* Pages that show private data are rendered per request, never cached, and the admin is marked `noindex`.
* Order links in emails are signed; the tracking page also accepts an order number with the email or phone used at checkout.

What is not built yet, so you can decide: two-factor sign-in (TOTP), and sending real email (the outbox stands in).

## 6. Running the tests

Unit tests run in seconds against an in-memory database and a controllable clock:

```bash
npm test
```

The same tests can run on a real PostgreSQL server, each test in a schema of its own that is dropped afterwards (use a database you do not mind, such as a local one; not your live shop), and with records read back in PostgreSQL's key order, which needs no server:

```bash
TEST_DB=postgres TEST_DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/postgres npm test
TEST_DB=jsonb-order npm test
```

The import has its own tests, part of `npm test`: `tests/migration/` (the picture files against what the records claim, a full import into local and into pretend-Cloudinary storage, the second run changing nothing, a failed upload writing nothing, concurrent imports, repairing an older shop, the environment check, the `npm run migrate` command run as a separate process, and a guard that no static data or picture comes back into `src/`) and `tests/server/site-photos.test.ts`.

The browser suites drive a real Chrome through the whole shop and the whole panel. They need a running server (production build recommended) and Python Playwright (`pip install playwright`; they use the installed Google Chrome). The shop has no data of its own, so fill the throw-away data directory with the import first:

```bash
export BADDIE_DATA_DIR=/tmp/baddie-e2e ADMIN_EMAIL=owner@baddie.test ADMIN_NAME="Test Owner" \
  ADMIN_PASSWORD="correct horse battery staple" COOKIE_SECURE=0 AUTH_SECRET="$(openssl rand -base64 48)"
npm run migrate        # the starting shop and its pictures, into that directory
npm run build
npx next start -p 3100 &

export E2E_DATA_DIR=/tmp/baddie-e2e
python3 scripts/e2e-flow.py     http://localhost:3100    # a shopper's whole journey
python3 scripts/e2e-account.py  http://localhost:3100    # the bag, checkout field checks, every account setting
python3 scripts/e2e-admin.py    http://localhost:3100    # every admin screen and workflow
python3 scripts/e2e-security.py http://localhost:3100    # access control, forged requests, lockouts
python3 scripts/e2e-search.py   http://localhost:3100    # the search box and the newsletter form
python3 scripts/e2e-images.py   http://localhost:3100    # every picture loads from the storage; the Site photos editor
```

Use a throw-away data directory (as above), never your real one: the suites create products, orders, staff and coupons, and read the outbox file to follow emailed links. Each prints PASS/FAIL per step and exits non-zero on any failure.

The suites above also work against a shop on PostgreSQL: start the server with `DB_DRIVER=postgres`, a `DATABASE_URL` and a throw-away `DATABASE_SCHEMA` instead of `BADDIE_DATA_DIR`, and leave `E2E_DATA_DIR` unset (the scripts then read the emailed links from the admin panel's Email outbox page). Run `npm run migrate` against that schema first. `scripts/e2e-postgres.py` is a short check made for that setup: the imported data, a cash-on-delivery order, the owner handling it, a settings change, and (run again with `--after-restart` once the server has been restarted) that everything survived. Its header has the exact commands.

One more script, `scripts/e2e-cloudinary.py`, checks pictures on Cloudinary. It needs its own server, started and built with `STORAGE_DRIVER=cloudinary` and a `CLOUDINARY_URL` (the header of the script has the exact commands). With a made-up URL it checks that the panel works and that a failed upload is reported in plain words and records nothing; with your real one and `CLOUDINARY_LIVE=1` it uploads a small picture, checks that Cloudinary serves it, deletes it and checks that it is gone.
