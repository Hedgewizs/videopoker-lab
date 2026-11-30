#!/usr/bin/env python3
"""Browser smoke test for the UTC Daily Gauntlet.

Run against a local static server:
    python3 -m http.server 8765 --bind 127.0.0.1
    python3 tests/browser_daily.py http://127.0.0.1:8765
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
DATE = "2026-11-30"


def card_labels(page):
    return page.locator("#daily-card-row .playing-card").evaluate_all(
        "els => els.map(e => e.getAttribute('aria-label'))"
    )


def run_page(browser, path, lang):
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)))
    page.on("console", lambda msg: errors.append("console: " + msg.text) if msg.type == "error" else None)

    url = f"{BASE}{path}?date={DATE}"
    page.goto(url, wait_until="networkidle")
    page.wait_for_selector("#daily-card-row .playing-card", timeout=5000)
    page.wait_for_function("document.querySelectorAll('#daily-card-row .playing-card').length === 5")

    title = page.title()
    date_text = page.locator("#daily-date").inner_text()
    preset_text = page.locator("#daily-preset").inner_text()
    first = card_labels(page)
    assert len(first) == 5, f"{lang}: expected 5 cards, got {len(first)}"
    assert date_text == DATE, f"{lang}: date {date_text}"
    assert preset_text, f"{lang}: empty preset"
    assert "6/5" in preset_text or "6/5" in preset_text, f"{lang}: expected 6/5 preset, got {preset_text!r}"

    # Deterministic reload: same five cards, same preset.
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#daily-card-row .playing-card", timeout=5000)
    second = card_labels(page)
    assert first == second, f"{lang}: reload changed cards {first} -> {second}"

    # Force a tied optimum on deal 1 so the UI tie path is exercised.
    page.evaluate("""() => {
      const d = window.__vpDaily.daily.deals[0];
      const best = d.bestEV;
      d.evs[1] = best;
      d.evs[2] = best;
      d.bestMasks = [1, 2];
      d.bestMask = 1;
      d.bestHold = [true, false, false, false, false];
    }""")

    # Five deals: hold the first card, lock, read the result, advance.
    grades = []
    for i in range(5):
        page.locator("#daily-card-row .playing-card").nth(0).click()
        assert page.locator("#daily-card-row .playing-card").nth(0).get_attribute("class").find("held") >= 0
        page.locator("#daily-lock").click()
        page.wait_for_selector("#daily-result:not(.daily-hidden)", timeout=5000)
        grade = page.locator("#daily-grade").inner_text().strip()
        assert grade, f"{lang}: empty grade on deal {i + 1}"
        grades.append(grade)
        if i == 0:
            assert ("Optimal" in grade) or ("最優" in grade) or ("同分" in grade), f"{lang}: tie grade {grade!r}"
            assert "/" in page.locator("#daily-best-hold").inner_text(), f"{lang}: tie best hold missing"
        assert page.locator("#daily-your-hold").inner_text().strip()
        assert page.locator("#daily-best-hold").inner_text().strip()
        assert page.locator("#daily-your-ev").inner_text().strip()
        assert page.locator("#daily-best-ev").inner_text().strip()
        assert page.locator("#daily-lost").inner_text().strip()
        if i < 4:
            page.locator("#daily-next").click()
            page.wait_for_function("document.querySelector('#daily-result').classList.contains('daily-hidden')", timeout=5000)
            page.wait_for_function("document.querySelectorAll('#daily-card-row .playing-card').length === 5")
        else:
            page.locator("#daily-next").click()
            page.wait_for_selector("#daily-summary:not(.daily-hidden)", timeout=5000)

    emojis = page.locator("#daily-emojis").inner_text().strip()
    accuracy = page.locator("#daily-accuracy").inner_text().strip()
    total_lost = page.locator("#daily-total-lost").inner_text().strip()
    share = page.locator("#daily-share-text").input_value()
    assert len([c for c in emojis if c in "🟩🟨🟥"]) == 5, f"{lang}: emojis {emojis!r}"
    assert accuracy, f"{lang}: empty accuracy"
    assert total_lost, f"{lang}: empty total lost"
    assert "daily.html" in share and "date=" + DATE in share, f"{lang}: share URL {share!r}"
    assert "🟩" in share or "🟨" in share or "🟥" in share, f"{lang}: share emojis missing"
    assert page.evaluate("!!window.__vpDaily && !!window.__vpDaily.summary"), f"{lang}: summary hook missing"

    # Copy button should report success (clipboard or fallback).
    page.locator("#daily-copy").click()
    page.wait_for_timeout(250)
    copy_text = page.locator("#daily-copy").inner_text().strip()
    assert copy_text in ("Copied!", "已複製！"), f"{lang}: copy button text {copy_text!r}"

    # Replay resets to deal 1.
    page.locator("#daily-replay").click()
    page.wait_for_function("document.querySelector('#daily-summary').classList.contains('daily-hidden')", timeout=5000)
    page.wait_for_function("document.querySelectorAll('#daily-card-row .playing-card').length === 5")

    # Benchmark runs and reports measured warmed timings.
    page.locator("#daily-bench-run").click()
    page.wait_for_function("document.querySelector('#daily-bench-out').textContent.indexOf('ms avg') >= 0", timeout=8000)
    bench = page.locator("#daily-bench-out").inner_text().strip()
    assert "ms avg" in bench and "ms p95" in bench, f"{lang}: benchmark {bench!r}"

    # Paytable category rows and exact RTP are rendered.
    rows = page.locator("#daily-paytable-body tr").count()
    rtp = page.locator("#daily-paytable-rtp").inner_text().strip()
    assert rows >= 10, f"{lang}: paytable rows {rows}"
    assert rtp.endswith("%"), f"{lang}: RTP {rtp!r}"

    # No AdSense on utility pages.
    ads = page.evaluate("document.querySelectorAll('script[src*=\"adsbygoogle\"], script[src*=\"googlesyndication\"]').length")
    assert ads == 0, f"{lang}: AdSense script found"

    assert not errors, f"{lang}: console/page errors: {errors}"
    page.close()
    return {
        "lang": lang,
        "title": title,
        "date": date_text,
        "preset": preset_text,
        "grades": grades,
        "emojis": emojis,
        "accuracy": accuracy,
        "total_lost": total_lost,
        "bench": bench,
        "rows": rows,
        "rtp": rtp,
    }


def check_invalid_date_fallback(browser):
    """An unparseable ?date= must fall back to today's UTC date, not crash."""
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda exc: errors.append("pageerror: " + str(exc)))
    page.goto(f"{BASE}/daily.html?date=not-a-date", wait_until="networkidle")
    page.wait_for_selector("#daily-card-row .playing-card", timeout=5000)
    shown = page.locator("#daily-date").inner_text().strip()
    today = page.evaluate("() => window.VP.utcDateString()")
    assert shown == today, f"fallback date {shown!r} != today {today!r}"
    assert not errors, f"invalid-date fallback errors: {errors}"
    page.close()
    return {"lang": "en", "invalid_date_fallback": shown}


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        results = []
        results.append(run_page(browser, "/daily.html", "en"))
        results.append(run_page(browser, "/tw/daily.html", "zh"))
        results.append(check_invalid_date_fallback(browser))
        browser.close()
    for r in results:
        print(r)


if __name__ == "__main__":
    main()
