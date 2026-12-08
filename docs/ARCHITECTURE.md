# BADDIE architecture

How the store is put together, where the code came from, and how to connect a real database, file storage and email service. Read the [README](../README.md) first for what the site does and which parts are sample, and the [admin guide](ADMIN.md) for how the panel is used.

## 1. Principles

* **The server owns the truth.** Prices, stock, coupons, order totals and order status are decided on the server, inside a transaction. The browser only keeps the bag (product ids and quantities, never prices), a guest's wishlist hearts, recently viewed, quiz answers and the 3D quality tier.
* **One contract per outside thing.** The database (`Database`), uploaded files (`MediaStorage`) and outgoing email (`Mailer`) are three small interfaces. Everything else is plain code that receives them in a `Ctx`. Choosing a real database, a cloud bucket or an email provider means adding one class each (section 6); no page, service or admin screen changes.
* **Services hold the rules, pages and actions stay thin.** Everything the shop does (place an order, change a status, invite a colleague, adjust stock) is a function in `src/server/services` that takes `(ctx, ...)`. Server Actions and route handlers only read the form, call a service and refresh the page. The services are tested against an in-memory database and a controllable clock, so the rules are checked without a browser.
* **Check on the server, every time.** `src/proxy.ts` is only a quick "are you signed in at all" gate. Every admin page, Server Action and route handler checks the session and the role itself (section 7).
* **Dynamic by design.** The store layout is `force-dynamic`: the catalogue, settings and content are read for each request, so an edit in the admin panel shows on the shop at once, and nothing private is ever cached or shared.
* **3D is an enhancement.** Every 3D scene has a picture standing in for it (a studio render or a vector drawing of the same bottle), loads lazily, and drops to that picture on devices that cannot or should not run WebGL.
* **No dark patterns around trust.** Sample content is labelled, the panel flags template legal text until someone ticks it off, and nothing pretends to take a payment.

## 2. Where the code came from: the ToyTale reuse map

BADDIE was started from the structure of ToyTale (a sibling Next.js store) and given its own look, catalogue, 3D and unboxing. The brief asked for roughly 60 to 70% of ToyTale's suitable code to be reused without its look. This is what was measured; the method is in `scripts/reuse-report.py` and reproducible with `python3 scripts/reuse-report.py <toytale>/src src` (it only reads both repositories).

**Method.** For every BADDIE source file (`.ts`, `.tsx`, `.css`), find its counterpart in ToyTale (same path, else same file name; generic names like `page.tsx` only match on the same path), then count how many of its non-trivial lines (trimmed, blank and bracket-only lines ignored) also appear in that counterpart. It is a strict, line-for-line measure: renaming a variable or changing a class name counts as a change.

**Result, now that the server layer and admin panel exist.**

| | |
| --- | --- |
| BADDIE source | 355 files, 25,211 lines |
| Lines identical to the matching ToyTale file | 2,652 (**10.5%**) |
| Files carried over (70% or more of lines unchanged) | 18 |
| Files adapted (30 to 70% unchanged) | 40 |
| Files rewritten (under 30% unchanged, but with a ToyTale ancestor) | 57 |
| Files with no ToyTale counterpart | 240 |
| ToyTale's plumbing (hooks, lib, store, ui, shell, types): lines still present at the same path | 1,414 of 4,967 (28%); 34 of 75 files keep 30% or more |

By area, the share of BADDIE's lines that are verbatim from ToyTale:

| Area | Files | Lines | Verbatim | Share |
| --- | ---: | ---: | ---: | ---: |
| `hooks` | 6 | 106 | 74 | 70% |
| `store` | 3 | 186 | 126 | 68% |
| `components/ui` | 8 | 258 | 141 | 55% |
| `components/shell` | 14 | 1,496 | 725 | 48% |
| `lib` | 34 | 1,293 | 368 | 28% |
| `components/shop` | 3 | 414 | 114 | 28% |
| `components/storefront` | 16 | 689 | 167 | 24% |
| `components/cart`, `checkout` | 5 | 725 | 150 | 21% |
| `data` | 7 | 358 | 68 | 19% |
| `components/orders` | 3 | 498 | 54 | 11% |
| `app` (routes, layouts, CSS, Server Actions) | 135 | 7,591 | 528 | 7% |
| `components/product` | 12 | 830 | 57 | 7% |
| `components/home`, `pages` | 9 | 622 | 38 | 6% |
| `components/account` | 9 | 829 | 15 | 2% |
| `components/admin` | 12 | 1,208 | 13 | 1% |
| `server` | 58 | 5,911 | 25 | 0% |
| `components/three`, `unbox`, `brand` | 15 | 1,910 | 6 | 0% |

*These figures were measured before the PostgreSQL adapter was added. Four files and roughly 700 lines have been added to `src` since, all of them with no ToyTale counterpart, so the share is now about 10.2%.*

**Reading it honestly.** The reusable plumbing (hooks, stores, UI primitives, the shell) is 48 to 70% verbatim, which is the "suitable code" the brief meant. The overall figure is far below the 60 to 70% target, and it fell from 25% to 10.5% when the real backend was added, because that work has no ToyTale counterpart at all: the codebase grew by about 12,000 lines (13,141 to 25,211), almost all of it the `server` layer (data model, adapters, auth, services), the admin panel, real accounts and orders, and the dynamic catalogue. The look was also to be new, so every visual component was restyled, which changes most lines, and the 3D bottles, box and unboxing are new. About a third of BADDIE's files (115 of 355) have a ToyTale ancestor. Before the server layer was added, the storefront alone measured 25% (3,310 of 13,141 lines).

## 3. Application structure

```
src/app/
  layout.tsx             fonts, metadata and the boot script (reduced-motion and intro flags)
  (store)/               every customer page and its Server Actions; its layout reads the catalogue and the signed-in
                         shopper and wraps pages in <Shell>
  (admin)/admin/
    (auth)/              sign in, forgot / reset password, change password (no sidebar)
    (panel)/             every screen behind the sidebar; each page and action names the permission it needs
    (print)/             the packing slip
  api/contact, api/newsletter   public forms (validated, rate limited, same-origin only)
  api/admin/             uploads and downloads for the panel (staff session + permission + same-origin)
  media/[...key]/        serves uploaded pictures from the local storage driver
  (qa)/qa/               product-render pipeline routes; notFound() unless NEXT_PUBLIC_QA=1
  not-found.tsx, global-error.tsx, sitemap.ts, robots.ts
src/proxy.ts             optimistic sign-in gate for /admin
```

* **Shell** (`components/shell`): floating pill header with mega menus and live search, the announcement bar above it, full-screen menu overlay, bag drawer, footer, toasts, smooth scrolling (Lenis), page curtain, scroll reveals (GSAP ScrollTrigger), custom cursor and the intro loader.
* **Header spacing.** `SiteHeader` renders a `--header-h` spacer under the fixed header on every route except `FULL_BLEED_ROUTES` (`/` and `/unbox`, whose first screen slides under it). `--header-h` is the pill's own height plus `--bar-h`, the height of the announcement bar when it is showing (0 otherwise). `PageIntro` cancels the spacer with a negative margin so its tinted band runs up behind the header.
* **The announcement bar** is read from settings. Closing it stores a fingerprint of the message in the `bd_announce` cookie, which the server reads, so a closed bar never flashes back on the next page; changing the message changes the fingerprint and shows it again. Placeholders such as `{{freeShippingThreshold}}` are filled in at render time from the same settings.
* **Calm routes** (`CALM_ROUTES`: bag, checkout, confirmation, tracking, account, auth) skip the page curtain, custom cursor and smooth scrolling, because people are filling in forms.
* **Dynamic pages.** `/product/[slug]` and `/collections/[id]` are rendered per request; an unknown slug, a draft or an archived product answers 404.
* **Search params.** The shop reads and writes its filters from the URL, so every filtered view is linkable. Pages that call `useSearchParams` are wrapped in `<Suspense>`.
* **Next.js 16 specifics.** `params`, `searchParams`, `cookies()` and `headers()` are async. Server Actions are POSTs with a built-in origin check. After a mutation an action calls `refresh()`; `redirect()` is called outside any `try`/`catch`. A `"use server"` file may export only async functions, so shared schemas and parsers live in plain modules (`src/server/web/*-form.ts`).

## 4. Data model

Defined once, as plain TypeScript, in `src/server/db/schema.ts`. Each interface becomes one table or collection in a real database. Conventions: ids are strings, money is whole PKR, dates are ISO-8601 strings, optional values are `null` (never `undefined`) so they survive JSON and SQL alike.

| Collection | Holds |
| --- | --- |
| `staff` | Admin accounts: email, name, role (`owner`, `manager`, `support`), password hash, disabled flag |
| `customers` | Shopper accounts: email, hashed password, verified-at, saved addresses, wishlist, newsletter flag |
| `sessions` | Open sign-ins for both kinds: SHA-256 of the cookie token, idle and absolute expiry, address and browser |
| `tokens` | One-time links (password reset, email verification), stored hashed, single use |
| `rateLimits` | Counters for sign-in lockouts and for the contact, registration and reset limits |
| `audit` | Who did what and when, plus sign-ins and failures |
| `products` | Everything about a fragrance or set: status (`active`, `draft`, `archived`), line, notes, price and optional sale price, sizes with their own stock, colours, pictures, badges, set contents |
| `collections`, `categories` | The groupings on the home page, in the menus and on `/collections`; each can be switched off |
| `stockMovements` | Every change to a stock count with before, after, reason and who |
| `orders` | Each order with its lines as sold (name, size, unit price at the time), totals, shipping address, payment method and status, status timeline, courier tracking, internal notes |
| `coupons` | Code, type (percentage, fixed, free standard delivery), minimum spend, cap, dates, usage limit and count, "show on the home page" |
| `messages`, `subscribers` | Contact-form messages and newsletter sign-ups |
| `testimonials`, `faq`, `pages` | Editable content; policy pages are lists of sections |
| `settings` | One record (`store`): contact details, delivery options, the wording of the way to pay (cash on delivery), free-delivery threshold, announcement bar, principles, home page picks, the five site photographs (`photos`, each a picture in the storage with its alt text and size; a place left empty is left out of the page), socials, return window, low-stock level, ordering on or off |
| `outbox` | Emails the shop would have sent (shown in the panel until a mail provider is connected) |
| `media` | Records of the pictures in the storage: the ones the import put there and the ones uploaded in the panel |
| `counters` | Named counters; the order number comes from one (starts at `BD-10241`) |

* **Unique fields** (`UNIQUE_FIELDS`): staff and customer email, session and token hash, product slug, coupon code, order number, subscriber email. An adapter must enforce these and throw `UniqueViolation`.
* **Taxonomy** (scent families, moods, genders, concentrations, the five product lines and the size ladder) is code, in `src/data/catalog/`; products refer to it by id. The views the storefront uses (`ProductSummary` for cards and lists, `ProductDetail` for the product page) are derived from the records by `src/server/catalog`, and reach client components through `CatalogProvider` as a public view with no internal fields.
* **Sets** carry `contains: [{ id, qty, size }]`; the product page shows what is inside and what it would cost separately. **Sizes** are variant options with a `priceDelta` and their own stock; the product's stock is their sum.
* **Orders keep what was sold.** A line stores the name, size and unit price at the time, so later edits to a product never rewrite history. `toPublicOrder` removes internal notes, the customer id, the coupon id, the address the order came from and staff names before an order is sent to a browser.
* **Where the data comes from: the import.** The running site has no data of its own: every record it shows comes from the database and every picture from the picture storage. A new shop is filled once by `npm run migrate` (`scripts/migrate.ts`, which calls `importStarterShop` in `migration/import.ts`). It first checks that every picture in `migration/images/` is present and valid (listing all the problems at once), uploads them to the configured storage (the local folder or Cloudinary; four at a time, three attempts each), and then writes the starting records from `migration/data/` (the sample catalogue, coupons, FAQ, testimonials flagged as samples, template policy pages, default settings, the five site photographs, the order counter and the `media` records) in **one transaction**, each record pointing at the address the storage gave its picture. If a picture cannot be uploaded nothing is written, and running the import again finishes the job.

  It only fills an **empty** shop: it stops if its marker (the `starter-import` counter) exists or any content collection has records, so it can never overwrite what the owner edited and never brings back what the owner deleted; two imports at the same moment make one shop (the second finds the first's records inside its own transaction and stops); settings an owner saved before the import are kept, field by field. A shop an earlier version filled (pictures named like `/products/red-flag.png`) is **repaired** instead: the pictures are uploaded, the product records are rewritten to the stored addresses and the site photographs are added to the settings (an empty `photos` object means the owner removed them on purpose, so they are not put back).

  Nothing under `src/` imports `migration/` (`tests/migration/no-static-data.test.ts` fails if one does, or if a picture folder, a `/products/...` or `/images/...` address, or a starter-data module comes back into `src/`). On **Vercel** the production build runs the import first (`npm run build` is `scripts/migrate.ts --on-build` and then `next build`): `migration/preflight.ts` checks the environment (`DB_DRIVER=postgres`, a usable `DATABASE_URL`, `STORAGE_DRIVER=cloudinary`, a valid `CLOUDINARY_URL`, an `AUTH_SECRET` of 32+ characters), and when something is wrong the build stops with the list, so the previous deployment stays online. Preview builds skip the import unless `MIGRATE_ON_BUILD=1`; `npm run dev` runs it only for the local file database. **What is still code, on purpose:** the vocabulary (`src/data/catalog/`: scent families, moods, lines, concentrations, size templates; products refer to it by id), the menu structure (`src/data/nav.ts`), the address suggestions (`src/data/geo.ts`), the default values of the settings (`DEFAULT_SETTINGS`) and the editorial wording inside the About and Home pages.

## 5. Requests and state

**Reads.** Server components call the catalogue and settings services for each request. The store layout passes a public view of the catalogue and the signed-in shopper to client components through `CatalogProvider` and `ShopperProvider`, so cards, search, the cart and the unboxing all read one source.

**Writes.** A form posts to a Server Action. The action parses the form with a Zod schema, calls a service (which takes `ctx` and, for staff, an `actor`), and returns a `FormState` (`ok`, `message`, `error`, `fieldErrors`, the values to keep, and never a password) or redirects. Services return a result object rather than throwing for expected failures ("that coupon has ended", "only 2 left"), and run their writes inside `db.transaction`, which is what makes order placement and stock safe.

**Browser state.** The only things kept in the browser are zustand stores persisted to `localStorage` with versioned keys:

| Store | Key | Holds |
| --- | --- | --- |
| `useCartStore` | `baddie-cart-v2` | lines (product, size, quantity), the coupon the shopper applied, delivery choice, gift wrap and note |
| `useWishlistStore` and friends | `baddie-wishlist-v1`, `-recent-v1`, `-quiz-v1` | a guest's wishlist, recently viewed, quiz answers. When someone signs in, the guest list is merged into the account; while signed in every tap is also saved on the server; signing out clears the local copy |
| `usePerfStore` | `sessionStorage: baddie-quality` | the 3D quality tier |

Rules the code relies on:

* **Gate anything derived from storage behind `useHydrated()`.** The server renders the empty state; the client fills it in after mount, so there is no hydration mismatch.
* **Selectors must return stable references.** Never `.map()` or `.filter()` inside a zustand selector; select the raw slice and derive in the component.
* **Prices are never trusted from the browser.** A stored cart line holds ids and a quantity. Checkout recomputes every line, the coupon, delivery and the total from the database (`lib/commerce/pricing.ts` is shared by the browser, for display, and the server, for the real thing). It refuses the order, with a message, if the total the shopper was shown is no longer right, or if a coupon has ended or an item has sold out in the meantime.

## 6. Choosing a database, storage and email

Nothing in the app knows where data lives; it only calls three interfaces, each with a development adapter and a memory adapter for tests. The database has a PostgreSQL adapter (6.1, the one for Supabase) and file storage has a Cloudinary adapter (6.2); email still has only its development adapter. Section 6.5 is the step-by-step for connecting Supabase and Cloudinary.

### 6.1 The database (`src/server/db/types.ts`)

```ts
interface Database {
  get(collection, id)                      find(collection, { where, sort, limit, offset })
  findOne(collection, where)               count(collection, where?)
  insert(collection, record)               update(collection, id, patch)      upsert(collection, record)
  delete(collection, id)                   deleteWhere(collection, where)     increment(name, by?)
  transaction(fn)                          driver                              reset?()   // tests only
}
```

What an adapter must guarantee:

1. **`transaction` is atomic and serial.** Either every write in the callback is stored, or (if it throws) none is. Two transactions never interleave, so "read the stock, then subtract" inside one is safe. This is what protects stock and the order counter.
2. **Unique fields** in `UNIQUE_FIELDS` are enforced on `insert`, `update` and `upsert`, by rejecting with `UniqueViolation`.
3. **Reads return copies**, and `find` supports equality, `in`, `ne` and range (`gt`, `gte`, `lt`, `lte`) filters on top-level fields, sorting (several keys) and paging.
4. **`increment`** adds to a named counter, creating it at 0, and returns the new value, atomically.

**Which database.** PostgreSQL, hosted, and the adapter for it is built (`postgres.ts`). Supabase is the setup it was written and tested for; Neon, Vercel Postgres or any other PostgreSQL works the same way. The data is relational (orders point at customers, products and coupons), and the rules that matter most are what SQL does well: placing an order has to take stock, use up a coupon and take the next order number together or not at all (a transaction); emails, slugs, coupon codes and order numbers must be unique (unique indexes); and order numbers need an atomic counter. Sessions, rate limits, the audit log and the outbox are plain tables. MongoDB can do all of it, but it needs a replica set for transactions and brings no benefit here, because nothing in the shop is unstructured. SQLite (or Turso) is fine for one small shop on one server, but a hosted Postgres is the safer default if the shop grows or runs on a serverless host. Until `DB_DRIVER=postgres` is set, the shop runs on the JSON-file adapter.

**The PostgreSQL adapter** (`src/server/db/postgres.ts`; the settings are read in `postgres-config.ts`, the connections made in `postgres-pool.ts`).

* *Layout.* One table per collection (`orders`, `stock_movements`, ...) in a schema of its own, `baddie` by default (`DATABASE_SCHEMA`; `public`, `information_schema` and `pg_*` are refused). Each table has `id text primary key`, `seq bigint generated always as identity` (the order records were added, so unsorted reads and ties come back as the other adapters give them) and `data jsonb` (the record). The eight `UNIQUE_FIELDS` are real unique indexes on `data->>'field'`, and the five lookups the services make constantly are indexed (orders by customer, sessions and tokens by subject, stock movements by product, products by status). A `meta` table holds `schema_version`; a database written by a newer version is refused instead of guessed at.
* *Starting up.* The first use creates the schema, tables and indexes (guarded by an advisory lock and a check that they are not already there, so several servers starting together are safe), then the shop creates the first owner from `ADMIN_*`, exactly as on the file database. The tables stay empty until the import has run (4, "Where the data comes from"); a shop with no products renders (empty lists) rather than failing. A build needs no database for the pages themselves (every page is rendered on request), but a Vercel production build connects to run the import.
* *Transactions.* `transaction(fn)` runs on one connection and first takes one database-wide advisory lock (`pg_advisory_xact_lock`, with a 20-second `lock_timeout`), so transactions never interleave, even across many server instances. That is the guarantee "read the stock, then subtract" relies on. A single statement outside a transaction is atomic on its own. `insert` uses `ON CONFLICT DO NOTHING` and then reports which unique field clashed, so a duplicate does not spoil the transaction it is in, as with the other adapters. `increment` is one `INSERT ... ON CONFLICT DO UPDATE`. `update` merges the patch into the stored record in one statement (a field set to `undefined` is removed).
* *Queries.* Field names are checked against a plain-name pattern and written into the SQL (so an index on the same expression can be used); every value is a bound parameter, never part of the SQL text. Strings sort and range-compare by character code (`COLLATE "C"`), as in the other adapters. The two things `jsonb` refuses, the NUL character and half an emoji, are dropped or replaced instead of failing a request.
* *Safety.* Row-level security is on for every table and everything is revoked from Supabase's `anon` and `authenticated` roles, and the schema is not `public`, so the tables are not reachable through Supabase's web API even with the public keys. The shop connects as the database owner, from its own server only. Errors that whoever set it up needs to see (wrong password, unreachable server, a placeholder left in the address) are put in plain words and never repeat the address or the password.

**What `jsonb` changes for the code.** PostgreSQL does not keep the order of an object's keys (it stores them shorter name first); arrays keep theirs. A record read back therefore has its keys in another order than the one a form builds, so **nothing may compare records by their JSON text**. Three places did: the "what changed" lists the audit log keeps for products, collections, categories and settings, and the delivery item of the setup checklist, which showed as done on a fresh shop. They now use `sameValue` (`src/lib/same-value.ts`). `tests/server/key-order.test.ts` runs them on a database that hands records back in PostgreSQL's key order, and `TEST_DB=jsonb-order npm test` does that for the whole suite, so a new comparison of that kind fails a test without needing a server.

**Connecting to Supabase.** Use the **Transaction pooler** address (port 6543). It works over IPv4 (the direct address, `db.<ref>.supabase.co`, is IPv6-only), allows many short-lived connections and suits serverless hosting. In that mode the adapter uses only what the pooler supports: no named prepared statements, no session settings, only `SET LOCAL` inside a transaction. Each server process keeps at most `DATABASE_POOL_MAX` connections (default 5), so with many serverless instances keep instances times pool size within what the plan allows. The connection is encrypted by default. Supabase's pooler uses a certificate authority that Node does not know, so the server's identity is not checked unless `DATABASE_CA_CERT` is given (or `DATABASE_SSL=verify` for a database with a publicly trusted certificate). The shop does not use Supabase's `anon` or service-role keys, and they should not be put in its environment.

**Checking a database.** `npm run db:check` reads the same settings, connects, builds a throw-away schema of its own, runs the behaviours the shop depends on (unique emails, all-or-nothing transactions, no lost updates when several things write at once, order numbers that never repeat) and drops the schema again. It never touches the shop's own tables and prints neither the address nor the password.

*What was and was not checked.* The adapter passes the contract suite that the memory and file adapters pass (filters, sorting, paging, unique fields, rollbacks, concurrent writers) on an in-process PostgreSQL (PGlite, always on in `npm test`) and on a real PostgreSQL 16 server (set `TEST_DATABASE_URL`); a test that drives it and the memory adapter side by side through random operations finds no difference; the whole unit suite passes on real PostgreSQL 16 with `TEST_DB=postgres` (each test gets a schema of its own; that run found the key-order problem above); and `scripts/e2e-postgres.py` ran against a production build on PostgreSQL 16 filled by the import: owner sign-in, a cash-on-delivery order that took stock off the shelf, its handling in the admin panel, a settings change, and a restart that kept everything. **It has not been run against Supabase itself**, because none was reachable from where it was built. What that leaves open is what only the real service shows: the pooler and certificate settings, whether your host can reach it, and the plan's connection limits. `npm run db:check` against your project is the first thing to run (6.5).

**To add another database** (MongoDB, say):

1. Implement the interface in `src/server/db/<name>.ts`, mapping each collection in `COLLECTION_NAMES` to a table or collection, with real unique indexes on the `UNIQUE_FIELDS`. Normal indexes go where you filter: orders by `customerId`, `status`, `createdAt` and `number`; products by `status`, `slug`, `line`; `stockMovements` and `audit` by `at`; `sessions` and `tokens` by subject. Sessions and rate-limit rows should also be purged when they expire.
2. Use the database's own transaction and make `increment` a single atomic statement (a sequence or `$inc`). MongoDB needs a replica set for transactions.
3. Add the adapter to the contract suite in `tests/server/db.test.ts`: one line, `contract("name", async () => ({ db, cleanup }))`, next to `memory`, `file` and `postgres`. The same behaviours are then required of it, including unique fields, filters, sorting, paging and atomic rollback.
4. Add a branch for it in `createDatabase` in `src/server/context.ts` and select it with `DB_DRIVER=<name>`. Put the connection string in the environment, not in code.
5. Run the browser suites (`docs/ADMIN.md`, section 6) against a staging copy.

A shop that already holds real orders in `.data/db.json` would need them moved across with a small one-off script that reads the file (a plain object of collections) and `insert`s every record through the new adapter. That script is not written: a new shop starts empty and does not need it.

A few screens do their filtering or totals in application code, which is fine for thousands of orders and should move into queries as the shop grows: `listCustomerOrders` filters by email in memory (add a lower-cased email column or index to the orders table), and the admin order search, the customer search and the dashboard figures read lists and count them (use `count` with filters, grouped queries, or a materialised daily-sales table).

### 6.2 File storage (`src/server/storage/`)

```ts
interface MediaStorage { driver; publicBase; put(key, data); get(key); delete(key); urlFor(key) }
```

Product and collection pictures are uploaded in the panel, checked by their content (PNG, JPEG, WebP or GIF, at most 5 MB, never SVG), given a random key such as `2026/12/k3j2h1x9.png` and stored through `put`. Pages use `urlFor(key)`, which is always `publicBase` plus the key. Keys are validated by `isSafeKey` before any driver sees them. `STORAGE_DRIVER` picks the driver:

* `local` (the default) writes under `<data dir>/uploads` and serves through `/media/[...key]`. It is for development and for one small server with a persistent disk.
* `cloudinary` keeps the pictures on [Cloudinary](https://cloudinary.com) and serves them from its CDN. Details below.
* `memory` is for the tests.

**Cloudinary** (`cloudinary.ts`). Set `STORAGE_DRIVER=cloudinary` and give it the account, either as the one line from the Cloudinary dashboard, `CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME`, or as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` (these win when both are set). `CLOUDINARY_FOLDER` (default `baddie`) is the folder the shop's pictures go in, so an account shared with other things stays tidy. A missing or odd value stops the server with a message that names the variable; the message never repeats the secret.

* `put` sends one signed `POST` to `https://api.cloudinary.com/v1_1/<cloud>/image/upload` with the file, the public id `<folder>/2026/12/k3j2h1x9` (Cloudinary adds the file type back in the address), a timestamp, the API key and a SHA-1 signature of those fields plus the secret. The secret itself is never sent. `allowed_formats` is part of the signed request, so Cloudinary itself refuses anything but the four image types, even if the shop's own check were bypassed.
* `urlFor` returns `https://res.cloudinary.com/<cloud>/image/upload/<folder>/<key>`: shoppers get the picture from Cloudinary's CDN and the app server is not in the way. Next.js optimises it like any other image, so `next.config.ts` allows exactly that account's address and nothing else on `res.cloudinary.com`. That list is fixed when the site is built, so **set the `CLOUDINARY_*` variables before `npm run build`**, not only when the server starts.
* `delete` calls the `destroy` endpoint, signed, with `invalidate` so the CDN forgets its copy. A picture that is already gone counts as deleted.
* `get` fetches the picture from the CDN. It exists for `/media/<key>` addresses saved earlier; new pictures are never served through it.
* When Cloudinary cannot be reached, is slow (30 seconds for an upload, 15 for anything else) or refuses a call, the panel says the picture "could not be saved to storage right now" (or "removed") and the real reason goes to the server log. A failed upload records nothing, and a picture whose file could not be removed keeps its record, so the same button works again later.
* The product form accepts a picture from the shop's own folders, from `/media/<key>`, or from the current driver's `publicBase`. Any other address (another site, another Cloudinary account or folder, `http`, a query string) is refused, because `next.config.ts` only allows the shop's own.

Switching drivers does not move files. Pictures uploaded earlier stay where they were saved, and a product that uses one keeps working only while that storage still serves it. On a new shop choose before uploading; otherwise upload the pictures again (the Pictures page lists what is there).

*What was and was not checked.* The calls follow Cloudinary's published REST documentation, and the signing code reproduces the worked examples in it exactly. The driver is covered by unit tests against a pretend Cloudinary that enforces account, API key, timestamp, signature and allowed file types the way the real service does, by a browser run against a real production build (the failure path: with no network the panel reports the problem in plain words and records nothing) and by mutation checks (twenty deliberate breakages, all caught). **It has not been run against a live Cloudinary account**, because none was available. `CLOUDINARY_LIVE=1 python3 scripts/e2e-cloudinary.py <url>` does the real round trip with your account: upload, thumbnail from Cloudinary, delete. The signature uses SHA-1, which every account accepts unless it was restricted to SHA-256 only; for such an account change `sha1` to `sha256` in `signCloudinaryParams` (also untested).

### 6.3 Email (`src/server/mail/index.ts`)

```ts
interface Mailer { driver; send({ to, subject, text, kind }) }
```

Order confirmations, status updates, verification and reset links and staff invitations all go through `send`. The `outbox` driver stores them and the owner reads them under Email outbox. For real delivery add a class (Resend, Postmark, SMTP, SES...) and select it with `MAIL_DRIVER`. Give the class `delivers = true`: every screen that says "we emailed you" (order confirmation, password reset, email confirmation, staff invitations) reads `ctx.mailer.delivers` and, while it is false, says what is true instead (nothing was delivered) and points to the Contact page or the Email outbox. The messages are plain text built in the services (`order-mail.ts`, `customers.ts`, `staff.ts`), with links made from `ctx.siteUrl`, so set `NEXT_PUBLIC_SITE_URL` to the real address. Keep the one-time link lifetimes (reset 1 hour, staff invitation 72 hours) in mind when choosing a provider's delivery delay.

### 6.4 Hosting checklist

* Set `AUTH_SECRET` (32 or more random characters), `NEXT_PUBLIC_SITE_URL`, and the first owner (`ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`, then remove the password).
* Set `TRUST_PROXY` to the number of proxies in front of the server (Vercel is detected), or per-address rate limits will see only the proxy's address.
* Leave `COOKIE_SECURE` unset in production: session cookies become HTTPS-only and use the `__Host-` prefix.
* The built-in file database and local uploads need a persistent, single-instance disk and are not for serverless hosts or more than one server. Use `DB_DRIVER=postgres` (6.1) for the data and `STORAGE_DRIVER=cloudinary` (6.2) for the pictures. `DB_DRIVER` and `DATABASE_URL` are read when the server runs (a build needs no database); the `CLOUDINARY_*` variables must be set for the build as well as for the running server.

* Keep the hosting region next to the database. Every page and every order makes several database round trips, so a database an ocean away adds seconds (a checkout took about 7 seconds with the functions in Washington and the database in Tokyo). `vercel.json` sets `"regions": ["hnd1"]` (Vercel Tokyo) because the shop's Supabase project is in `ap-northeast-1` (Tokyo). If the database moves, change both together.
* Back up the database, and keep the audit log.

### 6.5 Going live on Supabase and Cloudinary

The order matters: prove the two connections on your own computer first, then move the same settings to the host.

1. **Start with a separate Supabase project** (a free one is enough) that is only for trying the shop. Create the live one when this works. Nothing in the shop is lost by that: a new project starts empty and the import fills it.
2. **Copy the database address.** In Supabase: Project Settings, Database, Connection string, then choose **Transaction pooler** and copy the address (it has port 6543). It contains `[YOUR-PASSWORD]`: replace that, brackets included, with the database password (Database settings can reset it). If the password has `@ # / : %` or spaces in it, write them as `%40 %23 %2F %3A %25 %20`. The shop needs only this address: not the project URL, not the `anon` key and not the service-role key.
3. **Copy the Cloudinary line.** In Cloudinary: Settings, API Keys. The `CLOUDINARY_URL` value looks like `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`.
4. **Put them in `.env.local`** in the project folder (it is git-ignored, so it is never committed):

   ```
   DB_DRIVER=postgres
   DATABASE_URL=postgresql://postgres.PROJECTREF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres
   STORAGE_DRIVER=cloudinary
   CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME
   ADMIN_EMAIL=you@yourshop.com
   ADMIN_NAME=Your Name
   ADMIN_PASSWORD=a-long-passphrase-of-12-or-more-characters
   AUTH_SECRET=<the output of: openssl rand -base64 48>
   ```

5. **Check both connections**: `npm run db:check`, then `npm run storage:check`. Each prints PASS or FAIL per step, says in plain words what to fix, and never prints a password or secret. `db:check` works in a throw-away schema and removes it; `storage:check` uploads a one-pixel picture, reads it back and deletes it.
6. **Fill them and run the shop**: `npm run migrate -- --dry-run` (checks the pictures and says what it would do), `npm run migrate` (creates the tables in the `baddie` schema, uploads the 31 starting pictures to the `baddie` folder of Cloudinary's Media Library and writes the starting shop), then `npm run build && npm start`. The first start creates the owner from `ADMIN_*` (then take `ADMIN_PASSWORD` out of the settings). Sign in at `/admin`, upload a picture on a product (it appears in the `baddie` folder of Cloudinary's Media Library), place a test order and handle it. With the server running, `python3 scripts/e2e-postgres.py http://localhost:3000` does a short version of that for you, and `CLOUDINARY_LIVE=1 python3 scripts/e2e-cloudinary.py http://localhost:3000` does the real picture round trip.
7. **Move the same settings to the host** (Vercel or another), in its environment settings, never in the repository: `DB_DRIVER`, `DATABASE_URL` (Vercel's Supabase integration sets `POSTGRES_URL` instead, or `STORAGE_POSTGRES_URL` with a prefix; both are read), `STORAGE_DRIVER`, `CLOUDINARY_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, and `ADMIN_*` for the first deploy only. The `CLOUDINARY_*` variables must be there for the build too. `TRUST_PROXY` is detected on Vercel. Use the pooler address (6543), not the direct one. **On Vercel the production build runs the import itself**, so the first deploy fills the database and Cloudinary; if a setting is missing or wrong, the build stops, prints what to fix, and the version already online keeps running. If you used step 6 against the same database and Cloudinary account, the build finds the shop already filled and changes nothing.
8. **Backups.** Check what your Supabase plan keeps, and take your own copy of the `baddie` schema (`pg_dump --schema=baddie`) if that is not enough for you. Pictures live in Cloudinary and are not part of a database backup.
9. **If a password or key was ever pasted into a chat, an email or a commit, replace it** (Supabase: reset the database password; Cloudinary: generate a new API secret) and update the host's settings.

If `db:check` fails, its message names the cause. The usual ones: the `[YOUR-PASSWORD]` placeholder still in the address, a password with an unescaped special character, the direct address instead of the pooler (it is IPv6-only), or a host or network that cannot reach port 6543.

### 6.6 Payments (cash on delivery only)

Cash on delivery is the only way to pay. An order has a `paymentMethod` (always `cod`) and a `paymentStatus` (`unpaid`, `paid`, `refunded`); staff mark it paid, and delivering it does so automatically. `PaymentMethodId` is a union with one member and `StoreSettings.payment` a list with one entry, so a second method is added by extending both, not by rebuilding checkout; the server refuses any method it does not list. Databases saved while bank transfer existed are tidied when read: only the known methods are kept, the old bank details are dropped and never sent to a browser, and old orders still open. A card gateway would add a payment step after the order is created, a webhook that sets `paymentStatus`, and refund calls from the cancel flow (which today only records that a refund is due). Add a Content-Security-Policy with nonces at the same time (see `next.config.ts`).

## 7. Authentication, roles and the admin panel

* **Two kinds of account, kept apart.** `staff` and `customers` are different collections with different cookies (`baddie_admin`, `baddie_session`). A shopper's login can never open the panel.
* **Sessions are opaque.** The cookie is a random token; only its SHA-256 is stored, with an idle expiry and an absolute expiry (staff: 8 hours idle, 7 days total, 10 open at most; shoppers: 30 days idle, 90 total, 20 at most). Signing out, changing a password, switching an account off or changing a role revokes sessions on the server.
* **Passwords** are hashed with scrypt and a per-password salt. Minimum length 12 for staff and 8 for shoppers, and a short list of common passwords is refused.
* **Roles** (`src/server/auth/rbac.ts`): `owner`, `manager`, `support`, each a set of named permissions (`orders:update`, `products:write`, `settings:write`...). To add a capability, add it there, give it to the roles that should have it, and call the check where it is used.
* **Where checks happen.** `requireStaffPage(permission)` in `src/server/auth/dal.ts` at the top of every panel page; `adminAction(permission, run)` in `src/server/web/action.ts` wraps every Server Action and re-authorises on each call (an expired session or a lost permission gets a message, not a crash); `authorizeStaffRequest` guards route handlers and, for anything but a plain read, also requires the request to come from the site itself (`isSameOrigin`). The sidebar hides what a role cannot use, but that is only a courtesy.
* **Rate limits** live in the database (`rateLimits`), so they hold across restarts and servers: 5 failed sign-ins per email in 15 minutes lock that account for 15 minutes, 20 per address lock the address, and registration, password reset, the contact form and order tracking have their own limits.
* **The login answers are uniform.** A shopper who gives a wrong email or password, or an unknown email, sees the same message; password-reset requests say the same thing whether or not the address exists. The exceptions are deliberate: a staff member with the correct password on a disabled account is told so, and registration says when an address already has an account. Registration therefore reveals that an address is registered; the usual trade-off for a clear sign-up form, limited by the registration rate limits above. If you would rather not reveal it, `registerCustomer` in `src/server/services/customers.ts` is the one place to change (answer the same way, and email the existing account a "someone tried to register" note instead).
* **Audit.** Every change in the panel and every sign-in or failed attempt writes an `audit` row (who, what, when, from where). Entries cannot be edited from the panel.
* **The admin UI kit** is `src/components/admin` (`ui.tsx` for layout, cards, tables and badges; `forms.tsx` for fields, submit buttons and confirm-then-act buttons), with the shared form helpers in `src/server/web/form.ts` (`readForm`, `parse`, `text`, `whole`, `optionalWhole`, `flag`, `jsonField`...). One gotcha: a blank number field arrives as `""`, so use `optionalWhole` rather than wrapping `whole` in `.optional()`.

## 8. The 3D layer

* **Procedural, not downloaded.** Bottles (`Vial.tsx`, `Bottle.tsx`: roll-on, flacon, faceted, column, set carton) and the box (`Box.tsx`) are built in code from a `VialSpec` (shape, glass, liquid, cap, label text and colours), so there is one definition for the 3D model, the vector fallback (`VialArt`) and the studio render. No model files to download.
* **`LazyScene`** mounts a scene only when the device allows it, the section is near the viewport and the chunk has arrived; the poster stays underneath until the first frame is on screen. Scenes pause their render loop when off screen.
* **Quality tiers** (`lib/quality.ts`): `off`, `low`, `high`, picked from WebGL support, connection, pointer type, memory and cores, and forced with `?gfx=`. `PerformanceMonitor` in each scene downgrades a tier that stutters.
* **Hero composition.** On a wide stage the bottle sits to the right of the copy. On a tall one (tablet, phone) the page measures where the headline and buttons end and gives the scene that fraction (`copy`), and the bottle is sized to, and centred in, the space beneath it; as you scroll and the copy fades it rises to centre. The poster uses the same rule in CSS (`--copy-b`) so there is no jump when the scene loads.
* **Unboxing** (`UnboxingExperience.tsx`, `three/unbox-state.ts`): five scenes (the box, open it, the reveal, inspect, take it home). A scene is a set of target values (`shot`, `lid`, `lift`, `drop`, `shift`, `light`) that GSAP tweens; going back rewinds to the start of the scene first. Each fragrance has its own bottle, so `/unbox?p=<slug>` unboxes that one. The interior (satin, cradle, ribbon) is illustrated and the page says so.
* **Product renders** (`migration/images/products/<slug>.png`, 900 x 1200; the import uploads them to the picture storage) are screenshots of `/qa/render/<slug>` taken by `scripts/render-products.py` on a flat wash of the product's own colour, so they melt into the shop's tinted tiles. Run the dev server with `NEXT_PUBLIC_QA=1`, then the script, to regenerate one or all.

## 9. Design system

Light ivory (`--bg #f8f5ef`), warm black (`--fg #110e0c`) and one red (`--accent #d41f27`), with Bricolage Grotesque for display, Figtree for text and Instrument Serif italic for the "voice" lines. Tokens are in `@theme` in `src/app/globals.css` and become Tailwind utilities (`bg-surface`, `bg-paper-deep`, `text-accent-text`, `bg-flag`, `ring-fg/5`...).

Component classes: `.btn` (`-solid`, `-flag`, `-ghost`, `-sm`, `-lg`; pills), `.card` (rounded 1.75rem, soft shadow, hairline ring), `.chip`, `.field`, `.eyebrow`, `.micro`, `.lead`, `.voice`, `.display-*`, `.page-container`, `.section-y`, `.rise`.

Layout gotchas learnt the hard way:

* An implicit single-column CSS grid takes its width from its widest child, so a `nowrap` or scrolling child blows the page wider than a phone. Give such grids `grid-cols-1` or `grid-cols-[minmax(0,1fr)]`.
* A `lg:sticky` grid item needs `lg:self-start` or it stretches and never sticks.
* The `.grain` overlay is `position: fixed; inset: -50%`; in a full-page screenshot it tints only the top of the capture. It is not a layout bug.

## 10. Accessibility, SEO and security headers

* Landmarks and labelled sections, visible focus rings, keyboard-operable menus and dialogs (Tab is kept inside the menu overlay, bag drawer and quick view by `lib/focus.ts`), an `aria-live` toast region, form errors with `role="alert"`, and a text or image alternative wherever 3D carries information. The unboxing narrates each scene in text; the product page's 3D viewer sits beside the notes, sizes and description, which carry the same information. The order tracking timeline marks the current step with `aria-current="step"`.
* The admin panel's off-screen menu drawer on small screens is hidden from the tab order while closed, closes on Escape and when you navigate, and tables scroll sideways inside their own container rather than widening the page.
* `prefers-reduced-motion`: the boot script sets a `reduced` class and skips the intro; smooth scrolling, the page curtain, scroll reveals and the cursor are off; CSS animation and transition durations collapse; the bottle does not sway.
* `sitemap.ts` (all pages and the products that are on sale), `robots.ts`, canonical URLs, Open Graph metadata, Organization and WebSite JSON-LD on the home page, FAQPage on the FAQ, and Product data on product pages. The canonical origin comes from `NEXT_PUBLIC_SITE_URL`.
* `next.config.ts` sends `nosniff`, a strict referrer policy, `X-Frame-Options: SAMEORIGIN` and a `Permissions-Policy` with camera, microphone and location off on every page, and takes the `X-Powered-By` header away. The admin panel additionally gets `Cache-Control: private, no-store`, `X-Frame-Options: DENY` and `X-Robots-Tag: noindex`. The shopper pages that show one person's data (account, checkout, order tracking and confirmation) are rendered per request, which Next sends as `private, no-store`, and `robots.txt` keeps them, the sign-in and one-time-link pages and `/api` out of search engines. There is deliberately no Content-Security-Policy yet; add one with nonces when a payment provider is connected.

## 11. Verification

What was run, against a production build (`npm run build`, `next start`) in headless Chrome:

* `npm run typecheck` clean; `npm run lint` exits 0 with no errors and 25 warnings (section 12); `npm run build` passes with no warnings.
* `npm test`: 773 unit tests in 32 files (pricing, coupons, checkout rules and order numbers, order placement, cancellation and stock, cash on delivery, the database contract against the memory, file, in-process PostgreSQL and (when `TEST_DATABASE_URL` is set) real PostgreSQL adapters, the storage contract against the memory, file and Cloudinary adapters, sessions, passwords, lockouts, customer accounts, staff invitation and reset flows, every admin service, form parsing, **the import** (the picture files against what the records claim, a full import into local and into pretend-Cloudinary storage, the second run changing nothing, a failed upload writing nothing, two imports at once, repairing an older shop), **the environment check and the `npm run migrate` command** run as a separate process, **site photos**, and a guard that no static data or picture comes back into `src/`) all pass against the in-memory database with a controllable clock; 24 more need a database server and are skipped unless `TEST_DATABASE_URL` is set. The whole suite also passes with `TEST_DB=postgres` on a real PostgreSQL 16 server (794 tests, each in a schema of its own) and with `TEST_DB=jsonb-order` (794, records read back in PostgreSQL's key order).
* `scripts/e2e-flow.py`: a shopper's whole journey (add to bag, cash-on-delivery checkout, tracking, accounts and email verification, addresses, wishlist, discount codes, password reset, cancelling an order, all static pages, 404, contact form).
* `scripts/e2e-account.py`: what e2e-flow does not click through. The bag (quantity up, down, the ceiling of 10 or the stock, the floor of 1, the quantity surviving a reload, gift wrap and its 160-character note, removing a line, the empty bag); checkout field checks (a bad email, a bad phone number and a missing terms tick are refused on the field, then a corrected form places the order with its gift note); and every setting on the account page: details (name, phone, newsletter, an empty name refused), changing the password (wrong current, mismatch, too short, success, the old password dead and the new one working, a second browser signed out by the change), "log out of other devices" (a second browser is signed out, this one is not), saved addresses (add, the first is the default, make default, edit, "keep it" and delete, saved addresses offered and the default preselected at checkout) and deleting the account (refused without the tick or with a wrong password, then the login is gone while the order placed earlier can still be tracked).
* `scripts/e2e-search.py`: the search box (every popular-search chip, a scent-note suggestion, a fragrance suggestion, a search that finds nothing, the `/` and Escape keys) and the footer newsletter form.
* `scripts/e2e-admin.py`: every admin screen and workflow. Sign-in and the session cookie, inviting staff and the role limits, switching staff on and off, creating a product with a picture and putting it on sale, sale prices, stock adjustments, collections and categories, the whole order lifecycle (confirm, tracking, notes, delivered, paid, printing, an order with a coupon, cancel with restock), coupons end to end, customers, messages and newsletter export, FAQ, testimonials and policy page edits, settings (announcement bar, tagline, delivery fee, pausing orders), archive and delete rules, the audit log and outbox, and that signing out kills the session on the server.
* `scripts/e2e-security.py`: every admin route and download refuses a signed-out visitor, and support staff are refused what only managers and owners may do; sign-in and upload requests that come from another website (or with an opaque origin) are refused and create no session; a shopper's token opens nothing in the admin and the reverse; path traversal against `/media` and direct requests for `.env`, the data file, source and git files all fail; fake, oversized and non-form uploads are refused; markup in names, messages and FAQ text is shown as text and never runs, and `javascript:` links are refused; five wrong passwords lock a staff or shopper account (and only that account) even for the right password; response headers (no caching of the sign-in page, no framing, no sniffing, no `X-Powered-By`, camera and microphone off); the public catalogue carries no bank details; error answers carry no stack trace; and a copy of an old session cookie is dead after sign-out.
* `scripts/e2e-postgres.py`: a shop running on PostgreSQL (`DB_DRIVER=postgres`), against a production build on PostgreSQL 16: the sample fragrances stored by the import, a cash-on-delivery order, the owner signing in and handling it, a settings change recorded as exactly that change (12 checks), then, after restarting the server, that all of it is still there (6 checks).
* `scripts/e2e-images.py`: every picture on the home, shop, collection, product, story and unboxing pages (on a computer and on a phone) loads and comes from the picture storage, never from a file of the site itself; no page scrolls sideways on a phone; the Site photos card in the settings (a photograph replaced by an upload, removed so the pages leave the place out, put back from the uploads, each saved and shown at once); the Pictures page marks the pictures in use, offers to delete only the others, and a deleted picture stops being served (84 checks).
* `scripts/e2e-cloudinary.py`: pictures on Cloudinary. Without a real account it checks that the panel works and that a failed upload is reported in plain words and records nothing. Its live mode (`CLOUDINARY_LIVE=1`: upload, the thumbnail through Next's image optimiser, delete, gone from the CDN) has run against a pretend Cloudinary on this machine (8 checks), not against a real account.

**When the browser suites last ran.** After the last change (the import, and moving every record and picture out of the site's code), against fresh production builds, with the `migration/` folder hidden while the server ran:

* *File database and local pictures*, after an import into an empty data folder: `e2e-search.py` 15 of 15 (on two builds), `e2e-flow.py` 55 of 55, `e2e-security.py` 95 of 95, `e2e-images.py` 84 of 84, and `e2e-admin.py` 128 of 129 on its first run (the one failure was the script still assuming that only uploaded pictures are served from `/media`; the fixed script passed 129 of 129 in the next set-up).
* *PostgreSQL 16 and a pretend Cloudinary*: the production build was run the way Vercel runs it (`VERCEL=1 VERCEL_ENV=production npm run build`), so the import ran inside the build, against a stand-in for `api.cloudinary.com` and `res.cloudinary.com` on this machine over real HTTPS (it checks the signature, the timestamp and the allowed file types). It stored the 26 products and uploaded the 31 pictures; a second run changed nothing. Then `e2e-postgres.py` 12 of 12 and, after a real restart of the server, 6 of 6; `e2e-images.py` 84 of 84; `e2e-cloudinary.py` in live mode 8 of 8; `e2e-flow.py` 55 of 55; `e2e-admin.py` 129 of 129.
* An *empty* shop (nothing imported) opens every public page without a server error (the 404s are the policy and product pages that do not exist yet), and the import repairs an older shop copied from an earlier run (pictures named `/products/...`, no site photographs) in place; a second run changes nothing.
* A horizontal-overflow sweep of every storefront route and every admin screen at 390 px (phone) and 768 px (tablet): none. Visual review of the admin dashboard, orders, order page, products, add product, inventory, settings and audit log on desktop, and of the dashboard, orders and order page on a phone.
* The development server prints Next's image advisory ("detected as the LCP, add loading=eager") for a few product images; it does not appear in production builds.

What was **not** tested: real devices and real GPUs (WebGL ran on software rendering in headless Chrome, so frame rates and thermal behaviour are unmeasured), Safari and Firefox, screen readers, Lighthouse or other performance scores, load beyond the unit tests of the storage layer and the PostgreSQL adapter's concurrent-writer tests, deployment to a serverless host, and anything against a real Supabase project or a live Cloudinary account (the adapters and the import are built and were rehearsed against a real PostgreSQL 16 and a stand-in for Cloudinary, but neither real service was reachable from where they were built; the first deploy, or 6.5, is the first real check), a mail provider or a payment gateway (those adapters do not exist yet).

## 12. Known follow-ups

* **Connect the real services.** The PostgreSQL adapter (6.1) and the Cloudinary driver (6.2) are built and tested but have not yet run against a real Supabase project or Cloudinary account: do 6.5 first. The email service is still to choose (6.3). The import (4) fills a new shop with the starting data; a script that copies a shop that was edited on the file database, with its uploads, into PostgreSQL and Cloudinary is not written.
* **Two-factor sign-in** (TOTP) for staff, and a real payment flow, are not built.
* **25 lint warnings.** `eslint.config.mjs` downgrades three React Compiler rules from `eslint-plugin-react-hooks` (`immutability`, `refs`, `set-state-in-effect`) from errors to warnings, because the project does not use the React Compiler and its 3D and animation code writes to three.js and GSAP objects by design. By rule: 11 `immutability`, 6 `refs`, 8 `set-state-in-effect`. By file: `three/scenes/UnboxingScene.tsx` 7, `checkout/CheckoutPage.tsx` 4, `three/scenes/ProductViewerScene.tsx` 3, `unbox/UnboxingExperience.tsx` 2, `product/ProductGallery.tsx` 2, `product/QuickView.tsx` 2, `shop/ShopClient.tsx` 2, `three/Bottle.tsx` 1, `three/LazyScene.tsx` 1, `shopper/ShopperProvider.tsx` 1. Everything behaves correctly in the end-to-end runs, and moving these to state or `key` resets would clear the warnings.
* The brand photographs are 854 px wide (WhatsApp exports). Replace them with originals before using them full-bleed on large screens; the wordmark is a redraw and should be replaced with the real vector.
* The first image on a page could be marked `priority` for a better Largest Contentful Paint.
* No automated visual-regression tests, and the browser suites need a running server and Python Playwright, so they are not part of `npm test`.
