/* ==========================================================================
   Video Poker Lab — exact paytable engine (Phase 7)
   --------------------------------------------------------------------------
   Four verified presets:
     9/6 Jacks or Better      99.5439%
     8/5 Bonus Poker          99.1660%
     9/6 Double Double Bonus  98.9808%
     6/5 Jacks or Better      94.9961%

   All returns are 5-coin credits.  The hold solver is exact: it enumerates
   rank multisets and counts flush combinations combinatorially, with no
   Monte Carlo variance.  DDB/Bonus quads are modelled by rank and kicker.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SUITS = ['♠', '♥', '♦', '♣'];
  var SUIT_COLORS = { '♠': 'black', '♥': 'red', '♦': 'red', '♣': 'black' };
  var RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  var RANK_VALUES = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14 };
  var RANK_INDEX = {};
  for (var ri = 0; ri < RANKS.length; ri++) RANK_INDEX[RANKS[ri]] = ri;
  var SUIT_INDEX = {};
  for (var si = 0; si < SUITS.length; si++) SUIT_INDEX[SUITS[si]] = si;

  // Category slots.  Slot 7-11 are game-specific quad buckets.
  var CAT = {
    NOTHING: 0,
    HIGH_PAIR: 1,
    TWO_PAIR: 2,
    TRIPS: 3,
    STRAIGHT: 4,
    FLUSH: 5,
    FULL_HOUSE: 6,
    QUAD_A2TO4: 7,
    QUAD_A5TOK: 8,
    QUAD_2TO4_A4: 9,
    QUAD_2TO4_5TOK: 10,
    QUAD_5TOK: 11,
    STRAIGHT_FLUSH: 12,
    ROYAL: 13
  };

  var TOTAL_COMBOS = 19933230517200; // 5-coin 5-card enumeration total used by WoO tables

  // -------------------------------------------------------------------------
  // Paytable rows.  "combos" and "pay5" are copied from the Wizard of Odds
  // return tables.  The computed RTP is sum(combos * pay5 / 5) / total.
  // -------------------------------------------------------------------------
  var PRESETS = {
    'job-9-6': {
      id: 'job-9-6',
      family: 'job',
      quadMode: 0,
      name: '9/6 Jacks or Better',
      nameZh: '9/6 Jacks or Better',
      short: '9/6 JoB',
      shortZh: '9/6 JoB',
      publishedRtp: 0.995439,
      reference: 'Wizard of Odds — Video Poker: Jacks Or Better',
      pay: [0, 5, 10, 15, 20, 30, 45, 125, 0, 0, 0, 0, 250, 4000],
      rows: [
        { key: 'royal', label: 'Royal Flush', labelZh: '皇家同花順', combos: 493512264, pay5: 4000 },
        { key: 'sf', label: 'Straight Flush', labelZh: '同花順', combos: 2178883296, pay5: 250 },
        { key: 'quads', label: 'Four of a Kind', labelZh: '鐵支', combos: 47093167764, pay5: 125 },
        { key: 'fh', label: 'Full House', labelZh: '葫蘆', combos: 229475482596, pay5: 45 },
        { key: 'flush', label: 'Flush', labelZh: '同花', combos: 219554786160, pay5: 30 },
        { key: 'straight', label: 'Straight', labelZh: '順子', combos: 223837565784, pay5: 20 },
        { key: 'trips', label: 'Three of a Kind', labelZh: '三條', combos: 1484003070324, pay5: 15 },
        { key: 'twopair', label: 'Two Pair', labelZh: '兩對', combos: 2576946164148, pay5: 10 },
        { key: 'highpair', label: 'Jacks or Better', labelZh: 'J 或更好', combos: 4277372890968, pay5: 5 },
        { key: 'nothing', label: 'Nothing', labelZh: '無', combos: 10872274993896, pay5: 0 }
      ]
    },
    'bp-8-5': {
      id: 'bp-8-5',
      family: 'bonus',
      quadMode: 1,
      name: '8/5 Bonus Poker',
      nameZh: '8/5 Bonus Poker',
      short: '8/5 BP',
      shortZh: '8/5 BP',
      publishedRtp: 0.991660,
      reference: 'Wizard of Odds — Video Poker: Bonus Poker',
      pay: [0, 5, 10, 15, 20, 25, 40, 400, 200, 125, 0, 0, 250, 4000],
      rows: [
        { key: 'royal', label: 'Royal Flush', labelZh: '皇家同花順', combos: 495443136, pay5: 4000 },
        { key: 'sf', label: 'Straight Flush', labelZh: '同花順', combos: 2129604264, pay5: 250 },
        { key: 'quadsA', label: 'Four Aces', labelZh: '四張 A', combos: 3903775812, pay5: 400 },
        { key: 'quads2to4', label: 'Four 2s-4s', labelZh: '四張 2-4', combos: 10509866328, pay5: 200 },
        { key: 'quads5toK', label: 'Four 5s-Ks', labelZh: '四張 5-K', combos: 32688417336, pay5: 125 },
        { key: 'fh', label: 'Full House', labelZh: '葫蘆', combos: 229516869924, pay5: 40 },
        { key: 'flush', label: 'Flush', labelZh: '同花', combos: 216873645000, pay5: 25 },
        { key: 'straight', label: 'Straight', labelZh: '順子', combos: 223676319912, pay5: 20 },
        { key: 'trips', label: 'Three of a Kind', labelZh: '三條', combos: 1484391167856, pay5: 15 },
        { key: 'twopair', label: 'Two Pair', labelZh: '兩對', combos: 2577523603752, pay5: 10 },
        { key: 'highpair', label: 'Jacks or Better', labelZh: 'J 或更好', combos: 4290810981444, pay5: 5 },
        { key: 'nothing', label: 'Nothing', labelZh: '無', combos: 10860710822436, pay5: 0 }
      ]
    },
    'ddb-9-6': {
      id: 'ddb-9-6',
      family: 'ddb',
      quadMode: 2,
      name: '9/6 Double Double Bonus',
      nameZh: '9/6 Double Double Bonus',
      short: '9/6 DDB',
      shortZh: '9/6 DDB',
      publishedRtp: 0.989808,
      reference: 'Wizard of Odds — Video Poker: Double Double Bonus',
      pay: [0, 5, 5, 15, 20, 30, 45, 2000, 800, 800, 400, 250, 250, 4000],
      rows: [
        { key: 'royal', label: 'Royal Flush', labelZh: '皇家同花順', combos: 488567700, pay5: 4000 },
        { key: 'sf', label: 'Straight Flush', labelZh: '同花順', combos: 2184917880, pay5: 250 },
        { key: 'quadsA2to4', label: 'Four Aces + 2-4', labelZh: '四張 A + 2-4', combos: 1227691500, pay5: 2000 },
        { key: 'quads2to4A4', label: 'Four 2-4 + A-4', labelZh: '四張 2-4 + A-4', combos: 2854370052, pay5: 800 },
        { key: 'quadsA5toK', label: 'Four Aces + 5-K', labelZh: '四張 A + 5-K', combos: 3460011120, pay5: 800 },
        { key: 'quads2to4_5toK', label: 'Four 2-4 + 5-K', labelZh: '四張 2-4 + 5-K', combos: 7662444216, pay5: 400 },
        { key: 'quads5toK', label: 'Four 5-K', labelZh: '四張 5-K', combos: 32494582452, pay5: 250 },
        { key: 'fh', label: 'Full House', labelZh: '葫蘆', combos: 216474969996, pay5: 45 },
        { key: 'flush', label: 'Flush', labelZh: '同花', combos: 226412247120, pay5: 30 },
        { key: 'straight', label: 'Straight', labelZh: '順子', combos: 254472741540, pay5: 20 },
        { key: 'trips', label: 'Three of a Kind', labelZh: '三條', combos: 1500277164324, pay5: 15 },
        { key: 'twopair', label: 'Two Pair', labelZh: '兩對', combos: 2453055008724, pay5: 5 },
        { key: 'highpair', label: 'Jacks or Better', labelZh: 'J 或更好', combos: 4212339758244, pay5: 5 },
        { key: 'nothing', label: 'Nothing', labelZh: '無', combos: 11019826042332, pay5: 0 }
      ]
    },
    'job-6-5': {
      id: 'job-6-5',
      family: 'job',
      quadMode: 0,
      name: '6/5 Jacks or Better',
      nameZh: '6/5 Jacks or Better',
      short: '6/5 JoB',
      shortZh: '6/5 JoB',
      publishedRtp: 0.949961,
      reference: 'Wizard of Odds — Video Poker: Jacks Or Better',
      pay: [0, 5, 10, 15, 20, 25, 30, 125, 0, 0, 0, 0, 250, 4000],
      rows: [
        { key: 'royal', label: 'Royal Flush', labelZh: '皇家同花順', combos: 496188240, pay5: 4000 },
        { key: 'sf', label: 'Straight Flush', labelZh: '同花順', combos: 2152883604, pay5: 250 },
        { key: 'quads', label: 'Four of a Kind', labelZh: '鐵支', combos: 47084328684, pay5: 125 },
        { key: 'fh', label: 'Full House', labelZh: '葫蘆', combos: 229444197516, pay5: 30 },
        { key: 'flush', label: 'Flush', labelZh: '同花', combos: 217494726336, pay5: 25 },
        { key: 'straight', label: 'Straight', labelZh: '順子', combos: 224915292156, pay5: 20 },
        { key: 'trips', label: 'Three of a Kind', labelZh: '三條', combos: 1483619627628, pay5: 15 },
        { key: 'twopair', label: 'Two Pair', labelZh: '兩對', combos: 2576379215340, pay5: 10 },
        { key: 'highpair', label: 'Jacks or Better', labelZh: 'J 或更好', combos: 4286678700708, pay5: 5 },
        { key: 'nothing', label: 'Nothing', labelZh: '無', combos: 10864965356988, pay5: 0 }
      ]
    }
  };

  var PRESET_ORDER = ['job-9-6', 'bp-8-5', 'ddb-9-6', 'job-6-5'];

  // Finalise rows: add probability and return contribution, compute RTP.
  Object.keys(PRESETS).forEach(function (id) {
    var p = PRESETS[id];
    var sum = 0;
    var ret = 0;
    p.rows.forEach(function (row) {
      row.prob = row.combos / TOTAL_COMBOS;
      row.ret = row.prob * row.pay5 / 5;
      sum += row.combos;
      ret += row.ret;
    });
    p.combosSum = sum;
    p.rtp = ret;
    p.rtpDelta = ret - p.publishedRtp;
    p.rowMap = {};
    p.rows.forEach(function (row) { p.rowMap[row.key] = row; });
  });

  // -------------------------------------------------------------------------
  // Exact solver internals
  // -------------------------------------------------------------------------
  var _C = [];
  for (var n = 0; n <= 52; n++) {
    _C[n] = new Float64Array(53);
    _C[n][0] = 1;
    for (var k = 1; k <= n; k++) _C[n][k] = _C[n - 1][k - 1] + (_C[n - 1][k] || 0);
  }

  function isStraightCounts(cnt) {
    var lo = -1, hi = -1, count = 0;
    for (var r = 0; r < 13; r++) {
      if (cnt[r]) {
        if (lo < 0) lo = r;
        hi = r;
        count++;
      }
    }
    if (count !== 5) return false;
    if (hi - lo === 4) return true;
    return !!(cnt[12] && cnt[0] && cnt[1] && cnt[2] && cnt[3]); // wheel
  }

  function straightLow(cnt) {
    for (var r = 0; r < 13; r++) if (cnt[r]) return r;
    return -1;
  }

  function categoryOfCounts(cnt, quadMode) {
    var nRanks = 0, trips = 0, quads = 0, pairRank = -1, quadRank = -1;
    for (var r = 12; r >= 0; r--) {
      var c = cnt[r];
      if (!c) continue;
      nRanks++;
      if (c === 2) pairRank = r;
      else if (c === 3) trips++;
      else if (c === 4) { quads++; quadRank = r; }
    }
    if (nRanks === 5) return isStraightCounts(cnt) ? CAT.STRAIGHT : CAT.NOTHING;
    if (nRanks === 4) return pairRank >= 9 ? CAT.HIGH_PAIR : CAT.NOTHING;
    if (nRanks === 3) return trips === 1 ? CAT.TRIPS : CAT.TWO_PAIR;
    if (nRanks === 2) {
      if (quads === 1) {
        if (quadMode === 2) {
          var kicker = -1;
          for (var kr = 0; kr < 13; kr++) if (cnt[kr] && kr !== quadRank) { kicker = kr; break; }
          if (quadRank === 12) return kicker <= 2 ? CAT.QUAD_A2TO4 : CAT.QUAD_A5TOK;
          if (quadRank <= 2) return (kicker === 12 || kicker <= 2) ? CAT.QUAD_2TO4_A4 : CAT.QUAD_2TO4_5TOK;
          return CAT.QUAD_5TOK;
        }
        if (quadMode === 1) {
          if (quadRank === 12) return CAT.QUAD_A2TO4;
          if (quadRank <= 2) return CAT.QUAD_A5TOK;
          return CAT.QUAD_2TO4_A4;
        }
        return CAT.QUAD_A2TO4;
      }
      return CAT.FULL_HOUSE;
    }
    return CAT.NOTHING;
  }

  function buildRemainder(handIds) {
    var A = new Int8Array(13);
    var a = new Int8Array(52);
    for (var i = 0; i < 52; i++) { A[i >> 2]++; a[i]++; }
    for (var j = 0; j < handIds.length; j++) { A[handIds[j] >> 2]--; a[handIds[j]]--; }
    return { A: A, a: a };
  }

  function evForHold(heldIds, k, A, a, flushSuits, pay, quadMode) {
    var cnt = new Int8Array(13);
    for (var h = 0; h < heldIds.length; h++) cnt[heldIds[h] >> 2]++;
    var nS = flushSuits.length;
    var s0 = nS > 0 ? flushSuits[0] : -1;
    var s1 = nS > 1 ? flushSuits[1] : -1;
    var s2 = nS > 2 ? flushSuits[2] : -1;
    var s3 = nS > 3 ? flushSuits[3] : -1;
    var total = 0;

    function rec(rank, remaining, ways, f0, f1, f2, f3) {
      if (rank === 13) {
        if (remaining !== 0) return;
        var cat = categoryOfCounts(cnt, quadMode);
        var fw = f0 + f1 + f2 + f3;
        if (fw > 0) {
          var fcat = CAT.FLUSH;
          if (isStraightCounts(cnt)) {
            fcat = straightLow(cnt) === 8 ? CAT.ROYAL : CAT.STRAIGHT_FLUSH;
          }
          total += fw * pay[fcat] + (ways - fw) * pay[cat];
        } else {
          total += ways * pay[cat];
        }
        return;
      }
      var maxC = Math.min(remaining, A[rank]);
      for (var c = 0; c <= maxC; c++) {
        cnt[rank] += c;
        var w = ways, g0 = f0, g1 = f1, g2 = f2, g3 = f3;
        if (c > 0) {
          w *= _C[A[rank]][c];
          g0 = s0 >= 0 ? g0 * _C[a[rank * 4 + s0]][c] : 0;
          g1 = s1 >= 0 ? g1 * _C[a[rank * 4 + s1]][c] : 0;
          g2 = s2 >= 0 ? g2 * _C[a[rank * 4 + s2]][c] : 0;
          g3 = s3 >= 0 ? g3 * _C[a[rank * 4 + s3]][c] : 0;
        }
        rec(rank + 1, remaining - c, w, g0, g1, g2, g3);
        cnt[rank] -= c;
      }
    }

    rec(0, k, 1, s0 >= 0 ? 1 : 0, s1 >= 0 ? 1 : 0, s2 >= 0 ? 1 : 0, s3 >= 0 ? 1 : 0);
    return total / _C[47][k];
  }

  function cardToId(card) {
    if (typeof card === 'number') return card;
    return RANK_INDEX[card.rank] * 4 + SUIT_INDEX[card.suit];
  }

  function idToCard(id) {
    return { rank: RANKS[id >> 2], suit: SUITS[id & 3], value: RANK_VALUES[RANKS[id >> 2]] };
  }

  function canonicalKey(cards) {
    return cards.map(cardToId).sort(function (a, b) { return a - b; }).join(',');
  }

  function maskToHold(mask) {
    return [0, 1, 2, 3, 4].map(function (i) { return Boolean(mask & (1 << i)); });
  }

  function holdToMask(held) {
    var m = 0;
    for (var i = 0; i < 5; i++) if (held[i]) m |= (1 << i);
    return m;
  }

  function countBits(mask) {
    var n = 0;
    while (mask) { n += mask & 1; mask >>>= 1; }
    return n;
  }

  function solveExactIds(handIds, presetId) {
    var preset = PRESETS[presetId || 'job-9-6'];
    if (!preset) throw new Error('Unknown preset: ' + presetId);
    var rem = buildRemainder(handIds);
    var evs = new Float64Array(32);
    var bestMask = 0;
    var bestEV = -1;
    for (var mask = 0; mask < 32; mask++) {
      var held = [];
      for (var i = 0; i < 5; i++) if (mask & (1 << i)) held.push(handIds[i]);
      var flushSuits;
      if (held.length === 0) flushSuits = [0, 1, 2, 3];
      else {
        var su = held[0] & 3;
        flushSuits = held.every(function (id) { return (id & 3) === su; }) ? [su] : [];
      }
      var ev = evForHold(held, 5 - held.length, rem.A, rem.a, flushSuits, preset.pay, preset.quadMode);
      evs[mask] = ev;
      if (ev > bestEV) { bestEV = ev; bestMask = mask; }
    }
    var bestMasks = [];
    for (var m = 0; m < 32; m++) if (evs[m] >= bestEV - 1e-9) bestMasks.push(m);
    return {
      mask: bestMask,
      hold: maskToHold(bestMask),
      ev: bestEV,
      evs: evs,
      bestMasks: bestMasks,
      presetId: preset.id,
      handIds: handIds.slice()
    };
  }

  function solveExact(cards, presetId) {
    return solveExactIds(cards.map(cardToId), presetId);
  }

  function evaluateIds(handIds, presetId) {
    var preset = PRESETS[presetId || 'job-9-6'];
    if (!preset) throw new Error('Unknown preset: ' + presetId);
    var cnt = new Int8Array(13);
    var suits = [];
    for (var i = 0; i < handIds.length; i++) {
      cnt[handIds[i] >> 2]++;
      suits.push(handIds[i] & 3);
    }
    var flush = suits.every(function (s) { return s === suits[0]; });
    var straight = isStraightCounts(cnt);
    var cat;
    if (flush && straight) cat = straightLow(cnt) === 8 ? CAT.ROYAL : CAT.STRAIGHT_FLUSH;
    else if (flush) cat = CAT.FLUSH;
    else if (straight) cat = CAT.STRAIGHT;
    else cat = categoryOfCounts(cnt, preset.quadMode);

    var key = categoryKey(cat, preset);
    var row = preset.rowMap[key] || preset.rowMap.nothing;
    var rank = 0;
    if (cat === CAT.ROYAL) rank = 9;
    else if (cat === CAT.STRAIGHT_FLUSH) rank = 8;
    else if (cat >= CAT.QUAD_A2TO4 && cat <= CAT.QUAD_5TOK) rank = 7;
    else if (cat === CAT.FULL_HOUSE) rank = 6;
    else if (cat === CAT.FLUSH) rank = 5;
    else if (cat === CAT.STRAIGHT) rank = 4;
    else if (cat === CAT.TRIPS) rank = 3;
    else if (cat === CAT.TWO_PAIR) rank = 2;
    else if (cat === CAT.HIGH_PAIR) rank = 1;

    return {
      key: key,
      label: row.label,
      labelZh: row.labelZh,
      name: row.label,
      nameZh: row.labelZh,
      pay5: row.pay5,
      payout: row.pay5,
      rank: rank,
      category: cat,
      row: row
    };
  }

  function categoryKey(cat, preset) {
    if (cat === CAT.ROYAL) return 'royal';
    if (cat === CAT.STRAIGHT_FLUSH) return 'sf';
    if (cat === CAT.FLUSH) return 'flush';
    if (cat === CAT.STRAIGHT) return 'straight';
    if (cat === CAT.FULL_HOUSE) return 'fh';
    if (cat === CAT.TRIPS) return 'trips';
    if (cat === CAT.TWO_PAIR) return 'twopair';
    if (cat === CAT.HIGH_PAIR) return 'highpair';
    if (cat === CAT.NOTHING) return 'nothing';
    if (preset.family === 'job') return 'quads';
    if (preset.family === 'bonus') {
      if (cat === CAT.QUAD_A2TO4) return 'quadsA';
      if (cat === CAT.QUAD_A5TOK) return 'quads2to4';
      if (cat === CAT.QUAD_2TO4_A4) return 'quads5toK';
    }
    if (preset.family === 'ddb') {
      if (cat === CAT.QUAD_A2TO4) return 'quadsA2to4';
      if (cat === CAT.QUAD_A5TOK) return 'quadsA5toK';
      if (cat === CAT.QUAD_2TO4_A4) return 'quads2to4A4';
      if (cat === CAT.QUAD_2TO4_5TOK) return 'quads2to4_5toK';
      if (cat === CAT.QUAD_5TOK) return 'quads5toK';
    }
    return 'nothing';
  }

  function evaluate(cards, presetId, lang) {
    var r = evaluateIds(cards.map(cardToId), presetId);
    if (lang === 'zh') r.name = r.nameZh;
    return r;
  }

  function getOptimalHold(cards, presetId) {
    return maskToHold(solveExact(cards, presetId).mask);
  }

  function getBestHoldEV(cards, presetId) {
    var sol = solveExact(cards, presetId);
    return { hold: sol.hold, ev: sol.ev, evs: sol.evs, bestMasks: sol.bestMasks };
  }

  function calculateHoldEV(cards, held, presetId) {
    return solveExact(cards, presetId).evs[holdToMask(held)];
  }

  // -------------------------------------------------------------------------
  // Deterministic UTC Daily Gauntlet
  // -------------------------------------------------------------------------
  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function utcDateString(d) {
    return (d || new Date()).toISOString().slice(0, 10);
  }

  function dayNumber(dateStr) {
    var ms = Date.parse(dateStr + 'T00:00:00Z');
    if (isNaN(ms)) throw new Error('Invalid UTC date: ' + dateStr);
    return Math.floor(ms / 86400000);
  }

  function dailyPresetId(dateStr) {
    var day = dayNumber(dateStr || utcDateString());
    return PRESET_ORDER[((day % PRESET_ORDER.length) + PRESET_ORDER.length) % PRESET_ORDER.length];
  }

  function secondBestEV(evs, bestEV) {
    var second = -1;
    for (var i = 0; i < evs.length; i++) {
      if (evs[i] >= bestEV - 1e-9) continue;
      if (evs[i] > second) second = evs[i];
    }
    return second;
  }

  function generateDaily(dateStr, presetId) {
    var date = dateStr || utcDateString();
    var pid = presetId || dailyPresetId(date);
    var preset = PRESETS[pid];
    if (!preset) throw new Error('Unknown preset: ' + pid);
    var rng = mulberry32(hashString('vp7|' + date + '|' + pid));
    var seen = new Set();
    var candidates = [];
    var attempts = 0;
    var maxAttempts = 220;
    while (candidates.length < 40 && attempts < maxAttempts) {
      attempts++;
      var deck = [];
      for (var i = 0; i < 52; i++) deck.push(i);
      shuffle(deck, rng);
      var handIds = deck.slice(0, 5);
      var key = handIds.slice().sort(function (a, b) { return a - b; }).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      var sol = solveExactIds(handIds, pid);
      var second = secondBestEV(sol.evs, sol.ev);
      var gap = second < 0 ? 0 : sol.ev - second;
      var made = evaluateIds(handIds, pid);
      var holdsAll = sol.bestMasks.indexOf(31) !== -1;
      var breaksPat = !holdsAll && made.rank >= 4;
      var trickyScore = gap - (breaksPat ? 0.65 : 0);
      candidates.push({
        handIds: handIds,
        cards: handIds.map(idToCard),
        sol: sol,
        gap: gap,
        secondEV: second,
        made: made,
        breaksPat: breaksPat,
        trickyScore: trickyScore,
        key: key
      });
    }
    if (candidates.length < 5) {
      throw new Error('Could not generate 5 unique daily deals');
    }
    candidates.sort(function (a, b) {
      if (a.trickyScore !== b.trickyScore) return a.trickyScore - b.trickyScore;
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
    var chosen = [];
    var chosenKeys = new Set();
    function addCandidate(c) {
      if (!c || chosen.length >= 5 || chosenKeys.has(c.key)) return;
      chosen.push(c);
      chosenKeys.add(c.key);
    }
    // Quota: keep the daily set varied. Two made hands (pair or better) plus
    // one pat-hand break when available, then fill with the closest-EV deals.
    var madeCandidates = candidates.filter(function (c) { return c.made.rank >= 1; });
    for (var m = 0; m < madeCandidates.length && chosen.length < 2; m++) addCandidate(madeCandidates[m]);
    var breakCandidates = candidates.filter(function (c) { return c.breaksPat; });
    for (var b = 0; b < breakCandidates.length && chosen.length < 3; b++) addCandidate(breakCandidates[b]);
    for (var c3 = 0; c3 < candidates.length && chosen.length < 5; c3++) addCandidate(candidates[c3]);
    chosen.sort(function (a, b) {
      if (a.trickyScore !== b.trickyScore) return a.trickyScore - b.trickyScore;
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
    var deals = chosen.slice(0, 5).map(function (cand, idx) {
      return {
        index: idx,
        handIds: cand.handIds,
        cards: cand.cards,
        bestMask: cand.sol.mask,
        bestHold: cand.sol.hold,
        bestMasks: cand.sol.bestMasks,
        bestEV: cand.sol.ev,
        evs: cand.sol.evs,
        gap: cand.gap,
        secondEV: cand.secondEV,
        madeKey: cand.made.key,
        madeLabel: cand.made.label,
        madeLabelZh: cand.made.labelZh,
        breaksPat: cand.breaksPat,
        trickyScore: cand.trickyScore
      };
    });
    return {
      date: date,
      presetId: pid,
      preset: preset,
      deals: deals,
      seed: hashString('vp7|' + date + '|' + pid),
      attempts: attempts
    };
  }

  function scoreDailyChoice(deal, chosenHeld, presetId) {
    var mask = holdToMask(chosenHeld);
    var chosenEV = deal.evs[mask];
    var bestEV = deal.bestEV;
    var lost = Math.max(0, bestEV - chosenEV);
    var optimal = chosenEV >= bestEV - 1e-9;
    var hasTie = deal.bestMasks.length > 1;
    var tie = optimal && hasTie;
    var grade = optimal ? 'green' : (lost <= 0.5 ? 'yellow' : 'red');
    return {
      mask: mask,
      chosenEV: chosenEV,
      bestEV: bestEV,
      lost: lost,
      optimal: optimal,
      tie: tie,
      hasTie: hasTie,
      grade: grade,
      bestHold: deal.bestHold,
      bestMask: deal.bestMask
    };
  }

  function scoreDaily(deals, choices, presetId) {
    var results = deals.map(function (deal, i) {
      return scoreDailyChoice(deal, choices[i] || [false, false, false, false, false], presetId);
    });
    var optimalCount = results.filter(function (r) { return r.optimal; }).length;
    var totalLost = results.reduce(function (s, r) { return s + r.lost; }, 0);
    return {
      results: results,
      optimalCount: optimalCount,
      accuracy: optimalCount / deals.length,
      totalLost: totalLost,
      emojis: results.map(function (r) { return r.grade === 'green' ? '🟩' : r.grade === 'yellow' ? '🟨' : '🟥'; })
    };
  }

  function buildShareText(summary, date, preset, lang, url) {
    var link = url || 'https://videopoker.iamthecasino.com/daily.html';
    var pct = Math.round(summary.accuracy * 100);
    if (lang === 'zh') {
      return 'Video Poker Lab — 每日挑戰 ' + date + '（UTC）\n' +
        preset.name + '\n' +
        summary.emojis.join('') + '\n' +
        '最佳率：' + pct + '%（' + summary.optimalCount + '/' + summary.results.length + ' 局）\n' +
        'EV 損失：' + summary.totalLost.toFixed(2) + ' 籌碼\n' + link;
    }
    return 'Video Poker Lab — Daily Gauntlet ' + date + ' (UTC)\n' +
      preset.name + '\n' +
      summary.emojis.join('') + '\n' +
      'Accuracy: ' + pct + '% (' + summary.optimalCount + '/' + summary.results.length + ' optimal)\n' +
      'EV lost: ' + summary.totalLost.toFixed(2) + ' credits\n' + link;
  }

  function benchmark(presetId, iterations) {
    var pid = presetId || 'job-9-6';
    var n = iterations || 25;
    var rng = mulberry32(0xC0FFEE);
    var hands = [];
    for (var i = 0; i < n; i++) {
      var deck = [];
      for (var d = 0; d < 52; d++) deck.push(d);
      shuffle(deck, rng);
      hands.push(deck.slice(0, 5));
    }
    // Warm up JIT and the combination tables.
    for (var w = 0; w < 5; w++) solveExactIds(hands[w % hands.length], pid);
    var times = [];
    for (var j = 0; j < hands.length; j++) {
      var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      solveExactIds(hands[j], pid);
      var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      times.push(t1 - t0);
    }
    times.sort(function (a, b) { return a - b; });
    var avg = times.reduce(function (s, t) { return s + t; }, 0) / times.length;
    var p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
    return {
      presetId: pid,
      iterations: times.length,
      avgMs: avg,
      medianMs: times[Math.floor(times.length / 2)],
      p95Ms: p95,
      minMs: times[0],
      maxMs: times[times.length - 1]
    };
  }

  // UI strings kept next to the engine so EN / zh-Hant stay in lockstep.
  var I18N = {
    en: {
      simulator: 'Simulator',
      daily: 'Daily Gauntlet',
      strategy: 'Strategy & Taboos',
      batch: 'Batch Lab',
      about: 'About',
      paytable: 'Paytable',
      session: 'Your Session',
      bankroll: 'Bankroll',
      betSize: 'Bet Size',
      handsPlayed: 'Hands Played',
      netPL: 'Net P/L',
      sessionRtp: 'Session RTP',
      theoreticalRtp: 'Theoretical RTP',
      deal: 'Deal Hand',
      draw: 'Draw',
      autoOff: 'Auto: Off',
      autoOn: 'Auto: On',
      holdAll: 'Hold All',
      holdNone: 'Hold None',
      optimalHold: 'Optimal Hold',
      sessionLedger: 'Session Accuracy Ledger',
      decisions: 'Decisions',
      accuracy: 'Accuracy',
      evLost: 'EV Lost to Errors',
      lastBestEv: 'Last Best EV',
      lastYourEv: 'Last Your EV',
      howToPlay: 'How to Play',
      game: 'Game',
      reset: 'Reset Session',
      dailyTitle: 'UTC Daily Gauntlet',
      dailySubtitle: 'Five tricky deals, curated deterministically from the UTC date. Same five deals worldwide. Exact EV scoring, ties count as optimal.',
      dailyDate: 'UTC date',
      dailyPreset: 'Today’s paytable',
      dailyProgress: 'Deal',
      dailyOf: 'of',
      dailyLock: 'Lock In Hold',
      dailyNext: 'Next Deal',
      dailyResult: 'Deal result',
      dailyBestHold: 'Best hold',
      dailyYourEv: 'Your EV',
      dailyBestEv: 'Best EV',
      dailyLost: 'EV lost',
      dailyOptimal: 'Optimal',
      dailyTie: 'Optimal tie',
      dailyClose: 'Close',
      dailyMistake: 'Mistake',
      dailySummary: 'Daily summary',
      dailyAccuracy: 'Accuracy',
      dailyTotalLost: 'Total EV lost',
      dailyShare: 'Copy share text',
      dailyCopied: 'Copied!',
      dailyReplay: 'Replay',
      dailyLoading: 'Curating today’s deals…',
      dailySame: 'Same deals for every player on this UTC date.',
      dailyResets: 'Resets at 00:00 UTC',
      dailyWhy: 'Why this deal?',
      dailyGap: 'Top two holds gap',
      dailyPat: 'A pat hand is worth breaking here',
      dailyNoHint: 'No hint before you lock in. The exact best hold is revealed after scoring.',
      dailyPlaySim: 'Practice this paytable in the simulator',
      dailyBegin: 'Start today’s gauntlet',
      dailyInstruction: 'Pick the cards to hold, then lock in. No hint until scoring.',
      dailyHoldHint: 'Click cards to hold or discard',
      dailyLocked: 'Locked in',
      dailyNextDeal: 'Next deal',
      dailySummaryTitle: 'Daily summary',
      dailyEmoji: 'Your result',
      dailyShareHint: 'Share your result — the same five deals for everyone.',
      dailyExactRtp: 'Exact RTP',
      dailyComputed: 'Computed from published combinations',
      dailyReference: 'Source',
      dailyBenchmark: 'Warmed exact-solver timing',
      dailyBenchmarkRun: 'Run benchmark',
      dailyBenchmarkResult: 'Avg / p95',
      dailyBenchmarkNote: 'Measured on this device; browser and device dependent.',
      dailyNoTie: 'No tie',
      dailyTieCount: 'tied optima',
      dailyYourHold: 'Your hold',
      dailyNone: 'None',
      dailyCredits: 'credits',
      dailyOfSuffix: '',
      source: 'Paytable references',
      sourceNote: 'Return tables and probabilities from Wizard of Odds. The engine recomputes each RTP from the published combinations; no invented values.',
      perf: 'Warmed exact-solver timing',
      perfNote: 'Measured on this device with the selected paytable. Browser and device dependent; not a universal guarantee.'
    },
    zh: {
      simulator: '模擬器',
      daily: '每日挑戰',
      strategy: '策略與禁忌',
      batch: '批次實驗室',
      about: '關於',
      paytable: '賠付表',
      session: '你的對局',
      bankroll: '資金',
      betSize: '注碼',
      handsPlayed: '已玩局數',
      netPL: '淨損益',
      sessionRtp: '本局 RTP',
      theoreticalRtp: '理論 RTP',
      deal: '發牌',
      draw: '換牌',
      autoOff: '自動：關',
      autoOn: '自動：開',
      holdAll: '全保留',
      holdNone: '全放棄',
      optimalHold: '最優保留',
      sessionLedger: '對局準確率帳本',
      decisions: '決策數',
      accuracy: '準確率',
      evLost: '失誤 EV 損失',
      lastBestEv: '上次最佳 EV',
      lastYourEv: '上次你的 EV',
      howToPlay: '玩法說明',
      game: '遊戲',
      reset: '重設對局',
      dailyTitle: 'UTC 每日挑戰',
      dailySubtitle: '五局刁鑽牌局，依 UTC 日期確定性策展。全球同一組牌。精確 EV 計分，同分最優不算失誤。',
      dailyDate: 'UTC 日期',
      dailyPreset: '今日賠付表',
      dailyProgress: '第',
      dailyOf: '局，共',
      dailyLock: '鎖定保留',
      dailyNext: '下一局',
      dailyResult: '本局結果',
      dailyBestHold: '最佳保留',
      dailyYourEv: '你的 EV',
      dailyBestEv: '最佳 EV',
      dailyLost: 'EV 損失',
      dailyOptimal: '最優',
      dailyTie: '同分最優',
      dailyClose: '接近',
      dailyMistake: '失誤',
      dailySummary: '每日總結',
      dailyAccuracy: '最佳率',
      dailyTotalLost: '總 EV 損失',
      dailyShare: '複製分享文字',
      dailyCopied: '已複製！',
      dailyReplay: '重玩',
      dailyLoading: '正在策展今日牌局…',
      dailySame: '同一 UTC 日期，全球玩家拿到相同牌局。',
      dailyResets: 'UTC 00:00 重置',
      dailyWhy: '為何刁鑽？',
      dailyGap: '前兩名保留的 EV 差距',
      dailyPat: '這裡值得拆掉成牌',
      dailyNoHint: '鎖定前不給提示。計分後才揭曉精確最佳保留。',
      dailyPlaySim: '到模擬器練習這個賠付表',
      dailyBegin: '開始今日挑戰',
      dailyInstruction: '選好要保留的牌，然後鎖定。計分前不給提示。',
      dailyHoldHint: '點擊卡片保留或棄牌',
      dailyLocked: '已鎖定',
      dailyNextDeal: '下一局',
      dailySummaryTitle: '每日總結',
      dailyEmoji: '你的結果',
      dailyShareHint: '分享你的結果——全球同一組牌局。',
      dailyExactRtp: '精確 RTP',
      dailyComputed: '依公開組合數重算',
      dailyReference: '資料來源',
      dailyBenchmark: '暖機後精確求解器耗時',
      dailyBenchmarkRun: '執行測速',
      dailyBenchmarkResult: '平均 / p95',
      dailyBenchmarkNote: '在此裝置測量；依瀏覽器與裝置而異。',
      dailyNoTie: '無同分',
      dailyTieCount: '個同分最優',
      dailyYourHold: '你的保留',
      dailyNone: '無',
      dailyCredits: '籌碼',
      dailyOfSuffix: '局',
      source: '賠付表參考',
      sourceNote: '回報表與機率來自 Wizard of Odds。引擎以公開組合數重算每個 RTP，沒有自創數值。',
      perf: '暖機後精確求解器耗時',
      perfNote: '在此裝置與所選賠付表上測量。依瀏覽器與裝置而異，非通用保證。'
    }
  };

  function t(key, lang) {
    var table = I18N[lang === 'zh' ? 'zh' : 'en'];
    return table[key] || I18N.en[key] || key;
  }

  function labelFor(row, lang) {
    return lang === 'zh' ? row.labelZh : row.label;
  }

  function presetName(preset, lang) {
    return lang === 'zh' ? preset.nameZh : preset.name;
  }

  function pct(x, digits) {
    return (x * 100).toFixed(digits == null ? 4 : digits) + '%';
  }

  return {
    SUITS: SUITS,
    SUIT_COLORS: SUIT_COLORS,
    RANKS: RANKS,
    RANK_VALUES: RANK_VALUES,
    RANK_INDEX: RANK_INDEX,
    SUIT_INDEX: SUIT_INDEX,
    CAT: CAT,
    PRESETS: PRESETS,
    PRESET_ORDER: PRESET_ORDER,
    TOTAL_COMBOS: TOTAL_COMBOS,
    I18N: I18N,
    t: t,
    labelFor: labelFor,
    presetName: presetName,
    pct: pct,
    cardToId: cardToId,
    idToCard: idToCard,
    canonicalKey: canonicalKey,
    maskToHold: maskToHold,
    holdToMask: holdToMask,
    countBits: countBits,
    evaluate: evaluate,
    evaluateIds: evaluateIds,
    solveExact: solveExact,
    solveExactIds: solveExactIds,
    getOptimalHold: getOptimalHold,
    getBestHoldEV: getBestHoldEV,
    calculateHoldEV: calculateHoldEV,
    utcDateString: utcDateString,
    dayNumber: dayNumber,
    dailyPresetId: dailyPresetId,
    generateDaily: generateDaily,
    scoreDailyChoice: scoreDailyChoice,
    scoreDaily: scoreDaily,
    buildShareText: buildShareText,
    benchmark: benchmark
  };
});
