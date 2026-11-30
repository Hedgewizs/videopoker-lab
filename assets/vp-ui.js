/* Video Poker Lab — simulator UI (EN + zh-Hant).
   Uses the exact engine in assets/vp-engine.js. */
(function () {
  'use strict';

  var lang = (document.documentElement.lang || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
  var VP = window.VP;
  var polish = window.VPUIPolish;
  if (!VP) throw new Error('VP engine not loaded');

  var presetId = VP.PRESET_ORDER[0];

  var deck = [];
  var hand = [];
  var held = [false, false, false, false, false];
  var dealt = false;
  var bankroll = 1000;
  var betSize = 5;
  var handsPlayed = 0;
  var netPL = 0;
  var autoPlay = false;
  var autoTimer = null;
  var resultTimer = null;
  var ledger = { decisions: 0, optimal: 0, evLost: 0, lastBestEV: null };

  var cardRow = document.getElementById('card-row');
  var resultMessage = document.getElementById('result-message');
  var btnDeal = document.getElementById('btn-deal');
  var btnDraw = document.getElementById('btn-draw');
  var btnAuto = document.getElementById('btn-auto');
  var btnHoldAll = document.getElementById('btn-hold-all');
  var btnHoldNone = document.getElementById('btn-hold-none');
  var btnOptimal = document.getElementById('btn-optimal');
  var presetSelect = document.getElementById('preset-select');
  var presetNote = document.getElementById('preset-note');
  var simTitle = document.getElementById('sim-title');
  var simBadge = document.getElementById('sim-badge');
  var paytable = document.getElementById('paytable');
  var paytableBody = document.getElementById('paytable-body');

  var statBankroll = document.getElementById('stat-bankroll');
  var statBet = document.getElementById('stat-bet');
  var statHands = document.getElementById('stat-hands');
  var statNet = document.getElementById('stat-net');
  var statRTP = document.getElementById('stat-rtp');
  var statTheo = document.getElementById('stat-theo');

  var ledGame = document.getElementById('led-game');
  var ledDecisions = document.getElementById('led-decisions');
  var ledAccuracy = document.getElementById('led-accuracy');
  var ledEv = document.getElementById('led-ev');
  var ledBestEv = document.getElementById('led-best-ev');
  var ledBadge = document.getElementById('led-badge');

  function preset() { return VP.PRESETS[presetId]; }
  function presetName(p) { return lang === 'zh' ? p.nameZh : p.name; }
  function presetShort(p) { return lang === 'zh' ? p.shortZh : p.short; }
  function pct(x, d) { return VP.pct(x, d == null ? 4 : d); }

  function fillPresetSelect() {
    presetSelect.innerHTML = '';
    VP.PRESET_ORDER.forEach(function (id) {
      var p = VP.PRESETS[id];
      var opt = document.createElement('option');
      opt.value = id;
      opt.textContent = presetName(p) + ' · ' + pct(p.rtp, 4) + ' RTP';
      presetSelect.appendChild(opt);
    });
    presetSelect.value = presetId;
  }

  function renderHeader() {
    var p = preset();
    simTitle.textContent = lang === 'zh' ? p.nameZh + ' 模擬器' : p.name + ' Simulator';
    simBadge.textContent = presetShort(p) + ' · ' + pct(p.rtp, 4) + ' RTP';
    presetNote.textContent = lang === 'zh'
      ? '切換賠付表後，所有保留選項的 EV 與理論 RTP 都會用精確求解器重新計算。'
      : 'Exact hold EVs and theoretical RTP are recomputed for the selected paytable.';
    paytable.setAttribute('aria-label', presetName(p) + ' Paytable (5 coins bet)');
  }

  function renderPaytable() {
    var p = preset();
    var totalP = 0;
    var html = '';
    p.rows.forEach(function (row) {
      if (row.key === 'nothing') return;
      totalP += row.combos / VP.TOTAL_COMBOS;
      var prob = row.combos / VP.TOTAL_COMBOS;
      var ret = prob * row.pay5 / 5;
      html += '<tr data-vp-row-key="' + row.key + '"><td class="hand-name">' + (lang === 'zh' ? row.labelZh : row.label) + '</td>' +
        '<td class="payout">' + row.pay5.toLocaleString() + '</td>' +
        '<td>' + prob.toFixed(6) + '</td>' +
        '<td class="payout">' + (ret * 100).toFixed(2) + '%</td></tr>';
    });
    html += '<tr class="vp-paytable-total">' +
      '<td class="hand-name">' + (lang === 'zh' ? '總計' : 'Total') + '</td>' +
      '<td class="payout">—</td><td>' + totalP.toFixed(6) + '</td>' +
      '<td class="payout ev-positive">' + pct(p.rtp, 4) + '</td></tr>';
    paytableBody.innerHTML = html;
    polish.refreshPaytable({table: paytable, lang: lang});
  }

  function renderLedger() {
    ledGame.textContent = presetShort(preset());
    ledDecisions.textContent = ledger.decisions;
    ledAccuracy.textContent = ledger.decisions ? ((ledger.optimal / ledger.decisions) * 100).toFixed(1) + '%' : '—';
    ledEv.textContent = '$' + ledger.evLost.toFixed(2);
    ledBestEv.textContent = ledger.lastBestEV == null ? '—' : '$' + ledger.lastBestEV.toFixed(2);
  }

  function flashBadge(text, color) {
    ledBadge.textContent = text;
    ledBadge.style.display = 'inline-block';
    ledBadge.style.background = color + '22';
    ledBadge.style.color = color;
    ledBadge.style.border = '1px solid ' + color;
    if (ledBadge._timer) clearTimeout(ledBadge._timer);
    ledBadge._timer = setTimeout(function () { ledBadge.style.display = 'none'; }, 4500);
  }

  function renderCards() {
    polish.renderCards({cardRow: cardRow, hand: hand, held: held, enabled: dealt,
      lang: lang, onToggle: toggleHold});
    var anyHeld = held.some(Boolean);
    var allHeld = held.every(Boolean);
    btnDraw.disabled = !dealt;
    btnHoldAll.disabled = !dealt || allHeld;
    btnHoldNone.disabled = !dealt || !anyHeld;
    btnOptimal.disabled = !dealt;
  }

  function toggleHold(i) {
    if (!dealt) return;
    held[i] = !held[i];
    renderCards();
  }

  function toggleAllHolds(value) {
    if (!dealt) return;
    held = [value, value, value, value, value];
    renderCards();
  }

  function applyOptimalHold() {
    if (!dealt) return;
    held = VP.getOptimalHold(hand, presetId);
    renderCards();
    showResult(lang === 'zh' ? '已套用最優保留（精確 EV）。' : 'Optimal hold applied (exact EV).', true);
  }

  function updateStats() {
    var p = preset();
    statBankroll.textContent = '$' + bankroll.toFixed(2);
    statBet.textContent = '$' + betSize.toFixed(2);
    statHands.textContent = handsPlayed;
    statNet.textContent = (netPL >= 0 ? '+' : '') + '$' + netPL.toFixed(2);
    statNet.className = 'stat-value ' + (netPL > 0 ? 'positive' : netPL < 0 ? 'negative' : '');
    statTheo.textContent = pct(p.rtp, 4);
    statTheo.className = 'stat-value ev-positive';
    if (handsPlayed > 0) {
      var rtp = ((bankroll - 1000 + handsPlayed * betSize) / (handsPlayed * betSize)) * 100;
      statRTP.textContent = rtp.toFixed(2) + '%';
      statRTP.className = 'stat-value ' + (rtp >= p.rtp * 100 ? 'ev-positive' : 'ev-negative');
    } else {
      statRTP.textContent = '—';
      statRTP.className = 'stat-value';
    }
  }

  function showResult(message, isWin) {
    resultMessage.textContent = message;
    resultMessage.style.color = isWin ? 'var(--accent-green)' : 'var(--accent-red)';
    if (resultTimer) clearTimeout(resultTimer);
    resultTimer = setTimeout(function () { resultMessage.textContent = ''; }, 3200);
  }

  function createDeck() {
    deck = [];
    VP.SUITS.forEach(function (suit) {
      VP.RANKS.forEach(function (rank) {
        deck.push({ rank: rank, suit: suit, value: VP.RANK_VALUES[rank] });
      });
    });
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
    }
  }

  function drawCard() {
    if (deck.length < 10) createDeck();
    return deck.pop();
  }

  function dealHand() {
    if (dealt) return;
    polish.clearRowHighlight({table: paytable});
    if (bankroll < betSize) {
      showResult(lang === 'zh' ? '餘額不足！' : 'Insufficient bankroll!', false);
      return;
    }
    bankroll -= betSize;
    handsPlayed++;
    createDeck();
    hand = [];
    held = [false, false, false, false, false];
    dealt = true;
    for (var i = 0; i < 5; i++) hand.push(drawCard());
    renderCards();
    updateStats();
    showResult(lang === 'zh' ? '選擇要保留的牌，然後按「換牌」。' : 'Select cards to hold, then click Draw.', false);
    btnDeal.disabled = true;
  }

  function drawCards() {
    if (!dealt) return;
    var preHand = hand.slice();
    var chosenHeld = held.slice();
    for (var i = 0; i < 5; i++) {
      if (!held[i]) hand[i] = drawCard();
    }
    held = [false, false, false, false, false];
    dealt = false;
    renderCards();
    var result = VP.evaluate(hand, presetId, lang);
    polish.highlightRow(result, {table: paytable, lang: lang});
    bankroll += result.payout;
    netPL += result.payout - betSize;
    updateStats();
    if (result.payout > 0) {
      showResult((lang === 'zh' ? result.name + '！贏得 $' : result.name + '! You won $') + result.payout.toLocaleString(), true);
    } else {
      showResult(lang === 'zh' ? '沒有中獎。按「發牌」開始下一局。' : 'No win. Click Deal Hand for the next round.', false);
    }
    btnDeal.disabled = false;
    scoreDecision(preHand, chosenHeld);
    if (autoPlay) {
      if (autoTimer) clearTimeout(autoTimer);
      autoTimer = setTimeout(function () {
        if (autoPlay && bankroll >= betSize) dealHand();
      }, 800);
    }
  }

  function scoreDecision(preHand, chosenHeld) {
    var sol = VP.solveExact(preHand, presetId);
    var chosenEV = sol.evs[VP.holdToMask(chosenHeld)];
    var bestEV = sol.ev;
    var lost = Math.max(0, bestEV - chosenEV);
    var optimal = chosenEV >= bestEV - 1e-9;

    ledger.decisions += 1;
    if (optimal) ledger.optimal += 1;
    ledger.evLost += lost;
    ledger.lastBestEV = bestEV;
    renderLedger();

    var pat = VP.evaluate(preHand, presetId, lang);
    if (optimal && sol.bestMasks.length > 1) {
      flashBadge(lang === 'zh' ? '最優（同分並列）' : 'Optimal (tied)', '#10b981');
    } else if (optimal) {
      flashBadge(lang === 'zh' ? '最優決策' : 'Optimal decision', '#10b981');
    } else if (pat.rank >= 4 && chosenHeld.some(function (v) { return !v; })) {
      flashBadge((lang === 'zh' ? '禁忌：拆掉已成 ' + pat.name + '，損失 ' : 'Taboo: broke a pat ' + pat.name + ' — lost ') + '$' + lost.toFixed(2) + ' EV', '#ef4444');
    } else if (lost > 0.5) {
      flashBadge((lang === 'zh' ? '錯失 +EV：少拿 ' : 'Missed +EV: ') + '$' + lost.toFixed(2) + ' EV', '#f59e0b');
    }
    return lost;
  }

  function toggleAutoPlay() {
    autoPlay = !autoPlay;
    btnAuto.textContent = lang === 'zh'
      ? (autoPlay ? '自動：開' : '自動：關')
      : (autoPlay ? 'Auto: On' : 'Auto: Off');
    btnAuto.classList.toggle('btn-primary', autoPlay);
    btnAuto.classList.toggle('btn-secondary', !autoPlay);
    if (autoPlay && !dealt && bankroll >= betSize) dealHand();
    if (!autoPlay && autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  }

  function resetSession() {
    bankroll = 1000;
    handsPlayed = 0;
    netPL = 0;
    dealt = false;
    hand = [];
    held = [false, false, false, false, false];
    ledger = { decisions: 0, optimal: 0, evLost: 0, lastBestEV: null };
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    autoPlay = false;
    btnAuto.textContent = lang === 'zh' ? '自動：關' : 'Auto: Off';
    btnAuto.classList.remove('btn-primary');
    btnAuto.classList.add('btn-secondary');
    renderCards();
    renderLedger();
    updateStats();
  }

  function changePreset(id) {
    if (!Object.hasOwn(VP.PRESETS, id)) return;
    presetId = id;
    fillPresetSelect();
    renderHeader();
    renderPaytable();
    resetSession();
    var p = preset();
    showResult(lang === 'zh'
      ? '已切換至 ' + presetName(p) + '（' + pct(p.rtp, 4) + ' RTP）。'
      : 'Switched to ' + presetName(p) + ' (' + pct(p.rtp, 4) + ' RTP).', true);
    setTimeout(dealHand, 250);
  }

  function init() {
    var params = new URLSearchParams(window.location.search);
    var requested = params.get('preset');
    if (requested && Object.hasOwn(VP.PRESETS, requested)) presetId = requested;
    polish.init({table: paytable, cardRow: cardRow, lang: lang});
    fillPresetSelect();
    renderHeader();
    renderPaytable();
    renderLedger();
    updateStats();
    createDeck();
    presetSelect.addEventListener('change', function () { changePreset(presetSelect.value); });
    setTimeout(dealHand, 300);
  }

  // Global functions used by inline onclick handlers.
  window.dealHand = dealHand;
  window.drawCards = drawCards;
  window.toggleAutoPlay = toggleAutoPlay;
  window.toggleAllHolds = toggleAllHolds;
  window.applyOptimalHold = applyOptimalHold;
  window.changePreset = changePreset;

  document.addEventListener('keydown', function (e) {
    if (e.key >= '1' && e.key <= '5') {
      var i = parseInt(e.key, 10) - 1;
      if (dealt) toggleHold(i);
    } else if (e.key === 'd' || e.key === 'D') {
      if (!btnDeal.disabled) dealHand();
    } else if (e.key === ' ' && !btnDraw.disabled && !e.target.closest('button, input, select, textarea, a')) {
      e.preventDefault();
      drawCards();
    }
  });

  document.addEventListener('DOMContentLoaded', init);
})();
