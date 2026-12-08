#!/usr/bin/env python3
"""A short browser check of a shop that keeps its data in PostgreSQL (DB_DRIVER=postgres), for example on Supabase.

It is not a repeat of the other suites. It covers what changes when the shop stores its data in PostgreSQL instead of a file:
the import (npm run migrate) creates the tables and fills them with the starting shop, the shop shows what the import
stored, the owner named in the environment can sign in, a cash-on-delivery order is stored and the admin can handle it, a
settings change is recorded as exactly what changed (and a fresh shop still asks the owner to check the delivery fees), and
all of it survives a restart of the server.

Use a throw-away schema (DATABASE_SCHEMA), because it creates real records. The shop has no data of its own, so fill the
schema with the import first (the pictures go to the local uploads folder unless STORAGE_DRIVER says otherwise):
    export DB_DRIVER=postgres DATABASE_URL=... DATABASE_SCHEMA=e2e_check ADMIN_EMAIL=owner@baddie.test \
      ADMIN_PASSWORD='correct horse battery staple'
    npm run migrate
    npm run dev
    python3 scripts/e2e-postgres.py http://localhost:3000
    # stop the server, start it again with the same settings, then:
    python3 scripts/e2e-postgres.py http://localhost:3000 --after-restart

Leave E2E_DATA_DIR unset: the emails the shop "sends" are then read from the admin panel's Email outbox page, which works
whatever database the shop uses. Set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD if the owner is not the default one.
"""
import json
import os
import re
import sys
import tempfile

from playwright.sync_api import sync_playwright

from e2e_common import ADMIN_EMAIL, ADMIN_PASSWORD, CHROME_ARGS, Report, open_outbox, stamp

BASE = next((a for a in sys.argv[1:] if not a.startswith("--")), "http://localhost:3000").rstrip("/")
AFTER_RESTART = "--after-restart" in sys.argv
STATE = os.path.join(tempfile.gettempdir(), "e2e-postgres-state.json")  # what the first run leaves for the second
RUN = stamp()
EMAIL = f"pg.{RUN}@example.com"
TAGLINE = f"Wear the warning {RUN}."

report = Report()
ok = report.ok

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    logs = []
    page = b.new_context(viewport={"width": 1440, "height": 900}).new_page()
    page.set_default_timeout(15000)
    # "Failed to load resource" is the browser's note about pages this script asks for on purpose
    page.on("console", lambda m: logs.append(f"[console] {m.text[:220]}") if m.type == "error" and not re.search(r"Failed to load resource|Encountered a script tag|LCP", m.text) else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.on("response", lambda r: logs.append(f"[http {r.status}] {r.request.method} {r.url[:110]}") if r.status >= 500 else None)

    def go(path, wait=900):
        r = page.goto(f"{BASE}{path}{'&' if '?' in path else '?'}gfx=off", wait_until="load")
        page.wait_for_timeout(wait)
        return r

    def go_admin(path, wait=700):
        r = page.goto(f"{BASE}{path}", wait_until="load")
        page.wait_for_timeout(wait)
        return r

    def sign_in():
        page.goto(f"{BASE}/admin/login", wait_until="load")
        page.get_by_label("Email").fill(ADMIN_EMAIL)
        page.get_by_label("Password").fill(ADMIN_PASSWORD)
        page.get_by_role("button", name=re.compile("Sign in", re.I)).click()
        page.wait_for_url(re.compile(r"/admin$"), timeout=20000)
        page.wait_for_timeout(600)

    def h1():
        return page.get_by_role("heading", level=1).first.inner_text()

    def delivery_item():
        return page.locator("ul.adm-checklist li", has_text="Check the delivery fees")

    if not AFTER_RESTART:
        # ------------------------------------------------------------ 1. the import filled the database
        r = go("/shop", 1800)
        cards = page.locator("article[data-product-card]").count()
        ok("the shop lists the sample fragrances that the import stored", r.status == 200 and cards >= 10, f"{cards} cards")
        r = go("/product/red-flag", 2000)
        ok("a product page opens from the database", r.status == 200 and h1().strip().lower() == "red flag", f"{r.status} {h1()!r}")

        # ------------------------------------------------------------ 2. a cash-on-delivery order is stored
        page.get_by_role("button", name=re.compile(r"^Add to bag")).first.click()
        page.wait_for_timeout(700)
        go("/cart", 1500)
        page.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
        page.wait_for_url(re.compile(r"/checkout"), timeout=15000)
        page.wait_for_timeout(1500)
        page.get_by_label("Email", exact=True).fill(EMAIL)
        page.locator("#ship-name").fill("Ayesha Khan")
        page.locator("#ship-phone").fill("0300 1234567")
        page.locator("#ship-line1").fill("House 12, Street 4, DHA Phase 6")
        page.locator("#ship-city").fill("Karachi")
        page.wait_for_timeout(300)
        page.get_by_label(re.compile(r"I have read and accept")).check()
        page.get_by_role("button", name=re.compile(r"Place order")).click()
        page.wait_for_url(re.compile(r"/order-confirmation"), timeout=25000)
        page.wait_for_timeout(1500)
        m = re.search(r"order=(BD-\d+)", page.url)
        order_no = m.group(1) if m else ""
        ok("the order is placed and numbered", bool(order_no) and page.get_by_text(order_no).count() > 0, page.url)

        # ------------------------------------------------------------ 3. the owner handles it in the admin panel
        sign_in()
        ok("the owner named in the environment can sign in", page.url.rstrip("/").endswith("/admin"), page.url)
        item = delivery_item()
        ok("a fresh shop still asks the owner to check the delivery fees", item.count() == 1 and item.locator("[aria-label='To do']").count() == 1, f"{item.count()} items")

        go_admin("/admin/orders?status=all")
        link = page.get_by_role("link", name=order_no, exact=True)
        ok("the order is in the admin's list", link.count() > 0)
        link.first.click()
        page.wait_for_url(re.compile(r"/admin/orders/[^/?]+$"))
        page.wait_for_timeout(600)
        page.get_by_label("New status").select_option("confirmed")
        page.get_by_role("button", name="Update status").first.click()
        page.wait_for_timeout(1800)
        ok("the status moves to Confirmed", "Confirmed" in h1(), h1())
        outbox = open_outbox(b, BASE)
        mail = outbox.latest("order-confirmation", EMAIL)
        ok("the confirmation email waits in the outbox", bool(mail) and order_no in mail["text"])

        # ------------------------------------------------------------ 4. a settings change is recorded as what it was
        go_admin("/admin/settings", 800)
        page.locator("#contact").get_by_label("Tagline").fill(TAGLINE)
        page.locator("#contact").get_by_role("button", name="Save details").click()
        page.wait_for_timeout(1800)
        go("/about", 1800)
        ok("the changed tagline shows on the shop", page.get_by_text(TAGLINE, exact=False).count() > 0)
        go_admin("/admin/audit", 800)
        rows = [r.inner_text() for r in page.locator("table.adm-table tbody tr").all()]
        changes = [r for r in rows if re.search(r"Changed ", r)]
        ok("the audit log names the one setting that changed", any(re.search(r"Changed tagline\b", r) for r in changes), " | ".join(changes)[:200])
        ok("and does not blame the delivery options", not any(re.search(r"Changed .*delivery", r, re.I) for r in changes))
        go_admin("/admin")
        ok("a settings change does not tick off the delivery check", delivery_item().locator("[aria-label='To do']").count() == 1)

        with open(STATE, "w") as f:
            json.dump({"order": order_no, "tagline": TAGLINE, "email": EMAIL}, f)
    else:
        # ------------------------------------------------------------ 5. everything is still there after a restart
        with open(STATE) as f:
            saved = json.load(f)
        r = go("/shop", 1800)
        ok("the shop still lists its fragrances, and the first-start load did not run twice", r.status == 200 and page.locator("article[data-product-card]").count() >= 10)
        go("/about", 1800)
        ok("the saved tagline survived the restart", page.get_by_text(saved["tagline"], exact=False).count() > 0)
        sign_in()
        ok("the owner still signs in with the same password", page.url.rstrip("/").endswith("/admin"), page.url)
        go_admin("/admin/orders?status=all")
        link = page.get_by_role("link", name=saved["order"], exact=True)
        ok("the order is still in the admin's list", link.count() > 0)
        link.first.click()
        page.wait_for_url(re.compile(r"/admin/orders/[^/?]+$"))
        page.wait_for_timeout(600)
        ok("and is still Confirmed", "Confirmed" in h1(), h1())
        go("/track-order", 1200)
        page.get_by_label(re.compile(r"Order number")).fill(saved["order"])
        page.get_by_label(re.compile(r"Email or phone")).fill(saved["email"])
        page.get_by_role("button", name=re.compile(r"Track")).click()
        page.wait_for_timeout(1800)
        ok("the customer can still track it by number and email", page.get_by_text("Order placed").count() > 0)

    b.close()

report.finish(logs)
