/* CreatorFlow Tools — Thumbnail CTR & A/B Test Significance Calculator
   Pure client-side arithmetic: two-proportion z-test and a sample-size planner. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var Z = { 90: 1.644854, 95: 1.959964, 99: 2.575829 };
  var ZPOWER = { 80: 0.841621, 90: 1.281552 };

  /* ---------- helpers ---------- */

  // Accepts 18420, 18,420, 18.4K, 1.2M, "4.5%"
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s\u00a0]/g, '').replace(/%$/, '');
    if (!s) return NaN;
    var m = s.match(/^(-?\d*\.?\d+)([kKmM])?$/);
    if (!m) return NaN;
    var n = parseFloat(m[1]);
    if (m[2]) n *= (m[2].toLowerCase() === 'k' ? 1e3 : 1e6);
    return n;
  }

  function group(n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function pct(n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 2;
    return n.toFixed(d) + '%';
  }

  function pText(p) {
    if (!isFinite(p)) return '—';
    if (p < 0.0001) return 'p < 0.0001';
    return 'p = ' + p.toFixed(4);
  }

  function pShort(p) {
    if (!isFinite(p)) return '—';
    return p < 0.0001 ? '<0.0001' : p.toFixed(4);
  }

  // Standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7)
  function normalCdf(z) {
    var t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
    return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
  }

  // Impressions per variant for a two-sided test at confidence zc and power zb.
  function sampleSize(p1, lift, zc, zb) {
    var p2 = p1 * (1 + lift);
    var d = p2 - p1;
    if (!(p1 > 0) || !(p1 < 1) || !isFinite(d) || Math.abs(d) < 1e-12) return NaN;
    return Math.ceil(Math.pow(zc + zb, 2) * (p1 * (1 - p1) + p2 * (1 - p2)) / (d * d));
  }

  /* ---------- state ---------- */

  var mode = 'clicks';          // 'clicks' | 'ctr'
  var conf = 95;                // significance level of the test
  var lastSummary = '';

  function readVariant(letter) {
    var i = num($('ab-imp-' + letter).value);
    if (!(i > 0)) return { ok: false, empty: !($('ab-imp-' + letter).value || '').trim() };
    var raw = (mode === 'clicks' ? $('ab-clk-' + letter) : $('ab-ctr-' + letter)).value;
    var v = num(raw);
    if (!isFinite(v) || v < 0) return { ok: false, empty: false };
    var clicks = mode === 'clicks' ? v : i * v / 100;
    if (clicks > i) return { ok: false, empty: false, over: true };
    return { ok: true, imp: i, clicks: clicks };
  }

  /* ---------- rendering ---------- */

  function setBadge(el, text, kind) {
    el.textContent = text;
    el.className = 'ab-verdict ' + (kind || 'na');
  }

  function emptyState() {
    lastSummary = '';
    $('ab-hero-value').textContent = '—';
    $('ab-hero-basis').textContent = 'B vs A';
    $('ab-hero-sub').textContent = 'Enter impressions and clicks for both variants to see the lift and whether it is real.';
    setBadge($('ab-hero-verdict'), 'Waiting for data', 'na');
    $('ab-bar-a').style.width = '0%';
    $('ab-bar-b').style.width = '0%';
    $('ab-bar-a-val').textContent = '—';
    $('ab-bar-b-val').textContent = '—';
    $('ab-st-ctra').textContent = '—';
    $('ab-st-ctrb').textContent = '—';
    $('ab-st-gap').textContent = '—';
    $('ab-st-gap-sub').textContent = 'relative lift';
    $('ab-st-p').textContent = '—';
    $('ab-gauge-fill').style.width = '0%';
    $('ab-gauge-fill').className = 'ab-gauge-fill';
    $('ab-gauge-val').textContent = '—';
    $('ab-gauge-note').textContent = 'Confidence that the two CTRs really differ, not that they happened to on this sample.';
    $('ab-gauge-note').className = 'ab-gauge-note';
    ['90', '95', '99'].forEach(function (l) {
      var c = $('ab-row-' + l);
      c.querySelector('td:last-child').textContent = '—';
    });
    $('ab-need').textContent = '—';
    $('ab-need-note').textContent = 'Fill both variants to see how much more data a conclusion would take.';
    $('ab-summary').textContent = 'Enter a test to generate the summary.';
  }

  function renderTest() {
    var A = readVariant('A');
    var B = readVariant('B');
    var invalid = $('ab-invalid');
    invalid.hidden = true;
    if (A.over || B.over) {
      invalid.textContent = 'Clicks cannot be more than impressions. Check the numbers — clicks are a subset of impressions.';
      invalid.hidden = false;
    } else if ((!A.empty && !A.ok) || (!B.empty && !B.ok)) {
      invalid.textContent = 'One of the numbers could not be read. Use plain numbers such as 18,420 or 18.4K.';
      invalid.hidden = false;
    }
    if (!A.ok || !B.ok) { emptyState(); return; }

    var pA = A.clicks / A.imp;
    var pB = B.clicks / B.imp;
    var diff = pB - pA;
    var lift = pA > 0 ? diff / pA : NaN;

    $('ab-st-ctra').textContent = pct(pA * 100);
    $('ab-st-ctrb').textContent = pct(pB * 100);
    $('ab-st-gap').textContent = (diff >= 0 ? '+' : '−') + Math.abs(diff * 100).toFixed(2) + ' pp';
    $('ab-st-gap-sub').textContent = isFinite(lift) ? (lift >= 0 ? '+' : '−') + Math.abs(lift * 100).toFixed(1) + '% relative' : 'relative lift needs a non-zero CTR';

    // bar widths scale to the larger CTR
    var peak = Math.max(pA, pB, 1e-9);
    $('ab-bar-a').style.width = Math.max(1.5, pA / peak * 100).toFixed(1) + '%';
    $('ab-bar-b').style.width = Math.max(1.5, pB / peak * 100).toFixed(1) + '%';
    $('ab-bar-a-val').textContent = group(A.clicks, mode === 'clicks' ? 0 : 0) + ' clicks';
    $('ab-bar-b-val').textContent = group(B.clicks, 0) + ' clicks';

    // identical / no-click edge cases
    if (!isFinite(diff) || Math.abs(diff) < 1e-12) {
      $('ab-hero-value').textContent = '0.0%';
      $('ab-hero-sub').textContent = pA === 0 ? 'Neither variant has a click yet. There is nothing to compare — collect more impressions.' : 'The two variants have the same CTR. Any difference in this sample is zero, so no test can separate them.';
      setBadge($('ab-hero-verdict'), 'Identical CTR', 'na');
      $('ab-st-p').textContent = '—';
      $('ab-gauge-fill').style.width = '0%';
      $('ab-gauge-val').textContent = '—';
      $('ab-gauge-note').textContent = 'No difference to test yet.';
      $('ab-gauge-note').className = 'ab-gauge-note';
      ['90', '95', '99'].forEach(function (l) { $('ab-row-' + l).querySelector('td:last-child').textContent = '—'; });
      $('ab-need').textContent = '—';
      $('ab-need-note').textContent = 'A sample-size plan needs a target lift: use the planner below.';
      $('ab-summary').textContent = 'Both variants show the same CTR, so there is no difference to test yet.';
      return;
    }

    var pooled = (A.clicks + B.clicks) / (A.imp + B.imp);
    var se = Math.sqrt(pooled * (1 - pooled) * (1 / A.imp + 1 / B.imp));
    var z = se > 0 ? diff / se : 0;
    var pval = 2 * (1 - normalCdf(Math.abs(z)));
    var confidence = (1 - pval) * 100;
    var leader = diff > 0 ? 'B' : 'A';

    $('ab-hero-value').textContent = (lift >= 0 ? '+' : '−') + Math.abs(lift * 100).toFixed(1) + '%';
    $('ab-hero-basis').textContent = 'B vs A';
    $('ab-hero-sub').textContent = pct(pA * 100) + ' → ' + pct(pB * 100) + ' on ' + group(A.imp) + ' and ' + group(B.imp) + ' impressions.';
    $('ab-st-p').textContent = pShort(pval);

    // verdict at the chosen level
    var need = Z[conf];
    var met = pval < (1 - conf / 100);
    if (met) {
      setBadge($('ab-hero-verdict'), 'Variant ' + leader + ' wins · ' + conf + '%', 'ok');
      $('ab-gauge-note').textContent = 'Variant ' + leader + ' beats ' + (leader === 'B' ? 'A' : 'B') + ' by ' + Math.abs(lift * 100).toFixed(1) + '% relative. At ' + conf + '% confidence, this difference is unlikely to be chance.';
      $('ab-gauge-note').className = 'ab-gauge-note ok';
    } else {
      setBadge($('ab-hero-verdict'), 'Too close to call · ' + conf + '%', 'warn');
      $('ab-gauge-note').textContent = 'Variant ' + leader + ' is ahead, but not by enough to rule out chance at ' + conf + '% confidence (needs |z| ≥ ' + need.toFixed(2) + ').';
      $('ab-gauge-note').className = 'ab-gauge-note warn';
    }

    // gauge
    var g = Math.max(0, Math.min(100, confidence));
    $('ab-gauge-fill').style.width = g.toFixed(1) + '%';
    $('ab-gauge-fill').className = 'ab-gauge-fill' + (pval < 0.01 ? ' is-strong' : pval < 0.05 ? ' is-ok' : pval < 0.10 ? ' is-near' : ' is-weak');
    $('ab-gauge-val').textContent = confidence.toFixed(1) + '%';

    // threshold rows
    [90, 95, 99].forEach(function (l) {
      var row = $('ab-row-' + l);
      var cell = row.querySelector('td:last-child');
      var pass = pval < (1 - l / 100);
      cell.textContent = pass ? 'Significant (|z| ' + Math.abs(z).toFixed(2) + ' ≥ ' + Z[l].toFixed(2) + ')' : 'Not yet';
      cell.className = pass ? 'ab-pass' : 'ab-fail';
    });

    // how much more data a conclusion would need
    var liftAbs = Math.abs(lift);
    var nReq = sampleSize(pA, liftAbs, Z[conf], ZPOWER[80]);
    if (isFinite(nReq)) {
      var shortA = nReq - A.imp;
      var shortB = nReq - B.imp;
      $('ab-need').textContent = group(nReq);
      $('ab-need-note').textContent = 'impressions per variant for a lift of ' + pct(liftAbs * 100, 1) + ' at ' + conf + '% confidence and 80% power. ' +
        (shortA <= 0 && shortB <= 0
          ? 'Both variants already have that many — the ceiling is the test, not the traffic.'
          : 'That is ' + (shortA > 0 ? '≈' + group(shortA) + ' more for A' : 'enough for A') + ' and ' + (shortB > 0 ? '≈' + group(shortB) + ' more for B' : 'enough for B') + '.');
    } else {
      $('ab-need').textContent = '—';
      $('ab-need-note').textContent = 'A sample-size plan needs both variants to have clicks.';
    }

    // what this much data can detect
    var nAvg = (A.imp + B.imp) / 2;
    var detect = (Z[conf] + ZPOWER[80]) * Math.sqrt(2 * pooled * (1 - pooled) / nAvg);
    var detectRel = detect / pA * 100;

    var summary = [
      'Thumbnail A/B test',
      'A (control): ' + group(A.imp) + ' impressions · ' + group(A.clicks) + ' clicks · ' + pct(pA * 100) + ' CTR',
      'B: ' + group(B.imp) + ' impressions · ' + group(B.clicks) + ' clicks · ' + pct(pB * 100) + ' CTR',
      'Difference: ' + (diff >= 0 ? '+' : '−') + Math.abs(diff * 100).toFixed(2) + ' pp (' + (lift >= 0 ? '+' : '−') + Math.abs(lift * 100).toFixed(1) + '% relative, B vs A)',
      'Two-proportion z-test: z = ' + z.toFixed(2) + ', ' + pText(pval) + ' (confidence ' + confidence.toFixed(1) + '%)',
      'Verdict at ' + conf + '%: ' + (met ? 'variant ' + leader + ' is a significant winner' : 'no significant difference yet'),
      isFinite(nReq) ? 'To prove this effect: about ' + group(nReq) + ' impressions per variant (' + conf + '% confidence, 80% power).' : '',
      'This much data could only detect a lift of about ' + detectRel.toFixed(0) + '% or more.',
      'Reminder: CTR is not the whole decision — YouTube’s own test picks by watch time share.'
    ].filter(Boolean).join('\n');
    lastSummary = summary;
    $('ab-summary').textContent = summary;
  }

  /* ---------- planner ---------- */

  function renderPlanner() {
    var base = num($('pl-base').value) / 100;   // typed as a percent
    var lift = num($('pl-lift').value) / 100;
    var level = parseInt($('pl-power').value, 10) === 90 ? 90 : 80;
    var lconf = parseInt($('pl-conf').value, 10);
    var daily = num($('pl-daily').value);

    var out = $('pl-out');
    var outClicks = $('pl-out-clicks');
    var outDays = $('pl-out-days');
    var note = $('pl-note');

    if (!(base > 0) || !(base < 1) || !(lift > 0)) {
      out.textContent = '—';
      outClicks.textContent = '—';
      outDays.textContent = '—';
      note.textContent = 'Enter a baseline CTR such as 4 and a target lift such as 10.';
      return;
    }
    var n = sampleSize(base, lift, Z[lconf], ZPOWER[level]);
    if (!isFinite(n)) { out.textContent = '—'; return; }
    out.textContent = group(n);
    outClicks.textContent = group(Math.round(n * base)) + ' clicks';
    if (daily > 0) {
      var total = n * 2;
      var days = Math.ceil(total / daily);
      outDays.textContent = days > 365 ? 'more than a year' : '≈ ' + days + ' day' + (days === 1 ? '' : 's');
    } else {
      outDays.textContent = '—';
    }
    note.textContent = 'Two variants splitting the video’s impressions evenly, ' + lconf + '% confidence and ' + level + '% power. ' +
      (daily > 0 ? 'At ' + group(daily) + ' impressions a day, the test needs about ' + group(n * 2) + ' impressions in total.' : 'Add this video’s daily impressions to estimate the length of the test.');
  }

  /* ---------- mode switch ---------- */

  function applyMode() {
    var isClicks = mode === 'clicks';
    ['A', 'B'].forEach(function (L) {
      $('ab-field-clk-' + L).hidden = !isClicks;
      $('ab-field-ctr-' + L).hidden = isClicks;
    });
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('ab-mode-hint').textContent = isClicks
      ? 'Clicks are what Analytics counts from thumbnail impressions. CTR is calculated for you.'
      : 'Type the CTR you see in Analytics. Clicks are back-calculated and shown in the bars.';
  }

  function switchMode(next) {
    if (next === mode) return;
    ['A', 'B'].forEach(function (L) {
      var i = num($('ab-imp-' + L).value);
      if (mode === 'clicks') {
        // clicks -> CTR
        var c = num($('ab-clk-' + L).value);
        var target = $('ab-ctr-' + L);
        if (i > 0 && isFinite(c) && c <= i) target.value = (c / i * 100).toFixed(2);
        else target.value = '';
        $('ab-clk-' + L).value = '';
      } else {
        // CTR -> clicks
        var v = num($('ab-ctr-' + L).value);
        var t2 = $('ab-clk-' + L);
        if (i > 0 && isFinite(v) && v <= 100) t2.value = String(Math.round(i * v / 100));
        else t2.value = '';
        $('ab-ctr-' + L).value = '';
      }
    });
    mode = next;
    applyMode();
    renderTest();
  }

  /* ---------- sample / clear / copy ---------- */

  var SAMPLE = {
    impA: '18420', clkA: '812',
    impB: '18050', clkB: '856'
  };

  function loadSample() {
    if (mode !== 'clicks') switchMode('clicks');
    conf = 95;
    $('ab-conf').value = '95';
    $('ab-imp-A').value = SAMPLE.impA;
    $('ab-clk-A').value = SAMPLE.clkA;
    $('ab-imp-B').value = SAMPLE.impB;
    $('ab-clk-B').value = SAMPLE.clkB;
    $('pl-base').value = '4';
    $('pl-lift').value = '10';
    $('pl-daily').value = '2500';
    renderPlanner();
    renderTest();
  }

  function clearAll() {
    ['A', 'B'].forEach(function (L) {
      $('ab-imp-' + L).value = '';
      $('ab-clk-' + L).value = '';
      $('ab-ctr-' + L).value = '';
    });
    $('pl-base').value = '';
    $('pl-lift').value = '';
    $('pl-daily').value = '';
    $('ab-invalid').hidden = true;
    renderPlanner();
    renderTest();
  }

  /* ---------- wiring ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    applyMode();
    renderTest();
    renderPlanner();

    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { switchMode(b.getAttribute('data-mode')); });
    });

    $('ab-conf').addEventListener('change', function () {
      conf = parseInt($('ab-conf').value, 10);
      renderTest();
    });

    ['ab-imp-A', 'ab-clk-A', 'ab-ctr-A', 'ab-imp-B', 'ab-clk-B', 'ab-ctr-B'].forEach(function (id) {
      $(id).addEventListener('input', renderTest);
    });
    ['pl-base', 'pl-lift', 'pl-power', 'pl-conf', 'pl-daily'].forEach(function (id) {
      $(id).addEventListener('input', renderPlanner);
      $(id).addEventListener('change', renderPlanner);
    });

    $('sample-btn').addEventListener('click', loadSample);
    $('clear-btn').addEventListener('click', clearAll);
    $('copy-btn').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Enter a test to generate the summary.', this, 'Copy result');
    });
    $('copy-btn-2').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Enter a test to generate the summary.', this, 'Copy');
    });
  });
})();
