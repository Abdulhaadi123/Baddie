#!/usr/bin/env python3
"""End-to-end shopper journey with real clicks in a real browser (3D is switched off with ?gfx=off so it is quick and repeatable).

Walks the whole customer side against a running site: guest checkout (cash on delivery), confirmation and tracking, signing up
(the guest order only joins the account once the email is verified), email verification and password reset through the mail
outbox, wishlist sync across sign-out / sign-in, discount codes, a cash-on-delivery checkout with no other way to pay, cancelling an order, saved addresses,
every static page and the contact form. (The search box and the newsletter form are in e2e-search.py.)
Prints PASS/FAIL per step plus any console problems, and exits 1 if anything failed.

Needs a running site, Python Playwright and Google Chrome. Use a throw-away data directory, because it places real orders:
    BADDIE_DATA_DIR=/tmp/baddie-e2e ADMIN_EMAIL=owner@baddie.test ADMIN_PASSWORD='correct horse battery staple' npm run dev
    E2E_DATA_DIR=/tmp/baddie-e2e python3 scripts/e2e-flow.py http://localhost:3000

The emailed links are read from the mail outbox (see e2e_common.py): from db.json when E2E_DATA_DIR points at the file store,
otherwise from the admin panel (E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD).
"""
import os
import re
import sys

from playwright.sync_api import sync_playwright

from e2e_common import CHROME_ARGS, Report, link_in, open_outbox, path_of, stamp

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()
EMAIL = f"ayesha.{RUN}@example.com"
PASSWORD = "blackflag-2026!"
NEW_PASSWORD = "redflag-2027?ok"

report = Report()
ok = report.ok


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    outbox = open_outbox(b, BASE)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    logs = []
    expecting_404 = {"on": False}  # the "page that does not exist" step makes the browser log one 404 on purpose
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") and not (expecting_404["on"] and "status of 404" in m.text) else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.on("response", lambda r: logs.append(f"[http {r.status}] {r.url}") if r.status >= 400 and "does-not-exist" not in r.url else None)
    page.set_default_timeout(15000)

    def go(path, wait=900):
        sep = "&" if "?" in path else "?"
        r = page.goto(f"{BASE}{path}{sep}gfx=off", wait_until="load")
        page.wait_for_timeout(wait)
        return r

    def add_to_bag(slug):
        go(f"/product/{slug}", 2200)
        page.get_by_role("button", name=re.compile(r"^Add to bag")).first.click()
        page.wait_for_timeout(700)

    def fill_address(prefix="ship", name="Ayesha Khan", city="Karachi"):
        page.locator(f"#{prefix}-name").fill(name)
        page.locator(f"#{prefix}-phone").fill("0300 1234567")
        page.locator(f"#{prefix}-line1").fill("House 12, Street 4, DHA Phase 6")
        page.locator(f"#{prefix}-city").fill(city)
        page.wait_for_timeout(300)

    # ---------------------------------------------------------------- 1. guest checkout, cash on delivery
    add_to_bag("red-flag")
    ok("drawer opens after add", page.get_by_role("dialog").count() > 0 or page.locator("[data-cart-drawer]").count() > 0, page.url)
    go("/cart", 1500)
    ok("cart shows the line", page.get_by_text("Red Flag").count() > 0)
    page.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
    page.wait_for_url(re.compile(r"/checkout"), timeout=15000)
    page.wait_for_timeout(1500)
    ok("went to checkout", "/checkout" in page.url, page.url)

    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_timeout(600)
    n_err = page.locator("[role=alert]").count()
    ok("empty submit shows errors", n_err >= 4, f"{n_err} alerts")

    page.get_by_label("Email", exact=True).fill(EMAIL)
    fill_address()
    prov = page.locator("#ship-province").input_value()
    ok("province auto-filled from city", prov == "Sindh", prov)
    page.get_by_label(re.compile(r"I have read and accept")).check()
    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_url(re.compile(r"/order-confirmation"), timeout=25000)
    page.wait_for_timeout(1500)
    m = re.search(r"order=(BD-\d+)", page.url)
    order_no = m.group(1) if m else ""
    ok("landed on confirmation with an order number", bool(order_no), page.url)
    ok("confirmation greets by name", page.get_by_text("Ayesha").count() > 0)
    ok("order number shown", page.get_by_text(order_no).count() > 0)
    ok("cash on delivery shows no bank details", page.get_by_text("Account number").count() == 0)
    # with the outbox driver nothing is delivered, so the page must not say that an email was sent
    ok("the confirmation does not claim an email was sent while no mail service is connected", page.get_by_text("emailed the details").count() == 0)
    ok("it still tells the shopper to keep the order number", page.get_by_text("Keep this order number").count() > 0)
    confirm_url = page.url
    mail = outbox.latest("order-confirmation", EMAIL)
    ok("confirmation email was queued", bool(mail) and order_no in mail["text"])

    # ---------------------------------------------------------------- 2. tracking
    page.get_by_role("link", name=re.compile(r"Track this order")).click()
    page.wait_for_url(re.compile(r"/track-order"), timeout=15000)
    page.wait_for_timeout(1500)
    ok("tracking shows the order", page.get_by_text("Order placed").count() > 0 and page.get_by_text(order_no).count() > 0)

    go("/track-order", 1200)
    page.get_by_label(re.compile(r"Order number")).fill(order_no)
    page.get_by_label(re.compile(r"Email or phone")).fill("someone@else.com")
    page.get_by_role("button", name=re.compile(r"Track")).click()
    page.wait_for_timeout(1800)
    ok("wrong email is refused", page.get_by_text("could not find an order").count() > 0)
    ok("a contact detail in the URL is not used to look an order up", (go(f"/track-order?order={order_no}&contact={EMAIL}", 1200), page.get_by_text("Order placed").count() == 0)[1])
    go("/track-order", 1200)
    page.get_by_label(re.compile(r"Order number")).fill(order_no)
    page.get_by_label(re.compile(r"Email or phone")).fill(EMAIL)
    page.get_by_role("button", name=re.compile(r"Track")).click()
    page.wait_for_timeout(1800)
    ok("tracking by number and email works", page.get_by_text("Order placed").count() > 0)

    # ---------------------------------------------------------------- 3. sign up: the guest order waits for a verified email
    go("/register?next=/account%3Ftab%3Dorders", 1300)
    page.get_by_label("Full name").fill("Ayesha Khan")
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill("short")
    page.get_by_label(re.compile(r"I agree to the")).check()
    page.get_by_role("button", name="Create account").click()
    page.wait_for_timeout(1500)
    ok("weak password is refused", page.get_by_text(re.compile(r"at least 8|too short|8 characters", re.I)).count() > 0)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Create account").click()
    page.wait_for_function("location.pathname === '/account'", timeout=20000)
    page.wait_for_timeout(1800)
    ok("register lands in the account", "/account" in page.url, page.url)
    ok("unverified banner is shown", page.get_by_text(re.compile(r"verify your email|confirm your email", re.I)).count() > 0)
    ok("the banner does not claim a link was emailed while no mail service is connected", page.get_by_text(re.compile(r"We sent a link to", re.I)).count() == 0)
    ok("the banner says email sending is not set up and offers no resend", page.get_by_text(re.compile(r"Email sending is not set up", re.I)).count() > 0 and page.get_by_role("button", name="Send it again").count() == 0)
    ok("guest order stays hidden until the email is verified", page.get_by_text(order_no).count() == 0)

    vmail = outbox.latest("email-verify", EMAIL)
    ok("verification email was queued", bool(vmail))
    vlink = link_in(vmail["text"]) if vmail else None
    ok("verification email carries a link", bool(vlink), vlink or "")
    if vlink:
        page.goto(f"{BASE}{path_of(vlink)}&gfx=off" if "?" in vlink else f"{BASE}{path_of(vlink)}?gfx=off", wait_until="load")
        page.wait_for_timeout(1200)
        page.get_by_role("button", name=re.compile(r"Confirm|Verify", re.I)).first.click()
        page.wait_for_timeout(2000)
        ok("email verified", page.get_by_text(re.compile(r"verified|confirmed", re.I)).count() > 0)
        go("/account?tab=orders", 1800)
        ok("guest order joins the account after verifying", page.get_by_text(order_no).count() > 0)

    # ---------------------------------------------------------------- 4. cancel from the account
    if page.get_by_role("button", name="View details").count():  # a lone order opens by itself
        page.get_by_role("button", name="View details").first.click()
    page.wait_for_timeout(400)
    page.get_by_role("button", name="Cancel order").first.click()
    page.wait_for_timeout(300)
    page.get_by_role("button", name=re.compile(r"Yes, cancel")).click()
    page.wait_for_timeout(1500)
    ok("order cancelled from the account", page.get_by_text("Cancelled").count() > 0)

    # ---------------------------------------------------------------- 5. saved addresses
    go("/account?tab=addresses", 1500)
    page.get_by_role("button", name=re.compile(r"Add an address|Add address")).first.click()
    page.wait_for_timeout(300)
    page.locator("#addr-name").fill("Ayesha Khan") if page.locator("#addr-name").count() else None
    page.locator("#addr-line1").fill("Flat 5, Block B, Gulshan")
    page.locator("#addr-city").fill("Karachi")
    page.locator("#addr-phone").fill("03001234567")
    page.get_by_role("button", name=re.compile(r"Save address")).click()
    page.wait_for_timeout(1500)
    ok("address saved", page.get_by_text("Flat 5, Block B, Gulshan").count() > 0)

    # ---------------------------------------------------------------- 6. log out, wrong password, log in
    go("/account?tab=details", 1500)
    page.get_by_role("button", name=re.compile(r"Log out|Sign out")).first.click()
    page.wait_for_timeout(1500)
    go("/account", 1200)
    ok("account needs a session again", "/login" in page.url, page.url)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill("wrong-password-1")
    page.get_by_role("button", name="Log in").click()
    page.wait_for_timeout(1800)
    ok("wrong password is rejected", page.get_by_text(re.compile(r"do not match|incorrect|invalid", re.I)).count() > 0)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_function("location.pathname === '/account'", timeout=15000)
    ok("log in works and returns to the page asked for", True, page.url)

    # ---------------------------------------------------------------- 7. wishlist follows the account
    go("/shop", 2500)
    page.get_by_role("button", name=re.compile(r"^Save .* to wishlist")).first.click()
    page.wait_for_timeout(1200)
    go("/wishlist", 1500)
    ok("wishlist lists the saved fragrance", page.locator("section[aria-label='Saved fragrances'] article[data-product-card]").count() == 1)
    go("/account?tab=details", 1200)
    page.get_by_role("button", name=re.compile(r"Log out|Sign out")).first.click()
    page.wait_for_timeout(1500)
    go("/wishlist", 1500)
    ok("wishlist is empty after signing out", page.locator("section[aria-label='Saved fragrances'] article[data-product-card]").count() == 0)
    go("/login?next=/wishlist", 1200)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_function("location.pathname === '/wishlist'", timeout=15000)
    page.wait_for_timeout(1500)
    ok("wishlist comes back after signing in", page.locator("section[aria-label='Saved fragrances'] article[data-product-card]").count() == 1)

    # ---------------------------------------------------------------- 8. discount code, and cash on delivery as the only way to pay
    add_to_bag("black-flag")
    go("/cart", 1500)
    page.get_by_label("Discount code").fill("nonsense")
    page.get_by_role("button", name="Apply").click()
    page.wait_for_timeout(1200)
    ok("unknown code is refused", page.get_by_text(re.compile(r"not valid|do not recognise|could not find|isn.t valid", re.I)).count() > 0)
    page.get_by_label("Discount code").fill("baddie10")
    page.get_by_role("button", name="Apply").click()
    page.wait_for_timeout(1200)
    ok("valid code applies", page.get_by_text("BADDIE10").count() > 0)
    page.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
    page.wait_for_url(re.compile(r"/checkout"), timeout=15000)
    page.wait_for_timeout(1500)
    ok("checkout is prefilled for a signed-in shopper", page.get_by_label("Email", exact=True).input_value() == EMAIL)
    ok("the saved address is offered and chosen", page.get_by_role("radiogroup", name="Saved addresses").count() == 1 and page.locator("#ship-line1").count() == 0)
    pay = page.get_by_role("radiogroup", name="Payment method")
    ok("cash on delivery is the only way to pay, and it is chosen", pay.get_by_role("radio").count() == 1 and pay.get_by_role("radio", name=re.compile(r"^Cash on delivery")).is_checked())
    ok("checkout offers no bank transfer", page.get_by_text(re.compile(r"bank transfer|IBAN|account number", re.I)).count() == 0)
    page.get_by_label(re.compile(r"I have read and accept")).check()
    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_url(re.compile(r"/order-confirmation"), timeout=25000)
    page.wait_for_timeout(1500)
    m2 = re.search(r"order=(BD-\d+)", page.url)
    order2 = m2.group(1) if m2 else ""
    ok("second order placed", bool(order2) and order2 != order_no, order2)
    ok("the confirmation page tells them to keep the cash ready, and shows no bank account", page.get_by_text(re.compile(r"in cash ready for the courier", re.I)).count() > 0 and page.get_by_text(re.compile(r"Account (number|title)|IBAN", re.I)).count() == 0)
    ok("discount is on the order", page.get_by_text("BADDIE10").count() > 0)

    # ---------------------------------------------------------------- 9. password reset
    go("/account?tab=details", 1200)
    page.get_by_role("button", name=re.compile(r"Log out|Sign out")).first.click()
    page.wait_for_timeout(1500)
    go("/forgot-password", 1200)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_role("button", name="Send me the link").click()
    page.wait_for_timeout(1800)
    ok("the reset screen does not say to check an inbox while no mail service is connected", page.get_by_text(re.compile(r"check your inbox", re.I)).count() == 0)
    ok("it says email sending is not set up", page.get_by_text(re.compile(r"Email sending is not set up", re.I)).count() > 0)
    rmail = outbox.latest("customer-password-reset", EMAIL)
    ok("reset email was queued", bool(rmail))
    rlink = link_in(rmail["text"]) if rmail else None
    if rlink:
        page.goto(f"{BASE}{path_of(rlink)}", wait_until="load")
        page.wait_for_timeout(1200)
        page.get_by_label("New password", exact=True).fill(NEW_PASSWORD)
        page.get_by_label("Repeat the new password").fill(NEW_PASSWORD)
        page.get_by_role("button", name="Save new password").click()
        page.wait_for_timeout(2000)
        ok("password reset succeeds", page.get_by_text(re.compile(r"password (has been )?(changed|updated|saved)|log in", re.I)).count() > 0)
        go("/login", 1000)
        page.get_by_label("Email", exact=True).fill(EMAIL)
        page.get_by_label("Password", exact=True).fill(PASSWORD)
        page.get_by_role("button", name="Log in").click()
        page.wait_for_timeout(1800)
        ok("old password no longer works", "/login" in page.url)
        page.get_by_label("Password", exact=True).fill(NEW_PASSWORD)
        page.get_by_role("button", name="Log in").click()
        page.wait_for_function("location.pathname === '/account'", timeout=15000)
        ok("new password works", True)
        page.goto(f"{BASE}{path_of(rlink)}", wait_until="load")
        page.wait_for_timeout(1000)
        ok("a used reset link is dead", page.get_by_label("New password", exact=True).count() == 0 or page.get_by_text(re.compile(r"expired|invalid|already", re.I)).count() > 0)

    # ---------------------------------------------------------------- 10. static pages
    for path in ["/about", "/contact", "/faq", "/shipping", "/returns", "/privacy", "/terms", "/forgot-password", "/does-not-exist"]:
        expecting_404["on"] = path == "/does-not-exist"
        r = go(path, 600)
        expecting_404["on"] = False
        h1 = page.locator("h1").first.inner_text() if page.locator("h1").count() else ""
        want = 404 if path == "/does-not-exist" else 200
        ok(f"{path} -> {want}", r.status == want and h1.strip() != "", f"{r.status} h1={h1!r}")

    # ---------------------------------------------------------------- 11. contact form
    go("/contact", 1000)
    page.get_by_role("button", name="Send message").click()
    page.wait_for_timeout(400)
    ok("contact form validates", page.locator("[role=alert]").count() >= 2)
    page.get_by_label("Your name").fill("Sara Ali")
    page.get_by_label("Email", exact=True).fill("sara@example.com")
    page.get_by_role("textbox", name="Message").fill("Do you have the Red Flag in a bigger size?")
    page.get_by_role("button", name="Send message").click()
    page.wait_for_timeout(1800)
    ok("contact form sends", page.get_by_text(re.compile(r"thank|received|we.ll reply|sent", re.I)).count() > 0)

    b.close()

report.finish(logs)
