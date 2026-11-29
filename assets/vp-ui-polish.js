/* ============================================================
   Video Poker Lab — isolated UI polish layer
   ------------------------------------------------------------
   Purpose:
     * permanently visible, responsive paytable matrix
     * active winning-row highlight after the draw
     * bold HELD stamps + real toggle semantics (aria-pressed)
     * EN / zh-Hant labels

   This file deliberately contains NO game math and NO paytable
   numbers. It is additive and can be merged into Phase7's
   assets/vp-ui.js without touching assets/vp-engine.js.

   It understands both markup styles:
     * static rows in the standalone EN/TW index pages
     * dynamic rows rendered by Phase7's vp-ui.js into #paytable-body

   It also understands both evaluator result shapes:
     * { key, label, labelZh, name, rank }  (Phase7 VP.evaluate)
     * { name, payout, rank }                (standalone evaluateHand)
   ============================================================ */
(function (global) {
  'use strict';

  var KEY_SET = {
    royal: 1, sf: 1, quads: 1, quadsA: 1, quads2to4: 1, quads5toK: 1,
    quadsA2to4: 1, quads2to4A4: 1, quadsA5toK: 1, quads2to4_5toK: 1,
    fh: 1, flush: 1, straight: 1, trips: 1, twopair: 1, highpair: 1,
    nothing: 1
  };

  /* Normalised label -> canonical row key. Covers the standalone
     EN/TW labels and all four Phase7 preset label families. */
  var LABEL_MAP = {
    'royal flush': 'royal',
    '皇家同花順': 'royal',
    'straight flush': 'sf',
    '同花順': 'sf',
    'four of a kind': 'quads',
    '鐵支': 'quads',
    'four aces': 'quadsA',
    '四張 a': 'quadsA',
    'four 2s-4s': 'quads2to4',
    'four 2s–4s': 'quads2to4',
    '四張 2-4': 'quads2to4',
    'four 5s-ks': 'quads5toK',
    'four 5s–ks': 'quads5toK',
    '四張 5-k': 'quads5toK',
    'four aces + 2-4': 'quadsA2to4',
    '四張 a + 2-4': 'quadsA2to4',
    'four 2-4 + a-4': 'quads2to4A4',
    '四張 2-4 + a-4': 'quads2to4A4',
    'four aces + 5-k': 'quadsA5toK',
    '四張 a + 5-k': 'quadsA5toK',
    'four 2-4 + 5-k': 'quads2to4_5toK',
    '四張 2-4 + 5-k': 'quads2to4_5toK',
    'four 5-k': 'quads5toK',
    '四張 5-k': 'quads5toK',
    'full house': 'fh',
    '葫蘆': 'fh',
    'flush': 'flush',
    '同花': 'flush',
    'straight': 'straight',
    '順子': 'straight',
    'three of a kind': 'trips',
    '三條': 'trips',
    'two pair': 'twopair',
    '兩對': 'twopair',
    'jacks or better': 'highpair',
    'j 或更好': 'highpair',
    'j或更好': 'highpair',
    'nothing': 'nothing',
    '無': 'nothing'
  };

  var RANK_TO_KEY = {
    9: 'royal', 8: 'sf', 7: 'quads', 6: 'fh', 5: 'flush',
    4: 'straight', 3: 'trips', 2: 'twopair', 1: 'highpair', 0: 'nothing'
  };

  var SUIT_NAMES = {
    '♠': { en: 'spades', zh: '黑桃' },
    '♥': { en: 'hearts', zh: '紅心' },
    '♦': { en: 'diamonds', zh: '方塊' },
    '♣': { en: 'clubs', zh: '梅花' }
  };

  var RANK_NAMES = {
    'A': { en: 'Ace', zh: 'A' },
    'K': { en: 'King', zh: 'K' },
    'Q': { en: 'Queen', zh: 'Q' },
    'J': { en: 'Jack', zh: 'J' },
    '10': { en: '10', zh: '10' },
    '9': { en: '9', zh: '9' },
    '8': { en: '8', zh: '8' },
    '7': { en: '7', zh: '7' },
    '6': { en: '6', zh: '6' },
    '5': { en: '5', zh: '5' },
    '4': { en: '4', zh: '4' },
    '3': { en: '3', zh: '3' },
    '2': { en: '2', zh: '2' }
  };

  var current = null;

  function detectLang() {
    var lang = (document.documentElement.lang || '').toLowerCase();
    return lang.indexOf('zh') === 0 ? 'zh' : 'en';
  }

  function norm(text) {
    return String(text == null ? '' : text)
      .toLowerCase()
      .replace(/\u00a0/g, ' ')
      .replace(/[·•]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function canonicalKey(value) {
    if (value == null) return null;
    var s = norm(value);
    if (!s) return null;
    if (KEY_SET[s]) return s;
    if (LABEL_MAP[s]) return LABEL_MAP[s];
    /* tolerate a leading/trailing colon or "total" markers */
    var cleaned = s.replace(/[:\-–—]+$/g, '').trim();
    if (KEY_SET[cleaned]) return cleaned;
    if (LABEL_MAP[cleaned]) return LABEL_MAP[cleaned];
    return null;
  }

  function keyForResult(result) {
    if (result == null) return null;
    if (typeof result === 'string') return canonicalKey(result);
    if (result.key && KEY_SET[result.key]) return result.key;
    var candidates = [result.name, result.label, result.nameZh, result.labelZh, result.text];
    for (var i = 0; i < candidates.length; i++) {
      var k = canonicalKey(candidates[i]);
      if (k) return k;
    }
    if (result.rank != null && RANK_TO_KEY[result.rank]) return RANK_TO_KEY[result.rank];
    return null;
  }

  function labelForResult(result) {
    if (result == null) return '';
    if (typeof result === 'string') return result;
    return result.name || result.label || result.nameZh || result.labelZh || '';
  }

  function findTable() {
    return document.querySelector('[data-vp-paytable], #paytable, table.paytable');
  }

  function findCardRow() {
    return document.getElementById('card-row');
  }

  function merge(opts) {
    var base = current || {};
    var out = {};
    var k;
    for (k in base) if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    if (opts) {
      for (k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) out[k] = opts[k];
    }
    out.lang = out.lang || detectLang();
    return out;
  }

  function rowLabel(row) {
    var cell = row.querySelector('.hand-name') || row.cells[0];
    return cell ? cell.textContent : '';
  }

  function annotateRows(table) {
    if (!table) return [];
    var body = table.tBodies && table.tBodies[0] ? table.tBodies[0] : table;
    var rows = body.querySelectorAll('tr');
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (row.dataset.vpTotal === '1') {
        row.classList.add('vp-paytable-row', 'vp-paytable-total');
        continue;
      }
      var key = row.getAttribute('data-vp-row-key');
      if (!key) {
        key = canonicalKey(rowLabel(row));
        if (key) row.setAttribute('data-vp-row-key', key);
      }
      if (key) {
        row.classList.add('vp-paytable-row');
        out.push(row);
      }
    }
    return out;
  }

  function clearRowHighlight(opts) {
    var cfg = merge(opts);
    var table = cfg.table || findTable();
    if (!table) return;
    var active = table.querySelectorAll('tr.vp-row-win');
    for (var i = 0; i < active.length; i++) {
      active[i].classList.remove('vp-row-win');
      active[i].removeAttribute('aria-current');
      var marked = active[i].querySelectorAll('[data-vp-win-label]');
      for (var j = 0; j < marked.length; j++) marked[j].removeAttribute('data-vp-win-label');
      var cell = active[i].querySelector('.hand-name');
      if (cell) cell.removeAttribute('data-vp-win-label');
    }
    table.removeAttribute('data-vp-active-key');
  }

  function highlightRow(resultOrKey, opts) {
    var cfg = merge(opts);
    var table = cfg.table || findTable();
    if (!table) return null;
    var key = keyForResult(resultOrKey);
    clearRowHighlight({ table: table });
    if (!key || key === 'nothing') return null;
    var row = table.querySelector('tr[data-vp-row-key="' + key.replace(/"/g, '\\"') + '"]');
    if (!row) {
      /* fallback: scan labels (covers a table whose rows were not annotated) */
      var rows = table.querySelectorAll('tbody tr');
      for (var i = 0; i < rows.length; i++) {
        if (canonicalKey(rowLabel(rows[i])) === key) { row = rows[i]; break; }
      }
    }
    if (!row) return null;
    row.classList.add('vp-row-win');
    row.setAttribute('aria-current', 'true');
    var nameCell = row.querySelector('.hand-name') || row.cells[0];
    if (nameCell) nameCell.setAttribute('data-vp-win-label', cfg.lang === 'zh' ? '中獎' : 'WIN');
    table.setAttribute('data-vp-active-key', key);
    return row;
  }

  function cardLabel(card, held, lang) {
    var rank = card && card.rank != null ? String(card.rank) : '';
    var suit = card && card.suit != null ? String(card.suit) : '';
    var rankName = RANK_NAMES[rank] ? RANK_NAMES[rank][lang] : rank;
    var suitName = SUIT_NAMES[suit] ? SUIT_NAMES[suit][lang] : suit;
    var state = held ? (lang === 'zh' ? '已保留' : 'held') : (lang === 'zh' ? '未保留' : 'not held');
    if (lang === 'zh') return rankName + ' ' + suitName + '，' + state;
    return rankName + ' of ' + suitName + ', ' + state;
  }

  function isRed(card) {
    return card && (card.suit === '♥' || card.suit === '♦');
  }

  function renderCards(opts) {
    var cfg = merge(opts);
    var container = cfg.container || cfg.cardRow || findCardRow();
    if (!container) return [];
    var hand = cfg.hand || [];
    var held = cfg.held || [];
    var enabled = cfg.enabled !== false;
    var onToggle = typeof cfg.onToggle === 'function' ? cfg.onToggle : function () {};
    var lang = cfg.lang || 'en';

    /* Keep keyboard focus on the same card across the re-render. */
    var activeIndex = null;
    var active = document.activeElement;
    if (active && container.contains(active) && active.dataset && active.dataset.index != null) {
      activeIndex = active.dataset.index;
    }

    container.innerHTML = '';
    container.classList.add('vp-card-row');

    for (var i = 0; i < hand.length; i++) {
      var card = hand[i] || {};
      var heldNow = !!held[i];

      var slot = document.createElement('div');
      slot.className = 'vp-card-slot';
      slot.setAttribute('role', 'listitem');

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'playing-card vp-card ' + (isRed(card) ? 'red' : 'black') + (heldNow ? ' held' : '');
      btn.dataset.index = String(i);
      btn.dataset.rank = card.rank || '';
      btn.dataset.suit = card.suit || '';
      btn.setAttribute('aria-pressed', heldNow ? 'true' : 'false');
      btn.setAttribute('aria-label', cardLabel(card, heldNow, lang));
      btn.title = cardLabel(card, heldNow, lang);
      btn.disabled = !enabled;
      btn.innerHTML =
        '<span class="corner rank">' + (card.rank || '') + '</span>' +
        '<span class="corner suit">' + (card.suit || '') + '</span>' +
        '<span class="rank">' + (card.rank || '') + '</span>' +
        '<span class="suit">' + (card.suit || '') + '</span>';

      if (heldNow) {
        var stamp = document.createElement('span');
        stamp.className = 'hold-badge vp-held-stamp';
        stamp.textContent = lang === 'zh' ? '保留' : 'HELD';
        stamp.setAttribute('aria-hidden', 'true');
        btn.appendChild(stamp);
      }

      (function (index) {
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          if (!enabled) return;
          onToggle(index);
        });
      })(i);

      slot.appendChild(btn);
      container.appendChild(slot);
    }

    if (activeIndex != null && enabled) {
      var next = container.querySelector('.vp-card[data-index="' + activeIndex + '"]');
      if (next) next.focus();
    }

    return container.querySelectorAll('.vp-card');
  }

  /* Minimal integration for pages that keep their own card DOM.
     Adds role/aria-pressed/stamp semantics without replacing cards. */
  function enhanceCards(opts) {
    var cfg = merge(opts);
    var container = cfg.container || cfg.cardRow || findCardRow();
    if (!container) return [];
    var cards = container.querySelectorAll('.playing-card');
    var lang = cfg.lang || 'en';
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var held = card.classList.contains('held');
      var rankEl = card.querySelector('.rank');
      var suitEl = card.querySelector('.suit');
      var rank = rankEl ? rankEl.textContent : '';
      var suit = suitEl ? suitEl.textContent : '';
      /* Interactive cards are buttons. Override a bare listitem role
         because aria-pressed is only meaningful on a button. */
      card.setAttribute('role', 'button');
      if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
      card.setAttribute('aria-pressed', held ? 'true' : 'false');
      var label = cardLabel({ rank: rank, suit: suit }, held, lang);
      card.setAttribute('aria-label', label);
      card.title = label;

      /* Reuse Phase7's existing .hold-badge instead of stacking a second
         stamp on top of it. */
      var stamp = card.querySelector('.hold-badge');
      if (held) {
        if (!stamp) {
          stamp = document.createElement('span');
          stamp.className = 'hold-badge';
          card.appendChild(stamp);
        }
        stamp.classList.add('vp-held-stamp');
        stamp.textContent = lang === 'zh' ? '保留' : 'HELD';
        stamp.setAttribute('aria-hidden', 'true');
      } else {
        if (stamp) stamp.remove();
        var stale = card.querySelector('.vp-held-stamp');
        if (stale) stale.remove();
      }

      if (card.tagName !== 'BUTTON' && !card._vpKeyHandler) {
        card._vpKeyHandler = function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            card.click();
          }
        };
        card.addEventListener('keydown', card._vpKeyHandler);
      }
    }
    return cards;
  }

  function setResult(message, isWin, opts) {
    var cfg = merge(opts);
    var el = cfg.resultMessage || document.getElementById('result-message');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('vp-result-win', !!isWin);
    el.classList.toggle('vp-result-lose', !isWin);
    el.style.color = isWin ? 'var(--accent-green)' : 'var(--accent-red)';
    if (el._vpTimer) clearTimeout(el._vpTimer);
    el._vpTimer = setTimeout(function () {
      el.textContent = '';
      el.classList.remove('vp-result-win', 'vp-result-lose');
    }, 3000);
  }

  function init(opts) {
    var cfg = merge(opts);
    var table = cfg.table || findTable();
    var cardRow = cfg.cardRow || findCardRow();
    var result = cfg.resultMessage || document.getElementById('result-message');

    if (table) {
      table.classList.add('vp-paytable-matrix');
      table.setAttribute('data-vp-paytable', '1');
      table.setAttribute('data-vp-win-label', cfg.lang === 'zh' ? '中獎' : 'WIN');
      if (table.parentElement) table.parentElement.classList.add('vp-paytable-wrap');
      annotateRows(table);
    }
    if (cardRow) cardRow.classList.add('vp-card-row');
    if (result) {
      result.setAttribute('role', 'status');
      result.setAttribute('aria-live', 'polite');
      result.setAttribute('aria-atomic', 'true');
    }

    cfg.table = table;
    cfg.cardRow = cardRow;
    cfg.resultMessage = result;
    current = cfg;
    return cfg;
  }

  function refreshPaytable(opts) {
    var cfg = merge(opts);
    var table = cfg.table || findTable();
    if (!table) return null;
    table.classList.add('vp-paytable-matrix');
    table.setAttribute('data-vp-paytable', '1');
    table.setAttribute('data-vp-win-label', cfg.lang === 'zh' ? '中獎' : 'WIN');
    if (table.parentElement) table.parentElement.classList.add('vp-paytable-wrap');
    annotateRows(table);
    clearRowHighlight({ table: table });
    return table;
  }

  global.VPUIPolish = {
    init: init,
    refreshPaytable: refreshPaytable,
    annotateRows: annotateRows,
    highlightRow: highlightRow,
    clearRowHighlight: clearRowHighlight,
    renderCards: renderCards,
    enhanceCards: enhanceCards,
    setResult: setResult,
    keyForResult: keyForResult,
    canonicalKey: canonicalKey,
    detectLang: detectLang
  };
})(window);
