#!/usr/bin/env python3
"""Checks, with real clicks in a real browser, that every picture on the shop comes from the picture storage and loads, and
that the "Site photos" card in the admin settings really changes what visitors see.

Public pages: home, shop, a collection, a product, the story page and the unboxing page are opened and scrolled from top to
bottom. Every picture on them must have loaded (so none is broken), must be served from the shop's own picture address
(/media/...) or from Cloudinary, and must not be a file of the site itself (/products/..., /images/...). No request for a
picture may fail and the console must stay quiet.

Admin: the Site photos card shows the five photographs the import stored. A photograph is replaced with a newly uploaded
one (it appears on the home page and the story page), removed (the page simply leaves it out), and put back from the
uploads. The Pictures page shows which pictures are in use and only offers to delete the ones that are not.

Needs a shop that has been through `npm run migrate`, a running site, Python Playwright and Google Chrome. It uploads and then
deletes one small picture and puts the original photograph back, but use a throw-away data directory anyway:
    python3 scripts/e2e-images.py http://localhost:3000
Sign-in uses E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (the defaults match the other scripts).
"""
import os
import re
import sys
import tempfile
from urllib.parse import parse_qs, unquote, urlparse

from playwright.sync_api import sync_playwright

from e2e_common import ADMIN_EMAIL, ADMIN_PASSWORD, CHROME_ARGS, Report, stamp, tiny_png

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()
HOME_HOST = urlparse(BASE).hostname
TALL = "red-flag-boxes-tall.jpg"

report = Report()
ok = report.ok

IMAGES_JS = """() => [...document.images].map((i) => ({
  src: i.getAttribute('src') || '',
  current: i.currentSrc || i.src || '',
  loaded: i.complete && i.naturalWidth > 0,
  shown: !!(i.offsetWidth || i.offsetHeight),
  alt: i.alt || '',
}))"""


def target_of(src):
    """Where a picture really comes from: the address behind /_next/image, or the address itself."""
    if not src or src.startswith("data:"):
        return src
    url = urlparse(src)
    if url.path.endswith("/_next/image"):
        inner = parse_qs(url.query).get("url", [""])[0]
        return unquote(inner)
    return src


def is_store_picture(target):
    """A picture of the shop's own storage: the /media route (local storage) or Cloudinary's delivery address."""
    parts = urlparse(target)
    return parts.path.startswith("/media/") or (parts.hostname == "res.cloudinary.com" and "/image/upload/" in parts.path)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    logs = []
    failed_requests = []

    def new_page(ctx):
        page = ctx.new_page()
        page.set_default_timeout(15000)

        def on_console(m):
            if m.type == "error" and not re.search(r"Failed to load resource|Encountered a script tag|LCP", m.text):
                logs.append(f"[console] {m.text[:220]}")

        page.on("console", on_console)
        page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        page.on("response", lambda r: failed_requests.append(f"{r.status} {r.url[:140]}") if r.request.resource_type == "image" and r.status >= 400 else None)
        return page

    shop = new_page(b.new_context(viewport={"width": 1440, "height": 900}, ignore_https_errors=True))
    mobile = new_page(b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, ignore_https_errors=True))

    def scroll_through(page):
        height = page.evaluate("document.documentElement.scrollHeight")
        y = 0
        while y < height:
            page.evaluate(f"window.scrollTo(0, {y})")
            page.wait_for_timeout(110)
            y += 450
            height = page.evaluate("document.documentElement.scrollHeight")
        page.wait_for_timeout(500)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(700)

    def settle(page, seconds=20):
        """Waits until every picture that is on screen has finished loading: the first request for each size is encoded on
        the fly (AVIF), which a small machine does slowly, so a picture that is still on its way is not a broken one."""
        for _ in range(seconds * 4):
            pending = page.evaluate("() => [...document.images].filter((i) => (i.offsetWidth || i.offsetHeight) && !i.complete).length")
            if pending == 0:
                return
            page.wait_for_timeout(250)

    def look(page, path, wait=1200):
        """Opens a public page, scrolls it through and returns the pictures on it."""
        r = page.goto(f"{BASE}{path}{'&' if '?' in path else '?'}gfx=off", wait_until="load")
        page.wait_for_timeout(wait)
        scroll_through(page)
        settle(page)
        # pictures in a sideways carousel are loaded only when they are brought into view: do that for any still waiting
        waiting = page.evaluate("() => [...document.images].flatMap((i, n) => ((i.offsetWidth || i.offsetHeight) && !i.complete ? [n] : []))")
        for n in waiting[:60]:
            page.evaluate("(n) => document.images[n].scrollIntoView({ block: 'center', inline: 'center' })", n)
            page.wait_for_timeout(200)
        if waiting:
            settle(page)
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(400)
        pics = page.evaluate(IMAGES_JS)
        for pic in pics:
            pic["target"] = target_of(pic["current"] or pic["src"])
        return r, pics

    def audit(page, label, path, at_least, want=None):
        r, pics = look(page, path)
        shown = [x for x in pics if x["shown"]]
        broken = [x["target"] for x in shown if not x["loaded"]]
        static = [x["target"] for x in pics if re.match(r"^(/products/|/images/)", x["target"] or "")]
        foreign = [x["target"] for x in pics if x["target"].startswith("http") and urlparse(x["target"]).hostname not in {HOME_HOST, "res.cloudinary.com"}]
        elsewhere = [x["target"] for x in shown if x["target"] and not x["target"].startswith("data:") and not is_store_picture(x["target"])]
        ok(f"{label}: the page opens", bool(r) and r.status == 200, str(r.status if r else None))
        ok(f"{label}: at least {at_least} pictures are on it", len(shown) >= at_least, f"{len(shown)} shown")
        ok(f"{label}: every picture on it loaded", not broken, ", ".join(broken[:3]))
        ok(f"{label}: no picture is a file of the site itself (/products, /images)", not static, ", ".join(static[:3]))
        ok(f"{label}: every picture comes from the picture storage (/media or Cloudinary)", not foreign and not elsewhere, ", ".join((foreign + elsewhere)[:3]))
        if want:
            ok(f"{label}: {want[0]}", any(want[1] in (x["target"] or "") for x in pics), f"looked for {want[1]}")
        return pics

    # ============================================================ A. what visitors see, on a computer and on a phone
    home = audit(shop, "home", "/", 6, ("it shows the site photographs", "/site/"))
    audit(shop, "shop", "/shop", 12)
    shop.goto(f"{BASE}/collections?gfx=off", wait_until="load")
    shop.wait_for_timeout(900)
    first_collection = next((h for h in shop.locator("a[href^='/collections/']").evaluate_all("els => els.map(e => e.getAttribute('href'))") if h and h != "/collections"), None)
    ok("the collections page links to a collection", bool(first_collection), str(first_collection))
    if first_collection:
        audit(shop, "a collection", first_collection, 2)
    audit(shop, "a product", "/product/red-flag", 3, ("its own studio picture is shown", "/products/red-flag.png"))
    audit(shop, "story page", "/about", 2, ("it shows a site photograph", "/site/"))
    audit(shop, "unboxing page", "/unbox", 1, ("the unboxing uses the site photographs", "/site/"))
    audit(mobile, "home on a phone", "/", 4)
    audit(mobile, "shop on a phone", "/shop", 6)
    for path in ["/", "/shop", "/about", "/product/red-flag", "/unbox"]:
        look(mobile, path, 800)
        wide = mobile.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        ok(f"{path} does not scroll sideways on a phone", wide <= 1, f"{wide}px too wide")

    # ============================================================ B. the Site photos card
    owner = b.new_context(viewport={"width": 1440, "height": 1000}, ignore_https_errors=True)
    admin = new_page(owner)
    admin.goto(f"{BASE}/admin/login", wait_until="load")
    admin.get_by_label("Email").fill(ADMIN_EMAIL)
    admin.get_by_label("Password").fill(ADMIN_PASSWORD)
    admin.get_by_role("button", name=re.compile("Sign in", re.I)).click()
    admin.wait_for_url(re.compile(r"/admin$"), timeout=20000)

    def open_photos():
        admin.goto(f"{BASE}/admin/settings", wait_until="load")
        admin.wait_for_timeout(700)
        return admin.locator("#photos")

    def slot(card, label_part):
        return card.get_by_role("group", name=re.compile(label_part))

    def preview_target(group):
        img = group.locator("img.adm-media-img").first
        return target_of(img.get_attribute("src")) if img.count() else None

    def save_photos(card):
        card.get_by_role("button", name="Save photos").click()
        try:
            card.get_by_role("status").first.wait_for(timeout=9000)
            return True
        except Exception:
            return False

    card = open_photos()
    ok("the settings page has a Site photos card", card.count() == 1 and card.get_by_role("heading", name=re.compile("Site photos", re.I)).count() > 0)
    ok("it has a picker for each of the five places", card.locator("input[type=file]").count() == 5, str(card.locator("input[type=file]").count()))
    ok("each place shows the photograph the import stored", card.locator("img.adm-media-img").count() == 5 and all("/site/" in (target_of(i) or "") for i in card.locator("img.adm-media-img").evaluate_all("els => els.map(e => e.getAttribute('src'))")))
    tall = slot(card, "Tall shot of the boxes")
    original = preview_target(tall) or ""
    ok("the tall photograph is the one the import stored", original.endswith(f"/site/{TALL}"), original)

    # replace it with an uploaded picture
    png = os.path.join(tempfile.mkdtemp(), f"e2e-photo-{RUN}.png")
    tiny_png(png, 600, 800, (30, 90, 160))
    tall.locator("input[type=file]").set_input_files(png)
    for _ in range(40):  # the upload finishes when the preview shows another picture
        admin.wait_for_timeout(250)
        now = preview_target(slot(card, "Tall shot of the boxes")) or ""
        if now and TALL not in now:
            break
    admin.wait_for_timeout(300)
    uploaded = preview_target(slot(card, "Tall shot of the boxes"))
    ok("an uploaded picture replaces it in the card", bool(uploaded) and TALL not in uploaded and is_store_picture(uploaded), str(uploaded))
    ok("the card saves", save_photos(card))

    pics = look(shop, "/")[1]
    ok("the new picture is on the home page", any(x["target"] == uploaded and x["loaded"] for x in pics), str(uploaded))
    ok("the old one is gone from the home page", not any(TALL in (x["target"] or "") for x in pics))
    pics = look(shop, "/about")[1]
    ok("the new picture is on the story page", any(x["target"] == uploaded and x["loaded"] for x in pics))

    # remove it: the pages leave the place out and still work
    card = open_photos()
    tall = slot(card, "Tall shot of the boxes")
    tall.get_by_role("button", name="Remove").click()
    ok("a removed place says nothing is chosen", tall.get_by_text(re.compile("left out of the page")).count() == 1)
    ok("the card saves with a place empty", save_photos(card))
    for path, label in [("/", "home page"), ("/about", "story page"), ("/unbox", "unboxing page")]:
        r, pics = look(shop, path)
        ok(f"the {label} still opens with a place left out", bool(r) and r.status == 200, str(r.status if r else None))
        ok(f"the {label} no longer shows that photograph", not any(x["target"] == uploaded or TALL in (x["target"] or "") for x in pics))
        ok(f"the {label} has no broken pictures", all(x["loaded"] for x in pics if x["shown"]))
    card = open_photos()
    ok("after reloading, the empty place is still empty", slot(card, "Tall shot of the boxes").get_by_text(re.compile("left out of the page")).count() == 1)

    # put the original back from the uploads
    tall = slot(card, "Tall shot of the boxes")
    tall.get_by_role("button", name=re.compile("Choose from uploads")).click()
    # the list of uploads opens beside the picker, not inside it
    tall.locator("xpath=..").get_by_role("button", name=f"Use {TALL}").click()
    ok("the original photograph is chosen again", (preview_target(tall) or "") == original, str(preview_target(tall)))
    ok("the card saves the original", save_photos(card))
    pics = look(shop, "/")[1]
    ok("the original is back on the home page", any(x["target"] == original and x["loaded"] for x in pics))

    # the same card on a phone
    phone_admin = new_page(b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, ignore_https_errors=True))
    phone_admin.goto(f"{BASE}/admin/login", wait_until="load")
    phone_admin.get_by_label("Email").fill(ADMIN_EMAIL)
    phone_admin.get_by_label("Password").fill(ADMIN_PASSWORD)
    phone_admin.get_by_role("button", name=re.compile("Sign in", re.I)).click()
    phone_admin.wait_for_url(re.compile(r"/admin$"), timeout=20000)
    for path in ["/admin/settings", "/admin/media"]:
        phone_admin.goto(f"{BASE}{path}", wait_until="load")
        phone_admin.wait_for_timeout(900)
        wide = phone_admin.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        ok(f"{path} does not scroll sideways on a phone", wide <= 1, f"{wide}px too wide")

    # ============================================================ C. the Pictures page
    admin.goto(f"{BASE}/admin/media?page=1", wait_until="load")
    admin.wait_for_timeout(800)
    text = admin.locator("main").inner_text()
    ok("the Pictures page lists the imported photographs", "red-flag.png" in text or "red-flag-boxes" in text)
    first_page = admin.locator("li.adm-media-tile").count()
    admin.goto(f"{BASE}/admin/media?page=2", wait_until="load")
    admin.wait_for_timeout(500)
    second_page = admin.locator("li.adm-media-tile").count()
    ok("the whole library is listed, a page at a time", first_page == 24 and second_page >= 7, f"{first_page} + {second_page}")

    def tile_for(filename):
        for n in (1, 2, 3):
            admin.goto(f"{BASE}/admin/media?page={n}", wait_until="load")
            admin.wait_for_timeout(500)
            tile = admin.locator("li.adm-media-tile").filter(has_text=filename)
            if tile.count():
                return tile.first
        return None

    t = tile_for(TALL)
    ok("a photograph used by Site photos says so", t is not None and "Site photos" in t.inner_text(), (t.inner_text()[:160] if t else "tile not found"))
    ok("and is not offered for deletion", t is not None and t.get_by_role("button", name="Delete").count() == 0)
    t = tile_for(f"e2e-photo-{RUN}.png") or tile_for(os.path.basename(png))
    ok("the picture that was replaced is no longer in use", t is not None and "Used by" not in t.inner_text(), (t.inner_text()[:160] if t else "tile not found"))
    if t is not None:
        t.get_by_role("button", name="Delete").click()
        admin.wait_for_timeout(250)
        admin.get_by_role("button", name="Yes", exact=True).first.click()
        admin.wait_for_timeout(2000)
        absolute = lambda address: address if address.startswith("http") else f"{BASE}{address}"
        gone = shop.request.get(absolute(uploaded))
        ok("a deleted picture is no longer served", gone.status == 404, str(gone.status))
        ok("the stored original is still served", shop.request.get(absolute(original)).status == 200)

    ok("no picture request failed anywhere", not failed_requests, "; ".join(failed_requests[:3]))
    report.finish(logs)
    b.close()
