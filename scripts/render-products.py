#!/usr/bin/env python3
"""Regenerate the studio product images in migration/images/products from the 3D vial.

Needs: a running dev server with NEXT_PUBLIC_QA=1 (npm run dev), Python Playwright and Google Chrome.
    NEXT_PUBLIC_QA=1 npm run dev -- -p 3100
    python3 scripts/render-products.py http://localhost:3100

Pass slugs to render only those, or nothing to render every product.
Each product is drawn by /qa/render/<slug> on a flat wash of its own colour (the same colour the shop uses behind
the picture, so the two melt together) and saved as a 900 x 1200 migration/images/products/<slug>.png.
Software WebGL (SwiftShader) is used so it runs on a machine without a GPU.
"""
import sys, pathlib
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
slugs = sys.argv[2:]
out = pathlib.Path(__file__).resolve().parent.parent / "migration" / "images" / "products"
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=[
        "--use-angle=swiftshader", "--use-gl=angle", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
        "--enable-webgl", "--disable-dev-shm-usage", "--no-sandbox"])
    ctx = b.new_context(viewport={"width": 600, "height": 800}, device_scale_factor=1.5)
    if not slugs or slugs == ["all"]:
        # every product the catalogue knows about, from the QA index page
        idx = ctx.new_page()
        idx.goto(f"{base}/qa/render", wait_until="load")
        slugs = [a.inner_text() for a in idx.locator("ul a[href^='/qa/render/']").all()]
        idx.close()
    for slug in slugs:
        page = ctx.new_page()
        page.goto(f"{base}/qa/render/{slug}", wait_until="load")
        page.wait_for_function("window.__renderReady === true", timeout=120000)
        page.wait_for_timeout(600)
        page.locator("#render-canvas").screenshot(path=str(out / f"{slug}.png"))
        print("rendered", slug)
        page.close()
    b.close()
