#!/usr/bin/env python3
"""Checks pictures stored on Cloudinary, with real clicks in a real browser: the Pictures page, uploading, and deleting.

The server has to be started with Cloudinary turned on, and BUILT with the same variables, because Next.js must know which
image address to allow while it builds:

    export STORAGE_DRIVER=cloudinary CLOUDINARY_URL='cloudinary://API_KEY:API_SECRET@CLOUD_NAME'
    export BADDIE_DATA_DIR=/tmp/baddie-cld ADMIN_EMAIL=owner@baddie.test ADMIN_PASSWORD='correct horse battery staple'
    export COOKIE_SECURE=0 AUTH_SECRET="$(openssl rand -base64 48)"
    npm run build && npx next start -p 3200

Two ways to run it (use a throw-away data directory, because it creates and deletes records):

  * Without a real account (any made-up CLOUDINARY_URL):
        python3 scripts/e2e-cloudinary.py http://localhost:3200
    Checks that the admin pages work with the driver switched on, and that an upload which cannot be completed is reported in
    plain words, without technical detail, and records nothing.

  * With your real account (CLOUDINARY_URL set to the real value on the server):
        CLOUDINARY_LIVE=1 python3 scripts/e2e-cloudinary.py http://localhost:3200
    Uploads a small picture, checks that its thumbnail loads from Cloudinary, then deletes it from the panel and checks that
    Cloudinary no longer serves it. The live mode was written without access to a Cloudinary account, so if a step fails read
    its message (and the server log) before assuming the shop is at fault.
"""
import os
import re
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

from e2e_common import ADMIN_EMAIL, ADMIN_PASSWORD, CHROME_ARGS, Report, tiny_png

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3200").rstrip("/")
LIVE = os.environ.get("CLOUDINARY_LIVE") == "1"

report = Report()
ok = report.ok

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    logs = []
    context = b.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.set_default_timeout(20000)
    page.on("console", lambda m: logs.append(f"[console] {m.text[:200]}") if m.type == "error" and not re.search(r"Failed to load resource", m.text) else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.on("response", lambda r: logs.append(f"[http {r.status}] {r.request.method} {r.url[:110]}") if r.status >= 500 else None)

    def go(path, wait=600):
        r = page.goto(f"{BASE}{path}", wait_until="load")
        page.wait_for_timeout(wait)
        return r

    def body_text():
        return page.locator("body").inner_text()

    # ------------------------------------------------------------------ sign in
    go("/admin/login")
    page.get_by_label("Email").fill(ADMIN_EMAIL)
    page.get_by_label("Password").fill(ADMIN_PASSWORD)
    page.get_by_role("button", name=re.compile("Sign in", re.I)).click()
    page.wait_for_url(re.compile(r"/admin$"), timeout=20000)
    ok("the owner signs in", "/admin/login" not in page.url, page.url)

    # ------------------------------------------------------------------ the Pictures page with the driver on
    r = go("/admin/media")
    ok("the Pictures page opens", r.status == 200 and page.get_by_role("heading", level=1, name="Pictures").count() == 1, str(r.status))
    start = page.locator("li.adm-media-tile").count()

    png = tiny_png(os.path.join(tempfile.mkdtemp(), "cloud-check.png"), width=96, height=120)
    page.locator("input[type=file]").first.set_input_files(png)

    if not LIVE:
        # ---------------------------------------------------------------- no real account: the failure must be plain and harmless
        try:
            page.get_by_text(re.compile(r"could not be saved to storage", re.I)).first.wait_for(timeout=70000)
            said_so = True
        except Exception:
            said_so = False
        text = body_text()
        ok("an upload that cannot be completed says so in plain words", said_so, text[:160].replace("\n", " "))
        ok("and shows no technical detail or credentials", not re.search(r"api\.cloudinary|ECONN|ENOTFOUND|CloudinaryError|Invalid Signature|dummy|secret", text, re.I))
        page.wait_for_timeout(1500)
        ok("and records no picture", page.locator("li.adm-media-tile").count() == start)

        # the shop itself does not depend on the picture service to look right
        go("/shop?gfx=off", 2500)
        loaded = page.locator("img").evaluate_all("els => els.filter(e => e.complete && e.naturalWidth > 0).length")
        ok("the shop still shows its pictures", loaded > 0, f"{loaded} loaded")
    else:
        # ---------------------------------------------------------------- a real account: upload, show, delete
        try:
            page.get_by_text("Uploaded.").first.wait_for(timeout=70000)
            uploaded = True
        except Exception:
            uploaded = False
        ok("a picture uploads to Cloudinary", uploaded, body_text()[:200].replace("\n", " "))
        page.wait_for_timeout(2500)
        tiles = page.locator("li.adm-media-tile")
        # the list is newest first and a page holds 24 pictures, so a full first page stays at 24
        ok("it is listed", tiles.count() == min(start + 1, 24), f"{tiles.count()} tiles, {start} before")
        tile = tiles.first
        address = tile.locator(".mono").first.inner_text()
        ok("its address is on Cloudinary's CDN", re.match(r"^https://res\.cloudinary\.com/[^/]+/image/upload/[^/]+/\d{4}/\d{2}/[0-9a-f]{18}\.png$", address.strip()) is not None, address)
        thumb = tile.locator("img.adm-media-thumb")
        try:
            page.wait_for_function("el => el.complete && el.naturalWidth > 0", arg=thumb.first.element_handle(), timeout=20000)
            shown = True
        except Exception:
            shown = False
        ok("its thumbnail loads from Cloudinary through the image optimiser", shown, (thumb.first.get_attribute("src") or "")[:120])

        tile.get_by_role("button", name="Delete").click()
        page.wait_for_timeout(300)
        page.get_by_role("button", name="Yes", exact=True).first.click()
        page.wait_for_timeout(3500)
        ok("deleting it removes it from the list", page.locator("li.adm-media-tile").count() == start, f"{page.locator('li.adm-media-tile').count()} tiles")

        gone = False
        for _ in range(12):  # the CDN may need a few seconds to forget it
            status = context.request.get(address.strip()).status
            if status == 404:
                gone = True
                break
            time.sleep(5)
        ok("and Cloudinary no longer serves it", gone, f"last status {status}")

    b.close()
    report.finish(logs)
