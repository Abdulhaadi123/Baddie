#!/usr/bin/env python3
"""End-to-end buying flow with real clicks in a real browser (3D is switched off with ?gfx=off so it is quick and repeatable).

Walks: add to bag, bag page, checkout validation, place a cash-on-delivery order, confirmation, order tracking (including a
wrong-contact refusal), register (the guest order joins the new account), cancel an order, saved addresses, log out and
in again, wishlist, every static page, the contact form.
Prints PASS/FAIL per step plus any console problems, and exits 1 if anything failed.

Needs a running site, Python Playwright and Google Chrome:
    npm run build && npm start          # or: npm run dev
    python3 scripts/e2e-flow.py http://localhost:3000
"""
import re, sys, json
from playwright.sync_api import sync_playwright, expect

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
results = []
def ok(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""))

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=swiftshader", "--use-gl=angle", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage", "--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.set_default_timeout(15000)

    # 1. product page -> add to bag
    page.goto(f"{BASE}/product/red-flag?gfx=off", wait_until="load"); page.wait_for_timeout(2500)
    page.get_by_role("button", name=re.compile(r"^Add to bag")).first.click()
    page.wait_for_timeout(800)
    ok("drawer opens after add", page.get_by_role("dialog").count() > 0 or page.locator("[data-cart-drawer]").count() > 0, page.url)

    # 2. cart page
    page.goto(f"{BASE}/cart?gfx=off", wait_until="load"); page.wait_for_timeout(2000)
    ok("cart shows the line", page.get_by_text("Red Flag").count() > 0)
    page.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
    page.wait_for_url(re.compile(r"/checkout"), timeout=15000); page.wait_for_timeout(1500)
    ok("went to checkout", "/checkout" in page.url, page.url)

    # 3. validation on empty submit
    page.get_by_role("button", name=re.compile(r"Place order")).click(); page.wait_for_timeout(600)
    n_err = page.locator("[role=alert]").count()
    ok("empty submit shows errors", n_err >= 4, f"{n_err} alerts")

    # 4. fill + place
    page.get_by_label("Email", exact=True).fill("ayesha.test@example.com")
    page.locator("#ship-name").fill("Ayesha Khan")
    page.locator("#ship-phone").fill("0300 1234567")
    page.locator("#ship-line1").fill("House 12, Street 4, DHA Phase 6")
    page.locator("#ship-city").fill("Karachi")
    page.wait_for_timeout(300)
    prov = page.locator("#ship-province").input_value()
    ok("province auto-filled from city", prov == "Sindh", prov)
    page.get_by_label(re.compile(r"I have read and accept")).check()
    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_url(re.compile(r"/order-confirmation"), timeout=20000); page.wait_for_timeout(2000)
    ok("landed on confirmation", "order=BD-10241" in page.url, page.url)
    ok("confirmation greets by name", page.get_by_text("Ayesha").count() > 0)
    ok("order number shown", page.get_by_text("BD-10241").count() > 0)
    ok("cart emptied", json.loads(page.evaluate("localStorage.getItem('baddie-cart-v1') || '{}'") or "{}").get("state", {}).get("lines", [1]) == [] if page.evaluate("!!localStorage.getItem('baddie-cart-v1')") else True)

    # 5. track
    page.get_by_role("link", name=re.compile(r"Track this order")).click()
    page.wait_for_url(re.compile(r"/track-order"), timeout=15000); page.wait_for_timeout(1500)
    ok("tracking shows the order", page.get_by_text("Order placed").count() > 0 and page.get_by_text("BD-10241").count() > 0)
    page.get_by_role("button", name=re.compile(r"Move to")).click(); page.wait_for_timeout(500)
    ok("demo advance moves to Confirmed", page.get_by_text("Confirmed").count() > 0)

    # wrong contact is refused
    page.goto(f"{BASE}/track-order?order=BD-10241&contact=someone@else.com&gfx=off", wait_until="load"); page.wait_for_timeout(1500)
    ok("wrong email is refused", page.get_by_text("could not find an order").count() > 0)

    # 6. register -> order history picks up the guest order
    page.goto(f"{BASE}/register?next=/account?tab=orders&gfx=off", wait_until="load"); page.wait_for_timeout(1500)
    page.get_by_label("Full name").fill("Ayesha Khan")
    page.get_by_label("Email", exact=True).fill("ayesha.test@example.com")
    page.get_by_label("Password", exact=True).fill("blackflag2026")
    page.get_by_label(re.compile(r"I agree to the")).check()
    page.get_by_role("button", name="Create account").click()
    page.wait_for_function("location.pathname === '/account'", timeout=15000); page.wait_for_timeout(2000)
    ok("register lands in account orders", "tab=orders" in page.url, page.url)
    ok("guest order is in history", page.get_by_text("BD-10241").count() > 0)

    # 7. cancel flow from account
    if page.get_by_role("button", name=re.compile(r"View details")).count():
        page.get_by_role("button", name=re.compile(r"View details")).first.click(); page.wait_for_timeout(500)
    page.get_by_role("button", name="Cancel order").first.click(); page.wait_for_timeout(300)
    page.get_by_role("button", name="Yes, cancel it").click(); page.wait_for_timeout(800)
    ok("order cancelled", page.get_by_text("Cancelled").count() > 0)

    # 8. addresses CRUD
    page.goto(f"{BASE}/account?tab=addresses&gfx=off", wait_until="load"); page.wait_for_timeout(1500)
    page.get_by_role("button", name=re.compile(r"Add an address")).click(); page.wait_for_timeout(300)
    page.locator("#addr-line1").fill("Flat 5, Block B, Gulshan")
    page.locator("#addr-city").fill("Karachi")
    page.locator("#addr-phone").fill("03001234567")
    page.get_by_role("button", name="Save address").click(); page.wait_for_timeout(600)
    ok("address saved", page.get_by_text("Flat 5, Block B, Gulshan").count() > 0)

    # 9. logout and login again
    page.goto(f"{BASE}/account?tab=details&gfx=off", wait_until="load"); page.wait_for_timeout(1200)
    page.get_by_role("button", name="Log out").first.click(); page.wait_for_timeout(1000)
    page.goto(f"{BASE}/login?gfx=off", wait_until="load"); page.wait_for_timeout(1000)
    page.get_by_label("Email", exact=True).fill("ayesha.test@example.com")
    page.get_by_label("Password", exact=True).fill("wrong-password")
    page.get_by_role("button", name="Log in").click(); page.wait_for_timeout(1500)
    ok("wrong password rejected", page.get_by_text("do not match").count() > 0)
    page.get_by_label("Password", exact=True).fill("blackflag2026")
    page.get_by_role("button", name="Log in").click()
    page.wait_for_function("location.pathname === '/account'", timeout=15000)
    ok("login works", True, page.url)

    # 10. wishlist
    page.goto(f"{BASE}/shop?gfx=off", wait_until="load"); page.wait_for_timeout(2500)
    page.get_by_role("button", name=re.compile(r"^Save .* to wishlist")).first.click(); page.wait_for_timeout(500)
    page.goto(f"{BASE}/wishlist?gfx=off", wait_until="load"); page.wait_for_timeout(1500)
    ok("wishlist lists the saved fragrance", page.locator("section[aria-label='Saved fragrances'] article[data-product-card]").count() == 1)

    # 11. static pages respond and have an h1
    for path in ["/about", "/contact", "/faq", "/shipping", "/returns", "/privacy", "/terms", "/forgot-password", "/does-not-exist"]:
        r = page.goto(f"{BASE}{path}?gfx=off", wait_until="load"); page.wait_for_timeout(700)
        h1 = page.locator("h1").first.inner_text() if page.locator("h1").count() else ""
        want = 404 if path == "/does-not-exist" else 200
        ok(f"{path} -> {want}", r.status == want and h1.strip() != "", f"{r.status} h1={h1!r}")

    # 12. contact form validates and posts
    page.goto(f"{BASE}/contact?gfx=off", wait_until="load"); page.wait_for_timeout(1000)
    page.get_by_role("button", name="Send message").click(); page.wait_for_timeout(400)
    ok("contact form validates", page.locator("[role=alert]").count() >= 2)
    page.get_by_label("Your name").fill("Sara Ali"); page.get_by_label("Email", exact=True).fill("sara@example.com")
    page.get_by_role("textbox", name="Message").fill("Do you have the Red Flag in a bigger size?")
    page.get_by_role("button", name="Send message").click(); page.wait_for_timeout(1200)
    ok("contact form sends (demo)", page.get_by_text("not delivered").count() > 0)

    print("\nCONSOLE:")
    for l in logs[:30]: print(l)
    b.close()
bad = [n for n, c in results if not c]
print(f"\n{len(results)-len(bad)}/{len(results)} passed")
sys.exit(1 if bad else 0)
