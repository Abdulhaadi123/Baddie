#!/usr/bin/env python3
"""End-to-end check of the shopper screens that e2e-flow.py does not click through, in a real browser (3D off with ?gfx=off).

  * the bag: quantity stepper (up, down, the ceiling, the floor), it surviving a reload, gift wrap with its note counter,
    removing a line, the empty bag
  * checkout field checks: a bad email, a bad phone number and a missing tick are refused with a message on the field,
    then a corrected form places the order (with the gift note)
  * every setting on the account page: details (name, phone, newsletter), changing the password (wrong current, mismatch,
    too short, success, old password dead, new one works), "log out of other devices" (a second browser is signed out),
    saved addresses (add, make default, edit, delete with its "keep it" step, prefilled and pickable at checkout), and
    deleting the account (needs the tick and the password; afterwards the login is gone)

Prints PASS/FAIL per step plus any console problems, and exits 1 if anything failed. Needs a running site, Python
Playwright and Google Chrome, and a throw-away data directory because it places an order and creates accounts:
    python3 scripts/e2e-account.py http://localhost:3100
"""
import re
import sys

from playwright.sync_api import sync_playwright

from e2e_common import CHROME_ARGS, Report, stamp

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
RUN = stamp()
EMAIL = f"zainab.{RUN}@example.com"
PASSWORD = "blackflag-2026!"
NEW_PASSWORD = "redflag-2027?ok"

report = Report()
ok = report.ok


def rupees(text, label):
    """The number after a label such as 'Subtotal (2 items)' in the order summary."""
    m = re.search(label + r"\D*?([\d,]+)", text, re.S)
    return int(m.group(1).replace(",", "")) if m else -1


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=CHROME_ARGS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.on("response", lambda r: logs.append(f"[http {r.status}] {r.url}") if r.status >= 400 else None)
    page.set_default_timeout(15000)

    def go(path, wait=900, on=None):
        on = on or page
        sep = "&" if "?" in path else "?"
        r = on.goto(f"{BASE}{path}{sep}gfx=off", wait_until="load")
        on.wait_for_timeout(wait)
        return r

    def add_to_bag(slug):
        go(f"/product/{slug}", 2200)
        page.get_by_role("button", name=re.compile(r"^Add to bag")).first.click()
        page.wait_for_timeout(700)

    def qty_value():
        return int(page.locator("ul[aria-label='Items in your bag'] output").first.inner_text().strip())

    def summary():
        return page.locator("aside[aria-label='Order summary']").inner_text()

    def alerts():
        return " | ".join(t.strip() for t in page.locator("[role=alert]").all_inner_texts())

    # ---------------------------------------------------------------- 1. the bag: quantity controls
    add_to_bag("red-flag")
    go("/cart", 1500)
    ok("bag starts with one of the item", qty_value() == 1, str(qty_value()))
    one = rupees(summary(), r"Subtotal \(1 item\)")
    ok("the single item has a price in the summary", one > 0, str(one))
    plus = page.get_by_role("button", name=re.compile(r"^Increase .*quantity", re.I)).first
    minus = page.get_by_role("button", name=re.compile(r"^Decrease .*quantity", re.I)).first
    ok("cannot go below one", minus.is_disabled())
    plus.click()
    page.wait_for_timeout(500)
    ok("plus makes it two", qty_value() == 2, str(qty_value()))
    two = rupees(summary(), r"Subtotal \(2 items\)")
    ok("the subtotal doubles", two == one * 2, f"{one} -> {two}")
    minus.click()
    page.wait_for_timeout(500)
    ok("minus brings it back to one", qty_value() == 1 and rupees(summary(), r"Subtotal \(1 item\)") == one)
    for _ in range(14):
        if plus.is_disabled():
            break
        plus.click()
        page.wait_for_timeout(120)
    top = qty_value()
    ok("plus stops at a ceiling (10 at most, or what is in stock)", plus.is_disabled() and 2 <= top <= 10, str(top))
    for _ in range(top - 2):
        minus.click()
        page.wait_for_timeout(100)
    ok("stepped back down to two", qty_value() == 2, str(qty_value()))
    page.reload(wait_until="load")
    page.wait_for_timeout(1500)
    ok("the quantity survives a reload", qty_value() == 2, str(qty_value()))

    gift = page.get_by_label(re.compile(r"This is a gift"))
    gift.check()
    page.wait_for_timeout(300)
    note = page.get_by_label(re.compile(r"Gift note"))
    ok("ticking gift opens the note box", note.count() == 1)
    note.fill("Happy birthday, Sara")
    page.wait_for_timeout(300)
    ok("the note counter counts characters", page.get_by_text("20/160").count() > 0)
    note.fill("x" * 200)
    ok("the note stops at 160 characters", len(note.input_value()) == 160, str(len(note.input_value())))
    note.fill("Happy birthday, Sara")

    # ---------------------------------------------------------------- 2. checkout field checks, then a corrected order
    page.get_by_role("link", name=re.compile(r"^Checkout")).first.click()
    page.wait_for_url(re.compile(r"/checkout"), timeout=15000)
    page.wait_for_timeout(1500)
    ok("checkout says it is gift wrapped with the note", page.get_by_text("Gift wrapped with your note").count() > 0)
    page.get_by_label("Email", exact=True).fill("not-an-email")
    page.locator("#ship-name").fill("Zainab Ali")
    page.locator("#ship-phone").fill("12")
    page.locator("#ship-line1").fill("House 7, Street 9, Gulberg III")
    page.locator("#ship-city").fill("Lahore")
    page.wait_for_timeout(300)
    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_timeout(700)
    ok("a bad email is flagged on its field", page.get_by_label("Email", exact=True).get_attribute("aria-invalid") == "true", alerts())
    ok("a bad phone number is flagged on its field", page.locator("#ship-phone").get_attribute("aria-invalid") == "true", alerts())
    ok("the missing terms tick is refused", re.search(r"accept|terms|agree", alerts(), re.I) is not None, alerts())
    ok("still on the checkout page (nothing was ordered)", "/checkout" in page.url, page.url)
    ok("province was filled from the city", page.locator("#ship-province").input_value() == "Punjab", page.locator("#ship-province").input_value())
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.locator("#ship-phone").fill("0321 7654321")
    page.get_by_label(re.compile(r"I have read and accept")).check()
    page.get_by_role("button", name=re.compile(r"Place order")).click()
    page.wait_for_url(re.compile(r"/order-confirmation"), timeout=25000)
    page.wait_for_timeout(1500)
    m = re.search(r"order=(BD-\d+)", page.url)
    guest_order = m.group(1) if m else ""
    ok("the corrected form places the order", bool(guest_order), page.url)
    ok("the confirmation lists the item", page.get_by_text(re.compile(r"Red Flag")).count() > 0)
    go("/cart", 1500)
    ok("the bag is empty after ordering", page.get_by_text("Your bag is empty").count() > 0)
    ok("the gift tick is cleared for the next order", page.get_by_label(re.compile(r"This is a gift")).count() == 0)

    add_to_bag("red-flag")
    go("/cart", 1500)
    page.get_by_role("button", name="Remove", exact=True).first.click()
    page.wait_for_timeout(600)
    ok("removing the only line empties the bag", page.get_by_text("Your bag is empty").count() > 0)

    # ---------------------------------------------------------------- 3. sign up and the account settings
    go("/register", 1300)
    page.get_by_label("Full name").fill("Zainab Ali")
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_label(re.compile(r"I agree to the")).check()
    page.get_by_role("button", name="Create account").click()
    page.wait_for_function("location.pathname === '/account'", timeout=20000)
    page.wait_for_timeout(1500)
    ok("registered and signed in", "/account" in page.url, page.url)

    # ---- details
    go("/account?tab=details", 1500)
    ok("email is shown but cannot be edited", page.locator("input[type=email][readonly]").count() == 1)
    page.get_by_label("Full name").fill("")
    page.get_by_role("button", name="Save details").click()
    page.wait_for_timeout(1200)
    ok("an empty name is refused", page.get_by_text("Saved.").count() == 0 and page.locator("[role=alert]").count() > 0, alerts())
    page.get_by_label("Full name").fill("Zainab A. Updated")
    page.get_by_label(re.compile(r"^Phone")).fill("0321 7654321")
    page.get_by_label(re.compile(r"Send me new launches")).check()
    page.get_by_role("button", name="Save details").click()
    page.wait_for_timeout(1500)
    ok("details are saved", page.get_by_text("Saved.").count() > 0)
    go("/account?tab=details", 1500)
    ok("name persisted after a reload", page.get_by_label("Full name").input_value() == "Zainab A. Updated", page.get_by_label("Full name").input_value())
    phone_back = page.get_by_label(re.compile(r"^Phone")).input_value()
    ok("phone persisted after a reload (kept as digits)", re.sub(r"\D", "", phone_back) == "03217654321", phone_back)
    ok("newsletter tick persisted after a reload", page.get_by_label(re.compile(r"Send me new launches")).is_checked())

    # ---- password
    def change_password(current, new, again):
        page.get_by_label("Current password", exact=True).fill(current)
        page.get_by_label("New password", exact=True).fill(new)
        page.get_by_label("Repeat the new password", exact=True).fill(again)
        page.get_by_role("button", name="Update password").click()
        page.wait_for_timeout(1800)

    change_password("not-my-password", NEW_PASSWORD, NEW_PASSWORD)
    ok("a wrong current password is refused", page.get_by_text(re.compile(r"current password.*(not|incorrect|wrong)|not correct|incorrect", re.I)).count() > 0, alerts())
    change_password(PASSWORD, NEW_PASSWORD, "something-else-1")
    ok("two different new passwords are refused", page.get_by_text("The two new passwords do not match").count() > 0)
    change_password(PASSWORD, "short", "short")
    ok("a too-short new password is refused", page.get_by_text(re.compile(r"at least \d+ characters", re.I)).count() > 1 or page.locator("[role=alert]").count() > 0, alerts())

    # a second browser signs in with the current password: the change must log it out
    other = b.new_context(viewport={"width": 1280, "height": 800})
    page2 = other.new_page()
    page2.set_default_timeout(15000)
    go("/login?next=/account", 1300, on=page2)
    page2.get_by_label("Email", exact=True).fill(EMAIL)
    page2.get_by_label("Password", exact=True).fill(PASSWORD)
    page2.get_by_role("button", name="Log in").click()
    page2.wait_for_function("location.pathname === '/account'", timeout=15000)
    ok("a second browser can sign in", True)
    change_password(PASSWORD, NEW_PASSWORD, NEW_PASSWORD)
    ok("the password is changed", page.get_by_text("Password changed").count() > 0)
    go("/account?tab=details", 1500, on=page2)
    ok("changing the password logged the other browser out", "/login" in page2.url, page2.url)
    ok("this browser stays signed in", (go("/account?tab=details", 1200), "/account" in page.url)[1], page.url)

    # ---- log out of other devices
    go("/login?next=/account", 1300, on=page2)
    page2.get_by_label("Email", exact=True).fill(EMAIL)
    page2.get_by_label("Password", exact=True).fill(NEW_PASSWORD)
    page2.get_by_role("button", name="Log in").click()
    page2.wait_for_function("location.pathname === '/account'", timeout=15000)
    page.get_by_role("button", name="Log out of other devices").click()
    page.wait_for_timeout(1500)
    ok("it says how many devices were logged out", page.get_by_text("Logged out of 1 other device").count() > 0)
    go("/account?tab=details", 1500, on=page2)
    ok("the other browser is signed out", "/login" in page2.url, page2.url)
    ok("this browser is still signed in", (go("/account?tab=details", 1200), "/account" in page.url)[1], page.url)
    page.get_by_role("button", name="Log out of other devices").click()
    page.wait_for_timeout(1200)
    ok("asking again says nobody else is signed in", page.get_by_text("You are not signed in anywhere else").count() > 0)
    other.close()

    # ---- the old password is dead, the new one works
    page.get_by_role("button", name="Log out here").click()
    page.wait_for_timeout(1500)
    go("/login", 1200)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill(PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_timeout(1800)
    ok("the old password no longer works", "/login" in page.url and page.get_by_text(re.compile(r"do not match|incorrect|invalid", re.I)).count() > 0)
    page.get_by_label("Password", exact=True).fill(NEW_PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_function("location.pathname === '/account'", timeout=15000)
    ok("the new password works", True)

    # ---- saved addresses
    def open_new_address(label, line1, city):
        page.get_by_role("button", name=re.compile(r"Add an address|Add another address")).first.click()
        page.wait_for_timeout(300)
        page.get_by_label("Label", exact=True).fill(label)
        page.locator("#addr-name").fill("Zainab Ali")
        page.locator("#addr-line1").fill(line1)
        page.locator("#addr-city").fill(city)
        page.locator("#addr-phone").fill("0321 7654321")

    go("/account?tab=addresses", 1500)
    ok("no addresses yet", page.get_by_text("No saved addresses").count() > 0)
    open_new_address("Home", "Flat 5, Block B, Gulshan", "Karachi")
    ok("the first address is the default without asking", page.get_by_label(re.compile(r"Use as my default address")).is_checked())
    page.get_by_role("button", name="Save address").click()
    page.wait_for_timeout(1600)
    ok("first address saved", page.get_by_text("Flat 5, Block B, Gulshan").count() > 0)
    open_new_address("Work", "Office 3, Blue Area", "Islamabad")
    page.get_by_role("button", name="Save address").click()
    page.wait_for_timeout(1600)
    ok("second address saved", page.get_by_text("Office 3, Blue Area").count() > 0)
    cards = page.locator("ul[aria-label='Saved addresses'] > li")

    def badges(label):
        """How many 'Default' badges the card with this label shows (exact text, so the 'Make default' button does not count)."""
        return cards.filter(has_text=label).get_by_text("Default", exact=True).count()

    ok("two cards, one default badge", cards.count() == 2 and page.get_by_text("Default", exact=True).count() == 1)
    ok("Home is the default", badges("Home") == 1 and badges("Work") == 0)

    cards.filter(has_text="Work").get_by_role("button", name="Make default").click()
    page.wait_for_timeout(1600)
    ok("making Work the default moves the badge", badges("Work") == 1 and badges("Home") == 0)
    ok("the old default now offers Make default", cards.filter(has_text="Home").get_by_role("button", name="Make default").count() == 1 and cards.filter(has_text="Work").get_by_role("button", name="Make default").count() == 0)

    cards.filter(has_text="Home").get_by_role("button", name="Edit").click()
    page.wait_for_timeout(400)
    page.locator("#addr-city").fill("Lahore")
    page.locator("#addr-line1").fill("Flat 9, Block C, Gulberg")
    page.get_by_role("button", name="Save changes").click()
    page.wait_for_timeout(1600)
    ok("editing an address saves the change", page.get_by_text("Flat 9, Block C, Gulberg").count() > 0 and page.get_by_text("Flat 5, Block B, Gulshan").count() == 0)
    ok("the edited address is still not the default", badges("Home") == 0 and badges("Work") == 1)

    # checkout offers both and starts on the default
    add_to_bag("red-flag")
    go("/checkout", 2200)
    radios = page.get_by_role("radiogroup", name="Saved addresses")
    ok("checkout lists both saved addresses and the 'different address' choice", radios.count() == 1 and radios.get_by_role("radio").count() == 3, str(radios.get_by_role("radio").count()))
    ok("checkout starts on the default (Work), not on Home", radios.locator("label", has_text="Work").locator("input").is_checked() and not radios.locator("label", has_text="Home").locator("input").is_checked())
    ok("checkout does not ask to type the address again", page.locator("#ship-line1").count() == 0)
    radios.locator("label", has_text="Use a different address").click()
    page.wait_for_timeout(300)
    ok("a different address can still be typed", page.locator("#ship-line1").count() == 1)
    ok("checkout fills the email from the account", page.get_by_label("Email", exact=True).input_value() == EMAIL, page.get_by_label("Email", exact=True).input_value())

    go("/account?tab=addresses", 1500)
    cards.filter(has_text="Home").get_by_role("button", name=re.compile(r"Delete")).click()
    page.wait_for_timeout(300)
    page.get_by_role("button", name="Keep it").click()
    page.wait_for_timeout(300)
    ok("'Keep it' cancels the delete", cards.count() == 2)
    cards.filter(has_text="Home").get_by_role("button", name=re.compile(r"Delete")).click()
    page.wait_for_timeout(300)
    page.get_by_role("button", name="Yes, delete").click()
    page.wait_for_timeout(1600)
    ok("an address can be deleted", cards.count() == 1 and page.get_by_text("Flat 9, Block C, Gulberg").count() == 0)
    ok("the default one is the one left", badges("Work") == 1 and cards.count() == 1)

    # ---- deleting the account
    go("/account?tab=details", 1500)
    page.get_by_role("button", name="Delete my account").click()
    page.wait_for_timeout(300)
    group = page.get_by_role("group", name="Delete your account")
    group.get_by_label("Your password", exact=True).fill(NEW_PASSWORD)
    group.get_by_role("button", name="Yes, delete it").click()
    page.wait_for_timeout(1500)
    ok("deleting without the tick is refused", "/account" in page.url and page.get_by_text("Tick the box to confirm").count() > 0, alerts())
    group.get_by_label("I understand this cannot be undone").check()
    group.get_by_label("Your password", exact=True).fill("not-my-password")
    group.get_by_role("button", name="Yes, delete it").click()
    page.wait_for_timeout(1800)
    ok("deleting with the wrong password is refused", "/account" in page.url and page.get_by_text(re.compile(r"not correct|incorrect|wrong", re.I)).count() > 0, alerts())
    ok("a refused delete clears the tick, so it has to be confirmed again", not group.get_by_label("I understand this cannot be undone").is_checked())
    group.get_by_label("I understand this cannot be undone").check()
    group.get_by_label("Your password", exact=True).fill(NEW_PASSWORD)
    group.get_by_role("button", name="Yes, delete it").click()
    page.wait_for_function("location.pathname === '/'", timeout=20000)
    page.wait_for_timeout(1500)
    ok("the right password deletes the account and goes home", "account-deleted" in page.url or page.url.rstrip("/") == BASE, page.url)
    go("/account", 1200)
    ok("the account page needs a login again", "/login" in page.url, page.url)
    page.get_by_label("Email", exact=True).fill(EMAIL)
    page.get_by_label("Password", exact=True).fill(NEW_PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_timeout(1800)
    ok("the deleted account can no longer log in", "/login" in page.url and page.get_by_text(re.compile(r"do not match|incorrect|invalid", re.I)).count() > 0)
    go("/track-order", 1200)
    page.get_by_label(re.compile(r"Order number")).fill(guest_order)
    page.get_by_label(re.compile(r"Email or phone")).fill(EMAIL)
    page.get_by_role("button", name=re.compile(r"Track")).click()
    page.wait_for_timeout(1800)
    ok("the order placed earlier can still be tracked", page.get_by_text("Order placed").count() > 0)

    b.close()
    report.finish(logs)
