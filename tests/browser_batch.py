#!/usr/bin/env python3
"""Browser timing/behavior check for the Batch Lab (shared exact engine).

Run against a local static server:
    python3 -m http.server 8765 --bind 127.0.0.1
    python3 tests/browser_batch.py http://127.0.0.1:8765 [hands]

Every hand is solved by the exact engine, so throughput is bounded by the
solver (~70-100 hands/sec in headless Chromium). The measured numbers are
reported rather than asserted against a marketing claim.
"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
HANDS = int(sys.argv[2]) if len(sys.argv) > 2 else 300
PRESETS = ["job-9-6", "bp-8-5", "ddb-9-6", "job-6-5"]


def run(browser, path, lang, preset):
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)

    page.goto(f"{BASE}{path}", wait_until="networkidle")
    page.wait_for_selector("#batch-paytable")

    options = page.locator("#batch-paytable option").evaluate_all("els => els.map(e => e.value)")
    assert options == PRESETS, f"{lang}: batch preset options {options}"

    page.select_option("#batch-paytable", preset)
    page.fill("#batch-hands", str(HANDS))
    page.select_option("#batch-speed", "fast")

    t0 = time.time()
    page.click("#btn-start-batch")
    page.wait_for_function(
        "!document.querySelector('#batch-progress').classList.contains('visible')",
        timeout=600000,
    )
    elapsed = time.time() - t0

    res = {
        "lang": lang,
        "path": path,
        "preset": preset,
        "hands": HANDS,
        "seconds": round(elapsed, 2),
        "hands_per_sec": round(HANDS / elapsed, 1),
        "actual_rtp": page.locator("#res-rtp").inner_text().strip(),
        "theoretical_rtp": page.locator("#res-theo").inner_text().strip(),
        "hands_done": page.locator("#res-hands").inner_text().strip(),
        "net": page.locator("#res-net").inner_text().strip(),
        "max_drawdown": page.locator("#res-dd").inner_text().strip(),
        "peak": page.locator("#res-peak").inner_text().strip(),
        "errors": errors,
    }
    page.close()
    return res


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        out = [
            run(browser, "/batch.html", "en", "job-9-6"),
            run(browser, "/tw/batch.html", "zh", "job-9-6"),
        ]
        browser.close()
    for r in out:
        print(r)
    for r in out:
        assert r["errors"] == [], r
        assert r["theoretical_rtp"].endswith("%"), r
        assert r["hands_done"].replace(",", "") == str(r["hands"]), r
        assert r["actual_rtp"].endswith("%"), r


if __name__ == "__main__":
    main()
