#!/usr/bin/env python3
"""End-to-end test of the admin panel, with real clicks in a real browser, and of how its changes show up on the shop.

Covers: signing in and out (wrong password, redirects, session cookie), inviting a staff member and what a "support" role may
and may not open, the product lifecycle (draft -> on sale -> priced -> sold out -> archived) seen from the storefront, picture
upload, stock counts, collections and categories, the order lifecycle (confirm, tracking, deliver, pay, cancel with restock),
coupons, customers, messages, newsletter, editable content, settings that change the shop immediately, the audit log and the
email outbox.

Use a throw-away data directory, because it creates and deletes real records:
    BADDIE_DATA_DIR=/tmp/baddie-e2e ADMIN_EMAIL=owner@baddie.test ADMIN_PASSWORD='correct horse battery staple' npm run dev
    E2E_DATA_DIR=/tmp/baddie-e2e python3 scripts/e2e-admin.py http://localhost:3000
"""
import os
import re
import sys
import tempfile

from playwright.sync_api import sync_playwright

from e2e_common import ADMIN_EMAIL, ADMIN_PASSWORD, CHROME_ARGS, Report, open_outbox, path_of, stamp, tiny_png

import utils.transport
import utils.session
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()
SUPPORT_EMAIL = f"mina.{RUN}@example.com"
SUPPORT_PASSWORD = "Plum-Saffron-Ledger-4471"
SHOPPER = f"hira.{RUN}@example.com"
PRODUCT = f"Ember Test {RUN}"
SLUG = f"ember-test-{RUN}"
COLLECTION = f"Ember Edit {RUN}"
COLLECTION_ID = f"ember-edit-{RUN}"
CATEGORY = f"Ember Tile {RUN}"
COUPON = f"E2E{RUN}"

report = Report()
ok = report.ok

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    outbox = open_outbox(b, BASE)
    logs = []

    def new_page(ctx):
        page = ctx.new_page()
        page.set_default_timeout(15000)
        # "Failed to load resource" is the browser's note about the 403/404 pages this script asks for on purpose, and the
        # "script tag" notice is React's dev-only remark about the JSON-LD data block that Next's own guide recommends.
        def on_console(m):
            if m.type == "error" and not re.search(r"Failed to load resource|Encountered a script tag|LCP", m.text):
                logs.append(f"[console] {m.text[:220]}")

        page.on("console", on_console)
        page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        page.on("response", lambda r: logs.append(f"[http {r.status}] {r.request.method} {r.url[:110]}") if r.status >= 500 else None)
        return page

    owner_ctx = b.new_context(viewport={"width": 1440, "height": 900})
    admin = new_page(owner_ctx)
    shop_ctx = b.new_context(viewport={"width": 1440, "height": 900})
    shop = new_page(shop_ctx)

    # ------------------------------------------------------------------ small helpers
    def go_admin(path, wait=500, page=None):
        page = page or admin
        r = page.goto(f"{BASE}{path}", wait_until="load")
        page.wait_for_timeout(wait)
        return r

    def go_shop(path, wait=900):
        r = shop.goto(f"{BASE}{path}{'&' if '?' in path else '?'}gfx=off", wait_until="load")
        shop.wait_for_timeout(wait)
        return r

    def sign_in(page, email, password, next_path=None):
        page.goto(f"{BASE}/admin/login" + (f"?next={next_path}" if next_path else ""), wait_until="load")
        page.get_by_label("Email").fill(email)
        page.get_by_label("Password").fill(password)
        page.get_by_role("button", name=re.compile("Sign in", re.I)).click()

    def click(page, name, wait=1500, exact=False):
        page.get_by_role("button", name=name, exact=exact).first.click()
        page.wait_for_timeout(wait)

    def confirm(page, button_name, wait=1500):
        """An ActionButton with a confirm step: the first click arms it, "Yes" runs it."""
        page.get_by_role("button", name=button_name).first.click()
        page.wait_for_timeout(250)
        page.get_by_role("button", name="Yes", exact=True).first.click()
        page.wait_for_timeout(wait)

    def has_text(page, text, flags=re.I):
        return page.get_by_text(re.compile(text, flags) if isinstance(text, str) else text).count() > 0

    def appears(page, text, timeout=8000):
        """True once the text is on the page (a Server Action's result can take a moment to be drawn in the dev server)."""
        try:
            page.get_by_text(re.compile(text, re.I) if isinstance(text, str) else text).first.wait_for(timeout=timeout)
            return True
        except Exception:
            return False

    def h1(page):
        return page.get_by_role("heading", level=1).first.inner_text()

    def current_step(page):
        el = page.locator("[aria-current=step]")
        return el.first.inner_text() if el.count() else ""

    def reset_shopper():
        """Forget the guest's bag and everything else the shop keeps in the browser.

        Storage is wiped from /robots.txt, a page that runs no app: wiping it under an open shop page lets that page write
        its old bag (and coupon) straight back."""
        shop_ctx.clear_cookies()
        shop.goto(f"{BASE}/robots.txt", wait_until="load")
        shop.evaluate("() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} }")

    def last_segment(url):
        return url.split("?")[0].rstrip("/").split("/")[-1]

    def stock_forms():
        return admin.locator("form").filter(has=admin.locator("input[name=amount]"))

    def set_stock_everywhere(product_id, count):
        """Uses the stock page's form of every size to set its count."""
        go_admin(f"/admin/inventory?product={product_id}", 700)
        n = stock_forms().count()
        for i in range(n):
            f = stock_forms().nth(i)
            f.locator("select[name=mode]").select_option("set")
            f.locator("input[name=amount]").fill(str(count))
            f.get_by_role("button", name="Apply").click()
            admin.wait_for_timeout(1400)
        return n

    def fill_checkout_address():
        shop.locator("#ship-name").fill("Hira Malik")
        shop.locator("#ship-phone").fill("0321 7654321")
        shop.locator("#ship-line1").fill("Flat 3, Gulberg III")
        shop.locator("#ship-city").fill("Lahore")
        shop.wait_for_timeout(300)

    def add_to_bag(slug):
        go_shop(f"/product/{slug}", 2200)
        shop.get_by_role("button", name=re.compile(r"^Add to bag")).first.click()
        shop.wait_for_timeout(700)

    def place_order(*, code=None):
        """Bag already holds something. Goes cart -> checkout -> confirmation; returns (order number, tracking URL)."""
        go_shop("/cart", 1500)
        if code:
            shop.get_by_label("Discount code").fill(code)
            shop.get_by_role("button", name="Apply").click()
            shop.wait_for_timeout(1200)
        shop.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
        shop.wait_for_url(re.compile(r"/checkout"), timeout=15000)
        shop.wait_for_timeout(1500)
        shop.get_by_label("Email", exact=True).fill(SHOPPER)
        fill_checkout_address()
        shop.get_by_label(re.compile(r"I have read and accept")).check()
        shop.get_by_role("button", name=re.compile(r"Place order")).click()
        shop.wait_for_url(re.compile(r"/order-confirmation"), timeout=25000)
        shop.wait_for_timeout(1200)
        number = re.search(r"order=(BD-\d+)", shop.url).group(1)
        shop.get_by_role("link", name=re.compile(r"Track this order")).click()
        shop.wait_for_url(re.compile(r"/track-order"), timeout=15000)
        shop.wait_for_timeout(1500)
        return number, shop.url

    def open_order(number):
        go_admin("/admin/orders?status=all", 700)
        admin.get_by_role("link", name=number, exact=True).first.click()
        admin.wait_for_url(re.compile(r"/admin/orders/[^/?]+$"))
        admin.wait_for_timeout(600)
        return last_segment(admin.url)

    def set_status(value):
        admin.get_by_label("New status").select_option(value)
        click(admin, "Update status", 1800)

    # ================================================================== A. signing in and out
    go_admin("/admin/orders")
    ok("signed-out visitors are sent to sign-in and remembered", "/admin/login" in admin.url and "next=" in admin.url, admin.url)
    admin.get_by_label("Email").fill(ADMIN_EMAIL)
    admin.get_by_label("Password").fill("not-the-password-1")
    admin.get_by_role("button", name=re.compile("Sign in", re.I)).click()
    admin.wait_for_timeout(1600)
    ok("a wrong password is refused", has_text(admin, r"do not match|incorrect|invalid|wrong") and "/admin/login" in admin.url)
    admin.get_by_label("Password").fill(ADMIN_PASSWORD)
    admin.get_by_role("button", name=re.compile("Sign in", re.I)).click()
    admin.wait_for_url(re.compile(r"/admin/orders"), timeout=20000)
    ok("signing in returns to the page that was asked for", admin.url.endswith("/admin/orders"), admin.url)
    cookie = next((c for c in owner_ctx.cookies() if c["name"].endswith("baddie_admin")), None)
    ok("the session cookie is HttpOnly and SameSite=Lax", bool(cookie) and cookie["httpOnly"] and cookie["sameSite"] == "Lax", str(cookie and {k: cookie[k] for k in ("httpOnly", "sameSite", "path", "secure")}))
    ok("the session cookie holds a long random token, not an id or email", bool(cookie) and len(cookie["value"]) >= 40 and "@" not in cookie["value"])
    go_admin("/admin/login")
    ok("the sign-in page is skipped when already signed in", "/admin/login" not in admin.url, admin.url)

    go_admin("/admin")
    ok("dashboard greets the owner", admin.get_by_role("heading", level=1).first.inner_text().startswith("Welcome"))
    ok("a new shop shows the pre-launch checklist", has_text(admin, "Before you open the doors"))

    # ================================================================== B. inviting staff, and what a support role may open
    go_admin("/admin/staff/new")
    admin.get_by_label("Their name").fill("Mina Support")
    admin.get_by_label("Their email").fill(SUPPORT_EMAIL)
    admin.get_by_label("Role").select_option("support")
    click(admin, "Send invitation", 1800)
    invite_url = admin.get_by_label("One-time link").input_value() if admin.get_by_label("One-time link").count() else ""
    ok("an invitation shows a one-time link", "/admin/reset-password?token=" in invite_url, invite_url[:60])
    mail = outbox.latest("staff-invite", SUPPORT_EMAIL)
    ok("the invitation was also emailed", bool(mail) and "/admin/reset-password?token=" in mail["text"])
    go_admin("/admin/staff/new")
    admin.get_by_label("Their name").fill("Mina Again")
    admin.get_by_label("Their email").fill(SUPPORT_EMAIL)
    click(admin, "Send invitation", 1500)
    ok("a duplicate invitation is refused", has_text(admin, "already an account"))

    support_ctx = b.new_context(viewport={"width": 1440, "height": 900})
    support = new_page(support_ctx)
    support.goto(f"{BASE}{path_of(invite_url)}", wait_until="load")
    support.get_by_label("New password", exact=True).fill("short")
    support.get_by_label("Repeat the new password").fill("short")
    support.get_by_role("button", name="Set password").click()
    support.wait_for_timeout(1200)
    ok("a short staff password is refused", "/admin/reset-password" in support.url)
    support.get_by_label("New password", exact=True).fill(SUPPORT_PASSWORD)
    support.get_by_label("Repeat the new password").fill(SUPPORT_PASSWORD)
    support.get_by_role("button", name="Set password").click()
    support.wait_for_url(re.compile(r"/admin/login"), timeout=15000)
    ok("choosing a password leads to sign-in", "reason=reset" in support.url, support.url)
    support.goto(f"{BASE}{path_of(invite_url)}", wait_until="load")
    support.wait_for_timeout(800)
    ok("an invitation link works only once", support.get_by_label("New password", exact=True).count() == 0)
    sign_in(support, SUPPORT_EMAIL, SUPPORT_PASSWORD)
    support.wait_for_url(re.compile(r"/admin$"), timeout=15000)
    nav_text = support.locator(".adm-side, nav").first.inner_text()
    ok("support sees orders, customers and messages", all(w in nav_text for w in ("Orders", "Customers", "Messages")))
    ok("support does not see settings, team, audit log or outbox", not any(w in nav_text for w in ("Settings", "Team", "Audit log", "Email outbox")), nav_text.replace("\n", " ")[:160])
    for path in ["/admin/settings", "/admin/staff", "/admin/audit", "/admin/outbox", "/admin/coupons", "/admin/products/new", "/admin/newsletter"]:
        support.goto(f"{BASE}{path}", wait_until="load")
        support.wait_for_timeout(300)
        ok(f"support is turned away from {path}", "/admin/no-access" in support.url, support.url)
    r = support.goto(f"{BASE}/admin/newsletter/export", wait_until="load")
    ok("support cannot download the subscriber list", r.status in (401, 403) or "/admin/no-access" in support.url, str(r.status))

    # the owner switches the account off: the open session ends at once, and signing in is refused until it is switched on again
    go_admin("/admin/staff", 700)
    admin.get_by_role("row").filter(has_text=SUPPORT_EMAIL).get_by_role("link", name="Mina Support").click()
    admin.wait_for_url(re.compile(r"/admin/staff/[^/?]+$"))
    admin.wait_for_timeout(500)
    confirm(admin, "Switch the account off", 1800)
    support.goto(f"{BASE}/admin", wait_until="load")
    ok("a staff member who is switched off loses the open session at once", "/admin/login" in support.url, support.url)
    sign_in(support, SUPPORT_EMAIL, SUPPORT_PASSWORD)
    support.wait_for_timeout(1800)
    ok("and cannot sign in until it is switched on again", "/admin/login" in support.url and has_text(support, r"disabled|switched off"), support.url)
    admin.get_by_role("button", name="Switch the account on").click()
    admin.wait_for_timeout(1800)
    sign_in(support, SUPPORT_EMAIL, SUPPORT_PASSWORD)
    support.wait_for_url(re.compile(r"/admin$"), timeout=15000)
    ok("switching it back on lets them in", "/admin/login" not in support.url, support.url)

    # ================================================================== C. a product, from draft to sold out, seen from the shop
    png = tiny_png(os.path.join(tempfile.mkdtemp(), "ember.png"))
    go_admin("/admin/products/new")
    admin.locator("input[name=name]").fill(PRODUCT)
    admin.locator("input[name=price]").fill("4500")
    admin.locator("textarea[name=description]").fill("A test fragrance made by the end-to-end script.")
    admin.locator("input[type=file]").first.set_input_files(png)
    try:
        admin.locator("img.adm-media-img").first.wait_for(timeout=10000)
    except Exception:
        pass
    ok("a picture uploads and previews", admin.locator("img.adm-media-img").count() > 0)
    # where the uploaded picture lives (the preview is drawn through /_next/image?url=<its address>)
    preview_src = admin.locator("img.adm-media-img").first.get_attribute("src") if admin.locator("img.adm-media-img").count() else ""
    uploaded_ref = (re.search(r"url=([^&]+)", preview_src or "") or [None, ""])[1]
    click(admin, "Add product", 2500)
    ok("a new product opens on its own page after saving", "notice=created" in admin.url and "/admin/products/" in admin.url, admin.url)
    product_id = last_segment(admin.url)
    r = go_shop(f"/product/{SLUG}")
    ok("a draft is invisible on the shop", r.status == 404, str(r.status))
    go_admin(f"/admin/products/{product_id}")
    admin.get_by_label("Visibility").select_option("active")
    click(admin, "Save changes", 2000)
    r = go_shop(f"/product/{SLUG}", 1800)
    ok("putting it on sale makes the page appear at once", r.status == 200 and shop.get_by_role("heading", level=1).first.inner_text().strip().lower() == PRODUCT.lower(), str(r.status))
    # every picture of the shop is served from the storage now, so look for this product's own upload, not for any /media/ picture
    img = shop.locator(f"img[src*='{uploaded_ref}']") if uploaded_ref else shop.locator("img[data-no-such-picture]")
    ok("the uploaded picture is on the product page and really loads", img.count() > 0 and any(img.nth(i).evaluate("e => e.complete && e.naturalWidth > 0") for i in range(img.count())), uploaded_ref)
    go_shop(f"/shop?q={PRODUCT}", 2500)
    ok("it is listed in the shop", shop.get_by_text(PRODUCT, exact=False).count() > 0)

    go_admin(f"/admin/products/{product_id}")
    admin.locator("input[name=salePrice]").fill("3900")
    click(admin, "Save changes", 2000)
    go_shop(f"/product/{SLUG}", 1800)
    ok("a sale price shows on the page straight away", shop.get_by_text("3,900").count() > 0 and shop.get_by_text("4,500").count() > 0)
    go_admin(f"/admin/products/{product_id}")
    admin.locator("input[name=salePrice]").fill("9000")
    click(admin, "Save changes", 1500)
    ok("a sale price must be lower than the normal price", has_text(admin, r"lower than the (normal )?price"))
    go_admin(f"/admin/products/{product_id}")
    ok("the refused price was not saved", admin.locator("input[name=salePrice]").input_value() == "3900")

    # stock
    go_admin("/admin/inventory", 700)
    ok("the product appears in inventory", has_text(admin, PRODUCT))
    go_admin(f"/admin/inventory?product={product_id}", 700)
    n_sizes = stock_forms().count()
    ok("its stock page has a form for every size", n_sizes >= 2, f"{n_sizes} sizes")
    first = stock_forms().first
    first.locator("select[name=mode]").select_option("remove")
    first.locator("input[name=amount]").fill("500")
    first.get_by_role("button", name="Apply").click()
    admin.wait_for_timeout(1400)
    ok("taking more than is on the shelf is refused", has_text(admin, "below zero"))
    first = stock_forms().first
    first.locator("select[name=mode]").select_option("add")
    first.locator("input[name=amount]").fill("5")
    first.get_by_role("button", name="Apply").click()
    admin.wait_for_timeout(1500)
    ok("adding stock says what it came to", has_text(admin, r"Now 15 in stock \(was 10\)"))
    ok("the history records the change and who made it", has_text(admin, r"10\s*→\s*15") and has_text(admin, "Test Owner"))

    n = set_stock_everywhere(product_id, 0)
    go_shop(f"/product/{SLUG}", 1800)
    ok("with every size at zero the page says sold out", has_text(shop, "is sold out for now") and shop.get_by_role("button", name=re.compile(r"^Add to bag")).count() == 0, f"{n} sizes")
    go_shop(f"/shop?q={PRODUCT}", 2500)
    ok("the card shows a Sold out badge", shop.get_by_text("Sold out").count() > 0)
    set_stock_everywhere(product_id, 10)
    go_shop(f"/product/{SLUG}", 1800)
    ok("restocking brings the add-to-bag button back", shop.get_by_role("button", name=re.compile(r"^Add to bag")).count() > 0)

    # the quick buttons on the product list
    go_admin(f"/admin/products?q={PRODUCT}", 700)
    admin.get_by_role("row").filter(has_text=PRODUCT).first.get_by_role("button", name="Hide", exact=True).click()
    admin.wait_for_timeout(1500)
    r = go_shop(f"/product/{SLUG}", 800)
    ok("Hide on the product list takes it off the shop", r.status == 404, str(r.status))
    go_admin(f"/admin/products?q={PRODUCT}", 700)
    admin.get_by_role("row").filter(has_text=PRODUCT).first.get_by_role("button", name="Publish", exact=True).click()
    admin.wait_for_timeout(1500)
    r = go_shop(f"/product/{SLUG}", 1200)
    ok("Publish puts it back", r.status == 200, str(r.status))

    # ================================================================== D. collections and categories
    go_admin("/admin/collections/new")
    admin.get_by_label("Name", exact=True).fill(COLLECTION)
    admin.get_by_label("Tagline").fill("Warm things")
    admin.get_by_label("Description").fill("A tiny collection for the test.")
    admin.get_by_label(PRODUCT, exact=True).check()
    click(admin, "Create collection", 2500)
    ok("a collection is created", "notice=created" in admin.url and last_segment(admin.url) == COLLECTION_ID, admin.url)
    r = go_shop(f"/collections/{COLLECTION_ID}", 1800)
    ok("the collection page exists on the shop with its fragrance", r.status == 200 and shop.get_by_text(PRODUCT).count() > 0, str(r.status))
    go_admin(f"/admin/collections/{COLLECTION_ID}")
    admin.get_by_label("Show this collection in the shop").uncheck()
    click(admin, "Save changes", 1800)
    r = go_shop(f"/collections/{COLLECTION_ID}", 800)
    ok("switching a collection off hides it", r.status == 404, str(r.status))
    go_admin(f"/admin/collections/{COLLECTION_ID}")
    confirm(admin, "Delete collection", 2000)
    ok("a collection can be deleted", "/admin/collections" in admin.url and COLLECTION_ID not in admin.url and not has_text(admin, COLLECTION), admin.url)

    go_admin("/admin/categories/new")
    admin.get_by_label("Name", exact=True).fill(CATEGORY)
    admin.get_by_label("Description").fill("A tile created by the test.")
    admin.get_by_label("Link").fill("/shop?gender=unisex")
    click(admin, "Create category", 2500)
    ok("a category is created", "notice=created" in admin.url and "/admin/categories/" in admin.url, admin.url)
    category_id = last_segment(admin.url)
    go_admin("/admin/categories/new")
    admin.get_by_label("Name", exact=True).fill("Outside Link")
    admin.get_by_label("Link").fill("https://evil.example/")
    click(admin, "Create category", 1500)
    ok("a category cannot link to another website", has_text(admin, r"inside the shop|start with /|internal"))
    go_admin(f"/admin/categories/{category_id}")
    confirm(admin, "Delete category", 2000)
    ok("a category can be deleted", not has_text(admin, CATEGORY), admin.url)

    # ================================================================== E. an order from the shop, handled in the admin
    add_to_bag(SLUG)
    order_no, track_url = place_order()
    go_admin("/admin", 700)
    ok("the sidebar counts orders waiting for the shop", admin.locator(".adm-count").count() > 0)
    oid = open_order(order_no)
    ok("the order page shows the customer and the items", has_text(admin, "Hira Malik") and has_text(admin, PRODUCT))
    shop_copy = outbox.latest("order-new", "hello@baddie.example")
    ok("the shop gets its own copy of the order by email", bool(shop_copy) and order_no in shop_copy["text"])

    set_status("confirmed")
    ok("status moves to Confirmed", "Confirmed" in h1(admin), h1(admin))
    ok("the customer is emailed about it", bool(outbox.latest("order-status", SHOPPER)))
    shop.goto(track_url, wait_until="load")
    shop.wait_for_timeout(1500)
    ok("the customer's tracking page shows Confirmed", "Confirmed" in current_step(shop), current_step(shop))

    admin.get_by_label("Courier").fill("TCS")
    admin.get_by_label("Tracking number").fill(f"TCS{RUN}")
    admin.get_by_label("Tracking link").fill("javascript:alert(1)")
    click(admin, "Save tracking", 1500)
    ok("a javascript: tracking link is refused", has_text(admin, r"http"))
    admin.get_by_label("Tracking link").fill(f"https://www.tcsexpress.com/track/{RUN}")
    click(admin, "Save tracking", 1500)
    set_status("shipped")
    mail = outbox.latest("order-status", SHOPPER)
    ok("the shipping email carries the courier and number", bool(mail) and f"TCS{RUN}" in mail["text"])
    shop.goto(track_url, wait_until="load")
    shop.wait_for_timeout(1500)
    ok("the customer sees the courier and tracking number", has_text(shop, f"TCS{RUN}"))

    admin.get_by_label("Add a note").fill("Called the customer, will be home after 5pm.")
    click(admin, "Add note", 1500)
    ok("an internal note is saved", appears(admin, "will be home after 5pm"))
    shop.goto(track_url, wait_until="load")
    shop.wait_for_timeout(1000)
    ok("internal notes never reach the customer", not has_text(shop, "home after 5pm"))

    ok("a cash-on-delivery order is not paid before delivery", re.search(r"\bPaid\b", h1(admin)) is None, h1(admin))
    set_status("delivered")
    ok("delivering a cash-on-delivery order marks it paid", re.search(r"\bPaid\b", h1(admin)) is not None, h1(admin))
    shop.goto(track_url, wait_until="load")
    shop.wait_for_timeout(1500)
    ok("the customer's tracking page shows Delivered", "Delivered" in current_step(shop), current_step(shop))
    r = admin.goto(f"{BASE}/admin/orders/{oid}/print", wait_until="load")
    ok("the printable slip opens without the admin menu", r.status == 200 and admin.locator(".adm-side").count() == 0 and has_text(admin, order_no))

    # a second order: discount code, paid, then cancelled -> stock and coupon come back
    go_admin(f"/admin/inventory?q={SLUG}", 700)
    row_before = admin.get_by_role("row").filter(has_text=PRODUCT).first.inner_text()
    add_to_bag(SLUG)
    order2, _ = place_order(code="baddie10")
    go_admin(f"/admin/inventory?q={SLUG}", 700)
    row_after_order = admin.get_by_role("row").filter(has_text=PRODUCT).first.inner_text()
    ok("an order takes a unit off the shelf", row_before != row_after_order, f"{row_before!r} -> {row_after_order!r}")
    open_order(order2)
    ok("a new order starts as pay on delivery", "Pay on delivery" in h1(admin), h1(admin))
    ok("the discount code is shown on the order", has_text(admin, "BADDIE10"))
    confirm(admin, "Mark as paid", 1800)
    ok("marking the cash as received sets it to Paid", re.search(r"\bPaid\b", h1(admin)) is not None and "Pay on delivery" not in h1(admin), h1(admin))
    admin.get_by_role("button", name=re.compile("Cancel this order")).click()
    admin.get_by_label("Reason").fill("Customer asked to cancel by phone")
    click(admin, "Yes, cancel the order", 2000)
    ok("the order is cancelled", "Cancelled" in h1(admin), h1(admin))
    ok("cancelling a paid order says a refund is due", has_text(admin, "refund"))
    ok("the customer is emailed about the cancellation", bool(outbox.latest("order-cancelled", SHOPPER)))
    go_admin(f"/admin/inventory?q={SLUG}", 700)
    row_after_cancel = admin.get_by_role("row").filter(has_text=PRODUCT).first.inner_text()
    ok("cancelling puts the unit back on the shelf", row_after_cancel == row_before, f"{row_before!r} vs {row_after_cancel!r}")
    go_admin(f"/admin/orders?status=cancelled", 700)
    ok("cancelled orders have their own list", has_text(admin, order2))

    # ================================================================== F. coupons
    go_admin("/admin/coupons/new")
    admin.get_by_label("Code", exact=True).fill(COUPON.lower())
    admin.get_by_label("Label").fill("Test twenty")
    admin.get_by_label("What it does").select_option("percent")
    admin.locator("input[name=value]").fill("20")
    admin.get_by_label("Smallest order (Rs)").fill("1000")
    admin.get_by_label("Promote it on the home page").check()
    click(admin, "Create code", 2500)
    ok("a coupon is created with an upper-case code", "notice=created" in admin.url and has_text(admin, COUPON, 0), admin.url)
    coupon_id = last_segment(admin.url)
    # the home page promotes at most two codes, so the others are switched off the home page for a moment
    go_admin("/admin/coupons", 700)
    others = [h for h in admin.locator("a[href^='/admin/coupons/cpn_']").evaluate_all("els => [...new Set(els.map(e => e.getAttribute('href')))]") if not h.endswith(coupon_id)]
    unfeatured = []
    for href in others:
        go_admin(href, 400)
        box = admin.get_by_label("Promote it on the home page")
        if box.is_checked():
            box.uncheck()
            click(admin, "Save changes", 1400)
            unfeatured.append(href)
    go_shop("/", 6000)
    ok("a featured coupon shows on the home page", shop.get_by_text(COUPON).count() > 0)
    for href in unfeatured:
        go_admin(href, 400)
        admin.get_by_label("Promote it on the home page").check()
        click(admin, "Save changes", 1400)
    add_to_bag(SLUG)
    go_shop("/cart", 1500)
    shop.get_by_label("Discount code").fill(COUPON)
    shop.get_by_role("button", name="Apply").click()
    shop.wait_for_timeout(1500)
    ok("the shop applies the new code", shop.get_by_text(COUPON).count() > 0 and not has_text(shop, r"not valid|isn.t valid|could not find"))
    reset_shopper()
    go_admin(f"/admin/coupons/{coupon_id}")
    admin.get_by_label("Switched on").uncheck()
    click(admin, "Save changes", 1800)
    add_to_bag(SLUG)
    go_shop("/cart", 1500)
    shop.get_by_label("Discount code").fill(COUPON)
    shop.get_by_role("button", name="Apply").click()
    shop.wait_for_timeout(1500)
    ok("a switched-off coupon is refused", has_text(shop, r"has ended|not valid|isn.t valid|could not find|no longer|not active|expired|switched off"))
    reset_shopper()
    go_admin(f"/admin/coupons/{coupon_id}")
    confirm(admin, "Delete code", 2000)
    ok("a coupon can be deleted", "/admin/coupons" in admin.url and not has_text(admin, COUPON, 0), admin.url)
    go_admin("/admin/coupons/cpn_baddie10")
    ok("a coupon that was used on an order says so", has_text(admin, r"used|redeemed|orders"))

    # ================================================================== G. customers
    cust = f"zara.{RUN}@example.com"
    go_shop("/register", 1200)
    shop.get_by_label("Full name").fill("Zara Ali")
    shop.get_by_label("Email", exact=True).fill(cust)
    shop.get_by_label("Password", exact=True).fill("blackflag-2026!")
    shop.get_by_label(re.compile(r"I agree to the")).check()
    shop.get_by_role("button", name="Create account").click()
    shop.wait_for_function("location.pathname === '/account'", timeout=20000)
    go_admin(f"/admin/customers?q={cust}", 700)
    ok("a new account appears in the customer list", has_text(admin, cust))
    admin.get_by_role("link", name="Zara Ali").first.click()
    admin.wait_for_url(re.compile(r"/admin/customers/[^/?]+$"))
    admin.wait_for_timeout(600)
    ok("the customer page says the email is not verified", has_text(admin, r"not verified|unverified"))
    confirm(admin, "Switch the account off", 1800)
    c2 = b.new_context()
    s2 = new_page(c2)
    s2.goto(f"{BASE}/login?gfx=off", wait_until="load")
    s2.get_by_label("Email", exact=True).fill(cust)
    s2.get_by_label("Password", exact=True).fill("blackflag-2026!")
    s2.get_by_role("button", name="Log in").click()
    s2.wait_for_timeout(1800)
    ok("a switched-off customer cannot sign in, and is not told why", "/login" in s2.url and has_text(s2, r"do not match|incorrect|invalid") and not has_text(s2, r"switched off|disabled"))
    go_shop("/account", 1500)
    ok("a switched-off customer's open session ends", "/login" in shop.url, shop.url)
    admin.get_by_role("button", name="Switch the account on").click()
    admin.wait_for_timeout(1800)
    ok("the account can be switched back on", admin.get_by_role("button", name="Switch the account off").count() > 0)
    c2.close()

    # ================================================================== H. messages and newsletter
    go_shop("/contact", 1200)
    shop.get_by_label("Your name").fill("Sana Raza")
    shop.get_by_label("Email", exact=True).fill(f"sana.{RUN}@example.com")
    shop.get_by_role("textbox", name="Message").fill(f"Is {PRODUCT} available in a bigger bottle?")
    shop.get_by_role("button", name="Send message").click()
    shop.wait_for_timeout(2000)
    go_admin("/admin/messages", 700)
    ok("a contact message reaches the admin inbox", has_text(admin, "Sana Raza"))
    ok("the sidebar counts new messages", admin.locator(".adm-count").count() > 0)
    admin.get_by_role("link", name=re.compile("Sana Raza")).first.click()
    admin.wait_for_url(re.compile(r"/admin/messages/[^/?]+$"))
    admin.wait_for_timeout(700)
    ok("the message is shown in full", has_text(admin, "bigger bottle"))
    admin.get_by_label("Private note").fill("Replied on WhatsApp")
    click(admin, "Save note", 1500)
    go_admin(admin.url.replace(BASE, ""), 700)
    ok("a private note is kept on the message", admin.get_by_label("Private note").input_value() == "Replied on WhatsApp")
    click(admin, "Replied", 1500, exact=True)
    go_admin("/admin/messages?status=replied", 700)
    ok("a message can be marked as replied", has_text(admin, "Sana Raza"))

    news = f"news.{RUN}@example.com"
    go_shop("/", 5000)
    shop.locator("footer input[type=email]").first.fill(news)
    shop.locator("footer").get_by_role("button", name=re.compile(r"Subscribe|Join|Sign up", re.I)).first.click()
    shop.wait_for_timeout(2000)
    go_admin(f"/admin/newsletter?q={news}", 700)
    ok("a newsletter sign-up appears in the admin list", has_text(admin, news))
    resp = admin.request.get(f"{BASE}/admin/newsletter/export")
    ok("the subscriber list downloads as CSV", resp.status == 200 and "text/csv" in resp.headers.get("content-type", "") and news in resp.text(), f"{resp.status} {resp.headers.get('content-type')}")
    ok("the CSV is not cached", "no-store" in resp.headers.get("cache-control", ""), resp.headers.get("cache-control", ""))
    manual = f"added.{RUN}@example.com"
    go_admin("/admin/newsletter", 600)
    admin.get_by_label("Add an address").fill(manual)
    click(admin, "Add", 1800, exact=True)
    go_admin(f"/admin/newsletter?q={manual}", 700)
    ok("an address can be added by hand", has_text(admin, manual))
    confirm(admin, "Remove", 1800)
    go_admin(f"/admin/newsletter?q={manual}", 700)
    ok("and removed again", not has_text(admin, manual))

    # ================================================================== I. editable content
    faq_q = f"Does the end-to-end test work {RUN}?"
    go_admin("/admin/content/faq", 700)
    admin.get_by_label("Heading").fill("Orders and payment")
    admin.get_by_label("Question").fill(faq_q)
    admin.get_by_label("Answer").fill("It does, as far as we can tell.")
    click(admin, "Add question", 1800)
    go_shop("/faq", 1500)
    ok("a new FAQ question shows on the shop", shop.get_by_text(faq_q, exact=False).count() > 0)
    go_admin("/admin/content/faq", 700)
    admin.get_by_role("link", name=faq_q).first.click()
    admin.wait_for_url(re.compile(r"/admin/content/faq/[^/?]+$"))
    admin.get_by_label("Answer").fill(f"Edited answer {RUN}.")
    click(admin, "Save changes", 1800)
    go_shop("/faq", 1500)
    ok("an edited answer shows on the shop", shop.get_by_text(f"Edited answer {RUN}", exact=False).count() > 0)
    go_admin("/admin/content/faq", 700)
    admin.locator("li, tr, article").filter(has_text=faq_q).first.get_by_role("button", name="Hide").click()
    admin.wait_for_timeout(1500)
    go_shop("/faq", 1500)
    ok("a hidden question disappears from the shop", shop.get_by_text(faq_q, exact=False).count() == 0)
    go_admin("/admin/content/faq", 700)
    admin.locator("li, tr, article").filter(has_text=faq_q).first.get_by_role("button", name="Delete").click()
    admin.wait_for_timeout(300)
    admin.get_by_role("button", name="Yes", exact=True).first.click()
    admin.wait_for_timeout(1800)
    ok("a question can be deleted", not has_text(admin, faq_q))

    quote = f"Lovely scent {RUN}"
    go_admin("/admin/content/testimonials", 700)
    admin.get_by_label("What they said").fill(quote)
    admin.get_by_label("Name", exact=True).fill("Test Customer")
    admin.get_by_label("City").fill("Karachi")
    admin.get_by_label("Fragrance").fill("Red Flag")
    click(admin, "Add line", 1800)
    ok("a new testimonial is listed in the admin", appears(admin, quote))
    go_shop("/", 6000)
    ok("a published testimonial appears on the home page", shop.get_by_text(quote, exact=False).count() > 0)
    ok("a sample line stays labelled as a sample", has_text(shop, "sample"))
    go_admin("/admin/content/testimonials", 700)
    admin.locator("li, tr, article").filter(has_text=quote).first.get_by_role("button", name="Delete").click()
    admin.wait_for_timeout(300)
    admin.get_by_role("button", name="Yes", exact=True).first.click()
    admin.wait_for_timeout(1800)
    ok("a testimonial can be deleted", not has_text(admin, quote))

    go_admin("/admin/content/pages/shipping", 700)
    admin.get_by_label("Introduction").fill(f"Edited shipping intro {RUN}.")
    click(admin, "Save page", 1800)
    go_shop("/shipping", 1500)
    ok("an edited policy page shows on the shop", shop.get_by_text(f"Edited shipping intro {RUN}", exact=False).count() > 0)

    # ================================================================== J. settings change the shop at once
    go_admin("/admin/settings", 800)
    card = admin.locator("#announcement")
    card.get_by_label("Show the bar at the top of every page").check()
    card.get_by_label("Message").fill("Free delivery over {{freeShippingThreshold}} " + RUN)
    card.get_by_label("Link").fill("/shop")
    card.get_by_role("button", name="Save announcement").click()
    admin.wait_for_timeout(1800)
    go_shop("/about", 1800)
    bar = shop.get_by_role("region", name="Announcement")
    bar_text = bar.inner_text() if bar.count() else ""
    ok("the announcement bar appears across the shop", RUN in bar_text, bar_text)
    ok("placeholders in the message are filled from the settings", "{{" not in bar_text and "Rs" in bar_text, bar_text)
    ok("the bar links where the setting says", bar.count() > 0 and bar.get_by_role("link").first.get_attribute("href") == "/shop")
    bar_box = bar.bounding_box() if bar.count() else None
    head_box = shop.locator("header").first.bounding_box()
    ok("the floating header sits below the bar, not over it", bool(bar_box) and bool(head_box) and head_box["y"] >= bar_box["y"] + bar_box["height"] - 1, f"{bar_box} {head_box}")
    go_shop("/shop", 1800)
    ok("the bar is on every store page", shop.get_by_role("region", name="Announcement").count() == 1)
    shop.get_by_role("button", name="Close the announcement").click()
    shop.wait_for_timeout(600)
    ok("the bar can be closed", shop.get_by_role("region", name="Announcement").count() == 0)
    go_shop("/about", 1500)
    ok("a closed bar stays closed for the visit, with no flash", shop.get_by_role("region", name="Announcement").count() == 0)
    go_admin("/admin/settings", 800)
    admin.locator("#announcement").get_by_label("Message").fill("A new announcement " + RUN)
    admin.locator("#announcement").get_by_role("button", name="Save announcement").click()
    admin.wait_for_timeout(1800)
    go_shop("/about", 1800)
    ok("a different message opens the bar again", shop.get_by_role("region", name="Announcement").count() == 1 and has_text(shop, "A new announcement"))
    go_admin("/admin/settings", 800)
    admin.locator("#contact").get_by_label("Tagline").fill(f"Wear the warning {RUN}.")
    admin.locator("#contact").get_by_role("button", name="Save details").click()
    admin.wait_for_timeout(1800)
    go_shop("/about", 1800)
    ok("a changed tagline shows on the shop", shop.get_by_text(f"Wear the warning {RUN}", exact=False).count() > 0)

    go_admin("/admin/settings", 800)
    fee = admin.locator("#delivery").get_by_label("Fee (Rs)").first
    old_fee = fee.input_value()
    fee.fill("333")
    admin.locator("#delivery").get_by_role("button", name="Save delivery").click()
    admin.wait_for_timeout(1800)
    reset_shopper()  # one unit only: a bag over the free-delivery limit would hide the fee
    add_to_bag(SLUG)
    go_shop("/checkout", 2200)
    ok("a changed delivery fee reaches checkout", has_text(shop, "333"))
    go_admin("/admin/settings", 800)
    admin.locator("#delivery").get_by_label("Fee (Rs)").first.fill(old_fee)
    admin.locator("#delivery").get_by_role("button", name="Save delivery").click()
    admin.wait_for_timeout(1800)
    reset_shopper()

    go_admin("/admin/settings", 800)
    pay = admin.locator("#payment")
    ok("the payment card offers cash on delivery only, with no bank fields", pay.get_by_text("Cash on delivery").count() > 0 and pay.get_by_label(re.compile(r"Bank name|Account number|IBAN")).count() == 0 and pay.get_by_text(re.compile(r"bank transfer", re.I)).count() == 0)
    old_blurb = pay.get_by_label("One-line summary").input_value()
    pay.get_by_label("One-line summary").fill(f"Hand the courier the cash {RUN}.")
    pay.get_by_role("button", name="Save payment").click()
    admin.wait_for_timeout(1800)
    add_to_bag(SLUG)
    go_shop("/checkout", 2200)
    ok("new wording for cash on delivery reaches checkout", has_text(shop, f"Hand the courier the cash {RUN}"))
    go_admin("/admin/settings", 800)
    admin.locator("#payment").get_by_label("One-line summary").fill(old_blurb)
    admin.locator("#payment").get_by_role("button", name="Save payment").click()
    admin.wait_for_timeout(1800)
    reset_shopper()

    go_admin("/admin/settings", 800)
    admin.locator("#ordering").get_by_label("The shop is taking orders").uncheck()
    admin.locator("#ordering").get_by_role("button", name="Save").click()
    admin.wait_for_timeout(1800)
    go_shop("/checkout", 1800)
    ok("pausing orders shows the closed message at checkout", has_text(shop, r"not taking (new )?orders|paused|closed"))
    go_admin("/admin/settings", 800)
    admin.locator("#ordering").get_by_label("The shop is taking orders").check()
    admin.locator("#ordering").get_by_role("button", name="Save").click()
    admin.wait_for_timeout(1800)

    # put the shop back the way it was
    go_admin("/admin/settings", 800)
    admin.locator("#announcement").get_by_label("Show the bar at the top of every page").uncheck()
    admin.locator("#announcement").get_by_role("button", name="Save announcement").click()
    admin.wait_for_timeout(1500)

    # ================================================================== K. archive and delete rules
    go_admin(f"/admin/products/{product_id}")
    admin.get_by_label("Visibility").select_option("archived")
    click(admin, "Save changes", 2000)
    r = go_shop(f"/product/{SLUG}", 800)
    ok("archiving hides a product from the shop", r.status == 404, str(r.status))
    go_admin(f"/admin/products/{product_id}")
    confirm(admin, "Delete product", 2000)
    ok("a product that was ordered cannot be deleted", "/admin/products/" in admin.url and has_text(admin, r"ordered|archive"), admin.url)

    # ================================================================== L. audit log and outbox
    go_admin("/admin/audit", 700)
    ok("the audit log lists changes with who made them", has_text(admin, "order.status") and has_text(admin, "Test Owner"))
    go_admin("/admin/audit?area=orders", 700)
    ok("the audit log can be filtered by area", not has_text(admin, "product.create") and has_text(admin, "order.status"))
    go_admin("/admin/audit?area=sign-in", 700)
    ok("failed sign-ins are recorded", has_text(admin, "auth.login.failed") or has_text(admin, "login.failed"))
    go_admin("/admin/outbox", 700)
    ok("the outbox lists the emails", has_text(admin, SHOPPER))

    # ================================================================== M. sign out ends the session on the server
    token = next((c["value"] for c in owner_ctx.cookies() if c["name"].endswith("baddie_admin")), "")
    admin.get_by_role("button", name="Sign out").first.click()
    admin.wait_for_url(re.compile(r"/admin/login"), timeout=15000)
    ok("signing out returns to the sign-in page", "reason=signed-out" in admin.url, admin.url)
    go_admin("/admin/orders")
    ok("the panel is closed after signing out", "/admin/login" in admin.url)
    stolen = b.new_context()
    stolen.add_cookies([{"name": "baddie_admin", "value": token, "url": BASE}])
    sp = new_page(stolen)
    sp.goto(f"{BASE}/admin/orders", wait_until="load")
    ok("an old session cookie is dead on the server, not just in the browser", "/admin/login" in sp.url, sp.url)

    b.close()

report.finish(logs)
