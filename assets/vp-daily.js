/* Video Poker Lab — UTC Daily Gauntlet UI (EN + zh-Hant).
   Uses the exact engine in assets/vp-engine.js. Deterministic by UTC date. */
(function () {
  'use strict';

  var VP = window.VP;
  if (!VP) throw new Error('VP engine not loaded');

  var lang = (document.documentElement.lang || 'en').toLowerCase().indexOf('zh') === 0 ? 'zh' : 'en';
  function t(key) { return VP.t(key, lang); }

  function $(id) { return document.getElementById(id); }

  function applyI18n() {
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      var text = t(key);
      if (text && text !== key) nodes[i].textContent = text;
    }
  }

  function validDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    try { return new Date(VP.dayNumber(s) * 86400000).toISOString().slice(0, 10) === s; }
    catch (e) { return false; }
  }

  var params = new URLSearchParams(window.location.search);
  var dateParam = params.get('date');
  var date = validDate(dateParam) ? dateParam : VP.utcDateString();


  var daily;
  try {
    daily = VP.generateDaily(date);
  } catch (err) {
    var stage = $('daily-stage-title');
    if (stage) stage.textContent = 'Daily Gauntlet error: ' + err.message;
    return;
  }

  var preset = daily.preset;
  var state = {
    index: 0,
    held: [false, false, false, false, false],
    locked: false,
    choices: [],
    results: []
  };

  var cardRow = $('daily-card-row');
  var lockBtn = $('daily-lock');
  var nextBtn = $('daily-next');
  var hint = $('daily-hint');
  var resultBox = $('daily-result');
  var gradeEl = $('daily-grade');
  var yourHoldEl = $('daily-your-hold');
  var bestHoldEl = $('daily-best-hold');
  var yourEvEl = $('daily-your-ev');
  var bestEvEl = $('daily-best-ev');
  var lostEl = $('daily-lost');
  var tieListEl = $('daily-tie-list');
  var whyEl = $('daily-why');
  var summaryBox = $('daily-summary');
  var emojisEl = $('daily-emojis');
  var accuracyEl = $('daily-accuracy');
  var totalLostEl = $('daily-total-lost');
  var optimalCountEl = $('daily-optimal-count');
  var shareTextEl = $('daily-share-text');
  var copyBtn = $('daily-copy');
  var replayBtn = $('daily-replay');
  var practiceEl = $('daily-practice');
  var benchBtn = $('daily-bench-run');
  var benchOut = $('daily-bench-out');

  function shareUrl() {
    var base;
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      base = window.location.origin + window.location.pathname;
    } else {
      base = lang === 'zh'
        ? 'https://videopoker.iamthecasino.com/tw/daily.html'
        : 'https://videopoker.iamthecasino.com/daily.html';
    }
    return base + '?date=' + encodeURIComponent(daily.date);
  }

  function cardHtml(card) {
    var red = card.suit === '♥' || card.suit === '♦';
    return '<span class="corner rank">' + card.rank + '</span>' +
      '<span class="corner suit">' + card.suit + '</span>' +
      '<span class="rank">' + card.rank + '</span>' +
      '<span class="suit">' + card.suit + '</span>';
  }

  function renderCards() {
    cardRow.innerHTML = '';
    var deal = daily.deals[state.index];
    for (var i = 0; i < deal.cards.length; i++) {
      var card = deal.cards[i];
      var div = document.createElement('div');
      var red = card.suit === '♥' || card.suit === '♦';
      div.className = 'playing-card ' + (red ? 'red' : 'black') + (state.held[i] ? ' held' : '') + ' dealt';
      div.style.animationDelay = (i * 0.05) + 's';
      div.setAttribute('role', 'listitem');
      div.setAttribute('tabindex', '0');
      div.setAttribute('aria-label', card.rank + card.suit + (state.held[i] ? ' held' : ''));
      div.innerHTML = cardHtml(card);
      if (state.held[i]) {
        var badge = document.createElement('span');
        badge.className = 'hold-badge';
        badge.textContent = lang === 'zh' ? '保留' : 'HELD';
        div.appendChild(badge);
      }
      (function (index) {
        div.onclick = function () { toggleHold(index); };
        div.onkeydown = function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleHold(index); }
        };
      })(i);
      cardRow.appendChild(div);
    }
  }

  function toggleHold(i) {
    if (state.locked) return;
    state.held[i] = !state.held[i];
    renderCards();
    hint.textContent = state.held.some(Boolean)
      ? (lang === 'zh' ? '已保留 ' + state.held.filter(Boolean).length + ' 張牌' : 'Holding ' + state.held.filter(Boolean).length + ' card(s)')
      : t('dailyHoldHint');
  }

  function holdText(cards, held) {
    var parts = [];
    for (var i = 0; i < 5; i++) if (held[i]) {
      var c = cards[i];
      var red = c.suit === '♥' || c.suit === '♦';
      parts.push('<span class="chip' + (red ? ' red' : '') + '">' + c.rank + c.suit + '</span>');
    }
    return parts.length ? parts.join('') : '<span class="chip">' + t('dailyNone') + '</span>';
  }

  function bestHoldText(deal) {
    var masks = deal.bestMasks && deal.bestMasks.length ? deal.bestMasks : [deal.bestMask];
    var seen = {};
    var out = [];
    for (var i = 0; i < masks.length; i++) {
      var held = VP.maskToHold(masks[i]);
      var key = held.map(function (b) { return b ? '1' : '0'; }).join('');
      if (seen[key]) continue;
      seen[key] = true;
      out.push(holdText(deal.cards, held));
    }
    return out.join(' <span style="color:#64748b">/</span> ');
  }

  function renderMeta() {
    $('daily-date').textContent = daily.date;
    $('daily-preset').textContent = VP.presetName(preset, lang);
    var practiceHref = lang === 'zh'
      ? '../index.html?preset=' + encodeURIComponent(daily.presetId)
      : 'index.html?preset=' + encodeURIComponent(daily.presetId);
    practiceEl.href = practiceHref;
    practiceEl.textContent = t('dailyPlaySim');
  }

  function renderProgress() {
    var done = state.index + (state.locked ? 1 : 0);
    var pct = Math.round((done / 5) * 100);
    $('daily-progress-text').textContent = t('dailyProgress') + ' ' + (state.index + 1) + ' ' + t('dailyOf') + ' 5' + t('dailyOfSuffix');
    $('daily-progress-pct').textContent = pct + '%';
    $('daily-progress-fill').style.width = pct + '%';
    var bar = $('daily-progress-bar');
    if (bar) bar.setAttribute('aria-valuenow', String(done));
  }

  function renderDeal() {
    state.held = [false, false, false, false, false];
    state.locked = false;
    resultBox.classList.add('daily-hidden');
    summaryBox.classList.add('daily-hidden');
    lockBtn.classList.remove('daily-hidden');
    nextBtn.classList.add('daily-hidden');
    nextBtn.textContent = t('dailyNextDeal');
    hint.textContent = t('dailyHoldHint');
    renderMeta();
    renderProgress();
    renderCards();
  }

  function gradeLabel(score) {
    if (score.grade === 'green') return score.tie ? t('dailyTie') : t('dailyOptimal');
    if (score.grade === 'yellow') return t('dailyClose');
    return t('dailyMistake');
  }

  function gradeEmoji(score) {
    return score.grade === 'green' ? '🟩' : score.grade === 'yellow' ? '🟨' : '🟥';
  }

  function renderResult(score) {
    var deal = daily.deals[state.index];
    resultBox.classList.remove('daily-hidden');
    gradeEl.className = 'daily-grade ' + score.grade;
    gradeEl.textContent = gradeEmoji(score) + ' ' + gradeLabel(score);

    yourHoldEl.innerHTML = holdText(deal.cards, state.held);
    bestHoldEl.innerHTML = bestHoldText(deal);
    yourEvEl.textContent = score.chosenEV.toFixed(4);
    bestEvEl.textContent = score.bestEV.toFixed(4);
    lostEl.textContent = score.lost.toFixed(4);
    lostEl.className = 'daily-result-value ' + (score.lost > 0.0000001 ? 'red' : 'green');

    if (score.hasTie) {
      tieListEl.innerHTML = '<strong>' + t('dailyTie') + '</strong> · ' +
        deal.bestMasks.length + ' ' + t('dailyTieCount') + ': ' + bestHoldText(deal);
      tieListEl.style.display = '';
    } else {
      tieListEl.innerHTML = '';
      tieListEl.style.display = 'none';
    }

    var why = [];
    if (deal.gap > 0) why.push(t('dailyGap') + ': ' + deal.gap.toFixed(4) + ' ' + t('dailyCredits'));
    if (deal.breaksPat) why.push(t('dailyPat'));
    whyEl.innerHTML = why.length ? why.join(' · ') : '';
    whyEl.style.display = why.length ? '' : 'none';

    lockBtn.classList.add('daily-hidden');
    nextBtn.classList.remove('daily-hidden');
    nextBtn.textContent = state.index === 4 ? t('dailySummaryTitle') : t('dailyNextDeal');
    hint.textContent = t('dailyLocked');
    renderProgress();
  }

  function lockHold() {
    if (state.locked) return;
    state.locked = true;
    state.choices[state.index] = state.held.slice();
    var score = VP.scoreDailyChoice(daily.deals[state.index], state.held, daily.presetId);
    state.results[state.index] = score;
    renderResult(score);
  }

  function nextDeal() {
    if (!state.locked) return;
    if (state.index >= 4) {
      renderSummary();
      return;
    }
    state.index++;
    renderDeal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderSummary() {
    var summary = VP.scoreDaily(daily.deals, state.choices, daily.presetId);
    emojisEl.textContent = summary.emojis.join('');
    var pct = Math.round(summary.accuracy * 100);
    accuracyEl.textContent = pct + '% (' + summary.optimalCount + '/' + summary.results.length + ')';
    totalLostEl.textContent = summary.totalLost.toFixed(2) + ' ' + t('dailyCredits');
    optimalCountEl.textContent = summary.optimalCount + '/' + summary.results.length;
    shareTextEl.value = VP.buildShareText(summary, daily.date, preset, lang, shareUrl());
    summaryBox.classList.remove('daily-hidden');
    nextBtn.classList.add('daily-hidden');
    lockBtn.classList.add('daily-hidden');
    window.__vpDaily = { daily: daily, state: state, summary: summary };
    summaryBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function copyShare() {
    var text = shareTextEl.value;
    function done() {
      var old = copyBtn.textContent;
      copyBtn.textContent = t('dailyCopied');
      setTimeout(function () { copyBtn.textContent = old; }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        shareTextEl.focus(); shareTextEl.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
      });
    } else {
      shareTextEl.focus(); shareTextEl.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
    }
  }

  function replay() {
    state.index = 0;
    state.choices = [];
    state.results = [];
    summaryBox.classList.add('daily-hidden');
    renderDeal();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderPaytable() {
    var body = $('daily-paytable-body');
    var html = '';
    preset.rows.forEach(function (row) {
      html += '<tr>' +
        '<td>' + VP.labelFor(row, lang) + '</td>' +
        '<td>' + row.pay5.toLocaleString() + '</td>' +
        '<td>' + row.combos.toLocaleString() + '</td>' +
        '<td>' + row.prob.toFixed(6) + '</td>' +
        '<td>' + (row.ret * 100).toFixed(3) + '%</td>' +
        '</tr>';
    });
    body.innerHTML = html;
    $('daily-paytable-combos').textContent = preset.combosSum.toLocaleString();
    $('daily-paytable-rtp').textContent = VP.pct(preset.rtp, 6);
    var src = $('daily-paytable-source');
    src.textContent = t('dailyComputed') + ' · ' + preset.reference + ' · ' + t('dailyExactRtp') + ': ' + VP.pct(preset.rtp, 6);
  }

  function runBenchmark() {
    benchBtn.disabled = true;
    var old = benchBtn.textContent;
    benchBtn.textContent = '…';
    setTimeout(function () {
      try {
        var stats = VP.benchmark(daily.presetId, 25);
        benchOut.textContent = stats.avgMs.toFixed(2) + ' ms avg · ' +
          stats.p95Ms.toFixed(2) + ' ms p95 · ' + stats.iterations + ' hands';
      } catch (err) {
        benchOut.textContent = 'Benchmark failed: ' + err.message;
      }
      benchBtn.disabled = false;
      benchBtn.textContent = old;
    }, 30);
  }

  function init() {
    applyI18n();
    renderMeta();
    renderProgress();
    renderCards();
    renderPaytable();
    lockBtn.addEventListener('click', lockHold);
    nextBtn.addEventListener('click', nextDeal);
    copyBtn.addEventListener('click', copyShare);
    replayBtn.addEventListener('click', replay);
    benchBtn.addEventListener('click', runBenchmark);
    document.addEventListener('keydown', function (e) {
      if (e.key >= '1' && e.key <= '5' && !state.locked) {
        toggleHold(parseInt(e.key, 10) - 1);
      } else if ((e.key === 'd' || e.key === 'D') && !state.locked) {
        lockHold();
      } else if (e.key === ' ' && state.locked) {
        e.preventDefault();
        nextDeal();
      }
    });
    window.__vpDaily = { daily: daily, state: state, summary: null };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
