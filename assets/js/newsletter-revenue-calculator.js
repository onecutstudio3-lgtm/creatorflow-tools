/* CreatorFlow Tools — Newsletter Growth, Churn & Sponsorship Revenue Calculator
   One list, two revenue lines, all client-side arithmetic:
   - List: subscribers + monthly adds − monthly churn, projected month by month.
   - Paid: paid subscribers × price, minus platform, recurring-billing and card fees.
   - Sponsorships: list size × CPM per 1,000 subscribers × slots × issues per month. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- formatting helpers ---------- */

  // Accepts 5000, 5,000, 1.5k, $10, 0.62%, 2.9
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s\u00a0$]/g, '').replace(/%$/, '');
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

  function money(n) {
    if (!isFinite(n)) return '—';
    var neg = n < -0.000001;
    var r = Math.round(Math.abs(n) * 100) / 100;
    var s = '$' + group(r, Math.abs(r - Math.round(r)) < 0.005 ? 0 : 2);
    return (neg ? '−' : '') + s;
  }

  function money0(n) {
    if (!isFinite(n)) return '—';
    var neg = n < -0.000001;
    return (neg ? '−' : '') + '$' + group(Math.round(Math.abs(n)), 0);
  }

  function negMoney(n) {
    if (!isFinite(n)) return '—';
    if (Math.abs(n) < 0.005) return '$0';
    var r = Math.round(Math.abs(n) * 100) / 100;
    return '−$' + group(r, Math.abs(r - Math.round(r)) < 0.005 ? 0 : 2);
  }

  function int(n) {
    if (!isFinite(n)) return '—';
    return group(Math.round(n), 0);
  }

  function paidFmt(v) {
    if (!isFinite(v)) return '—';
    return v < 10 ? group(Math.round(v * 10) / 10, 1) : group(Math.round(v), 0);
  }

  function trimNum(n) {
    if (!isFinite(n)) return '—';
    return String(Math.round(n * 100) / 100);
  }

  function signedInt(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(n);
    if (r === 0) return '0';
    return (r > 0 ? '+' : '−') + group(Math.abs(r), 0);
  }

  function signedMoney(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(Math.abs(n));
    if (r === 0) return '$0';
    return (n > 0 ? '+' : '−') + '$' + group(r, 0);
  }

  function signedPct(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(n * 10) / 10;
    var s = group(Math.abs(r), Math.abs(r - Math.round(r)) < 0.05 ? 0 : 1);
    if (Math.abs(r) < 0.05) return '0%';
    return (r > 0 ? '+' : '−') + s + '%';
  }

  function readNum(id, label, errors) {
    var raw = $(id).value.trim();
    if (raw === '') return NaN;
    var n = num(raw);
    if (!isFinite(n)) { errors.push(label + ' is not a number.'); return NaN; }
    return n;
  }

  function readOrZero(id, label, errors) {
    var raw = $(id).value.trim();
    if (raw === '') return 0;
    var n = num(raw);
    if (!isFinite(n)) { errors.push(label + ' is not a number.'); return NaN; }
    return n;
  }

  /* ---------- reference data (sources are printed on the page) ---------- */

  // Platform fee presets. Substack: 10% of subscription revenue; Stripe Billing 0.7%.
  // beehiiv Lite / Pro: 0% of subscription revenue (plan fee depends on list size).
  var FEE_PRESETS = {
    substack: { platform: 10, billing: 0.7 },
    beehiiv: { platform: 0, billing: 0 }
  };

  // Median printed main-slot CPM by stated list size.
  // Book a Sponsor, 429 newsletters, prices read 13 Dec 2026 (bands under 100,000);
  // Carroway Research Note 14, 419 newsletters, prices read 2 Dec 2026 (100,000+ band).
  var CPM_BANDS = [
    { max: 5000, label: 'under 5,000', median: 69.94, p25: 31.99, p75: 126.68, src: 'Book a Sponsor, 13 Dec 2026' },
    { max: 20000, label: '5,000–19,999', median: 31.87, p25: 18.18, p75: 58.75, src: 'Book a Sponsor, 13 Dec 2026' },
    { max: 50000, label: '20,000–49,999', median: 17.86, p25: 10.68, p75: 32.56, src: 'Book a Sponsor, 13 Dec 2026' },
    { max: 100000, label: '50,000–99,999', median: 9.31, p25: 5.34, p75: 19.76, src: 'Book a Sponsor, 13 Dec 2026' },
    { max: Infinity, label: '100,000 or more', median: 6.67, p25: 3.10, p75: 16.53, src: 'Carroway Research, 2 Dec 2026' }
  ];

  // Carroway Research (Dec 2026): a second slot in the same issue lists at a median 58% of the main slot.
  var EXTRA_SLOT = 0.58;

  function bandFor(s) {
    for (var i = 0; i < CPM_BANDS.length; i++) {
      if (s < CPM_BANDS[i].max) return CPM_BANDS[i];
    }
    return CPM_BANDS[CPM_BANDS.length - 1];
  }

  function slotFactor(slots) {
    return slots <= 1 ? 1 : 1 + EXTRA_SLOT * (slots - 1);
  }

  /* ---------- model ---------- */

  function buildSeries(S0, adds, churnPct, n) {
    var out = [S0];
    var S = S0;
    for (var i = 0; i < n; i++) {
      S = S + adds - S * churnPct / 100;
      if (S < 0) S = 0;
      out.push(S);
    }
    return out;
  }

  function snapshot(S, c) {
    var paid = S * c.conv / 100;
    var gross = paid * c.price;
    var platformFee = gross * c.pf / 100;
    var billingFee = gross * c.bf / 100;
    var cardFee = paid * (c.price * c.cardPct / 100 + c.cardFixed);
    var feeTotal = platformFee + billingFee + cardFee;
    var netSubs = gross - feeTotal;
    var netPerSub = c.price - (c.price * (c.pf + c.bf + c.cardPct) / 100 + c.cardFixed);
    var factor = slotFactor(c.slots);
    var mainSlot = S * c.cpm / 1000;
    var perIssue = mainSlot * factor;
    var sponsorMonth = perIssue * c.issues;
    var opens = isFinite(c.open) ? S * c.open / 100 : NaN;
    var cpo = (isFinite(opens) && opens > 0) ? perIssue / opens * 1000 : NaN;
    return {
      S: S, paid: paid, gross: gross, platformFee: platformFee, billingFee: billingFee,
      cardFee: cardFee, feeTotal: feeTotal, netSubs: netSubs, netPerSub: netPerSub,
      factor: factor, mainSlot: mainSlot, perIssue: perIssue, sponsorMonth: sponsorMonth,
      total: netSubs + sponsorMonth, opens: opens, cpo: cpo
    };
  }

  var lastSummary = '';

  var PAID_IDS = ['nl-pd-paid', 'nl-pd-gross', 'nl-pd-platform', 'nl-pd-billing', 'nl-pd-card', 'nl-pd-net', 'nl-pd-per', 'nl-pd-eff', 'nl-pd-year'];
  var SP_IDS = ['nl-sp-main', 'nl-sp-slots', 'nl-sp-issue', 'nl-sp-opens', 'nl-sp-cpo', 'nl-sp-month', 'nl-sp-year', 'nl-sp-band'];
  var STAT_SUBS = { 1: 'subscribers in the list', 2: 'paying readers', 3: 'after platform and card fees', 4: 'sponsor revenue a month' };

  function setText(id, v) { var el = $(id); if (el) el.textContent = v; }

  function setWaiting(message) {
    setText('nl-hero-k', 'Monthly revenue');
    var badge = $('nl-hero-badge');
    badge.className = 'badge gray';
    badge.textContent = 'Waiting';
    badge.hidden = false;
    setText('nl-hero-v', '—');
    setText('nl-hero-sub', message);
    for (var i = 1; i <= 4; i++) {
      setText('nl-st' + i + '-v', '—');
      setText('nl-st' + i + '-s', STAT_SUBS[i]);
    }
    $('nl-chart').innerHTML = '<div class="nl-chart-empty">Your monthly revenue, month by month, is charted here.</div>';
    $('nl-chart').setAttribute('aria-label', 'No projection yet.');
    $('nl-month-rows').innerHTML = '<tr><td colspan="7" class="nl-empty">Fill in your list on the left — or load the sample — to see the projection month by month.</td></tr>';
    for (i = 1; i <= 4; i++) {
      setText('nl-g' + i + '-v', '—');
      setText('nl-g' + i + '-s', '—');
    }
    $('nl-scen-rows').innerHTML = '<tr><td colspan="4" class="nl-empty">Churn scenarios appear once the plan is filled in.</td></tr>';
    $('nl-goal-box').hidden = true;
    for (i = 0; i < PAID_IDS.length; i++) setText(PAID_IDS[i], '—');
    for (i = 0; i < SP_IDS.length; i++) setText(SP_IDS[i], '—');
    lastSummary = '';
  }

  /* ---------- render ---------- */

  function render() {
    var errors = [];

    var monthsRaw = parseInt($('nl-months').value, 10);
    var months = isFinite(monthsRaw) && monthsRaw > 0 ? monthsRaw : 12;

    var subs = readNum('nl-subs', 'Subscribers today', errors);
    var adds = readNum('nl-adds', 'New subscribers per month', errors);
    var churn = readNum('nl-churn', 'Monthly churn rate', errors);
    var conv = readNum('nl-conv', 'Paid conversion', errors);
    var price = readNum('nl-price', 'Monthly price', errors);
    var pf = readOrZero('nl-platform-fee', 'Platform cut', errors);
    var bf = readOrZero('nl-billing-fee', 'Recurring billing fee', errors);
    var cardPct = readOrZero('nl-card-pct', 'Card fee', errors);
    var cardFixed = readOrZero('nl-card-fixed', 'Fixed fee per payment', errors);
    var openRate = readNum('nl-open', 'Open rate', errors);
    var cpm = readNum('nl-cpm', 'Sponsorship CPM', errors);
    var issues = readNum('nl-issues', 'Issues per month', errors);
    var slots = readNum('nl-slots', 'Paid slots per issue', errors);
    var goal = readNum('nl-goal', 'Monthly revenue goal', errors);

    if (isFinite(subs) && subs <= 0) errors.push('Subscribers today must be greater than 0.');
    if (isFinite(adds) && adds < 0) errors.push('New subscribers per month cannot be negative.');
    if (isFinite(churn) && (churn < 0 || churn > 100)) errors.push('Monthly churn must be between 0 and 100%.');
    if (isFinite(conv) && (conv < 0 || conv > 100)) errors.push('Paid conversion must be between 0 and 100%.');
    if (isFinite(price) && price < 0) errors.push('Monthly price cannot be negative.');
    if (isFinite(pf) && (pf < 0 || pf > 100)) errors.push('Platform cut must be between 0 and 100%.');
    if (isFinite(bf) && (bf < 0 || bf > 100)) errors.push('Recurring billing fee must be between 0 and 100%.');
    if (isFinite(cardPct) && (cardPct < 0 || cardPct > 100)) errors.push('Card fee must be between 0 and 100%.');
    if (isFinite(cardFixed) && cardFixed < 0) errors.push('Fixed fee per payment cannot be negative.');
    if (isFinite(openRate) && (openRate < 0 || openRate > 100)) errors.push('Open rate must be between 0 and 100%.');
    if (isFinite(cpm) && cpm < 0) errors.push('Sponsorship CPM cannot be negative.');
    if (isFinite(issues) && issues < 0) errors.push('Issues per month cannot be negative.');
    if (isFinite(slots) && (slots < 1 || slots > 20 || Math.abs(slots - Math.round(slots)) > 1e-9)) errors.push('Paid slots per issue must be a whole number from 1 to 20.');
    if (isFinite(goal) && goal < 0) errors.push('Revenue goal cannot be negative.');

    if (errors.length) {
      $('nl-invalid').textContent = errors.join(' ');
      $('nl-invalid').hidden = false;
      setWaiting('Fix the value in the notice above and the projection will update.');
      return;
    }
    $('nl-invalid').hidden = true;

    var missing = [];
    if (!isFinite(subs)) missing.push('subscribers today');
    if (!isFinite(adds)) missing.push('new subscribers per month');
    if (!isFinite(churn)) missing.push('monthly churn');
    if (!isFinite(conv)) missing.push('paid conversion');
    if (!isFinite(price)) missing.push('monthly price');
    if (!isFinite(cpm)) missing.push('sponsorship CPM');
    if (!isFinite(issues)) missing.push('issues per month');
    if (!isFinite(slots)) missing.push('paid slots per issue');

    if (missing.length) {
      setWaiting('Enter your ' + missing.join(', ') + ' on the left — or load the sample — to see the projection.');
      return;
    }

    slots = Math.round(slots);

    var ctx = {
      conv: conv, price: price, pf: pf, bf: bf, cardPct: cardPct, cardFixed: cardFixed,
      cpm: cpm, issues: issues, slots: slots, open: openRate
    };

    var series = buildSeries(subs, adds, churn, months);
    var S_N = series[months];
    var snap0 = snapshot(subs, ctx);
    var snapN = snapshot(S_N, ctx);
    var growth = (S_N / subs - 1) * 100;

    /* hero */
    var badge = $('nl-hero-badge');
    if (S_N > subs + 0.01) { badge.className = 'badge green'; badge.textContent = 'Growing ' + signedPct(growth); }
    else if (S_N < subs - 0.01) { badge.className = 'badge red'; badge.textContent = 'Shrinking ' + signedPct(growth); }
    else { badge.className = 'badge gray'; badge.textContent = 'Flat'; }
    badge.hidden = false;
    setText('nl-hero-k', 'Monthly revenue · month ' + months);
    setText('nl-hero-v', money0(snapN.total));
    setText('nl-hero-sub', 'Your list reaches ' + int(S_N) + ' (' + signedPct(growth) + ' vs today) with ' + paidFmt(snapN.paid) + ' paid subscribers — ' + money0(snapN.netSubs) + ' net from subscriptions and ' + money0(snapN.sponsorMonth) + ' from sponsorships a month. About ' + money0(snapN.total * 12) + ' a year at this pace.');

    /* stats */
    setText('nl-st1-k', 'Subscribers · month ' + months);
    setText('nl-st1-v', int(S_N));
    setText('nl-st1-s', 'today ' + int(subs) + ' · ' + signedPct(growth) + ' in ' + months + ' months');
    setText('nl-st2-v', paidFmt(snapN.paid));
    setText('nl-st2-s', trimNum(conv) + '% of the list · ' + money(price) + '/mo');
    setText('nl-st3-v', money0(snapN.netSubs));
    setText('nl-st3-s', 'after ' + money(snapN.feeTotal) + ' fees · ' + money(snapN.netPerSub) + ' per paid sub');
    setText('nl-st4-v', money0(snapN.sponsorMonth));
    setText('nl-st4-s', trimNum(issues) + (issues === 1 ? ' issue' : ' issues') + ' × ' + money(snapN.perIssue) + ' · ' + slots + (slots === 1 ? ' slot' : ' slots'));

    /* chart */
    var totals = [];
    for (var i = 0; i <= months; i++) totals.push(snapshot(series[i], ctx).total);
    var maxTotal = Math.max.apply(null, totals);
    var html = '';
    for (i = 0; i <= months; i++) {
      var h = maxTotal > 0 ? Math.max(2, totals[i] / maxTotal * 100) : 2;
      var cls = 'nl-col' + (i === 0 ? ' is-first' : '') + (i === months ? ' is-last' : '');
      var lbl = (i === 0 || i === months || i % 3 === 0) ? String(i) : '';
      html += '<div class="' + cls + '" title="Month ' + i + ': ' + money0(totals[i]) + ' a month · ' + int(series[i]) + ' subscribers">' +
        '<div class="nl-col-plot"><div class="nl-col-bar" style="height:' + h.toFixed(1) + '%"></div></div>' +
        '<span class="nl-col-lbl">' + lbl + '</span></div>';
    }
    $('nl-chart').innerHTML = html;
    $('nl-chart').setAttribute('aria-label', 'Monthly revenue from ' + money0(totals[0]) + ' today to ' + money0(totals[months]) + ' in month ' + months + '.');

    /* month-by-month table (key months) */
    var marks = [0, 1, 3, 6, 9, 12, 18, 24, months];
    var seen = {};
    var rows = '';
    for (i = 0; i < marks.length; i++) {
      var m = marks[i];
      if (m > months || seen[m]) continue;
      seen[m] = true;
      var sm = snapshot(series[m], ctx);
      rows += '<tr' + (m === months ? ' class="is-last"' : '') + '>' +
        '<td>' + (m === 0 ? 'Today' : 'Month ' + m) + '</td>' +
        '<td class="num">' + int(series[m]) + '</td>' +
        '<td class="num nl-c-paid">' + paidFmt(sm.paid) + '</td>' +
        '<td class="num nl-c-sub">' + money0(sm.netSubs) + '</td>' +
        '<td class="num nl-c-sp">' + money0(sm.sponsorMonth) + '</td>' +
        '<td class="num"><strong>' + money0(sm.total) + '</strong></td>' +
        '<td class="num nl-c-year">' + money0(sm.total * 12) + '</td></tr>';
    }
    $('nl-month-rows').innerHTML = rows;

    /* list math */
    var lostNow = subs * churn / 100;
    var netAdds = adds - lostNow;
    setText('nl-g1-v', signedInt(netAdds));
    setText('nl-g1-s', signedPct(netAdds / subs * 100) + ' of the list · month 1');
    setText('nl-g2-v', int(lostNow));
    setText('nl-g2-s', 'new subscribers a month just to stand still');

    var dbl = NaN;
    var Sd = subs;
    for (i = 1; i <= 1200; i++) {
      var prevD = Sd;
      Sd = Sd + adds - Sd * churn / 100;
      if (Sd < 0) Sd = 0;
      if (Sd >= subs * 2) { dbl = i; break; }
      if (Math.abs(Sd - prevD) < 1e-7) break;
    }
    if (isFinite(dbl)) {
      setText('nl-g3-v', 'Month ' + dbl);
      setText('nl-g3-s', 'the list passes ' + int(subs * 2) + ' subscribers');
    } else {
      setText('nl-g3-v', 'Never');
      setText('nl-g3-s', 'the list does not double at this pace');
    }

    if (churn > 0) {
      var ceiling = adds / (churn / 100);
      setText('nl-g4-v', int(ceiling));
      setText('nl-g4-s', ceiling < subs ? 'below today’s list — at this churn the list shrinks toward this' : 'where the list levels off if nothing changes');
    } else {
      setText('nl-g4-v', 'No ceiling');
      setText('nl-g4-s', 'churn is 0% — the list keeps adding');
    }

    /* churn scenarios */
    setText('nl-scen-h1', 'Subscribers, month ' + months);
    var cVals = [0.5, 1, 1.5, 2, 3, 5];
    var hasCur = false;
    for (i = 0; i < cVals.length; i++) if (Math.abs(cVals[i] - churn) < 1e-9) hasCur = true;
    if (!hasCur) cVals.push(churn);
    cVals.sort(function (a, b) { return a - b; });
    var scen = '';
    for (i = 0; i < cVals.length; i++) {
      var cv = cVals[i];
      var cur = Math.abs(cv - churn) < 1e-9;
      var sAt = buildSeries(subs, adds, cv, months)[months];
      var tAt = snapshot(sAt, ctx).total;
      scen += '<tr' + (cur ? ' class="is-current"' : '') + '>' +
        '<td>' + trimNum(cv) + '%' + (cur ? ' <span class="badge gray">yours</span>' : '') + '</td>' +
        '<td class="num">' + int(sAt) + '</td>' +
        '<td class="num">' + money0(tAt) + '</td>' +
        '<td class="num nl-c-diff">' + (cur ? '—' : signedMoney(tAt - snapN.total)) + '</td></tr>';
    }
    $('nl-scen-rows').innerHTML = scen;

    /* goal */
    if (isFinite(goal) && goal > 0) {
      $('nl-goal-box').hidden = false;
      var perSub = snap0.total / subs;
      var hit = NaN;
      var Sg = subs;
      if (snap0.total >= goal - 1e-9) {
        hit = 0;
      } else {
        for (i = 1; i <= 1200; i++) {
          var prevG = Sg;
          Sg = Sg + adds - Sg * churn / 100;
          if (Sg < 0) Sg = 0;
          if (snapshot(Sg, ctx).total >= goal - 1e-9) { hit = i; break; }
          if (Math.abs(Sg - prevG) < 1e-7) break;
        }
      }
      if (hit === 0) {
        setText('nl-goal-v', 'Already there');
        setText('nl-goal-s', 'Today’s numbers earn about ' + money0(snap0.total) + ' a month — ' + money0(snap0.total - goal) + ' above your ' + money0(goal) + ' goal.');
      } else if (isFinite(hit)) {
        setText('nl-goal-v', 'Month ' + hit);
        setText('nl-goal-s', 'About ' + money0(goal) + ' a month when the list reaches ' + int(Sg) + ' subscribers' + (hit > months ? ' — beyond your ' + months + '-month projection' : '') + '.');
      } else {
        setText('nl-goal-v', 'Not at this pace');
        if (perSub > 0) {
          var need = goal / perSub;
          if (churn > 0) {
            var ceilS = adds / (churn / 100);
            setText('nl-goal-s', 'The list levels off near ' + int(ceilS) + ' subscribers, about ' + money0(ceilS * perSub) + ' a month. ' + money0(goal) + ' needs about ' + int(need) + ' subscribers — raise conversion, price or CPM, or add more subscribers a month.');
          } else {
            setText('nl-goal-s', 'Reaching ' + money0(goal) + ' needs about ' + int(need) + ' subscribers; at ' + int(adds) + ' adds a month that is past 100 years.');
          }
        } else {
          setText('nl-goal-s', 'At these numbers the plan earns nothing per subscriber, so no list size reaches the goal.');
        }
      }
    } else {
      $('nl-goal-box').hidden = true;
    }

    /* paid detail */
    setText('nl-pd-badge', 'Month ' + months);
    setText('nl-sp-badge', 'Month ' + months);
    var feePct = price > 0 ? (1 - snapN.netPerSub / price) * 100 : NaN;
    setText('nl-pd-paid', paidFmt(snapN.paid) + ' · ' + trimNum(conv) + '% of list');
    setText('nl-pd-gross', money(snapN.gross));
    setText('nl-pd-platform', negMoney(snapN.platformFee));
    setText('nl-pd-billing', negMoney(snapN.billingFee));
    setText('nl-pd-card', negMoney(snapN.cardFee));
    setText('nl-pd-net', money(snapN.netSubs));
    setText('nl-pd-per', money(snapN.netPerSub) + ' of ' + money(price));
    setText('nl-pd-eff', isFinite(feePct) ? trimNum(feePct) + '%' : '—');
    setText('nl-pd-year', money0(snapN.netSubs * 12));

    /* sponsorship detail */
    setText('nl-sp-main', money(snapN.mainSlot));
    setText('nl-sp-slots', slots === 1 ? 'main slot only (×1.00)' : 'main + ' + (slots - 1) + ' extra at 58% → ×' + snapN.factor.toFixed(2));
    setText('nl-sp-issue', money(snapN.perIssue));
    setText('nl-sp-opens', isFinite(openRate) ? int(snapN.opens) : '—');
    setText('nl-sp-cpo', isFinite(snapN.cpo) ? money(snapN.cpo) : '—');
    setText('nl-sp-month', money(snapN.sponsorMonth));
    setText('nl-sp-year', money0(snapN.sponsorMonth * 12));
    var band = bandFor(S_N);
    var where = cpm > band.p75 ? 'above' : (cpm < band.p25 ? 'below' : 'inside');
    setText('nl-sp-band', 'Your $' + trimNum(cpm) + ' is ' + where + ' the middle half for a list of ' + int(S_N) + ' ($' + band.p25.toFixed(2) + '–$' + band.p75.toFixed(2) + '; median $' + band.median.toFixed(2) + ', ' + band.label + '). Source: ' + band.src + '.');

    /* summary */
    var L = [];
    L.push('Newsletter projection — CreatorFlow Tools');
    L.push('List today: ' + int(subs) + ' subscribers · +' + int(adds) + ' a month · ' + trimNum(churn) + '% monthly churn');
    L.push('Month ' + months + ': ' + int(S_N) + ' subscribers (' + signedPct(growth) + ' vs today) · ' + paidFmt(snapN.paid) + ' paid subscribers (' + trimNum(conv) + '% of list)');
    L.push('Subscriptions: ' + money(snapN.gross) + '/mo gross → ' + money(snapN.netSubs) + '/mo net after ' + money(snapN.feeTotal) + ' in fees (' + money(snapN.netPerSub) + ' per paid subscriber, $' + trimNum(price) + '/mo)');
    L.push('Sponsorships: ' + trimNum(issues) + ' issues/mo × ' + money(snapN.perIssue) + ' per issue (' + slots + (slots === 1 ? ' slot' : ' slots') + ' at $' + trimNum(cpm) + ' CPM) = ' + money(snapN.sponsorMonth) + '/mo');
    if (isFinite(openRate)) L.push('  Reach: ' + int(snapN.opens) + ' opens per issue at ' + trimNum(openRate) + '% · ' + money(snapN.cpo) + ' per 1,000 opens');
    L.push('Total: ' + money(snapN.total) + '/month · ' + money(snapN.total * 12) + '/year run-rate (month ' + months + ')');
    L.push('Month 1: ' + signedInt(netAdds) + ' net adds (' + signedPct(netAdds / subs * 100) + ') · ' + int(lostNow) + ' new subscribers a month just to stand still');
    if (churn > 0) L.push('List ceiling at this churn: ' + int(adds / (churn / 100)) + ' subscribers');
    if (isFinite(goal) && goal > 0) L.push('Goal ' + money0(goal) + '/month: ' + $('nl-goal-v').textContent + ' — ' + $('nl-goal-s').textContent);
    L.push('Benchmarks: Book a Sponsor (13 Dec 2026), Carroway Research (2 Dec 2026), beehiiv State of Paid Newsletters 2026, MailerLite 2025.');
    lastSummary = L.join('\n');
  }

  /* ---------- presets, sample, clear ---------- */

  function applyPreset(key) {
    var p = FEE_PRESETS[key];
    if (!p) return;
    $('nl-platform-fee').value = String(p.platform);
    $('nl-billing-fee').value = String(p.billing);
  }

  function loadSample() {
    $('nl-subs').value = '5000';
    $('nl-adds').value = '400';
    $('nl-churn').value = '1.5';
    $('nl-months').value = '12';
    $('nl-conv').value = '0.62';
    $('nl-price').value = '10';
    $('nl-platform').value = 'substack';
    applyPreset('substack');
    $('nl-card-pct').value = '2.9';
    $('nl-card-fixed').value = '0.30';
    $('nl-open').value = '41';
    $('nl-cpm').value = '31.87';
    $('nl-issues').value = '4';
    $('nl-slots').value = '1';
    $('nl-goal').value = '2000';
    $('nl-invalid').hidden = true;
    render();
  }

  function clearAll() {
    ['nl-subs', 'nl-adds', 'nl-churn', 'nl-conv', 'nl-price', 'nl-open', 'nl-cpm', 'nl-issues', 'nl-slots', 'nl-goal'].forEach(function (id) {
      $(id).value = '';
    });
    $('nl-months').value = '12';
    $('nl-platform').value = 'substack';
    applyPreset('substack');
    $('nl-card-pct').value = '2.9';
    $('nl-card-fixed').value = '0.30';
    $('nl-invalid').hidden = true;
    render();
  }

  function useMedianCpm() {
    var s = num($('nl-subs').value);
    if (!isFinite(s) || s <= 0) { render(); return; }
    $('nl-cpm').value = String(bandFor(s).median);
    render();
  }

  /* ---------- wiring ---------- */

  function init() {
    var inputs = ['nl-subs', 'nl-adds', 'nl-churn', 'nl-conv', 'nl-price', 'nl-card-pct', 'nl-card-fixed', 'nl-open', 'nl-cpm', 'nl-issues', 'nl-slots', 'nl-goal'];
    inputs.forEach(function (id) {
      if ($(id)) $(id).addEventListener('input', render);
    });
    ['nl-platform-fee', 'nl-billing-fee'].forEach(function (id) {
      if ($(id)) $(id).addEventListener('input', function () {
        var sel = $('nl-platform');
        if (sel && sel.value !== 'custom') sel.value = 'custom';
        render();
      });
    });
    if ($('nl-months')) $('nl-months').addEventListener('change', render);
    if ($('nl-platform')) $('nl-platform').addEventListener('change', function () {
      applyPreset($('nl-platform').value);
      render();
    });
    if ($('nl-sample')) $('nl-sample').addEventListener('click', loadSample);
    if ($('nl-clear')) $('nl-clear').addEventListener('click', clearAll);
    if ($('nl-use-median')) $('nl-use-median').addEventListener('click', useMedianCpm);
    if ($('nl-copy')) $('nl-copy').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Fill in your newsletter on the left to get a summary.', this, 'Copy summary');
    });

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
