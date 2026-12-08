# BADDIE

A perfume house, online. **BADDIE is the brand** (tagline: *wear the warning*), not one fragrance: women's, men's and unisex perfumes in roll-ons, flacons, faceted glass and sets. Red Flag, the roll-on from the supplied photography, is the first flag. Every other fragrance is sample data (see [What is real and what is sample](#what-is-real-and-what-is-sample)).

It is a complete customer-facing store (home, shop, product pages, bag, checkout, accounts, order tracking, policy pages) with a cinematic 3D layer on top: a hero where the bottle turns as you scroll, a 3D viewer on every product page, and a five-scene **unboxing** for every fragrance. The 3D never replaces normal shopping; every product can be bought without it.

**Everything on the site is dynamic.** The catalogue, prices and stock, orders, customer accounts, coupons, delivery and payment settings, the announcement bar, testimonials, FAQ and policy pages all live in a data layer on the server and are run from an **admin panel** at `/admin` (staff accounts with three roles, an invite and password-reset flow, an audit log). Checkout prices every order on the server and takes stock in one transaction.

The data layer sits behind two small interfaces, one for the **database** and one for **file storage** (and a third for outgoing **email**), each with a development adapter (a JSON file under `.data/`, local files, an on-screen outbox) and an in-memory one for tests. A hosted database, cloud storage or an email service plugs in by adding one class, with no change to any page, service or admin screen. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). **No payment gateway is connected** (cash on delivery and bank transfer are recorded, nothing is charged).

Built with Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind 4, Zod, React Three Fiber + drei, GSAP ScrollTrigger, Lenis, zustand (bag and wishlist in the browser) and lucide-react. The look follows the layout and spacing of the sister project ToyTale (floating pill header with mega menus, rounded cards, tinted page intros) in a light ivory, red and black palette.

## Run it

Node 22.

```bash
npm install
npm run dev          # http://localhost:3000
```

On the first start the server fills an empty data folder (`./.data`, git-ignored) with the starting shop: catalogue, collections, coupons, FAQ, policy pages, settings. It never overwrites a shop that has been edited. Then create the first admin:

```bash
npm run admin:create            # asks for email, name and a password of 12+ characters
```

and open `http://localhost:3000/admin`. (Or set `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_PASSWORD` once and start the server; the owner is created when there are no staff yet.) The [admin guide](docs/ADMIN.md) covers roles, the sign-in flow and day-to-day tasks.

```bash
npm run build && npm start      # production; needs AUTH_SECRET (below)
npm run typecheck
npm run lint
npm test                        # unit tests
```

Environment variables (copy `.env.example`; all optional for local development):

| Variable | Used for |
| --- | --- |
| `AUTH_SECRET` | **Required in production.** At least 32 random characters (`openssl rand -base64 48`). Signs the order links the shop emails out. |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Creates the first owner at start-up when no staff exist. Remove `ADMIN_PASSWORD` afterwards. |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for the sitemap, robots.txt, Open Graph, JSON-LD and links in emails. Falls back to Vercel's own variables, then `http://localhost:3000`. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Digits with country code, e.g. `923001234567`. Seeds the setting on first run; after that it is edited in the admin panel. |
| `DB_DRIVER`, `STORAGE_DRIVER`, `MAIL_DRIVER` | Which adapters to use. Defaults: `file`, `local`, `outbox`. `DB_DRIVER` can also be `postgres`; tests use `memory`. |
| `DB_DRIVER=postgres`, `DATABASE_URL` (or `POSTGRES_URL`), optional `DATABASE_SCHEMA`, `DATABASE_POOL_MAX`, `DATABASE_SSL`, `DATABASE_CA_CERT` | Keeps all the shop's data in PostgreSQL, such as a Supabase project. Needed when the server runs, not for `npm run build`. The first start creates the tables and loads the sample fragrances. Check the settings with `npm run db:check`. See [docs/ARCHITECTURE.md, section 6.1](docs/ARCHITECTURE.md#61-the-database-srcserverdbtypests). |
| `STORAGE_DRIVER=cloudinary`, `CLOUDINARY_URL` (or `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`), optional `CLOUDINARY_FOLDER` | Keeps uploaded pictures on Cloudinary and serves them from its CDN. Set them before `npm run build` as well as when the server starts. See [docs/ARCHITECTURE.md, section 6.2](docs/ARCHITECTURE.md#62-file-storage-srcserverstorage). |
| `BADDIE_DATA_DIR` | Where the file database and local uploads live. Default `./.data`. |
| `COOKIE_SECURE` | Session cookies are HTTPS-only in production. Set `0` only to try a production build on plain `http://localhost`. |
| `TRUST_PROXY` | Number of reverse proxies in front of the server whose forwarded address may be believed (per-address rate limits). Default `0`; Vercel is detected. |
| `NEXT_PUBLIC_QA` | `1` turns on the `/qa/*` routes the product-render pipeline uses. They return 404 otherwise. |

To check the 3D at each quality tier add `?gfx=off`, `?gfx=low` or `?gfx=high` to any URL (remembered for the session).

> The built-in file database and local uploads are for development and for a single small server. They are not for serverless hosting (where the disk is temporary) or for several servers. For those, keep the data in PostgreSQL (`DB_DRIVER=postgres`, for example on Supabase) and the pictures on Cloudinary (`STORAGE_DRIVER=cloudinary`). The step-by-step is in [docs/ARCHITECTURE.md, section 6.5](docs/ARCHITECTURE.md#65-going-live-on-supabase-and-cloudinary).

## What is in it

| Route | What it does |
| --- | --- |
| `/` | Pinned 3D hero, trust bar, bento tiles, house favourites, category grid, best sellers / new / trending tabs, the 3D unboxing, per-perfume showcase, gender tiles, scent quiz, offers, collections, gifting, manifesto, testimonials, social tiles, recently viewed. The shop name, tagline, hero fragrance, featured picks, principles, offers and testimonials come from the admin panel |
| `/shop` | Grid with filters (gender, concentration, kind, scent family, mood, price, in stock, on sale, limited), seven sort orders, live search, quick view, wishlist hearts. Filters live in the URL, so every view is linkable |
| `/collections`, `/collections/[id]` | The collections the shop has switched on |
| `/product/[slug]` | 3D viewer, studio view and photos, notes pyramid, size picker, quantity, Add to bag, Buy now, wishlist, delivery and returns, related fragrances, "unbox this one". Drafts and archived products answer 404 |
| `/unbox` (`?p=<slug>`) | The five-scene unboxing: the box approaches, the lid opens, the bottle rises, inspect it, take it home (add to bag from inside the film) |
| `/cart`, `/checkout`, `/order-confirmation` | Bag with coupons (checked on the server), gift wrap and note, delivery options; checkout with validation, paid by cash on delivery (the only way to pay for now; nothing is charged online); a paused shop shows its message instead |
| `/track-order` | Order number plus the email or phone used at checkout, or the signed link from the confirmation email; status timeline with the courier's tracking; cancel while the order is still pending or confirmed |
| `/register`, `/verify-email`, `/login`, `/forgot-password`, `/reset-password`, `/account` | Real accounts: email verification, reset by emailed link, sign-in lockout. Overview, order history, saved addresses, wishlist (synced to the account), details and password |
| `/wishlist` | Saved fragrances, add everything to the bag |
| `/about`, `/contact`, `/faq`, `/shipping`, `/returns`, `/privacy`, `/terms` | Content pages from the admin panel. FAQ has FAQPage structured data; the contact form lands in the admin inbox |
| `/admin/...` | The admin panel: dashboard, orders (with packing slip), customers, coupons, products, collections, categories, inventory, pictures, messages, newsletter, testimonials, FAQ, policy pages, settings, team, audit log, email outbox, your account. See [docs/ADMIN.md](docs/ADMIN.md) |

Navigation: a floating pill header with mega menus (Shop, Women, Men, Unisex, Collections), live search, wishlist, account and bag with a count, plus a full-screen menu and a bag drawer on every size. An optional announcement bar sits above it (set in the admin panel). The categories requested in the brief are all reachable: Women's, Men's, Unisex, Eau de Parfum, Eau de Toilette, Luxury, Signature, Best Sellers, New Arrivals, Trending, Gift Sets, Discovery Sets and Limited Edition.

### Starting coupon codes

The first run seeds `BADDIE10` (10% off, min. Rs 3,000), `FREESHIP` (free standard delivery, min. Rs 2,000) and `FLAGGED500` (Rs 500 off over Rs 6,000), plus `EXPIRED20` to show the expired-code message. Edit or delete them under Coupons.

## 3D, motion and performance

* Heavy scenes are lazy: the three.js chunk only loads when a scene is near the viewport, and the picture (a studio render, or a vector drawing of the same bottle) stays underneath until the first frame is on screen.
* Three tiers: **high** (desktops: full materials, reflections, particles), **low** (phones and tablets: one light pass), **off** (no WebGL, 2G or data saver: pictures only). A running scene that stutters downgrades itself.
* `prefers-reduced-motion` skips the intro, smooth scrolling, the page curtain, scroll reveals, the custom cursor and the bottle's sway, and cuts CSS animation and transition time to almost nothing.
* Product pictures are 900 x 1200 studio renders of the 3D bottle, served as AVIF/WebP by `next/image`. They can be regenerated: see `scripts/render-products.py`. Products added in the admin panel use an uploaded picture, or a vector drawing of the bottle until there is one.
* Phone and tablet layouts were checked for horizontal overflow on every route, admin included.

## Project map

```
src/app/(store)/        every customer page and its Server Actions (cart, checkout, account, tracking)
src/app/(admin)/admin/  the admin panel: (auth) sign-in pages, (panel) every screen, (print) packing slip
src/app/api/            contact, newsletter and the admin's upload/download routes
src/app/media/          serves uploaded pictures (local storage driver; a fallback for Cloudinary)
src/app/(qa)/qa/        render pipeline routes, 404 unless NEXT_PUBLIC_QA=1
src/server/             db (contract, file + memory adapters, data model), auth (sessions, roles, passwords,
                        rate limits), services (all business rules), mail, storage, seed, web (form helpers)
src/components/         shell (header, menus, footer, announcement bar), home, storefront, shop, product, cart,
                        checkout, orders, account, unbox, three (procedural bottles, box, scenes), ui, brand,
                        admin (panel kit and editors), catalog and shopper (context providers)
src/lib/                rules shared by server and browser: pricing, coupons, filters, search, orders, validation,
                        settings and their defaults, announcement, markdown, templates
src/data/               the taxonomy (scent families, moods, lines, sizes), navigation, photo registry
src/store/              zustand: bag, wishlist, recently viewed, quiz, UI (browser only)
src/proxy.ts            a quick sign-in gate in front of /admin (the real checks are in each page and action)
public/products/        26 studio renders          public/images/   the five brand photographs
scripts/                admin.ts (create/reset/list staff), db-check.ts and storage-check.ts (check the database and
                        the picture storage you configured), e2e-*.py (browser suites), render-products.py
tests/                  unit tests (in-memory database, controllable clock)
docs/                   ARCHITECTURE.md, ADMIN.md
```

## Test it

```bash
npm run typecheck && npm run lint
npm test                                   # unit tests: pricing, checkout, orders, auth, staff, admin services
TEST_DB=postgres TEST_DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/postgres npm test   # the same tests on a real PostgreSQL
npm run db:check                           # your DATABASE_URL, end to end, in a throw-away schema (prints no passwords)
npm run storage:check                      # your Cloudinary (or local) picture storage, end to end
npm run build && npm start                 # or leave `npm run dev` running
python3 scripts/e2e-flow.py     http://localhost:3000    # a shopper's whole journey
python3 scripts/e2e-admin.py    http://localhost:3000    # every admin screen and workflow
python3 scripts/e2e-security.py http://localhost:3000    # access control, forged requests, lockouts
python3 scripts/e2e-search.py   http://localhost:3000    # the search box and the newsletter form
python3 scripts/e2e-cloudinary.py http://localhost:3200  # pictures on Cloudinary (needs a server started for it, see the script)
python3 scripts/e2e-postgres.py http://localhost:3000    # a shop running on PostgreSQL (needs a server started for it, see the script)
```

The Python scripts drive a real Chrome (Python Playwright) against a running server, and need a throw-away data folder, so start that server with `BADDIE_DATA_DIR` pointing at an empty temporary directory and the same `ADMIN_*` variables the script expects. The exact commands are in [docs/ADMIN.md, section 6](docs/ADMIN.md#6-running-the-tests). Each prints PASS/FAIL per step and exits non-zero on any failure.

## What is real and what is sample

Be straight with customers and investors about this list before launch.

**Real, from the supplied material:** the BADDIE name and wordmark idea, the Red Flag roll-on (name, black matte sleeve, chrome cap, amber liquid, red print), the carton, the five photographs, the "wear the warning" voice.

**Sample, replace before launch** (all of it is edited in the admin panel, nothing needs a code change):

* The other 20 fragrances (seven more Flag colours, plus the Signature, Luxury and Daylight Toilette lines) and the five gift and discovery sets: names, notes, descriptions, prices, stock, longevity claims and bottle shapes are invented to give the store a full catalogue. Red Flag's notes, price and stock are placeholders too. The starting data is in `src/server/seed/`; it is only used to fill an empty database.
* The four testimonials are placeholder lines flagged as sample and shown with a "Sample" label. Do not present them as customer reviews; replace them or switch them off.
* Contact email (`hello@baddie.example`), WhatsApp number, opening hours, delivery fees and the free-delivery threshold (Settings). The dashboard checklist reminds the owner of each.
* Privacy, terms, shipping and returns text is template copy, not legal advice. Have it reviewed; the panel flags each page until you tick it off.
* The wordmark is a redraw of the one in the photographs, so it is not pixel-exact. The brand photographs are 854 px wide (WhatsApp exports), fine for tiles, soft on large screens. Social links are empty on purpose.
* The inside of the box (satin, cradle, ribbon) is illustrated, not photographed. The unboxing page says so.
* The starting coupon codes (above).

**Not built yet:**

* **Payments.** Cash on delivery is the only way to pay. The courier collects the cash and the owner marks an order paid by hand (an order is marked paid automatically when it is delivered). No gateway, no card, no refund processing (a cancellation notes that a refund is due).
* **Real email.** Order confirmations, verification and reset links, and staff invitations are written to the email outbox in the admin panel instead of being sent, so every flow works end to end until a provider is connected.
* **A hosted database and cloud file storage**, to be chosen (see [docs/ARCHITECTURE.md, section 6](docs/ARCHITECTURE.md#6-choosing-a-database-storage-and-email)).
* **Two-factor sign-in** for staff, and a courier integration (the owner types the tracking number and link).

## Licence and credits

Private project. Fonts are Bricolage Grotesque, Figtree and Instrument Serif through Fontsource (open licences). Icons are from lucide-react.
