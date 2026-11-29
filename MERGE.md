# Video Poker UI polish — merge notes

This worktree adds an **isolated UI layer** on top of the existing engine. It does
not change paytable constants, the exact solver, or the RTP. It is designed to be
merged into Phase7's `assets/vp-engine.js` / `assets/vp-ui.js` without touching
either engine's math.

## Files added

| File | Purpose |
| --- | --- |
| `assets/vp-ui-polish.css` | Responsive paytable matrix, winning-row highlight, card/HELD-stamp styles. Additive; load after `styles.css`. |
| `assets/vp-ui-polish.js` | UI helpers: paytable row mapping, winning-row highlight, native-button card rendering with `aria-pressed`, EN/TW labels. |
| `tests/browser_ui_polish.py` | Playwright smoke test for EN + TW (paytable visibility, responsive overflow, card semantics, winning row, evaluator categories, TW solver remainder). |

## What the layer understands

* **Static paytables** (this worktree's EN/TW `index.html`): rows carry
  `data-vp-row-key="royal"` etc. If the attribute is absent, the helper falls back
  to the row's label.
* **Dynamic paytables** (Phase7's `renderPaytable()`): rows are matched by label
  fallback, or add `data-vp-row-key` for an exact match.
* **Evaluator callbacks**:
  * standalone `evaluateHand(cards)` returns `{name, payout, rank}`;
  * Phase7 `VP.evaluate(cards)` returns `{name, payout, rank}` (plus preset data);
  * `VPUIPolish.highlightRow(result)` accepts either, or a string key such as
    `"royal"`.
* **Card markup**: `hand` cards are `{rank, suit, value}` and `held` is an array of
  five booleans. The helper renders native `<button>` cards and keeps the existing
  `.playing-card` / `.held` / `.hold-badge` class names.

## Layout behaviour (what "permanently visible" means here)

The paytable is **always rendered in the simulator body, above the cards** — there
is no toggle, modal, or collapsed state. The polish layer also compacts the page
chrome so the full matrix fits above the fold at 1280x900 and 900x900, while
remaining usable at 768/375/320 px:

* desktop/tablet: all four columns (hand, pays, probability, return) stay visible;
* phones (`max-width: 520px`): the probability/return columns are hidden and the
  total row is omitted, leaving the hand/pays matrix at full legibility;
* the table never scrolls horizontally (`table-layout: fixed`, percentage widths);
* the active winning row gets a gold/green fill, a left inset bar, an outline and
  an inline `WIN` / `中獎` badge.

The layer deliberately does **not** use `position: fixed` or a full-height sticky
overlay. A 10-row table that stays pinned over the viewport would cover the deal
and draw controls on phones. The table stays in normal flow so the controls and
cards remain reachable.

## Card colours and states

The base lab stylesheet only coloured `.rank`; suit glyphs inherited a dark theme
text colour and were nearly invisible on the white card face. The polish layer
adds explicit `.suit` / `.corner.suit` colours for red and black cards. HELD cards
use `aria-pressed="true"`, a gold border/glow, a lift, and a bold rotated
`HELD` / `保留` stamp. The stamp is `aria-hidden="true"`; the button's
`aria-label` carries the rank, suit and held/not-held state.

## Minimal merge into Phase7

1. Add the stylesheet after `styles.css`:

   ```html
   <link rel="stylesheet" href="assets/vp-ui-polish.css">
   ```

2. Load the helper before `assets/vp-ui.js` (or before the inline simulator script):

   ```html
   <script src="assets/vp-ui-polish.js"></script>
   ```

3. In `assets/vp-ui.js`, initialize once after the paytable exists:

   ```js
   VPUIPolish.init({
     table: document.querySelector('.paytable'),
     lang: document.documentElement.lang.indexOf('zh') === 0 ? 'zh' : 'en'
   });
   ```

4. In `renderPaytable()`, refresh the row map after rebuilding the table:

   ```js
   VPUIPolish.refreshPaytable({ table: document.querySelector('.paytable') });
   ```

   If you add `data-vp-row-key` to each row in `renderPaytable()`, the refresh is
   still useful for clearing a stale highlight.

5. In `renderCards()`, either:

   **Option A — replace the card DOM builder** (recommended):

   ```js
   VPUIPolish.renderCards({
     hand: hand,
     held: held,
     lang: lang,                 // 'en' or 'zh'
     onToggle: toggleHold,
     cardRow: cardRow
   });
   // keep the existing button-disabled updates below this call
   ```

   **Option B — keep the existing builder and enhance it**:

   ```js
   // ...existing card DOM creation...
   VPUIPolish.enhanceCards({ lang: lang });
   ```

   Option A gives native button semantics and focus preservation. Option B is a
   drop-in fallback for markup that must stay unchanged. `enhanceCards` now
   reuses Phase7's existing `.hold-badge` (instead of stacking a second stamp),
   sets `role="button"` on the card so `aria-pressed` is meaningful, and adds
   Enter/Space activation.

6. Clear the highlight when a new hand is dealt:

   ```js
   VPUIPolish.clearHighlight();
   ```

7. After the draw resolves, highlight the winning row:

   ```js
   const result = evaluateHand(hand);   // or VP.evaluate(hand, preset)
   VPUIPolish.highlightRow(result);
   ```

   `highlightRow` accepts `{name, rank}`, `{key}`, or a string key. It sets
   `aria-current="true"` on the matching row and adds the `vp-row-win` class.

## Compatibility notes

* **No engine changes required.** The helper does not call `solveExact`,
  `getOptimalHold`, `calculateHoldEV`, or any paytable constant. It only reads
  evaluator results and DOM state.
* **Both markup variants work.** The static EN/TW pages use `data-vp-row-key`;
  Phase7's dynamic table can use the label fallback or add the attribute.
* **Both languages work.** Labels include the 9/6 JoB base hands and the Phase7
  Bonus/DBB variants (`quadsA2A4`, `quadsA5K`, etc.).
* **No conflict with Phase7 files.** This layer lives in its own CSS/JS files and
  does not modify `assets/vp-engine.js` or `assets/vp-ui.js`.

## Local correctness fixes (TW simulator)

The TW standalone simulator had pre-existing JS defects. These were fixed without
changing paytable constants or the advertised 99.54% RTP:

* Removed the duplicate `let betSize = 5;` declaration that caused a fatal
  `Identifier 'betSize' has already been declared` syntax error.
* Fixed the high-pair classification in both simulators. The old checks compared
  string rank keys against numbers (`RANK_VALUES[r] >= 11` in EN and
  `[11,12,13,14].includes(r)` in TW), so they never matched. Both now use
  `Number(r) >= 11`; the exact solver's category logic was already correct.
* Fixed the Monte Carlo remainder to exclude **all five dealt cards**, not only
  the held cards. The old code allowed discarded cards to be re-drawn.
* Built the 47-card remainder once and sliced it per rollout. This preserves the
  same distribution while cutting the TW Optimal Hold time substantially.
* Added `dealt` state so cards are not toggleable after the draw and the keyboard
  shortcuts behave correctly.

## Verification

```bash
cd /root/workspace/phase7a/videopoker-lab
python3 -m http.server 8899
python3 tests/browser_ui_polish.py http://127.0.0.1:8899
```

The test covers EN and TW:

* no page/console errors;
* paytable visible above the cards;
* no horizontal overflow at 1280 / 768 / 375 / 320 px;
* native `<button>` cards with `aria-pressed` toggling;
* bold HELD / 保留 stamp;
* winning row highlighted after a forced win and cleared on the next deal;
* all ten evaluator categories (including high pair);
* TW remainder size 47 and no dealt cards;
* TW Optimal Hold completes within the test budget.

Measured locally on the final build:

| Viewport | Paytable top | Paytable bottom | Fully above the fold? | Horizontal overflow |
| --- | ---: | ---: | --- | --- |
| 1280x900 | 534 | 897 | yes | 0 px |
| 900x900 | 510 | 873 | yes | 0 px |
| 768x900 | 501 | 865 | yes | 0 px |
| 375x812 | 751 | 1078 | no (scrolls with the simulator) | 0 px |
| 320x700 | 842 | 1187 | no (scrolls with the simulator) | 0 px |

Browser test result: `PASS /index.html`, `PASS /tw/index.html`,
`All browser checks passed.` TW Optimal Hold measured ~0.85 s in Chromium; the
EN exact solver measured ~0.17 s. No page or console errors were reported.
