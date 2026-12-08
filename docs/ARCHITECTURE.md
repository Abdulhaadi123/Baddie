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
| `settings` | One record (`store`): contact details, delivery options, the wording of the way to pay (cash on delivery), free-delivery threshold, announcement bar, principles, home page picks, socials, return window, low-stock level, ordering on or off |
| `outbox` | Emails the shop would have sent (shown in the panel until a mail provider is connected) |
| `media` | Records of uploaded pictures |
| `counters` | Named counters; the order number comes from one (starts at `BD-10241`) |

* **Unique fields** (`UNIQUE_FIELDS`): staff and customer email, session and token hash, product slug, coupon code, order number, subscriber email. An adapter must enforce these and throw `UniqueViolation`.
* **Taxonomy** (scent families, moods, genders, concentrations, the five product lines and the size ladder) is code, in `src/data/catalog/`; products refer to it by id. The views the storefront uses (`ProductSummary` for cards and lists, `ProductDetail` for the product page) are derived from the records by `src/server/catalog`, and reach client components through `CatalogProvider` as a public view with no internal fields.
* **Sets** carry `contains: [{ id, qty, size }]`; the product page shows what is inside and what it would cost separately. **Sizes** are variant options with a `priceDelta` and their own stock; the product's stock is their sum.
* **Orders keep what was sold.** A line stores the name, size and unit price at the time, so later edits to a product never rewrite history. `toPublicOrder` removes internal notes, the customer id, the coupon id, the address the order came from and staff names before an order is sent to a browser.
* **Seeding.** `seedDatabase` fills an empty database once, in one transaction, and does nothing if settings already exist, so it can never overwrite an edited shop. The starting data (the sample catalogue, coupons, FAQ, testimonials flagged as samples, template policy pages, default settings) is in `src/server/seed/`.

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

This is the part waiting on your choices. Nothing in the app knows where data lives; it only calls three interfaces, each with a development adapter and a memory adapter for tests. File storage also has a Cloudinary adapter (6.2); the database and email still have only their development adapters.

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

**Which database.** PostgreSQL is the best fit for this shop, hosted (Neon, Supabase and Vercel Postgres all work). The data is relational (orders point at customers, products and coupons), and the rules that matter most are what SQL does well: placing an order has to take stock, use up a coupon and take the next order number together or not at all (a transaction); emails, slugs, coupon codes and order numbers must be unique (unique indexes); and order numbers need an atomic counter (a sequence). Sessions, rate limits, the audit log and the outbox are plain tables. MongoDB can do all of it, but it needs a replica set for transactions and brings no benefit here, because nothing in the shop is unstructured. SQLite (or Turso) is fine for one small shop on one server, but a hosted Postgres is the safer default if the shop grows or runs on a serverless host. No real database is connected yet: the shop runs on the JSON-file adapter until one is.

To add one (for example Postgres or MongoDB):

1. Implement the interface in `src/server/db/<name>.ts`. Map each collection in `COLLECTION_NAMES` to a table or collection. The simplest correct start is one table per collection with the id as primary key and the record as `jsonb` (or one MongoDB collection per name), with real unique indexes on the `UNIQUE_FIELDS`. Add normal indexes where you will filter: orders by `customerId`, `status`, `createdAt` and `number`; products by `status`, `slug`, `line`; `stockMovements` and `audit` by `at`; `sessions` and `tokens` by subject; sessions and rate-limit rows should also be purged when they expire.
2. Use the database's own transaction (Postgres: a transaction at `SERIALIZABLE`, or `SELECT ... FOR UPDATE` on the product rows; MongoDB: a session transaction, which needs a replica set) and make `increment` a single atomic statement (a sequence or `$inc`).
3. Add the adapter to the contract suite in `tests/server/db.test.ts`: one line, `contract("postgres", async () => ({ db, cleanup }))`, next to `memory` and `file`. The same behaviours are then required of it, including unique fields, filters, sorting, paging and atomic rollback.
4. Add a branch for it in `createDatabase` in `src/server/context.ts` and select it with `DB_DRIVER=<name>`. Put the connection string in the environment, not in code.
5. Move existing data across with a small one-off script that reads `.data/db.json` (a plain object of collections) and `insert`s every record through the new adapter.
6. Run the three browser suites (`docs/ADMIN.md`, section 6) against a staging copy.

Notes for a hosted database: use a pooled or HTTP-based connection on serverless hosts. A few screens do their filtering or totals in application code, which is fine for thousands of orders and should move into queries as the shop grows: `listCustomerOrders` filters by email in memory (add a lower-cased email column or index to the orders table), and the admin order search, the customer search and the dashboard figures read lists and count them (use `count` with filters, grouped queries, or a materialised daily-sales table).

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

Order confirmations, status updates, verification and reset links and staff invitations all go through `send`. The `outbox` driver stores them and the owner reads them under Email outbox. For real delivery add a class (Resend, Postmark, SMTP, SES...) and select it with `MAIL_DRIVER`. The messages are plain text built in the services (`order-mail.ts`, `customers.ts`, `staff.ts`), with links made from `ctx.siteUrl`, so set `NEXT_PUBLIC_SITE_URL` to the real address. Keep the one-time link lifetimes (reset 1 hour, staff invitation 72 hours) in mind when choosing a provider's delivery delay.

### 6.4 Hosting checklist

* Set `AUTH_SECRET` (32 or more random characters), `NEXT_PUBLIC_SITE_URL`, and the first owner (`ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`, then remove the password).
* Set `TRUST_PROXY` to the number of proxies in front of the server (Vercel is detected), or per-address rate limits will see only the proxy's address.
* Leave `COOKIE_SECURE` unset in production: session cookies become HTTPS-only and use the `__Host-` prefix.
* The built-in file database needs a persistent, single-instance disk and is not for serverless hosts or more than one server, so a hosted database is the choice still open. Local uploads have the same limit: for pictures use `STORAGE_DRIVER=cloudinary` (6.2), and set the `CLOUDINARY_*` variables for the build as well as for the running server.

* Back up the database, and keep the audit log.

### 6.5 Payments (cash on delivery only)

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
* **Product renders** (`public/products/<slug>.png`, 900 x 1200) are screenshots of `/qa/render/<slug>` taken by `scripts/render-products.py` on a flat wash of the product's own colour, so they melt into the shop's tinted tiles. Run the dev server with `NEXT_PUBLIC_QA=1`, then the script, to regenerate one or all.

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
* `npm test`: 673 unit tests in 24 files (pricing, coupons, checkout rules and order numbers, order placement, cancellation and stock, cash on delivery, the storage contract against the memory, file and Cloudinary adapters, sessions, passwords, lockouts, customer accounts, staff invitation and reset flows, every admin service, form parsing) all pass against the in-memory database with a controllable clock.
* `scripts/e2e-flow.py`: a shopper's whole journey (add to bag, cash-on-delivery checkout, tracking, accounts and email verification, addresses, wishlist, discount codes, password reset, cancelling an order, all static pages, 404, contact form).
* `scripts/e2e-search.py`: the search box (every popular-search chip, a scent-note suggestion, a fragrance suggestion, a search that finds nothing, the `/` and Escape keys) and the footer newsletter form.
* `scripts/e2e-admin.py`: every admin screen and workflow. Sign-in and the session cookie, inviting staff and the role limits, switching staff on and off, creating a product with a picture and putting it on sale, sale prices, stock adjustments, collections and categories, the whole order lifecycle (confirm, tracking, notes, delivered, paid, printing, an order with a coupon, cancel with restock), coupons end to end, customers, messages and newsletter export, FAQ, testimonials and policy page edits, settings (announcement bar, tagline, delivery fee, pausing orders), archive and delete rules, the audit log and outbox, and that signing out kills the session on the server.
* `scripts/e2e-security.py`: every admin route and download refuses a signed-out visitor, and support staff are refused what only managers and owners may do; sign-in and upload requests that come from another website (or with an opaque origin) are refused and create no session; a shopper's token opens nothing in the admin and the reverse; path traversal against `/media` and direct requests for `.env`, the data file, source and git files all fail; fake, oversized and non-form uploads are refused; markup in names, messages and FAQ text is shown as text and never runs, and `javascript:` links are refused; five wrong passwords lock a staff or shopper account (and only that account) even for the right password; response headers (no caching of the sign-in page, no framing, no sniffing, no `X-Powered-By`, camera and microphone off); the public catalogue carries no bank details; error answers carry no stack trace; and a copy of an old session cookie is dead after sign-out.
* `scripts/e2e-cloudinary.py`: pictures on Cloudinary. Without a real account it checks that the panel works and that a failed upload is reported in plain words and records nothing; the live mode (`CLOUDINARY_LIVE=1`) has not been run.

**When the browser suites last ran.** All three main suites passed in full before the last round of changes (cash on delivery as the only way to pay, the search fixes, Cloudinary storage): 53, 127 and 95 checks. After that round, on a fresh production build and an empty data folder, the parts that touch the changed code were run again and passed:

* `e2e-flow.py`: the journey from the first cash-on-delivery checkout to the password reset (44 checks), then the static pages and the contact form (11).
* `e2e-search.py`: 15 of 15.
* `e2e-admin.py`: sign-in, creating a product with a picture on local storage, the order lifecycle with cash on delivery, and the settings (64 checks).
* `e2e-security.py`: the closed admin panel, the `/media` route, the headers, cross-site requests, the upload roles and the account lockouts (78 checks).
* `e2e-cloudinary.py` without an account: 6 of 6.

Not run again after those changes: the other admin checks (staff, collections, coupons, customers, messages, editable content, archive and delete rules, audit log, sign-out) and the security checks on sessions, text escaping and sign-out. Their last full run was before the changes, and the unit tests cover the services that changed.
* A horizontal-overflow sweep of every storefront route and every admin screen at 390 px (phone) and 768 px (tablet): none. Visual review of the admin dashboard, orders, order page, products, add product, inventory, settings and audit log on desktop, and of the dashboard, orders and order page on a phone.
* The development server prints Next's image advisory ("detected as the LCP, add loading=eager") for a few product images; it does not appear in production builds.

What was **not** tested: real devices and real GPUs (WebGL ran on software rendering in headless Chrome, so frame rates and thermal behaviour are unmeasured), Safari and Firefox, screen readers, Lighthouse or other performance scores, load or concurrency beyond the unit tests of the storage layer, deployment to a serverless host, and anything with a real database, mail provider or payment gateway (those adapters do not exist yet).

## 12. Known follow-ups

* **Choose and connect the database and the email service** (section 6). File storage has a Cloudinary driver (6.2) that still needs its first run against a real account.
* **Two-factor sign-in** (TOTP) for staff, and a real payment flow, are not built.
* **25 lint warnings.** `eslint.config.mjs` downgrades three React Compiler rules from `eslint-plugin-react-hooks` (`immutability`, `refs`, `set-state-in-effect`) from errors to warnings, because the project does not use the React Compiler and its 3D and animation code writes to three.js and GSAP objects by design. By rule: 11 `immutability`, 6 `refs`, 8 `set-state-in-effect`. By file: `three/scenes/UnboxingScene.tsx` 7, `checkout/CheckoutPage.tsx` 4, `three/scenes/ProductViewerScene.tsx` 3, `unbox/UnboxingExperience.tsx` 2, `product/ProductGallery.tsx` 2, `product/QuickView.tsx` 2, `shop/ShopClient.tsx` 2, `three/Bottle.tsx` 1, `three/LazyScene.tsx` 1, `shopper/ShopperProvider.tsx` 1. Everything behaves correctly in the end-to-end runs, and moving these to state or `key` resets would clear the warnings.
* The brand photographs are 854 px wide (WhatsApp exports). Replace them with originals before using them full-bleed on large screens; the wordmark is a redraw and should be replaced with the real vector.
* The first image on a page could be marked `priority` for a better Largest Contentful Paint.
* No automated visual-regression tests, and the browser suites need a running server and Python Playwright, so they are not part of `npm test`.
