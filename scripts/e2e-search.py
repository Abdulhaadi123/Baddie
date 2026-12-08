#!/usr/bin/env python3
"""Quick browser check of the search box and the footer newsletter form, with real clicks (3D is switched off with ?gfx=off).

Search: every popular-search chip, a note suggestion, a fragrance suggestion, a search that finds nothing, and the / and Escape keys.
Newsletter: the footer form refuses a missing email and takes a good one (a sign-up reaching the admin list and the CSV export
are checked in e2e-admin.py).
Needs no sign-in and takes well under a minute. Prints PASS/FAIL per step plus any console problems, and exits 1 if anything failed.

Needs a running site, Python Playwright and Google Chrome. The newsletter step adds one sign-up, so use a throw-away data directory:
    python3 scripts/e2e-search.py http://localhost:3000
"""
import re
import sys

from playwright.sync_api import sync_playwright

from e2e_common import CHROME_ARGS, Report, stamp

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()

report = Report()
ok = report.ok

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    page = b.new_context(viewport={"width": 1440, "height": 900}).new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.on("response", lambda r: logs.append(f"[http {r.status}] {r.url}") if r.status >= 400 else None)
    page.set_default_timeout(15000)

    def go(path, wait=900):
        page.goto(f"{BASE}{path}{'&' if '?' in path else '?'}gfx=off", wait_until="load")
        page.wait_for_timeout(wait)

    def open_search():
        go("/", 900)
        page.get_by_role("button", name="Search fragrances").click()
        box = page.get_by_role("combobox", name=re.compile(r"Search fragrances"))
        box.wait_for(state="visible")
        return box

    def shop_cards():
        page.wait_for_url(re.compile(r"/shop\?"), timeout=15000)
        page.wait_for_timeout(1200)
        return page.locator("article[data-product-card]").count()

    # ---------------------------------------------------------------- the popular-search chips
    for term in ["Amber", "Woody", "Fresh", "Floral", "Roll-on", "Gift"]:
        open_search()
        page.get_by_role("option", name=re.compile(rf"^{re.escape(term)}$")).click()
        cards = shop_cards()
        ok(f"popular search '{term}' opens the shop with results", re.search(rf"[?&]q={re.escape(term)}$", page.url) is not None and cards > 0 and page.get_by_text("Nothing matches that.").count() == 0, f"{page.url} cards={cards}")

    # ---------------------------------------------------------------- typing: a note, a fragrance, and something that is not there
    box = open_search()
    box.fill("saffron")
    page.get_by_role("option", name=re.compile(r"^Notes of saffron")).click()
    cards = shop_cards()
    ok("a note suggestion ('Notes of saffron') opens the shop with results", re.search(r"[?&]q=saffron$", page.url, re.I) is not None and cards > 0, f"{page.url} cards={cards}")

    box = open_search()
    box.fill("red flag")
    page.get_by_role("option", name=re.compile(r"^Red Flag")).first.click()
    page.wait_for_url(re.compile(r"/product/red-flag"), timeout=15000)
    ok("typing a fragrance's name offers it, and clicking opens its page", page.locator("h1").first.inner_text().strip().lower() == "red flag", page.url)

    box = open_search()
    box.fill("zzqxj")
    page.wait_for_timeout(500)
    ok("the search says so when nothing matches", page.get_by_text(re.compile(r"No exact matches")).count() > 0)
    box.press("Enter")
    page.wait_for_url(re.compile(r"/shop\?q=zzqxj"), timeout=15000)
    page.wait_for_timeout(1200)
    ok("a search that finds nothing shows an explanation, not an empty page", page.locator("article[data-product-card]").count() == 0 and page.get_by_text("Nothing matches that.").count() > 0)

    # ---------------------------------------------------------------- keyboard
    go("/about", 800)
    page.keyboard.press("/")
    box = page.get_by_role("combobox", name=re.compile(r"Search fragrances"))
    box.wait_for(state="visible")
    ok("the / key opens the search with the cursor in it", box.evaluate("el => el === document.activeElement"))
    # like any combobox: the first Escape puts the suggestions away, the second closes the search itself
    page.keyboard.press("Escape")
    page.wait_for_timeout(400)
    ok("the first Escape closes the suggestions and keeps the box", page.get_by_role("listbox", name="Search suggestions").count() == 0 and box.is_visible())
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    ok("a second Escape closes the search", page.get_by_role("combobox", name=re.compile(r"Search fragrances")).count() == 0)

    # ---------------------------------------------------------------- the footer newsletter form
    go("/about", 800)
    foot = page.locator("footer")
    foot.get_by_role("button", name=re.compile(r"^Join")).first.click()
    page.wait_for_timeout(400)
    ok("the newsletter form refuses a missing email", foot.get_by_text("Enter a valid email address.").count() > 0)
    foot.locator("input[type=email]").first.fill(f"news.{RUN}@example.com")
    foot.get_by_role("button", name=re.compile(r"^Join")).first.click()
    page.wait_for_timeout(1800)
    ok("the newsletter form takes a good email", foot.get_by_text(re.compile(r"You are on the list")).count() > 0)

    b.close()

report.finish(logs)
