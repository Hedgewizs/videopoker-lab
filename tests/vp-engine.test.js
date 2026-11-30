'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const VP = require('../assets/vp-engine.js');

function card(rank, suitIndex) {
  return { rank, suit: VP.SUITS[suitIndex], value: VP.RANK_VALUES[rank] };
}

function hand(spec) {
  return spec.map(([rank, suit]) => card(rank, suit));
}

function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
  return r;
}

function bruteEV(cards, held, presetId) {
  const handIds = cards.map(VP.cardToId);
  const heldIds = [];
  for (let i = 0; i < 5; i++) if (held[i]) heldIds.push(handIds[i]);
  const k = 5 - heldIds.length;
  const available = [];
  for (let id = 0; id < 52; id++) if (!handIds.includes(id)) available.push(id);
  let total = 0;
  let count = 0;
  const combo = [];
  function rec(start, depth) {
    if (depth === k) {
      const final = heldIds.concat(combo);
      total += VP.evaluateIds(final, presetId).pay5;
      count++;
      return;
    }
    for (let i = start; i < available.length; i++) {
      combo.push(available[i]);
      rec(i + 1, depth + 1);
      combo.pop();
    }
  }
  rec(0, 0);
  return total / count;
}

test('preset metadata and exact RTP arithmetic', () => {
  const expected = {
    'job-9-6': { rtp: 0.995439, royal: 4000, fh: 45, flush: 30, quads: 125 },
    'bp-8-5': { rtp: 0.991660, royal: 4000, fh: 40, flush: 25, quadsA: 400, quads2to4: 200, quads5toK: 125 },
    'ddb-9-6': { rtp: 0.989808, royal: 4000, fh: 45, flush: 30, quadsA2to4: 2000, quadsA5toK: 800, quads2to4A4: 800, quads2to4_5toK: 400, quads5toK: 250 },
    'job-6-5': { rtp: 0.949961, royal: 4000, fh: 30, flush: 25, quads: 125 }
  };
  for (const id of VP.PRESET_ORDER) {
    const p = VP.PRESETS[id];
    assert.ok(p, id);
    assert.equal(p.combosSum, VP.TOTAL_COMBOS, id + ' combinations sum');
    assert.ok(Math.abs(p.rtp - expected[id].rtp) < 1e-6, id + ' computed RTP');
    assert.ok(Math.abs(p.rtp - p.publishedRtp) < 1e-6, id + ' published RTP');
    for (const [key, pay] of Object.entries(expected[id])) {
      if (key === 'rtp') continue;
      assert.equal(p.rowMap[key].pay5, pay, id + ' ' + key + ' 5-coin payout');
    }
  }
});

test('9/6 JoB evaluator categories and wheel', () => {
  const cases = [
    [hand([['10', 0], ['J', 0], ['Q', 0], ['K', 0], ['A', 0]]), 'royal', 4000],
    [hand([['9', 1], ['10', 1], ['J', 1], ['Q', 1], ['K', 1]]), 'sf', 250],
    [hand([['9', 2], ['9', 3], ['9', 0], ['9', 1], ['2', 2]]), 'quads', 125],
    [hand([['9', 2], ['9', 3], ['9', 0], ['2', 1], ['2', 2]]), 'fh', 45],
    [hand([['2', 0], ['4', 0], ['7', 0], ['9', 0], ['J', 0]]), 'flush', 30],
    [hand([['5', 0], ['6', 1], ['7', 2], ['8', 3], ['9', 0]]), 'straight', 20],
    [hand([['Q', 0], ['Q', 1], ['Q', 2], ['3', 3], ['7', 0]]), 'trips', 15],
    [hand([['J', 0], ['J', 1], ['4', 2], ['4', 3], ['9', 0]]), 'twopair', 10],
    [hand([['A', 0], ['A', 1], ['3', 2], ['7', 3], ['9', 0]]), 'highpair', 5],
    [hand([['10', 0], ['10', 1], ['3', 2], ['7', 3], ['9', 0]]), 'nothing', 0],
    [hand([['A', 0], ['2', 0], ['3', 0], ['4', 0], ['5', 0]]), 'sf', 250],
    [hand([['A', 0], ['2', 1], ['3', 2], ['4', 3], ['5', 0]]), 'straight', 20]
  ];
  for (const [cards, key, pay] of cases) {
    const ev = VP.evaluate(cards, 'job-9-6');
    assert.equal(ev.key, key, key);
    assert.equal(ev.pay5, pay, key + ' pay');
  }
});

test('8/5 Bonus Poker quad ranks are not rescaled generically', () => {
  const cases = [
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['K', 0]]), 'quadsA', 400],
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['2', 0]]), 'quadsA', 400],
    [hand([['2', 0], ['2', 1], ['2', 2], ['2', 3], ['A', 0]]), 'quads2to4', 200],
    [hand([['4', 0], ['4', 1], ['4', 2], ['4', 3], ['K', 0]]), 'quads2to4', 200],
    [hand([['5', 0], ['5', 1], ['5', 2], ['5', 3], ['A', 0]]), 'quads5toK', 125],
    [hand([['K', 0], ['K', 1], ['K', 2], ['K', 3], ['2', 0]]), 'quads5toK', 125]
  ];
  for (const [cards, key, pay] of cases) {
    const ev = VP.evaluate(cards, 'bp-8-5');
    assert.equal(ev.key, key, key);
    assert.equal(ev.pay5, pay, key + ' pay');
  }
});

test('9/6 DDB kicker categories are modelled exactly', () => {
  const cases = [
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['2', 0]]), 'quadsA2to4', 2000],
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['4', 0]]), 'quadsA2to4', 2000],
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['5', 0]]), 'quadsA5toK', 800],
    [hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['K', 0]]), 'quadsA5toK', 800],
    [hand([['2', 0], ['2', 1], ['2', 2], ['2', 3], ['A', 0]]), 'quads2to4A4', 800],
    [hand([['3', 0], ['3', 1], ['3', 2], ['3', 3], ['4', 0]]), 'quads2to4A4', 800],
    [hand([['4', 0], ['4', 1], ['4', 2], ['4', 3], ['2', 0]]), 'quads2to4A4', 800],
    [hand([['2', 0], ['2', 1], ['2', 2], ['2', 3], ['5', 0]]), 'quads2to4_5toK', 400],
    [hand([['4', 0], ['4', 1], ['4', 2], ['4', 3], ['K', 0]]), 'quads2to4_5toK', 400],
    [hand([['5', 0], ['5', 1], ['5', 2], ['5', 3], ['A', 0]]), 'quads5toK', 250],
    [hand([['K', 0], ['K', 1], ['K', 2], ['K', 3], ['2', 0]]), 'quads5toK', 250],
    [hand([['J', 0], ['J', 1], ['4', 2], ['4', 3], ['9', 0]]), 'twopair', 5]
  ];
  for (const [cards, key, pay] of cases) {
    const ev = VP.evaluate(cards, 'ddb-9-6');
    assert.equal(ev.key, key, key);
    assert.equal(ev.pay5, pay, key + ' pay');
  }
});

test('6/5 JoB paytable is exact, not a generic 9/6 label', () => {
  assert.equal(VP.evaluate(hand([['9', 2], ['9', 3], ['9', 0], ['2', 1], ['2', 2]]), 'job-6-5').pay5, 30);
  assert.equal(VP.evaluate(hand([['2', 0], ['4', 0], ['7', 0], ['9', 0], ['J', 0]]), 'job-6-5').pay5, 25);
  assert.equal(VP.evaluate(hand([['9', 2], ['9', 3], ['9', 0], ['9', 1], ['2', 2]]), 'job-6-5').pay5, 125);
  assert.ok(Math.abs(VP.PRESETS['job-6-5'].rtp * 100 - 94.996137) < 1e-6);
});

test('solver full-hold EV equals the paytable payout', () => {
  const hands = {
    'job-9-6': hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['K', 0]]),
    'bp-8-5': hand([['2', 0], ['2', 1], ['2', 2], ['2', 3], ['A', 0]]),
    'ddb-9-6': hand([['A', 0], ['A', 1], ['A', 2], ['A', 3], ['2', 0]]),
    'job-6-5': hand([['9', 2], ['9', 3], ['9', 0], ['9', 1], ['2', 2]])
  };
  for (const [id, cards] of Object.entries(hands)) {
    const ev = VP.evaluate(cards, id);
    const sol = VP.solveExact(cards, id);
    assert.equal(sol.evs[31], ev.pay5, id + ' full hold');
  }
});

test('solver EV matches independent brute-force enumeration', () => {
  const cards = hand([['J', 0], ['J', 1], ['10', 2], ['9', 3], ['8', 0]]);
  const sol = VP.solveExact(cards, 'job-9-6');
  const masks = [31, 30, 29, 27, 23, 15, 3, 0];
  for (const mask of masks) {
    const held = VP.maskToHold(mask);
    const expected = bruteEV(cards, held, 'job-9-6');
    assert.ok(Math.abs(sol.evs[mask] - expected) < 1e-9, 'mask ' + mask + ' expected ' + expected + ' got ' + sol.evs[mask]);
  }
});

test('DDB solver EV matches independent brute-force enumeration with kickers', () => {
  const cards = hand([['A', 0], ['A', 1], ['K', 2], ['5', 3], ['2', 0]]);
  const sol = VP.solveExact(cards, 'ddb-9-6');
  for (const mask of [31, 30, 29, 27, 23, 15, 3, 0]) {
    const held = VP.maskToHold(mask);
    const expected = bruteEV(cards, held, 'ddb-9-6');
    assert.ok(Math.abs(sol.evs[mask] - expected) < 1e-9, 'mask ' + mask + ' expected ' + expected + ' got ' + sol.evs[mask]);
  }
});

test('bestMasks includes every tied optimum', () => {
  const cards = hand([['J', 0], ['J', 1], ['10', 2], ['9', 3], ['8', 0]]);
  const sol = VP.solveExact(cards, 'job-9-6');
  assert.ok(sol.bestMasks.length >= 1);
  for (const m of sol.bestMasks) {
    assert.ok(Math.abs(sol.evs[m] - sol.ev) < 1e-9);
  }
});

test('daily generation is deterministic, unique, and does not use Math.random', () => {
  const original = Math.random;
  Math.random = () => { throw new Error('Math.random used'); };
  try {
    const a = VP.generateDaily('2026-11-29');
    const b = VP.generateDaily('2026-11-29');
    assert.equal(a.presetId, b.presetId);
    assert.equal(a.deals.length, 5);
    const keysA = a.deals.map(d => d.handIds.slice().sort((x, y) => x - y).join(','));
    const keysB = b.deals.map(d => d.handIds.slice().sort((x, y) => x - y).join(','));
    assert.deepEqual(keysA, keysB);
    assert.equal(new Set(keysA).size, 5);
    for (const d of a.deals) {
      assert.equal(d.handIds.length, 5);
      assert.equal(new Set(d.handIds).size, 5);
      assert.ok(d.bestEV >= 0);
      assert.ok(d.gap >= -1e-9);
    }
  } finally {
    Math.random = original;
  }
});

test('daily scoring treats tied optima as correct', () => {
  const fakeDeal = {
    evs: new Float64Array(32),
    bestEV: 10,
    bestMasks: [1, 2],
    bestHold: [true, false, false, false, false],
    bestMask: 1
  };
  fakeDeal.evs[1] = 10;
  fakeDeal.evs[2] = 10;
  fakeDeal.evs[3] = 9.6;
  const tie = VP.scoreDailyChoice(fakeDeal, [false, true, false, false, false], 'job-9-6');
  assert.equal(tie.optimal, true);
  assert.equal(tie.tie, true);
  assert.equal(tie.grade, 'green');
  assert.equal(tie.lost, 0);
  const close = VP.scoreDailyChoice(fakeDeal, [true, false, false, false, false], 'job-9-6');
  assert.equal(close.optimal, true);
  assert.equal(close.grade, 'green');
  const miss = VP.scoreDailyChoice(fakeDeal, [true, true, false, false, false], 'job-9-6');
  assert.equal(miss.optimal, false);
  assert.equal(miss.grade, 'yellow');
  assert.ok(miss.lost > 0);
});

test('daily summary and share text are populated', () => {
  const d = VP.generateDaily('2026-11-29');
  const choices = d.deals.map((deal, i) => i === 0 ? VP.maskToHold(deal.bestMask) : [false, false, false, false, false]);
  const summary = VP.scoreDaily(d.deals, choices, d.presetId);
  assert.equal(summary.results.length, 5);
  assert.equal(summary.optimalCount, 1);
  assert.ok(summary.accuracy >= 0 && summary.accuracy <= 1);
  assert.ok(summary.totalLost >= 0);
  const en = VP.buildShareText(summary, d.date, d.preset, 'en');
  const zh = VP.buildShareText(summary, d.date, d.preset, 'zh');
  assert.ok(en.includes('https://videopoker.iamthecasino.com/daily.html'));
  assert.ok(zh.includes('https://videopoker.iamthecasino.com/daily.html'));
  assert.ok(en.includes('🟩'));
  assert.ok(zh.includes('🟩'));
});

test('warmed exact solver stays under 30ms per decision', () => {
  const stats = VP.benchmark('job-9-6', 25);
  console.log('benchmark job-9-6', JSON.stringify(stats));
  assert.ok(stats.avgMs < 30, 'avg ' + stats.avgMs + 'ms');
  assert.ok(stats.p95Ms < 30, 'p95 ' + stats.p95Ms + 'ms');
  const ddb = VP.benchmark('ddb-9-6', 25);
  console.log('benchmark ddb-9-6', JSON.stringify(ddb));
  assert.ok(ddb.avgMs < 30, 'DDB avg ' + ddb.avgMs + 'ms');
  assert.ok(ddb.p95Ms < 30, 'DDB p95 ' + ddb.p95Ms + 'ms');
});


test('every paytable category row has the verified 5-coin payout', () => {
  const expected = {
    'job-9-6': {
      royal: 4000, sf: 250, quads: 125, fh: 45, flush: 30, straight: 20,
      trips: 15, twopair: 10, highpair: 5, nothing: 0
    },
    'bp-8-5': {
      royal: 4000, sf: 250, quadsA: 400, quads2to4: 200, quads5toK: 125,
      fh: 40, flush: 25, straight: 20, trips: 15, twopair: 10, highpair: 5, nothing: 0
    },
    'ddb-9-6': {
      royal: 4000, sf: 250, quadsA2to4: 2000, quads2to4A4: 800, quadsA5toK: 800,
      quads2to4_5toK: 400, quads5toK: 250, fh: 45, flush: 30, straight: 20,
      trips: 15, twopair: 5, highpair: 5, nothing: 0
    },
    'job-6-5': {
      royal: 4000, sf: 250, quads: 125, fh: 30, flush: 25, straight: 20,
      trips: 15, twopair: 10, highpair: 5, nothing: 0
    }
  };
  for (const [id, rows] of Object.entries(expected)) {
    const p = VP.PRESETS[id];
    for (const [key, pay] of Object.entries(rows)) {
      assert.ok(p.rowMap[key], id + ' missing row ' + key);
      assert.equal(p.rowMap[key].pay5, pay, id + ' ' + key);
    }
    assert.equal(p.rows.length, Object.keys(rows).length, id + ' row count');
  }
});

test('RTP references recompute from published row combinations', () => {
  const reference = {
    'job-9-6': 0.99543904,
    'bp-8-5': 0.99165973,
    'ddb-9-6': 0.98980783,
    'job-6-5': 0.94996137
  };
  for (const id of VP.PRESET_ORDER) {
    const p = VP.PRESETS[id];
    let ret = 0;
    for (const row of p.rows) ret += row.prob * row.pay5 / 5;
    assert.ok(Math.abs(ret - p.rtp) < 1e-12, id + ' row return sum');
    assert.ok(Math.abs(p.rtp - reference[id]) < 1e-8, id + ' independent reference');
    assert.ok(p.reference && p.reference.startsWith('Wizard of Odds — Video Poker: '), id + ' source reference');
  }
});

test('6/5 label uses the verified exact figure, not a generic 9/6 label', () => {
  const p = VP.PRESETS['job-6-5'];
  assert.equal(VP.pct(p.rtp, 4), '94.9961%');
  assert.equal(VP.pct(p.rtp, 6), '94.996137%');
  assert.notEqual(p.rowMap.fh.pay5, VP.PRESETS['job-9-6'].rowMap.fh.pay5);
  assert.notEqual(p.rowMap.flush.pay5, VP.PRESETS['job-9-6'].rowMap.flush.pay5);
  assert.equal(p.rowMap.fh.pay5, 30);
  assert.equal(p.rowMap.flush.pay5, 25);
});

test('exact solver matches brute force across all four presets', () => {
  const cases = {
    'job-9-6': hand([['J', 0], ['J', 1], ['10', 2], ['9', 3], ['8', 0]]),
    'bp-8-5': hand([['A', 0], ['A', 1], ['K', 2], ['5', 3], ['2', 0]]),
    'ddb-9-6': hand([['A', 0], ['A', 1], ['K', 2], ['5', 3], ['2', 0]]),
    'job-6-5': hand([['Q', 0], ['J', 1], ['10', 2], ['9', 3], ['8', 0]])
  };
  for (const [id, cards] of Object.entries(cases)) {
    const sol = VP.solveExact(cards, id);
    for (const mask of [31, 30, 29, 27, 23, 15, 3, 0]) {
      const expected = bruteEV(cards, VP.maskToHold(mask), id);
      assert.ok(Math.abs(sol.evs[mask] - expected) < 1e-9,
        id + ' mask ' + mask + ' expected ' + expected + ' got ' + sol.evs[mask]);
    }
  }
});

test('daily preset rotation is deterministic and UTC-based', () => {
  assert.equal(VP.dailyPresetId('2026-11-29'), 'ddb-9-6');
  assert.equal(VP.dailyPresetId('2026-11-30'), 'job-6-5');
  assert.equal(VP.dailyPresetId('2026-12-01'), 'job-9-6');
  assert.equal(VP.dailyPresetId('2026-12-02'), 'bp-8-5');
  for (const date of ['2026-11-29', '2026-12-01', '2027-01-01']) {
    const a = VP.generateDaily(date);
    const b = VP.generateDaily(date);
    assert.equal(a.presetId, b.presetId);
    assert.deepEqual(a.deals.map(d => d.handIds.slice()), b.deals.map(d => d.handIds.slice()));
    assert.equal(a.deals.length, 5);
    for (const d of a.deals) {
      assert.ok(d.bestMasks.length >= 1);
      assert.ok(d.bestMasks.includes(d.bestMask));
      assert.ok(d.gap >= -1e-9);
      assert.ok(d.bestEV >= 0);
    }
  }
});

test('a non-optimal choice on a tie deal is not labelled a tie', () => {
  const fakeDeal = {
    evs: new Float64Array(32),
    bestEV: 10,
    bestMasks: [1, 2],
    bestHold: [true, false, false, false, false],
    bestMask: 1
  };
  fakeDeal.evs[1] = 10;
  fakeDeal.evs[2] = 10;
  fakeDeal.evs[3] = 9.0;
  const miss = VP.scoreDailyChoice(fakeDeal, [true, true, false, false, false], 'job-9-6');
  assert.equal(miss.optimal, false);
  assert.equal(miss.tie, false);
  assert.equal(miss.hasTie, true);
  assert.equal(miss.grade, 'red');
});

test('share text carries the custom URL and language-specific summary', () => {
  const d = VP.generateDaily('2026-11-29');
  const choices = d.deals.map((deal, i) => i === 0 ? VP.maskToHold(deal.bestMask) : [false, false, false, false, false]);
  const summary = VP.scoreDaily(d.deals, choices, d.presetId);
  const url = 'https://videopoker.iamthecasino.com/daily.html?date=2026-11-29';
  const en = VP.buildShareText(summary, d.date, d.preset, 'en', url);
  const zh = VP.buildShareText(summary, d.date, d.preset, 'zh', url);
  assert.ok(en.includes(url));
  assert.ok(zh.includes(url));
  assert.ok(en.includes('Accuracy:'));
  assert.ok(zh.includes('最佳率：'));
  assert.ok(en.includes('EV lost:'));
  assert.ok(zh.includes('EV 損失：'));
  assert.equal((en.match(/🟩|🟨|🟥/g) || []).length, 5);
  assert.equal((zh.match(/🟩|🟨|🟥/g) || []).length, 5);
});

test('warmed timings are measured for every preset', () => {
  for (const id of VP.PRESET_ORDER) {
    const stats = VP.benchmark(id, 20);
    console.log('benchmark', id, JSON.stringify(stats));
    assert.ok(stats.avgMs < 35, id + ' avg ' + stats.avgMs + 'ms');
    assert.ok(stats.p95Ms < 60, id + ' p95 ' + stats.p95Ms + 'ms');
  }
});
