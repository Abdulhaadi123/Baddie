# BADDIE

A perfume house, online. **BADDIE is the brand** (tagline: *wear the warning*), not one fragrance: women's, men's and unisex perfumes in roll-ons, flacons, faceted glass and sets. Red Flag, the roll-on from the supplied photography, is the first flag. Every other fragrance is sample data (see [What is real and what is sample](#what-is-real-and-what-is-sample)).

It is a complete customer-facing store (home, shop, product pages, bag, checkout, accounts, order tracking, policy pages) with a cinematic 3D layer on top: a hero where the bottle turns as you scroll, a 3D viewer on every product page, and a five-scene **unboxing** for every fragrance. The 3D never replaces normal shopping; every product can be bought without it.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, React Three Fiber + drei, GSAP ScrollTrigger, Lenis, zustand and lucide-react. The look follows the layout and spacing of the sister project ToyTale (floating pill header with mega menus, rounded cards, tinted page intros) in a light ivory, red and black palette.

> There is no database, no payment gateway and no admin panel. Everything is static data plus browser storage, and it is built so a real backend can be plugged in later ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

## Run it

Node 22.

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
npm run typecheck
npm run lint
```

Optional environment variables (all `NEXT_PUBLIC_*`, none required):

| Variable | Used for |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for the sitemap, robots.txt, Open Graph and JSON-LD. Falls back to Vercel's own variables, then `http://localhost:3000`. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Digits with country code, e.g. `923001234567`. Empty hides every WhatsApp button. |
| `NEXT_PUBLIC_QA` | `1` turns on the `/qa/*` routes the product-render pipeline uses. They return 404 otherwise. |

To check the 3D at each quality tier add `?gfx=off`, `?gfx=low` or `?gfx=high` to any URL (remembered for the session).

## What is in it

| Route | What it does |
| --- | --- |
| `/` | Pinned 3D hero, trust bar, bento tiles, house favourites, category grid, best sellers / new / trending tabs, the 3D unboxing, per-perfume showcase, gender tiles, scent quiz, offers, collections, gifting, manifesto, sample testimonials, social tiles, recently viewed |
| `/shop` | Grid with filters (gender, concentration, kind, scent family, mood, price, in stock, on sale, limited), seven sort orders, live search, quick view, wishlist hearts. Filters live in the URL, so every view is linkable |
| `/collections`, `/collections/[id]` | Eight collections: Signature, Luxury, The Flag Collection, After Dark, Daylight, Limited Edition, Gift Sets, Discovery Sets |
| `/product/[slug]` | 26 pages: 3D viewer, studio view and photos, notes pyramid, size picker (10 to 100 ml, depending on the line), quantity, Add to bag, Buy now, wishlist, delivery and returns, related fragrances, "unbox this one" |
| `/unbox` (`?p=<slug>`) | The five-scene unboxing: the box approaches, the lid opens, the bottle rises, inspect it, take it home (add to bag from inside the film) |
| `/cart`, `/checkout`, `/order-confirmation` | Bag with coupons, gift wrap and note, delivery options; checkout with validation, cash on delivery or bank transfer (no payment is taken); confirmation with next steps |
| `/track-order` | Order number plus the email or phone used at checkout; status timeline; cancel while the order is still pending or confirmed |
| `/login`, `/register`, `/forgot-password`, `/account` | Demo accounts. Overview, order history, saved addresses, wishlist, details and password |
| `/wishlist` | Saved fragrances, add everything to the bag |
| `/about`, `/contact`, `/faq`, `/shipping`, `/returns`, `/privacy`, `/terms` | Content pages. FAQ has FAQPage structured data; the contact form validates and posts to a stub API route |

Navigation: a sticky floating pill header with mega menus (Shop, Women, Men, Unisex, Collections), live search, wishlist, account and bag with a count, plus a full-screen menu and a bag drawer on every size. Categories requested in the brief are all reachable: Women's, Men's, Unisex, Eau de Parfum, Eau de Toilette, Luxury, Signature, Best Sellers, New Arrivals, Trending, Gift Sets, Discovery Sets and Limited Edition.

### Sample coupon codes

`BADDIE10` (10% off, min. Rs 3,000), `FREESHIP` (free standard delivery, min. Rs 2,000), `FLAGGED500` (Rs 500 off over Rs 6,000). `EXPIRED20` exists to show the expired-code message.

## 3D, motion and performance

* Heavy scenes are lazy: the three.js chunk only loads when a scene is near the viewport, and the picture (a studio render, or a vector drawing of the same bottle) stays underneath until the first frame is on screen.
* Three tiers: **high** (desktops: full materials, reflections, particles), **low** (phones and tablets: one light pass), **off** (no WebGL, 2G or data saver: pictures only). A running scene that stutters downgrades itself.
* `prefers-reduced-motion` skips the intro, smooth scrolling, the page curtain, scroll reveals, the custom cursor and the bottle's sway, and cuts CSS animation and transition time to almost nothing.
* Product pictures are 900 x 1200 studio renders of the 3D bottle, served as AVIF/WebP by `next/image`. They can be regenerated: see `scripts/render-products.py`.
* Phone and tablet layouts were checked for horizontal overflow on every route.

## Project map

```
src/app/(store)/        every customer page (App Router, statically generated where it can be)
src/app/api/contact/    contact form endpoint (validates; does not deliver yet)
src/app/(qa)/qa/        render pipeline routes, 404 unless NEXT_PUBLIC_QA=1
src/components/         shell (header, menus, footer), home, storefront, shop, product, cart, checkout,
                        orders, account, unbox, three (procedural bottles, box, scenes), ui, brand
src/data/               catalogue (taxonomy, products, sets, collections, categories), store settings,
                        coupons, navigation, FAQ, photo registry
src/lib/                commerce rules (pricing, filters, search, orders, cancel), service layer, validation
src/store/              zustand stores persisted to localStorage (cart, wishlist, orders, account, inventory)
public/products/        26 studio renders          public/images/   the five brand photographs
scripts/                render-products.py, e2e-flow.py
docs/ARCHITECTURE.md    how it is put together, the ToyTale reuse map, how to add a backend
```

## Test it

```bash
npm run typecheck
npm run build
npm start &                                  # or leave `npm run dev` running
python3 scripts/e2e-flow.py http://localhost:3000
```

`scripts/e2e-flow.py` drives a real Chrome (Python Playwright) through the whole journey: add to bag, bag, checkout validation, place an order, confirmation, tracking (including a refused wrong contact), register (the guest order joins the new account), cancel, saved addresses, log out and in, wishlist, every static page and the contact form. It prints PASS/FAIL per step and exits non-zero on any failure.

## What is real and what is sample

Be straight with customers and investors about this list before launch.

**Real, from the supplied material:** the BADDIE name and wordmark idea, the Red Flag roll-on (name, black matte sleeve, chrome cap, amber liquid, red print), the carton, the five photographs, the "wear the warning" voice.

**Sample, replace before launch:**

* The other 20 fragrances (seven more Flag colours, plus the Signature, Luxury and Daylight Toilette lines) and the five gift and discovery sets: names, notes, descriptions, prices, stock, longevity claims and the bottle shapes are invented to give the store a full catalogue. Red Flag's notes, price and stock are placeholders too. Edit `src/data/catalog/`.
* The testimonials on the home page are placeholder lines attributed to "Sample customer". Do not present them as customer reviews.
* Contact email (`hello@baddie.example`), bank details, WhatsApp number, opening hours, delivery fees and free-shipping threshold (`src/data/store.ts`).
* Privacy, terms, shipping and returns text is template copy, not legal advice. Have it reviewed.
* The wordmark is a redraw of the one in the photographs, so it is not pixel-exact. The brand photographs are 854 px wide (WhatsApp exports), fine for tiles, soft on large screens. Social links are empty on purpose.
* The inside of the box (satin, cradle, ribbon) is illustrated, not photographed. The unboxing page says so.
* Sample coupon codes (above).

**Demo behaviour, not production behaviour:**

* **Accounts** are stored in this browser. Passwords are kept as a SHA-256 hash (FNV on a plain-http address) so no readable password sits in storage, but that is not security: anyone using the browser can read or replace it. Another browser or device sees none of it.
* **Orders and stock** live in this browser too. Placing an order reduces the local stock count and no one is told about it. Order tracking only finds orders placed in the same browser.
* **No payments.** Cash on delivery and bank transfer are options on a form. Nothing is charged, sent or confirmed.
* **The contact form** validates and answers, but does not deliver the message anywhere (the response says so).
* Order status only moves when the customer cancels, or when someone presses the dashed "Demo control" button on the tracking page. There is no warehouse or courier behind it.

## Licence and credits

Private project. Fonts are Bricolage Grotesque, Figtree and Instrument Serif through Fontsource (open licences). Icons are from lucide-react.
