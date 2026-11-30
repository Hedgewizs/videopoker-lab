#!/usr/bin/env python3
"""Browser smoke test for the shared exact-engine simulator (EN + zh-Hant).

Run against a local static server:
    python3 -m http.server 8765 --bind 127.0.0.1
    python3 tests/browser_sim.py http://127.0.0.1:8765
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
PRESETS = ["job-9-6", "bp-8-5", "ddb-9-6", "job-6-5"]


def run_page(browser, path, lang):
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)

    page.goto(f"{BASE}{path}", wait_until="networkidle")
    page.wait_for_selector("#card-row .playing-card", timeout=8000)
    page.wait_for_function("document.querySelectorAll('#card-row .playing-card').length === 5")

    # Preset selector is populated from the shared engine.
    options = page.locator("#preset-select option").evaluate_all("els => els.map(e => e.value)")
    assert options == PRESETS, f"{lang}: preset options {options}"
    assert "RTP" in page.locator("#preset-select option").first.inner_text()

    # Paytable rows are rendered from the shared engine.
    rows = page.locator("#paytable-body tr").count()
    assert rows >= 10, f"{lang}: paytable rows {rows}"

    results = []
    for preset in PRESETS:
        page.select_option("#preset-select", preset)
        page.wait_for_timeout(350)
        badge = page.locator("#sim-badge").inner_text()
        assert "RTP" in badge, f"{lang}: badge {badge!r}"
        theo = page.locator("#stat-theo").inner_text()
        assert theo.endswith("%"), f"{lang}: theo {theo!r}"

        # The simulator auto-deals on load and after each preset change.
        page.wait_for_function("document.querySelectorAll('#card-row .playing-card').length === 5")
        page.wait_for_function("!document.querySelector('#btn-optimal').disabled", timeout=8000)
        page.click("#btn-optimal")
        held = page.locator("#card-row .playing-card.held").count()
        assert held >= 0
        page.wait_for_function("!document.querySelector('#btn-draw').disabled", timeout=8000)
        page.click("#btn-draw")
        page.wait_for_timeout(250)
        assert page.locator("#led-decisions").inner_text().strip() != "0", f"{lang}: ledger not updated"
        acc = page.locator("#led-accuracy").inner_text().strip()
        assert acc.endswith("%"), f"{lang}: accuracy {acc!r}"
        results.append({"preset": preset, "badge": badge, "theo": theo, "accuracy": acc})

    # Exact-solver decision must score as optimal when the optimal hold is applied.
    page.select_option("#preset-select", "job-9-6")
    page.wait_for_function("!document.querySelector('#btn-optimal').disabled", timeout=8000)
    page.click("#btn-optimal")
    page.wait_for_function("!document.querySelector('#btn-draw').disabled", timeout=8000)
    page.click("#btn-draw")
    page.wait_for_timeout(250)
    acc = page.locator("#led-accuracy").inner_text().strip()
    assert acc == "100.0%", f"{lang}: optimal-hold accuracy {acc!r}"
    ev_lost = page.locator("#led-ev").inner_text().strip()
    assert ev_lost in ("$0.00", "0.0000", "0.00", "0"), f"{lang}: ev lost {ev_lost!r}"

    # No AdSense on utility/simulator pages.
    ads = page.evaluate(
        "document.querySelectorAll('script[src*=\"adsbygoogle\"], script[src*=\"googlesyndication\"]').length"
    )
    assert ads == 0, f"{lang}: AdSense script found"

    assert not errors, f"{lang}: console/page errors: {errors}"
    page.close()
    return {"lang": lang, "path": path, "presets": results, "optimal_accuracy": acc}


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        out = [
            run_page(browser, "/index.html", "en"),
            run_page(browser, "/tw/index.html", "zh"),
        ]
        browser.close()
    for r in out:
        print(r)


if __name__ == "__main__":
    main()
