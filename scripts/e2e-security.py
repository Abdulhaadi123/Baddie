#!/usr/bin/env python3
"""Security checks against a running shop, from the outside, the way an attacker or a careless visitor would meet it.

Covers: the admin panel and its upload and download routes are closed to anyone who is signed out or lacks the permission;
requests that come from another website are refused (including a genuine, correctly filled-in sign-in form carrying a forged
Origin); the staff and shopper sessions cannot stand in for each other; repeated wrong passwords lock an account without
helping the next guess; files outside the picture store are never served; pages carry the right cache, framing and
sniffing headers; and text typed by visitors or by staff is shown as text, never run.

Use a throw-away data directory, because it creates accounts and locks one of them for 15 minutes:
    E2E_DATA_DIR=/tmp/baddie-e2e python3 scripts/e2e-security.py http://localhost:3000
"""
import http.client
import os
import re
import sys
import tempfile
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

from e2e_common import ADMIN_EMAIL, ADMIN_PASSWORD, CHROME_ARGS, Report, open_outbox, path_of, stamp, tiny_png

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()
HOST = urlparse(BASE)
STAFF_EMAIL = f"lock.{RUN}@example.com"
STAFF_PASSWORD = "Walnut-Harbour-Quartz-5521"
CUSTOMER_EMAIL = f"zed.{RUN}@example.com"
CUSTOMER_PASSWORD = "blackflag-2026!"
XSS_NAME = "Zed <img src=x onerror=\"window.__xss=1\">"

report = Report()
ok = report.ok


def raw_get(path):
    """A GET with the path sent exactly as given (browsers and HTTP libraries tidy up `..`, which would hide the test)."""
    conn = http.client.HTTPConnection(HOST.hostname, HOST.port or 80, timeout=15)
    conn.request("GET", path, headers={"Host": HOST.netloc})
    r = conn.getresponse()
    body = r.read(4000)
    conn.close()
    return r.status, dict((k.lower(), v) for k, v in r.getheaders()), body


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    outbox = open_outbox(b, BASE)
    logs = []
    png_bytes = open(tiny_png(os.path.join(tempfile.mkdtemp(), "probe.png")), "rb").read()
    upload = {"file": {"name": "probe.png", "mimeType": "image/png", "buffer": png_bytes}}

    def new_page(ctx):
        page = ctx.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        return page

    def has_text(page, text):
        return page.get_by_text(re.compile(text, re.I)).count() > 0

    def sign_in(page, email, password):
        page.goto(f"{BASE}/admin/login", wait_until="load")
        page.get_by_label("Email").fill(email)
        page.get_by_label("Password").fill(password)
        page.get_by_role("button", name=re.compile("Sign in", re.I)).click()

    anon = p.request.new_context(base_url=BASE)

    # ================================================================== 1. the admin panel is closed to anyone signed out
    for path in ["/admin", "/admin/orders", "/admin/products", "/admin/products/new", "/admin/customers", "/admin/settings", "/admin/staff", "/admin/audit", "/admin/outbox", "/admin/media", "/admin/newsletter", "/admin/newsletter/export", "/admin/orders/ord_nothing/print"]:
        r = anon.get(path, max_redirects=0)
        where = r.headers.get("location", "")
        ok(f"signed out, {path} sends you to sign-in", r.status in (302, 303, 307, 308) and "/admin/login" in where or r.status in (401, 403), f"{r.status} {where[:60]}")
        ok(f"signed out, {path} shows no data", not re.search(r"BD-\d{4,}|@baddie|owner@", r.text()) and "text/csv" not in r.headers.get("content-type", ""))
    r = anon.post("/api/admin/media", multipart=upload)
    ok("signed out, the picture upload is refused", r.status == 401, str(r.status))
    r = anon.get("/api/admin/media")
    ok("the upload route does not answer GET", r.status in (404, 405), str(r.status))

    # ================================================================== 2. files outside the picture store are never served
    for path in ["/media/../../package.json", "/media/..%2f..%2fpackage.json", "/media/%2e%2e/%2e%2e/.env", "/media/2026/12/../../../next.config.ts", "/media/.data/db.json", "/media/x.png/../../package.json", "/media/2026/12/%00.png"]:
        status, headers, body = raw_get(path)
        ok(f"{path} is not served", status in (400, 404) and b"\"name\"" not in body and b"BADDIE_" not in body, str(status))
    for path in ["/.data/db.json", "/db.json", "/.env", "/.env.local", "/package.json", "/next.config.ts", "/tsconfig.json", "/src/lib/store-settings.ts", "/scripts/admin.ts", "/.git/config", "/node_modules/next/package.json"]:
        r = anon.get(path, max_redirects=0)
        body = r.text()
        ok(f"{path} is not public", r.status in (404, 400) or (r.status in (301, 302, 307, 308) and "/admin" not in r.headers.get("location", "")) and "passwordHash" not in body, str(r.status))

    # ================================================================== 3. headers
    r = anon.get("/admin/login")
    h = r.headers
    ok("the sign-in page is never cached", "no-store" in h.get("cache-control", ""), h.get("cache-control", ""))
    ok("the sign-in page cannot be framed (DENY, once)", h.get("x-frame-options", "").upper() == "DENY", h.get("x-frame-options", ""))
    ok("the sign-in page asks search engines to stay away", "noindex" in h.get("x-robots-tag", ""), h.get("x-robots-tag", ""))
    ok("browsers are told not to sniff types", h.get("x-content-type-options", "").lower() == "nosniff")
    ok("the server does not announce what it runs on", "x-powered-by" not in h)
    r = anon.get("/")
    h = r.headers
    ok("the shop can be framed only by itself", h.get("x-frame-options", "").upper() == "SAMEORIGIN", h.get("x-frame-options", ""))
    ok("the shop switches off camera, microphone and location", "camera=()" in h.get("permissions-policy", ""))
    for path in ["/account", "/checkout", "/track-order", "/order-confirmation"]:
        r = anon.get(path, max_redirects=0)
        cc = r.headers.get("cache-control", "")
        ok(f"{path} is not kept in a shared cache", "no-store" in cc or "private" in cc or "no-cache" in cc, cc)
    r = anon.get("/shop")
    ok("the public catalogue shows no bank details", not re.search(r"IBAN|Account number|accountNumber", r.text()))
    r = anon.post("/api/contact", data="{not json", headers={"content-type": "application/json"})
    ok("a broken request gets a plain error with no stack trace", r.status in (400, 415, 422) and "node_modules" not in r.text() and " at " not in r.text(), f"{r.status} {r.text()[:80]}")

    # ================================================================== 4. signed in as the owner: cross-site requests are refused
    owner_ctx = b.new_context(viewport={"width": 1440, "height": 900})
    owner = new_page(owner_ctx)
    sign_in(owner, ADMIN_EMAIL, ADMIN_PASSWORD)
    owner.wait_for_function("!location.pathname.includes('/login')", timeout=20000)
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart=upload, headers={"Origin": "https://evil.example"})
    ok("an upload that claims to come from another website is refused", r.status == 403, str(r.status))
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart=upload, headers={"Sec-Fetch-Site": "cross-site"})
    ok("so is one the browser marks cross-site", r.status == 403, str(r.status))
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart=upload, headers={"Origin": "null"})
    ok("and one with an opaque origin", r.status == 403, str(r.status))
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart=upload, headers={"Origin": BASE})
    ok("the same upload from the shop's own origin works", r.status == 201, f"{r.status} {r.text()[:80]}")
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart={"file": {"name": "evil.png", "mimeType": "image/png", "buffer": b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"}}, headers={"Origin": BASE})
    ok("a file that only has a picture's name is refused", r.status == 422, f"{r.status} {r.text()[:80]}")
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", multipart={"file": {"name": "big.png", "mimeType": "image/png", "buffer": png_bytes + b"\0" * (6 * 1024 * 1024)}}, headers={"Origin": BASE})
    ok("a file over the size limit is refused", r.status in (413, 422), str(r.status))
    r = owner_ctx.request.post(f"{BASE}/api/admin/media", data="hello", headers={"Origin": BASE, "content-type": "text/plain"})
    ok("a non-form upload is refused", r.status == 415, str(r.status))

    # a genuine sign-in request, with the right password, replayed from "another website": it must not sign anyone in
    genuine = new_page(b.new_context())
    captured = {}

    def remember(req):
        if req.method == "POST" and req.url.split("?")[0].endswith("/admin/login") and "body" not in captured:
            captured["headers"] = dict(req.headers)
            captured["body"] = req.post_data_buffer

    genuine.on("request", remember)
    sign_in(genuine, ADMIN_EMAIL, ADMIN_PASSWORD)
    genuine.wait_for_function("!location.pathname.includes('/login')", timeout=20000)
    ok("a real sign-in request was captured to replay", bool(captured.get("body")) and "next-action" in captured["headers"])
    carry = {k: v for k, v in captured["headers"].items() if k not in ("cookie", "content-length", "host", "origin", "referer", "connection")}

    def replay(origin):
        ctx = p.request.new_context()
        resp = ctx.post(f"{BASE}/admin/login", headers={**carry, "origin": origin, "referer": origin + "/"}, data=captured["body"], max_redirects=0)
        cookies = [h["value"] for h in resp.headers_array if h["name"].lower() == "set-cookie" and "baddie_admin=" in h["value"] and not re.search(r"baddie_admin=;|Max-Age=0", h["value"])]
        status = resp.status
        ctx.dispose()
        return status, cookies

    status, cookies = replay(BASE)
    ok("replayed from the shop's own origin, the request signs in (so the test is a fair one)", bool(cookies), f"{status}")
    status, cookies = replay("https://evil.example")
    ok("replayed from another website, the same request creates no session", not cookies and status != 200 or not cookies, f"{status} {len(cookies)} cookies")
    status, cookies = replay("null")
    ok("and one with an opaque origin creates none either", not cookies, f"{status} {len(cookies)} cookies")

    # ================================================================== 5. two kinds of session that cannot stand in for each other
    shopper_ctx = b.new_context(viewport={"width": 1440, "height": 900})
    shopper = new_page(shopper_ctx)
    shopper.goto(f"{BASE}/register?gfx=off", wait_until="load")
    shopper.wait_for_timeout(1200)
    shopper.get_by_label("Full name").fill(XSS_NAME)
    shopper.get_by_label("Email", exact=True).fill(CUSTOMER_EMAIL)
    shopper.get_by_label("Password", exact=True).fill(CUSTOMER_PASSWORD)
    shopper.get_by_label(re.compile(r"I agree to the")).check()
    shopper.get_by_role("button", name="Create account").click()
    shopper.wait_for_function("location.pathname === '/account'", timeout=20000)
    shopper.wait_for_timeout(1500)
    customer_cookie = next(c for c in shopper_ctx.cookies() if c["name"].endswith("baddie_session"))
    staff_cookie = next(c for c in owner_ctx.cookies() if c["name"].endswith("baddie_admin"))
    shopper.goto(f"{BASE}/admin", wait_until="load")
    ok("a signed-in shopper is turned away from the admin panel", "/admin/login" in shopper.url, shopper.url)
    swap = b.new_context()
    swap.add_cookies([{"name": "baddie_admin", "value": customer_cookie["value"], "url": BASE}])
    sp = new_page(swap)
    sp.goto(f"{BASE}/admin", wait_until="load")
    ok("a shopper's token placed in the admin cookie opens nothing", "/admin/login" in sp.url, sp.url)
    swap2 = b.new_context()
    swap2.add_cookies([{"name": "baddie_session", "value": staff_cookie["value"], "url": BASE}])
    sp2 = new_page(swap2)
    sp2.goto(f"{BASE}/account?gfx=off", wait_until="load")
    sp2.wait_for_timeout(800)
    ok("and a staff token in the shopper cookie opens no account", "/login" in sp2.url, sp2.url)
    swap3 = b.new_context()
    swap3.add_cookies([{"name": "baddie_admin", "value": "x" * 43, "url": BASE}])
    sp3 = new_page(swap3)
    sp3.goto(f"{BASE}/admin/orders", wait_until="load")
    ok("a made-up token opens nothing", "/admin/login" in sp3.url, sp3.url)
    shopper.goto(f"{BASE}/account?gfx=off", wait_until="load")
    shopper.wait_for_timeout(1500)
    ok("a name with markup in it does not run anything", shopper.locator("img[src='x']").count() == 0 and shopper.evaluate("() => window.__xss === undefined"))

    # ================================================================== 6. text is shown as text
    msg = "Hello <img src=x onerror=\"window.__xss=2\"> <script>window.__xss=3</script> [click](javascript:alert(1)) **bold**"
    contact = new_page(b.new_context())
    contact.goto(f"{BASE}/contact?gfx=off", wait_until="load")
    contact.wait_for_timeout(1200)
    contact.get_by_label("Your name").fill("Probe <b>Person</b>")
    contact.get_by_label("Email", exact=True).fill(f"probe.{RUN}@example.com")
    contact.get_by_role("textbox", name="Message").fill(msg)
    contact.get_by_role("button", name="Send message").click()
    contact.wait_for_timeout(2000)
    owner.goto(f"{BASE}/admin/messages", wait_until="load")
    owner.wait_for_timeout(600)
    owner.get_by_role("link", name=re.compile("Probe")).first.click()
    owner.wait_for_url(re.compile(r"/admin/messages/[^/?]+$"))
    owner.wait_for_timeout(700)
    ok("a message with markup is shown to staff as text", has_text(owner, r"<img src=x") and owner.locator("main img[src='x']").count() == 0)
    ok("and nothing in it runs", owner.evaluate("() => window.__xss === undefined"))
    ok("and it makes no clickable javascript: link", owner.locator("a[href^='javascript:' i]").count() == 0)
    owner.goto(f"{BASE}/admin/customers?q={CUSTOMER_EMAIL}", wait_until="load")
    owner.wait_for_timeout(700)
    ok("a customer name with markup is shown to staff as text", has_text(owner, r"<img src=x") and owner.locator("main img[src='x']").count() == 0 and owner.evaluate("() => window.__xss === undefined"))

    owner.goto(f"{BASE}/admin/content/faq", wait_until="load")
    owner.wait_for_timeout(700)
    q = f"Probe question {RUN} <img src=x onerror=\"window.__xss=4\">"
    owner.get_by_label("Heading").fill("Orders and payment")
    owner.get_by_label("Question").fill(q)
    owner.get_by_label("Answer").fill("See <script>window.__xss=5</script> and [here](javascript:alert(1)).")
    owner.get_by_label("Link label").fill("Click")
    owner.get_by_label("Link address").fill("javascript:alert(1)")
    owner.get_by_role("button", name="Add question").click()
    owner.wait_for_timeout(1600)
    ok("a javascript: link is refused in the FAQ form", has_text(owner, r"start with /|https://|internal|inside the shop|link address"))
    owner.get_by_label("Link label").fill("")
    owner.get_by_label("Link address").fill("")
    owner.get_by_role("button", name="Add question").click()
    owner.wait_for_timeout(1600)
    reader = new_page(b.new_context())
    reader.goto(f"{BASE}/faq?gfx=off", wait_until="load")
    reader.wait_for_timeout(1500)
    ok("FAQ text with markup is shown as text on the shop", reader.get_by_text(re.compile(r"Probe question")).count() > 0 and reader.locator("main img[src='x']").count() == 0)
    ok("nothing in it runs", reader.evaluate("() => window.__xss === undefined"))
    ok("and no javascript: link exists on the page", reader.locator("a[href^='javascript:' i]").count() == 0)
    owner.goto(f"{BASE}/admin/content/faq", wait_until="load")
    owner.wait_for_timeout(700)
    row = owner.locator("li, tr, article").filter(has_text=f"Probe question {RUN}").first
    row.get_by_role("button", name="Delete").click()
    owner.wait_for_timeout(300)
    owner.get_by_role("button", name="Yes", exact=True).first.click()
    owner.wait_for_timeout(1500)

    # ================================================================== 7. staff roles hold on the upload route as well
    owner.goto(f"{BASE}/admin/staff/new", wait_until="load")
    owner.get_by_label("Their name").fill("Lock Probe")
    owner.get_by_label("Their email").fill(STAFF_EMAIL)
    owner.get_by_label("Role").select_option("support")
    owner.get_by_role("button", name="Send invitation").click()
    owner.wait_for_timeout(1800)
    invite = owner.get_by_label("One-time link").input_value()
    probe = b.new_context()
    pp = new_page(probe)
    pp.goto(f"{BASE}{path_of(invite)}", wait_until="load")
    pp.get_by_label("New password", exact=True).fill(STAFF_PASSWORD)
    pp.get_by_label("Repeat the new password").fill(STAFF_PASSWORD)
    pp.get_by_role("button", name="Set password").click()
    pp.wait_for_url(re.compile(r"/admin/login"), timeout=15000)
    sign_in(pp, STAFF_EMAIL, STAFF_PASSWORD)
    pp.wait_for_url(re.compile(r"/admin$"), timeout=15000)
    r = probe.request.post(f"{BASE}/api/admin/media", multipart=upload, headers={"Origin": BASE})
    ok("a support account cannot upload pictures", r.status == 403, str(r.status))
    r = probe.request.get(f"{BASE}/admin/newsletter/export")
    ok("nor download the subscriber list", r.status in (401, 403) and "text/csv" not in r.headers.get("content-type", ""), str(r.status))

    # ================================================================== 8. wrong passwords lock an account without helping the next guess
    guesser = new_page(b.new_context())
    msgs = []
    for i in range(6):
        sign_in(guesser, STAFF_EMAIL, f"wrong-guess-{i}-xyz")
        guesser.wait_for_timeout(1300)
        msgs.append(guesser.locator("[role=alert]").first.inner_text() if guesser.locator("[role=alert]").count() else "")
    ok("the first wrong passwords get the same plain answer", all(re.search(r"do not match|incorrect|invalid", m, re.I) for m in msgs[:4]), str(msgs[:4]))
    ok("after five wrong passwords the account is locked", any("Too many" in m for m in msgs[4:]), str(msgs[4:]))
    sign_in(guesser, STAFF_EMAIL, STAFF_PASSWORD)
    guesser.wait_for_timeout(1500)
    ok("and while locked even the right password is refused", has_text(guesser, "Too many sign-in attempts") and "/admin/login" in guesser.url, guesser.url)
    other = new_page(b.new_context())
    sign_in(other, ADMIN_EMAIL, ADMIN_PASSWORD)
    other.wait_for_function("!location.pathname.includes('/login')", timeout=20000)
    ok("the lock is per account: the owner can still sign in", "/admin/login" not in other.url)
    sign_in(guesser, f"nobody.{RUN}@example.com", "whatever-1234")
    guesser.wait_for_timeout(1500)
    ok("an unknown email gets the same plain answer as a wrong password", has_text(guesser, r"do not match|incorrect|invalid") and not has_text(guesser, r"no account|not found|unknown"))

    cust = new_page(b.new_context())
    texts = []
    for i in range(6):
        cust.goto(f"{BASE}/login?gfx=off", wait_until="load")
        cust.wait_for_timeout(500)
        cust.get_by_label("Email", exact=True).fill(CUSTOMER_EMAIL)
        cust.get_by_label("Password", exact=True).fill(f"wrong-guess-{i}-xyz")
        cust.get_by_role("button", name="Log in").click()
        cust.wait_for_timeout(1300)
        texts.append(cust.locator("[role=alert]").first.inner_text() if cust.locator("[role=alert]").count() else "")
    ok("a shopper's account locks after repeated wrong passwords", any("Too many" in t for t in texts[4:]), str(texts))
    cust.goto(f"{BASE}/login?gfx=off", wait_until="load")
    cust.wait_for_timeout(500)
    cust.get_by_label("Email", exact=True).fill(CUSTOMER_EMAIL)
    cust.get_by_label("Password", exact=True).fill(CUSTOMER_PASSWORD)
    cust.get_by_role("button", name="Log in").click()
    cust.wait_for_timeout(1500)
    ok("and the right password is refused while it is locked", "/login" in cust.url and cust.get_by_text(re.compile("Too many", re.I)).count() > 0, cust.url)

    # ================================================================== 9. every session ends on the server
    r = owner_ctx.request.get(f"{BASE}/admin/orders", max_redirects=0)
    ok("before sign-out the owner's session works", r.status == 200, str(r.status))
    owner.get_by_role("button", name="Sign out").first.click()
    owner.wait_for_url(re.compile(r"/admin/login"), timeout=15000)
    r = owner_ctx.request.get(f"{BASE}/admin/orders", max_redirects=0)
    ok("after sign-out the same browser is refused", r.status in (302, 303, 307, 308), str(r.status))
    replay = b.new_context()
    replay.add_cookies([{"name": "baddie_admin", "value": staff_cookie["value"], "url": BASE}])
    r = replay.request.get(f"{BASE}/admin/orders", max_redirects=0)
    ok("and so is a copy of the old cookie", r.status in (302, 303, 307, 308), str(r.status))

    b.close()

report.finish(logs)
