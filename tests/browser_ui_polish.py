#!/usr/bin/env python3
"""Browser verification for the local Video Poker paytable/card polish.

Run against a local static server:
    python3 -m http.server 8899
    python3 tests/browser_ui_polish.py http://127.0.0.1:8899

Checks:
  * EN + TW load without page/console errors
  * paytable stays visible above the cards and does not overflow at 320/375/768/1280
  * cards are native buttons with aria-pressed semantics and bold HELD stamps
  * winning-row highlight is applied after a draw and cleared on the next deal
  * evaluator categories (including the high-pair fix) resolve correctly
  * TW Monte Carlo remainder excludes all dealt cards and still completes promptly
"""

import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899"

PAGES = [
    {
        "path": "/index.html",
        "lang": "en",
        "title": "Video Poker Lab",
        "held": "HELD",
        "royal": "Royal Flush",
        "high_pair": "Jacks or Better",
        "low_pair": "Nothing",
        "labels": {
            "royal": "Royal Flush",
            "sf": "Straight Flush",
            "quads": "Four of a Kind",
            "fh": "Full House",
            "flush": "Flush",
            "straight": "Straight",
            "trips": "Three of a Kind",
            "twopair": "Two Pair",
            "highpair": "Jacks or Better",
            "nothing": "Nothing",
        },
    },
    {
        "path": "/tw/index.html",
        "lang": "zh",
        "title": "影音撲克實驗室",
        "held": "保留",
        "royal": "皇家同花順",
        "high_pair": "J 或更好",
        "low_pair": "無",
        "labels": {
            "royal": "皇家同花順",
            "sf": "同花順",
            "quads": "鐵支",
            "fh": "葫蘆",
            "flush": "同花",
            "straight": "順子",
            "trips": "三條",
            "twopair": "兩對",
            "highpair": "J 或更好",
            "nothing": "無",
        },
    },
]


def card(rank, suit, value):
    return {"rank": rank, "suit": suit, "value": value}


# Ten distinct-category hands (suits chosen so no accidental flush).
HANDS = {
    "royal": [card("10", "♠", 10), card("J", "♠", 11), card("Q", "♠", 12), card("K", "♠", 13), card("A", "♠", 14)],
    "sf": [card("5", "♥", 5), card("6", "♥", 6), card("7", "♥", 7), card("8", "♥", 8), card("9", "♥", 9)],
    "quads": [card("9", "♠", 9), card("9", "♥", 9), card("9", "♦", 9), card("9", "♣", 9), card("2", "♠", 2)],
    "fh": [card("7", "♠", 7), card("7", "♥", 7), card("7", "♦", 7), card("4", "♠", 4), card("4", "♥", 4)],
    "flush": [card("2", "♣", 2), card("5", "♣", 5), card("8", "♣", 8), card("J", "♣", 11), card("K", "♣", 13)],
    "straight": [card("5", "♠", 5), card("6", "♥", 6), card("7", "♦", 7), card("8", "♣", 8), card("9", "♠", 9)],
    "trips": [card("Q", "♠", 12), card("Q", "♥", 12), card("Q", "♦", 12), card("3", "♠", 3), card("8", "♥", 8)],
    "twopair": [card("J", "♠", 11), card("J", "♥", 11), card("6", "♦", 6), card("6", "♣", 6), card("2", "♠", 2)],
    "highpair": [card("A", "♠", 14), card("A", "♥", 14), card("5", "♦", 5), card("9", "♣", 9), card("K", "♠", 13)],
    "nothing": [card("2", "♠", 2), card("4", "♥", 4), card("7", "♦", 7), card("9", "♣", 9), card("J", "♠", 11)],
}

PAYOUTS = {
    "royal": 4000,
    "sf": 250,
    "quads": 125,
    "fh": 45,
    "flush": 30,
    "straight": 20,
    "trips": 15,
    "twopair": 10,
    "highpair": 5,
    "nothing": 0,
}


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def run_page(browser, page_cfg):
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda exc: errors.append("pageerror: %s" % exc))
    page.on("console", lambda msg: errors.append("console: %s" % msg.text) if msg.type == "error" else None)

    page.goto(BASE + page_cfg["path"], wait_until="networkidle")
    page.wait_for_selector("#card-row .playing-card", timeout=8000)
    page.wait_for_timeout(500)

    # 1. Load / title / no errors.
    check(not errors, "console/page errors on %s: %s" % (page_cfg["path"], errors))
    check(page_cfg["title"] in page.title(), "unexpected title: %r" % page.title())

    # 2. Paytable visible and above cards.
    info = page.evaluate(
        """() => {
            const table = document.querySelector('.paytable');
            const cards = document.querySelector('#card-row');
            const pos = table.compareDocumentPosition(cards);
            return {
                visible: !!table.offsetParent && getComputedStyle(table).display !== 'none',
                rows: table.querySelectorAll('tbody tr').length,
                above: !!(pos & Node.DOCUMENT_POSITION_FOLLOWING),
                title: document.title,
            };
        }"""
    )
    check(info["visible"], "paytable is not visible")
    check(info["rows"] == 10, "expected 10 paytable rows, got %s" % info["rows"])
    check(info["above"], "paytable is not above the cards in DOM order")

    # 2a. The advertised RTP and total row are unchanged.
    rtp_total = page.evaluate(
        "() => document.querySelector('.paytable tr:last-child td:last-child').textContent.trim()"
    )
    check(rtp_total == "99.54%", "paytable total RTP changed: %r" % rtp_total)
    badge = page.evaluate("() => document.querySelector('.section-badge').textContent.trim()")
    check(badge == "99.54% RTP", "RTP badge changed: %r" % badge)

    # 2b. The compact matrix fits in the 1280x900 viewport at load.
    box = page.locator(".paytable").bounding_box()
    check(box is not None, "paytable has no bounding box")
    check(
        box["y"] >= 0 and box["y"] + box["height"] <= 900 + 1,
        "paytable is not fully visible at 1280x900: %s" % box,
    )

    # 3. Responsive: no horizontal overflow at common widths.
    for width, height in ((1280, 900), (768, 900), (375, 812), (320, 568)):
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_timeout(120)
        overflow = page.evaluate(
            """() => ({
                doc: document.documentElement.scrollWidth - window.innerWidth,
                body: document.body.scrollWidth - window.innerWidth,
                table: document.querySelector('.paytable').scrollWidth - document.querySelector('.paytable').clientWidth,
            })"""
        )
        check(overflow["doc"] <= 1, "horizontal overflow at %spx: %s" % (width, overflow))
        check(overflow["body"] <= 1, "body horizontal overflow at %spx: %s" % (width, overflow))
        check(overflow["table"] <= 1, "paytable horizontal overflow at %spx: %s" % (width, overflow))

    page.set_viewport_size({"width": 1280, "height": 900})
    page.wait_for_timeout(120)

    # 4. Card semantics: native buttons, aria-pressed, bold stamp.
    card_state = page.evaluate(
        """() => {
            const cards = [...document.querySelectorAll('#card-row .playing-card')];
            return {
                count: cards.length,
                buttons: cards.filter(c => c.tagName === 'BUTTON').length,
                pressed: cards.map(c => c.getAttribute('aria-pressed')),
                labels: cards.map(c => c.getAttribute('aria-label')),
                suitColor: getComputedStyle(cards[0].querySelector('.suit')).color,
            };
        }"""
    )
    check(card_state["count"] == 5, "expected 5 cards, got %s" % card_state["count"])
    check(card_state["buttons"] == 5, "cards are not native buttons: %s" % card_state)
    check(all(v == "false" for v in card_state["pressed"]), "cards should start unpressed: %s" % card_state["pressed"])
    check(all(v for v in card_state["labels"]), "cards are missing aria-labels")
    check(
        card_state["suitColor"] in ("rgb(17, 24, 39)", "rgb(220, 38, 38)"),
        "card suit glyph is not using a readable face colour: %s" % card_state["suitColor"],
    )

    page.click("#card-row .playing-card")
    page.wait_for_timeout(100)
    held_state = page.evaluate(
        """() => {
            const card = document.querySelector('#card-row .playing-card');
            const stamp = card.querySelector('.hold-badge');
            return {
                pressed: card.getAttribute('aria-pressed'),
                heldClass: card.classList.contains('held'),
                stamp: stamp ? stamp.textContent : null,
                stampWeight: stamp ? getComputedStyle(stamp).fontWeight : null,
                drawDisabled: document.querySelector('#btn-draw').disabled,
            };
        }"""
    )
    check(held_state["pressed"] == "true", "click did not set aria-pressed=true")
    check(held_state["heldClass"], "click did not add .held")
    check(held_state["stamp"] == page_cfg["held"], "unexpected HELD stamp: %r" % held_state["stamp"])
    check(int(held_state["stampWeight"]) >= 700, "HELD stamp is not bold: %s" % held_state["stampWeight"])
    check(held_state["drawDisabled"] is False, "Draw should be enabled after a hold")

    page.click("#card-row .playing-card")
    page.wait_for_timeout(100)
    unheld = page.evaluate(
        """() => {
            const card = document.querySelector('#card-row .playing-card');
            return {
                pressed: card.getAttribute('aria-pressed'),
                stamp: !!card.querySelector('.hold-badge'),
                drawDisabled: document.querySelector('#btn-draw').disabled,
            };
        }"""
    )
    check(unheld["pressed"] == "false", "second click did not set aria-pressed=false")
    check(not unheld["stamp"], "HELD stamp remained after unhold")
    check(unheld["drawDisabled"] is True, "Draw should be disabled with no holds")

    # 5. Keyboard hold shortcut works after a deal.
    # The page auto-deals on load, so finish the current round before re-dealing.
    page.click("#card-row .playing-card")
    page.wait_for_timeout(80)
    page.click("#btn-draw")
    page.wait_for_timeout(250)
    page.click("#btn-deal")
    page.wait_for_timeout(300)
    page.keyboard.press("1")
    page.wait_for_timeout(120)
    check(
        page.evaluate("document.querySelector('#card-row .playing-card').getAttribute('aria-pressed')") == "true",
        "keyboard '1' did not hold the first card",
    )

    # 6. Evaluator categories (high-pair fix included).
    for key, hand in HANDS.items():
        result = page.evaluate(
            """(hand) => {
                const r = evaluateHand(hand);
                return {name: r.name, payout: r.payout, rank: r.rank};
            }""",
            hand,
        )
        check(result["payout"] == PAYOUTS[key], "payout mismatch for %s: %s" % (key, result))
        check(result["name"] == page_cfg["labels"][key], "name mismatch for %s: %s" % (key, result))

    # 6b. Exact solver integration points remain intact (no engine changes).
    # The exact solver is the EN engine; the TW simulator intentionally uses its
    # own Monte Carlo solver and is checked separately below.
    if page_cfg["lang"] == "en":
        solver = page.evaluate(
            """() => {
                const royal = [
                    {rank:'10', suit:'♥', value:10},
                    {rank:'J',  suit:'♥', value:11},
                    {rank:'Q',  suit:'♥', value:12},
                    {rank:'K',  suit:'♥', value:13},
                    {rank:'A',  suit:'♥', value:14},
                ];
                const highPair = [
                    {rank:'A', suit:'♠', value:14},
                    {rank:'A', suit:'♥', value:14},
                    {rank:'K', suit:'♦', value:13},
                    {rank:'7', suit:'♣', value:7},
                    {rank:'2', suit:'♠', value:2},
                ];
                const straightFlush = [
                    {rank:'5', suit:'♠', value:5},
                    {rank:'6', suit:'♠', value:6},
                    {rank:'7', suit:'♠', value:7},
                    {rank:'8', suit:'♠', value:8},
                    {rank:'9', suit:'♠', value:9},
                ];
                const flush = [
                    {rank:'2', suit:'♣', value:2},
                    {rank:'5', suit:'♣', value:5},
                    {rank:'8', suit:'♣', value:8},
                    {rank:'J', suit:'♣', value:11},
                    {rank:'K', suit:'♣', value:13},
                ];
                const r = solveExact(royal);
                const h = solveExact(highPair);
                const s = solveExact(straightFlush);
                const f = solveExact(flush);
                return {
                    royalEv: r.ev, royalMask: r.mask,
                    highEv: h.ev, highMask: h.mask,
                    sfEv: s.ev, flushEv: f.ev,
                };
            }"""
        )
        check(abs(solver["royalEv"] - 4000) < 1e-6, "royal flush solver EV changed: %s" % solver["royalEv"])
        check(solver["royalMask"] == 31, "royal flush solver should hold all five: %s" % solver["royalMask"])
        check(solver["highEv"] > 5, "high-pair solver EV should exceed 5: %s" % solver["highEv"])
        check((solver["highMask"] & 3) == 3, "high-pair solver should hold both aces: %s" % solver["highMask"])
        check(abs(solver["sfEv"] - 250) < 1e-6, "straight-flush solver EV changed: %s" % solver["sfEv"])
        check(abs(solver["flushEv"] - 30) < 1e-6, "flush solver EV changed: %s" % solver["flushEv"])


    # 7. Forced win: winning row highlighted after draw, cleared on next deal.
    page.evaluate(
        """(royalName) => {
            window.evaluateHand = function () {
                return {name: royalName, payout: 4000, rank: 9};
            };
        }""",
        page_cfg["royal"],
    )
    page.evaluate(
        """() => {
            if (!document.querySelector('#card-row .playing-card[aria-pressed="true"]')) {
                document.querySelector('#card-row .playing-card').click();
            }
        }"""
    )
    page.wait_for_timeout(100)
    page.click("#btn-draw")
    page.wait_for_timeout(350)
    win_state = page.evaluate(
        """() => {
            const row = document.querySelector('tr[data-vp-row-key="royal"]');
            return {
                highlighted: !!row && row.classList.contains('vp-row-win'),
                ariaCurrent: row ? row.getAttribute('aria-current') : null,
                activeKey: document.querySelector('.paytable').getAttribute('data-vp-active-key'),
                result: document.querySelector('#result-message').textContent,
                cardsDisabled: [...document.querySelectorAll('#card-row .playing-card')].every(c => c.disabled),
            };
        }"""
    )
    check(win_state["highlighted"], "royal row was not highlighted after a winning draw")
    check(win_state["ariaCurrent"] == "true", "winning row is missing aria-current=true")
    check(win_state["activeKey"] == "royal", "active key not set: %s" % win_state["activeKey"])
    check(page_cfg["royal"] in win_state["result"], "winning result message missing: %r" % win_state["result"])
    check(win_state["cardsDisabled"], "cards should be disabled after the draw")

    page.click("#btn-deal")
    page.wait_for_timeout(300)
    cleared = page.evaluate(
        """() => ({
            rows: document.querySelectorAll('.paytable tr.vp-row-win').length,
            activeKey: document.querySelector('.paytable').getAttribute('data-vp-active-key'),
        })"""
    )
    check(cleared["rows"] == 0, "winning row was not cleared on the next deal")
    check(cleared["activeKey"] is None, "active key was not cleared on the next deal")

    # 8. TW-specific: MC remainder excludes all five dealt cards and solver completes.
    if page_cfg["lang"] == "zh":
        remainder = page.evaluate(
            """() => {
                const hand = [
                    {rank:'2', suit:'♠', value:2},
                    {rank:'3', suit:'♥', value:3},
                    {rank:'4', suit:'♦', value:4},
                    {rank:'5', suit:'♣', value:5},
                    {rank:'6', suit:'♠', value:6},
                ];
                const deck = createTestDeck(hand, buildBaseDeck());
                const keys = new Set(deck.map(c => c.rank + c.suit));
                return {
                    size: deck.length,
                    containsDealt: hand.some(c => keys.has(c.rank + c.suit)),
                };
            }"""
        )
        check(remainder["size"] == 47, "TW remainder should be 47 cards, got %s" % remainder["size"])
        check(not remainder["containsDealt"], "TW remainder still contains dealt cards")

        t0 = time.time()
        page.click("#btn-optimal")
        page.wait_for_timeout(50)
        elapsed = time.time() - t0
        check(elapsed < 6.0, "TW optimal-hold solver took too long: %.2fs" % elapsed)

    check(not errors, "console/page errors on %s: %s" % (page_cfg["path"], errors))
    page.close()
    return info


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for page_cfg in PAGES:
            run_page(browser, page_cfg)
            print("PASS %s" % page_cfg["path"])
        browser.close()
    print("All browser checks passed.")


if __name__ == "__main__":
    main()
