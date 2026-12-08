"""Pieces shared by the end-to-end scripts (e2e-flow.py, e2e-admin.py, e2e-security.py).

Reading the shop's emails: the scripts need the links the shop "sends" (verify email, reset password, staff invitation).
While no real mail service is connected those emails sit in the outbox, which can be read two ways:
  * from the database file, when E2E_DATA_DIR points at the directory holding db.json (the quick way for local runs), or
  * through the admin panel's Email outbox page, signed in with E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (works against any
    database, because it only uses the web pages).
"""
import json
import os
import re
import sys
import time

ADMIN_EMAIL = os.environ.get("E2E_ADMIN_EMAIL", "owner@baddie.test")
ADMIN_PASSWORD = os.environ.get("E2E_ADMIN_PASSWORD", "correct horse battery staple")
CHROME_ARGS = ["--use-angle=swiftshader", "--use-gl=angle", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage", "--no-sandbox"]
if os.environ.get("E2E_PRETEND_CDN"):
    # a rehearsal against a pretend Cloudinary on this machine (its certificate is self-signed, and no proxy may be used)
    CHROME_ARGS += ["--ignore-certificate-errors", "--no-proxy-server"]


class Report:
    """Collects PASS/FAIL lines and turns them into an exit code."""

    def __init__(self):
        self.results = []

    def ok(self, name, cond, extra=""):
        self.results.append((name, bool(cond)))
        print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""), flush=True)
        return bool(cond)

    def finish(self, logs=()):
        if logs:
            print("\nCONSOLE:")
            for line in list(logs)[:30]:
                print(line)
        failed = [n for n, c in self.results if not c]
        print(f"\n{len(self.results) - len(failed)}/{len(self.results)} passed")
        if failed:
            print("FAILED:", *failed, sep="\n  ")
            sys.exit(1)


def stamp():
    """Six digits that differ from run to run, to keep emails and names unique."""
    return str(int(time.time()))[-6:]


def link_in(text):
    m = re.search(r"https?://[^\s]+", text)
    return m.group(0) if m else None


def path_of(url):
    return re.sub(r"^https?://[^/]+", "", url)


class FileOutbox:
    def __init__(self, data_dir):
        self.path = os.path.join(data_dir, "db.json")

    def _all(self):
        with open(self.path) as f:
            mails = list(json.load(f)["collections"].get("outbox", {}).values())
        return sorted(mails, key=lambda m: m["at"])

    def matching(self, kind, to):
        return [m for m in self._all() if m["kind"] == kind and m["to"].lower() == to.lower()]

    def count(self, kind, to):
        return len(self.matching(kind, to))

    def latest(self, kind, to):
        found = self.matching(kind, to)
        return found[-1] if found else None


class AdminOutbox:
    """Reads the Email outbox page of the admin panel (newest first)."""

    def __init__(self, browser, base):
        self.base = base
        self.page = browser.new_context().new_page()
        self.page.goto(f"{base}/admin/login", wait_until="load")
        self.page.get_by_label("Email").fill(ADMIN_EMAIL)
        self.page.get_by_label("Password").fill(ADMIN_PASSWORD)
        self.page.get_by_role("button", name=re.compile("Sign in", re.I)).click()
        self.page.wait_for_url(re.compile(r"/admin$"), timeout=20000)

    def _rows(self, kind, to):
        self.page.goto(f"{self.base}/admin/outbox?q={to}&kind={kind}", wait_until="load")
        return self.page.locator("table.adm-table tbody tr").all()

    def count(self, kind, to):
        return len([r for r in self._rows(kind, to) if to.lower() in r.inner_text().lower()])

    def latest(self, kind, to):
        rows = [r for r in self._rows(kind, to) if to.lower() in r.inner_text().lower()]
        if not rows:
            return None
        href = rows[0].locator("a").first.get_attribute("href")
        self.page.goto(f"{self.base}{href}", wait_until="load")
        return {"kind": kind, "to": to, "text": self.page.locator("pre").inner_text()}


def open_outbox(browser, base):
    data_dir = os.environ.get("E2E_DATA_DIR")
    return FileOutbox(data_dir) if data_dir else AdminOutbox(browser, base)


def tiny_png(path, width=64, height=80, rgb=(180, 20, 40)):
    """Writes a small valid PNG (no libraries needed) to upload as a product picture."""
    import struct
    import zlib

    row = b"\x00" + bytes(rgb) * width
    raw = row * height

    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)
    return path
