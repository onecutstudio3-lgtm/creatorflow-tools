/* CreatorFlow Tools — YouTube Partner Program Eligibility & Watch Hours Calculator
   Checks a channel against the YouTube Partner Program thresholds:
   - today's entry thresholds (until Jan 31, 2027): 1,000 subs + 4,000 watch hours or 10M Shorts views
   - the thresholds from Feb 1, 2027: 1,000 subs + 8,000 watch hours (365 d) or 20M Shorts views (90 d)
   - the 500-subscriber fan funding & Shopping tier (unchanged)
   - the 10M qualified Shorts views monthly bar for existing partners from Feb 1, 2027
   Turns a weekly upload plan into a monthly pace and projects the soonest eligibility date,
   then reverses the arithmetic for a target date.
   Rules are quoted from YouTube Help pages read on December 22, 2026; sources are printed on the page. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DAY_MS = 86400000;
  var DAYS_PER_MONTH = 30.4375;
  var WEEKS_PER_MONTH = 4.345;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var CHANGE_DATE = new Date(2027, 1, 1); // February 1, 2027 — new thresholds begin
  var TERMS_DEADLINE = new Date(2027, 0, 31); // January 31, 2027 — accept updated terms by this date

  var RULES = {
    current: {
      key: 'current', short: 'today\u2019s rules', name: 'until January 31, 2027',
      sub: 1000, hours: 4000, shorts: 10000000, window: 'in the last 12 months'
    },
    next: {
      key: 'next', short: '2027 rules', name: 'from February 1, 2027',
      sub: 1000, hours: 8000, shorts: 20000000, window: 'in the last 365 days'
    }
  };
  var LOWER = { sub: 500, uploads: 3, hours: 3000, shorts: 3000000 };
  var PARTNER_BAR = 10000000;   // monthly Shorts Creator Pool bar from Feb 1, 2027
  var ACTIVITY = { hours: 1000, shorts: 1000000, long90: 2, shorts90: 5 };

  var NOW = new Date();
  NOW.setHours(0, 0, 0, 0);

  var lastSummary = '';

  /* ---------- number and date helpers ---------- */

  // Accepts 640, 1,850, 1.2k, 1.2m, 20M, $1,000
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s\u00a0$]/g, '').toLowerCase();
    if (!s) return NaN;
    var m = s.match(/^(-?\d*\.?\d+)(k|m|b)?$/);
    if (!m) return NaN;
    var n = parseFloat(m[1]);
    if (m[2] === 'k') n *= 1e3;
    else if (m[2] === 'm') n *= 1e6;
    else if (m[2] === 'b') n *= 1e9;
    return n;
  }

  function group(n, digits) {
    if (!isFinite(n)) return '\u2014';
    var d = typeof digits === 'number' ? digits : 0;
    var neg = n < 0;
    var s = Math.abs(n).toFixed(d);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }

  // 1,200,000 -> 1.2M · 65,175 -> 65.2K · 6,150 -> 6,150
  function shortNum(n) {
    if (!isFinite(n)) return '\u2014';
    var a = Math.abs(n);
    function fmt(v, d) {
      if (Math.abs(v - Math.round(v)) < 0.05) return group(Math.round(v));
      return group(v, d);
    }
    if (a >= 1e9) return fmt(n / 1e9, 1) + 'B';
    if (a >= 1e6) { var mv = n / 1e6; return (mv >= 100 ? group(Math.round(mv)) : fmt(mv, 1)) + 'M'; }
    if (a >= 1e4) { var kv = n / 1e3; return (kv >= 100 ? group(Math.round(kv)) : fmt(kv, 1)) + 'K'; }
    return group(Math.round(n));
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function startOfDay(d) { var x = new Date(d.getTime()); x.setHours(0, 0, 0, 0); return x; }

  function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS); }

  function addMonths(d, n) {
    var y = d.getFullYear();
    var m = d.getMonth() + n;
    var day = d.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, last));
  }

  function parseDateInput(v) {
    var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d.getTime()) ? null : d;
  }

  function toDateInput(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function fmtMonthYear(d) { return MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtDate(d) { return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); }

  function fmtMonths(m) {
    if (!isFinite(m)) return '\u2014';
    if (m <= 0) return 'now';
    if (m < 1) return 'under a month';
    if (m < 24) return Math.ceil(m) + (Math.ceil(m) === 1 ? ' month' : ' months');
    var years = m / 12;
    if (years < 10) return group(round1(years), 1) + ' years';
    return group(Math.round(years)) + ' years';
  }

  function estDate(months) { return addMonths(NOW, Math.ceil(months)); }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- reading inputs ---------- */

  function readRaw() {
    return {
      partner: $('ypp-partner').checked,
      rules: $('ypp-rules').value,
      subs: $('ypp-subs').value,
      hours: $('ypp-hours').value,
      shorts: $('ypp-shorts').value,
      uploads: $('ypp-uploads').value,
      subsMo: $('ypp-subs-mo').value,
      lfWeek: $('ypp-lf-week').value,
      lfViews: $('ypp-lf-views').value,
      lfAvd: $('ypp-lf-avd').value,
      shWeek: $('ypp-sh-week').value,
      shViews: $('ypp-sh-views').value,
      target: $('ypp-target').value
    };
  }

  function hasText(v) { return v !== null && v !== undefined && String(v).trim() !== ''; }

  function optNum(raw, label, errors) {
    if (!hasText(raw)) return 0;
    var n = num(raw);
    if (!isFinite(n)) { errors.push(label + ' must be a number \u2014 try 640, 1,200 or 1.2M.'); return 0; }
    if (n < 0) { errors.push(label + ' cannot be negative.'); return 0; }
    return n;
  }

  function evaluate(raw) {
    var errors = [];
    var subs = optNum(raw.subs, 'Subscribers', errors);
    var hours = optNum(raw.hours, 'Qualified watch hours', errors);
    var shorts = optNum(raw.shorts, 'Qualified Shorts views', errors);
    var uploads = optNum(raw.uploads, 'Public uploads in 90 days', errors);
    var subsMo = optNum(raw.subsMo, 'Subscribers a month', errors);
    var lfWeek = optNum(raw.lfWeek, 'Long-form videos a week', errors);
    var lfViews = optNum(raw.lfViews, 'Average views per long-form video', errors);
    var lfAvd = optNum(raw.lfAvd, 'Average view duration', errors);
    var shWeek = optNum(raw.shWeek, 'Shorts a week', errors);
    var shViews = optNum(raw.shViews, 'Average views per Short', errors);

    var rulesKey = raw.rules === 'current' ? 'current' : 'next';
    var target = parseDateInput(raw.target);
    var targetDays = 0, targetMonths = 0;
    if (!target) {
      errors.push('Choose a target date.');
    } else {
      targetDays = daysBetween(NOW, target);
      targetMonths = targetDays / DAYS_PER_MONTH;
    }

    var anyBase = hasText(raw.subs) || hasText(raw.hours) || hasText(raw.shorts);

    if (errors.length) return { state: 'invalid', errors: errors };
    if (!anyBase) return { state: 'waiting' };

    var hoursMo = lfWeek * lfViews * lfAvd * WEEKS_PER_MONTH / 60;
    var shortsMo = shWeek * shViews * WEEKS_PER_MONTH;
    var shortsDay = shortsMo / DAYS_PER_MONTH;

    return {
      state: 'ok',
      clean: {
        partner: !!raw.partner,
        rules: rulesKey,
        subs: subs, hours: hours, shorts: shorts, uploads: uploads,
        subsMo: subsMo,
        lfWeek: lfWeek, lfViews: lfViews, lfAvd: lfAvd,
        shWeek: shWeek, shViews: shViews,
        hoursMo: hoursMo, shortsMo: shortsMo, shortsDay: shortsDay,
        target: target, targetDays: targetDays, targetMonths: targetMonths
      }
    };
  }

  /* ---------- projection ---------- */

  function project(c) {
    var T = RULES[c.rules];
    var subsGap = Math.max(0, T.sub - c.subs);
    var hoursGap = Math.max(0, T.hours - c.hours);
    var shortsGap = Math.max(0, T.shorts - c.shorts);

    var mSubs = c.subs >= T.sub ? 0 : (c.subsMo > 0 ? subsGap / c.subsMo : Infinity);
    var mHours = c.hours >= T.hours ? 0 : (c.hoursMo > 0 ? hoursGap / c.hoursMo : Infinity);
    var mShorts = c.shorts >= T.shorts ? 0 : (c.shortsMo > 0 ? shortsGap / c.shortsMo : Infinity);

    var longMonths = Math.max(mSubs, mHours);
    var shortsMonths = Math.max(mSubs, mShorts);
    var longReached = c.subs >= T.sub && c.hours >= T.hours;
    var shortsReached = c.subs >= T.sub && c.shorts >= T.shorts;

    var best = null;
    if (longReached || shortsReached) {
      best = longReached && shortsReached ? 'both' : (longReached ? 'long' : 'shorts');
    } else if (isFinite(longMonths) || isFinite(shortsMonths)) {
      best = longMonths <= shortsMonths ? 'long' : 'shorts';
    }
    var bestMonths = best === 'long' ? longMonths : (best === 'shorts' ? shortsMonths :
      (longReached || shortsReached ? 0 : Infinity));

    // 500-subscriber fan funding & Shopping tier (unchanged by the 2027 update)
    var lSubsGap = Math.max(0, LOWER.sub - c.subs);
    var lHoursGap = Math.max(0, LOWER.hours - c.hours);
    var lShortsGap = Math.max(0, LOWER.shorts - c.shorts);
    var lmSubs = c.subs >= LOWER.sub ? 0 : (c.subsMo > 0 ? lSubsGap / c.subsMo : Infinity);
    var lmHours = c.hours >= LOWER.hours ? 0 : (c.hoursMo > 0 ? lHoursGap / c.hoursMo : Infinity);
    var lmShorts = c.shorts >= LOWER.shorts ? 0 : (c.shortsMo > 0 ? lShortsGap / c.shortsMo : Infinity);
    var lowerMetric = Math.min(lmHours, lmShorts);
    var lowerMetricName = lmHours <= lmShorts ? 'long' : 'shorts';
    var lowerMonths = Math.max(lmSubs, lowerMetric);
    var lowerReached = c.subs >= LOWER.sub && c.uploads >= LOWER.uploads && (c.hours >= LOWER.hours || c.shorts >= LOWER.shorts);

    return {
      T: T,
      subsGap: subsGap, hoursGap: hoursGap, shortsGap: shortsGap,
      mSubs: mSubs, mHours: mHours, mShorts: mShorts,
      longMonths: longMonths, shortsMonths: shortsMonths,
      longReached: longReached, shortsReached: shortsReached,
      best: best, bestMonths: bestMonths,
      lSubsGap: lSubsGap, lHoursGap: lHoursGap, lShortsGap: lShortsGap,
      lmSubs: lmSubs, lmHours: lmHours, lmShorts: lmShorts,
      lowerMetricName: lowerMetricName,
      lowerMonths: lowerMonths, lowerReached: lowerReached
    };
  }

  /* ---------- rendering helpers ---------- */

  function setHero(k, badgeText, badgeClass, v, sub) {
    $('ypp-hero-k').textContent = k;
    var b = $('ypp-hero-badge');
    b.textContent = badgeText;
    b.className = 'badge ' + (badgeClass || 'gray');
    $('ypp-hero-v').textContent = v;
    $('ypp-hero-sub').textContent = sub;
  }

  function setStat(n, v, s) {
    $('ypp-st' + n + '-v').textContent = v;
    $('ypp-st' + n + '-s').textContent = s;
  }

  function barHtml(label, have, need, haveText, needText) {
    var pct = need > 0 ? Math.max(0, Math.min(100, have / need * 100)) : 100;
    var met = have >= need;
    return '<div class="ypp-req">' +
      '<div class="bar-row"><span>' + label + '</span><span>' + haveText + ' / ' + needText + '</span></div>' +
      '<div class="ypp-bar' + (met ? ' is-met' : '') + '" role="img" aria-label="' + esc(label + ': ' + Math.round(pct) + '%') + '">' +
      '<span style="width:' + Math.round(pct) + '%"></span></div></div>';
  }

  function routeCard(opts) {
    var badge = '<span class="badge ' + (opts.badgeClass || 'gray') + '">' + opts.badge + '</span>';
    return '<article class="ypp-route' + (opts.best ? ' is-best' : '') + '">' +
      '<div class="ypp-route-top"><h3>' + opts.title + '</h3>' + badge + '</div>' +
      '<p class="ypp-route-req">' + opts.req + '</p>' +
      opts.bars +
      '<p class="ypp-route-foot">' + opts.foot + '</p>' +
      '</article>';
  }

  function ratePhrase(required, current, unit) {
    if (required <= 0) return 'already met';
    if (current <= 0) return 'you add none yet';
    var ratio = required / current;
    if (ratio <= 1) return 'you add ' + unit(current) + ' \u2014 on your pace';
    return 'you add ' + unit(current) + ' \u2014 ' + (ratio < 10 ? group(round1(ratio), 1) : group(Math.round(ratio))) + '\u00d7 your pace';
  }

  function planItem(label, value, sub) {
    return '<li><div><div class="lab">' + label + '</div><div class="sub">' + sub + '</div></div>' +
      '<div class="val">' + value + '</div></li>';
  }

  /* ---------- target-date planner ---------- */

  function buildPlanner(c, p) {
    var T = p.T;
    var dateEl = $('ypp-plan-date');
    var monthsEl = $('ypp-plan-months');
    var badge = $('ypp-plan-badge');
    var list = $('ypp-plan-list');
    var note = $('ypp-plan-note');

    dateEl.textContent = fmtDate(c.target);
    monthsEl.textContent = '(' + (c.targetDays === 1 ? '1 day' : group(c.targetDays) + ' days') + ')';
    note.hidden = true;
    note.textContent = '';

    if (c.targetDays <= 0) {
      badge.textContent = 'Pick a date';
      badge.className = 'badge gray';
      list.innerHTML = '<li class="ypp-empty">Choose a target date after today to see the pace it would take.</li>';
      return;
    }
    if (c.rules === 'next' && c.target < CHANGE_DATE) {
      badge.textContent = 'Too early';
      badge.className = 'badge gray';
      list.innerHTML = '<li class="ypp-empty">The 2027 thresholds start on February 1, 2027. Pick that date or later, or switch the threshold rules to today\u2019s.</li>';
      return;
    }

    var months = c.targetMonths;
    var reqSubsMo = p.subsGap / months;
    var reqHoursMo = p.hoursGap / months;
    var reqViewsMo = p.shortsGap / months;
    var reqViewsDay = p.shortsGap / c.targetDays;

    var lfPerMonth = c.lfWeek * WEEKS_PER_MONTH;
    var perVideoNeed = (lfPerMonth * c.lfAvd) > 0 ? reqHoursMo * 60 / (lfPerMonth * c.lfAvd) : null;
    var perShortNeed = c.shWeek > 0 ? reqViewsDay * 7 / c.shWeek : null;

    var subsOK = p.subsGap <= 0 || (c.subsMo > 0 && reqSubsMo <= c.subsMo + 1e-9);
    var longOK = (p.hoursGap <= 0 || (c.hoursMo > 0 && reqHoursMo <= c.hoursMo + 1e-9)) && subsOK;
    var shortsOK = (p.shortsGap <= 0 || (c.shortsMo > 0 && reqViewsMo <= c.shortsMo + 1e-9)) && subsOK;

    var rows = [];

    // Subscribers
    if (p.subsGap <= 0) {
      rows.push(planItem('Subscribers', 'Met', group(c.subs) + ' of ' + group(T.sub) + ' subscribers'));
    } else {
      rows.push(planItem('Subscribers', group(Math.ceil(reqSubsMo)) + ' / mo',
        ratePhrase(reqSubsMo, c.subsMo, function (v) { return group(Math.round(v)) + ' subscribers a month'; })));
    }

    // Watch hours
    if (p.hoursGap <= 0) {
      rows.push(planItem('Watch hours', 'Met', group(Math.round(c.hours)) + ' of ' + group(T.hours) + ' qualified hours'));
    } else {
      rows.push(planItem('Watch hours', group(Math.ceil(reqHoursMo)) + ' h / mo',
        ratePhrase(reqHoursMo, c.hoursMo, function (v) { return group(Math.round(v)) + ' h a month'; })));
    }

    // Views per long-form video at the stated cadence
    if (p.hoursGap > 0) {
      if (perVideoNeed === null) {
        rows.push(planItem('Long-form views', '\u2014', 'Add long-form videos a week and average view duration to convert hours into views per video.'));
      } else {
        rows.push(planItem('Per long-form video', group(Math.ceil(perVideoNeed)) + ' views',
          'At ' + group(round1(c.lfWeek * 10) / 10) + ' a week and ' + group(round1(c.lfAvd * 10) / 10) + '-minute views \u2014 you average ' + group(Math.round(c.lfViews)) + '.'));
      }
    }

    // Shorts
    if (p.shortsGap <= 0) {
      rows.push(planItem('Shorts views', 'Met', shortNum(c.shorts) + ' of ' + shortNum(T.shorts) + ' in the last 90 days'));
    } else {
      var paceTxt = ratePhrase(reqViewsMo, c.shortsMo, function (v) { return shortNum(v) + ' views a month'; });
      var shortsSub;
      if (c.shortsMo > 0 && perShortNeed !== null) {
        shortsSub = 'About ' + shortNum(perShortNeed) + ' views per Short at ' + group(round1(c.shWeek * 10) / 10) + ' a week \u2014 ' + paceTxt + '.';
      } else if (perShortNeed !== null) {
        shortsSub = 'About ' + shortNum(perShortNeed) + ' views per Short at ' + group(round1(c.shWeek * 10) / 10) + ' a week.';
      } else {
        shortsSub = 'Add Shorts a week and average views to convert this into views per Short.';
      }
      rows.push(planItem('Shorts views', group(Math.ceil(reqViewsDay)) + ' / day', shortsSub));
    }

    list.innerHTML = rows.join('');

    if (c.rules === 'current' && c.target >= CHANGE_DATE) {
      note.hidden = false;
      note.textContent = 'Today\u2019s thresholds end on January 31, 2027 \u2014 applications from February 1, 2027 face the doubled thresholds. Switch the rules to 2027 to plan a later date.';
    }

    if (longOK || shortsOK) {
      badge.textContent = 'On track';
      badge.className = 'badge green';
    } else {
      badge.textContent = 'Short of target';
      badge.className = 'badge gray';
    }
  }

  /* ---------- existing partner view ---------- */

  function buildPartner(c) {
    var gap = Math.max(0, PARTNER_BAR - c.shorts);
    var months = gap <= 0 ? 0 : (c.shortsMo > 0 ? gap / c.shortsMo : Infinity);
    var over = c.shorts >= PARTNER_BAR;

    // Hero
    if (over) {
      setHero('Qualified Shorts views \u00b7 last 90 days', 'Above the bar', 'green', shortNum(c.shorts),
        'You are above the 10 million bar for monthly Shorts ad and Premium revenue from February 1, 2027. For February 2027, YouTube counts the 90 days ending January 15, 2027.');
    } else {
      var paceTxt = months === Infinity
        ? 'Add how many Shorts you post a week and their average views to project when this closes.'
        : 'At ' + shortNum(c.shortsMo) + ' views a month that is about ' + fmtMonths(months) + ' (est. ' + fmtMonthYear(estDate(months)) + ').';
      setHero('Shorts Creator Pool bar \u00b7 from Feb 1, 2027', 'Below the bar', 'gray', shortNum(gap) + ' to go',
        'You have ' + shortNum(c.shorts) + ' qualified Shorts views in the last 90 days; the bar is ' + shortNum(PARTNER_BAR) + '. ' + paceTxt +
        ' Missing the bar does not remove you from YPP or affect long-form earnings \u2014 Shorts revenue resumes once you are back above 10 million.');
    }

    // Stats
    setStat(1, shortNum(c.shorts), 'of ' + shortNum(PARTNER_BAR) + ' in the last 90 days' + (over ? ' \u00b7 met' : ' \u00b7 ' + shortNum(gap) + ' short'));
    setStat(2, c.shortsMo > 0 ? shortNum(c.shortsMo) : '\u2014', c.shortsMo > 0 ? 'short views a month from ' + group(round1(c.shWeek * 10) / 10) + ' Shorts a week' : 'add a Shorts cadence');
    setStat(3, over ? 'Now' : (months === Infinity ? '\u2014' : fmtMonths(months)), over ? 'already above 10M' : (months === Infinity ? 'no Shorts pace set' : 'est. ' + fmtMonthYear(estDate(months))));

    // Activity (from Feb 1, 2027)
    var lf90 = c.lfWeek * 90 / 7;
    var sh90 = c.shWeek * 90 / 7;
    var reasons = [];
    if (c.hours >= ACTIVITY.hours) reasons.push(group(Math.round(c.hours)) + ' qualified watch hours in 365 days');
    if (c.shorts >= ACTIVITY.shorts) reasons.push(shortNum(c.shorts) + ' qualified Shorts views in 90 days');
    if (lf90 >= ACTIVITY.long90) reasons.push('a plan of ' + group(round1(lf90)) + ' long-form videos per 90 days');
    if (sh90 >= ACTIVITY.shorts90) reasons.push('a plan of ' + group(round1(sh90)) + ' Shorts per 90 days');
    var active = reasons.length > 0;
    setStat(4, active ? 'Active' : 'Check', active ? 'meets the Feb 2027 activity rule' : 'none of the three activity tests met');

    // Partner checklist
    $('ypp-plan').hidden = true;
    var box = $('ypp-partner-box');
    box.hidden = false;
    var deadlineDays = daysBetween(NOW, TERMS_DEADLINE);
    var deadlineTxt = deadlineDays > 0 ? group(deadlineDays) + ' days away' : 'passed \u2014 accept as soon as possible';
    var items = [];
    items.push(planItem('Shorts monthly bar', shortNum(gap) + ' short',
      'From Feb 1, 2027: 10M qualified Shorts views in the last 90 days to earn from the Shorts Creator Pool and Premium each month. You have ' + shortNum(c.shorts) + '.'));
    items.push(planItem('Channel activity', active ? 'Active' : 'At risk',
      'From Feb 1, 2027: 1,000 watch hours in 365 days, 1M Shorts views in 90 days, or 2 long-form videos / 5 Shorts every 90 days. ' +
      (active ? 'Met: ' + reasons.join('; ') + '.' : 'None met yet. A channel that drops below gets a 90-day window to meet 1,000 watch hours or 1M Shorts views.')));
    items.push(planItem('Updated terms', 'By Jan 31, 2027',
      'Accept the updated YPP, Watch Page, Shorts and (where applicable) Commerce modules in YouTube Studio \u2014 ' + deadlineTxt + '. Not accepting stops earnings from February 1; it does not remove you from YPP.'));
    items.push(planItem('Entry thresholds', 'Not affected',
      'The February 1, 2027 increase to 8,000 watch hours or 20M Shorts views applies to new applicants. Channels already in YPP keep their status.'));
    $('ypp-partner-list').innerHTML = items.join('');

    // Summary
    var lines = [];
    lines.push('YouTube Partner Program check \u2014 existing partner (' + fmtDate(NOW) + ')');
    lines.push('Shorts Creator Pool bar from Feb 1, 2027: 10M qualified Shorts views in the last 90 days \u2014 ' + shortNum(c.shorts) + ' now' + (over ? ' (above the bar).' : ', ' + shortNum(gap) + ' short.'));
    if (!over) lines.push(months === Infinity ? 'Pace: no Shorts pace set.' : 'Pace: ' + shortNum(c.shortsMo) + ' views a month \u2014 est. ' + fmtMonthYear(estDate(months)) + ' (~' + fmtMonths(months) + ').');
    lines.push('Channel activity: ' + (active ? 'Active \u2014 ' + reasons.join('; ') + '.' : 'At risk \u2014 none of the three activity tests met.'));
    lines.push('Updated terms: accept in YouTube Studio by January 31, 2027.');
    lines.push('Rules: YouTube Help, read December 22, 2026. Planning estimate only.');
    lastSummary = lines.join('\n');
    $('ypp-copy').disabled = false;
  }

  /* ---------- main render ---------- */

  function updatePaceLine(raw) {
    var lfWeek = num(raw.lfWeek), lfViews = num(raw.lfViews), lfAvd = num(raw.lfAvd);
    var shWeek = num(raw.shWeek), shViews = num(raw.shViews);
    var hMo = (isFinite(lfWeek) && isFinite(lfViews) && isFinite(lfAvd)) ? lfWeek * lfViews * lfAvd * WEEKS_PER_MONTH / 60 : 0;
    var sMo = (isFinite(shWeek) && isFinite(shViews)) ? shWeek * shViews * WEEKS_PER_MONTH : 0;
    var el = $('ypp-pace-line');
    if (!el) return;
    if (hMo <= 0 && sMo <= 0) {
      el.textContent = 'Fill in uploads a week and average views to turn your plan into a monthly pace.';
      return;
    }
    var bits = [];
    if (hMo > 0) bits.push(group(Math.round(hMo)) + ' watch hours');
    if (sMo > 0) bits.push(shortNum(sMo) + ' Shorts views');
    el.textContent = '\u2248 ' + bits.join(' and ') + ' a month' + (sMo > 0 ? ' (' + group(Math.round(sMo / DAYS_PER_MONTH)) + ' Shorts views a day)' : '') + '.';
  }

  function updateRulesHint(raw) {
    var key = raw.rules === 'current' ? 'current' : 'next';
    var days = daysBetween(NOW, CHANGE_DATE);
    var el = $('ypp-rules-hint');
    if (!el) return;
    if (days > 0) {
      el.textContent = 'February 1, 2027 is ' + group(days) + (days === 1 ? ' day' : ' days') + ' away. ' +
        (key === 'next'
          ? 'New applicants then need 1,000 subscribers and 8,000 qualified watch hours or 20M Shorts views.'
          : 'Today\u2019s thresholds (4,000 hours or 10M Shorts views) apply only to applications before that date.');
    } else {
      el.textContent = key === 'next'
        ? 'The doubled thresholds have applied to new applicants since February 1, 2027.'
        : 'Today\u2019s thresholds ended on January 31, 2027 \u2014 kept here for reference.';
    }
  }

  function updateChips() {
    $$('.ypp-chip').forEach(function (btn) {
      var active = btn.getAttribute('data-active') === 'true';
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function clearResults(msg) {
    lastSummary = '';
    setHero('Soonest eligibility date', 'Waiting', 'gray', '\u2014', msg);
    setStat(1, '\u2014', 'enter your subscribers');
    setStat(2, '\u2014', 'last 365 days');
    setStat(3, '\u2014', 'last 90 days');
    setStat(4, '\u2014', 'add your upload pace');
    $('ypp-plan').hidden = false;
    $('ypp-partner-box').hidden = true;
    $('ypp-plan-list').innerHTML = '<li class="ypp-empty">Set a target date on the left to see the pace it needs.</li>';
    $('ypp-plan-badge').textContent = 'Target';
    $('ypp-plan-badge').className = 'badge gray';
    $('ypp-plan-date').textContent = '\u2014';
    $('ypp-plan-months').textContent = '';
    $('ypp-plan-note').hidden = true;
    $('ypp-copy').disabled = true;
    $('ypp-routes-sec').hidden = false;
    $('ypp-routes').innerHTML = '<p class="ypp-empty">Fill in your channel numbers on the left \u2014 or load the sample \u2014 to see all three routes side by side.</p>';
    $('ypp-horizon-sec').hidden = false;
    $('ypp-horizon-rows').innerHTML = '<tr><td colspan="3" class="ypp-empty">Enter your channel numbers to see what each deadline would take.</td></tr>';
  }

  function render() {
    var raw = readRaw();
    updateRulesHint(raw);
    updatePaceLine(raw);

    var ev = evaluate(raw);
    var errBox = $('ypp-invalid');

    if (ev.state === 'waiting') {
      errBox.hidden = true;
      errBox.textContent = '';
      clearResults('Enter your subscribers, qualified watch hours and Shorts views on the left \u2014 or load the sample \u2014 to see where your channel stands.');
      return;
    }
    if (ev.state === 'invalid') {
      errBox.textContent = ev.errors.join(' ');
      errBox.hidden = false;
      clearResults('Fix the highlighted inputs on the left to see your eligibility date.');
      $('ypp-hero-badge').textContent = 'Check inputs';
      return;
    }
    errBox.hidden = true;
    errBox.textContent = '';

    var c = ev.clean;

    if (c.partner) {
      buildPartner(c);
      // hide the entry-route sections for existing partners
      $('ypp-routes-sec').hidden = true;
      $('ypp-horizon-sec').hidden = true;
      return;
    }

    $('ypp-plan').hidden = false;
    $('ypp-partner-box').hidden = true;
    $('ypp-routes-sec').hidden = false;
    $('ypp-horizon-sec').hidden = false;

    var p = project(c);
    var T = p.T;
    var rulesCaption = c.rules === 'next' ? 'February 2027 rules' : 'today\u2019s rules';

    // Hero
    var eligible = p.longReached || p.shortsReached;
    if (eligible) {
      var parts = [];
      if (p.longReached) parts.push('1,000 subscribers and ' + group(T.hours) + ' qualified watch hours');
      if (p.shortsReached) parts.push('1,000 subscribers and ' + shortNum(T.shorts) + ' qualified Shorts views');
      setHero('Your status \u00b7 ' + rulesCaption, 'Eligible', 'green', 'Ready to apply',
        'You meet the threshold (' + parts.join(' or ') + '). Apply in YouTube Studio \u2192 Earn \u2014 review usually takes about a month, and meeting the threshold gets your channel into the queue, not automatically into the program.');
    } else if (p.best) {
      var bestName = p.best === 'long' ? 'long-form' : 'Shorts';
      var otherName = p.best === 'long' ? 'Shorts' : 'long-form';
      var otherMonths = p.best === 'long' ? p.shortsMonths : p.longMonths;
      var dateTxt = fmtMonthYear(estDate(p.bestMonths));

      var subPart;
      if (p.subsGap <= 0) subPart = 'subscribers met';
      else if (c.subsMo > 0) subPart = 'subscribers +' + group(c.subsMo) + ' a month, ' + group(Math.ceil(p.subsGap)) + ' to go';
      else subPart = group(Math.ceil(p.subsGap)) + ' subscribers to go (no pace set)';

      var metricPart;
      if (p.best === 'long') {
        metricPart = p.hoursGap <= 0 ? 'watch hours met'
          : (c.hoursMo > 0 ? 'watch hours +' + group(Math.round(c.hoursMo)) + ' a month, ' + group(Math.ceil(p.hoursGap)) + ' to go'
            : group(Math.ceil(p.hoursGap)) + ' watch hours to go (no pace set)');
      } else {
        metricPart = p.shortsGap <= 0 ? 'Shorts views met'
          : (c.shortsMo > 0 ? 'Shorts views +' + shortNum(c.shortsMo) + ' a month, ' + shortNum(p.shortsGap) + ' to go'
            : shortNum(p.shortsGap) + ' Shorts views to go (no pace set)');
      }

      var otherTxt = otherMonths === Infinity
        ? 'The ' + otherName + ' route has no pace set yet.'
        : 'The ' + otherName + ' route would take about ' + fmtMonths(otherMonths) + ' (' + fmtMonthYear(estDate(otherMonths)) + ').';

      setHero('Soonest eligibility date \u00b7 ' + rulesCaption, (p.best === 'long' ? 'Long-form' : 'Shorts') + ' route', 'green',
        dateTxt,
        'About ' + fmtMonths(p.bestMonths) + ' at your current pace. ' + subPart.charAt(0).toUpperCase() + subPart.slice(1) + '; ' + metricPart + '. ' + otherTxt);

      // Stats
      setStat(1, p.subsGap <= 0 ? 'Met' : group(Math.ceil(p.subsGap)),
        (p.subsGap <= 0 ? '' : 'to go \u00b7 ') + group(c.subs) + ' of ' + group(T.sub) + (c.subsMo > 0 ? ' \u00b7 +' + group(c.subsMo) + ' a month' : ''));
      setStat(2, p.hoursGap <= 0 ? 'Met' : group(Math.ceil(p.hoursGap)) + ' h',
        (p.hoursGap <= 0 ? '' : 'to go \u00b7 ') + group(Math.round(c.hours)) + ' of ' + group(T.hours) + (c.hoursMo > 0 ? ' \u00b7 +' + group(Math.round(c.hoursMo)) + ' h a month' : ''));
      setStat(3, p.shortsGap <= 0 ? 'Met' : shortNum(p.shortsGap),
        (p.shortsGap <= 0 ? '' : 'to go \u00b7 ') + shortNum(c.shorts) + ' of ' + shortNum(T.shorts) + (c.shortsMo > 0 ? ' \u00b7 +' + shortNum(c.shortsMo) + ' a month' : ''));
      setStat(4, fmtMonths(p.bestMonths), 'est. ' + dateTxt + ' via ' + bestName);
    } else {
      setHero('Soonest eligibility date \u00b7 ' + rulesCaption, 'No pace yet', 'gray', '\u2014',
        'Add how many long-form videos and Shorts you post each week, with their average views, to project a date \u2014 or use the target planner below to see the pace a deadline would need.');
      setStat(1, p.subsGap <= 0 ? 'Met' : group(Math.ceil(p.subsGap)), (p.subsGap <= 0 ? '' : 'to go \u00b7 ') + group(c.subs) + ' of ' + group(T.sub));
      setStat(2, p.hoursGap <= 0 ? 'Met' : group(Math.ceil(p.hoursGap)) + ' h', (p.hoursGap <= 0 ? '' : 'to go \u00b7 ') + group(Math.round(c.hours)) + ' of ' + group(T.hours));
      setStat(3, p.shortsGap <= 0 ? 'Met' : shortNum(p.shortsGap), (p.shortsGap <= 0 ? '' : 'to go \u00b7 ') + shortNum(c.shorts) + ' of ' + shortNum(T.shorts));
      setStat(4, '\u2014', 'add your upload pace');
    }

    if (eligible) {
      setStat(1, 'Met', group(c.subs) + ' of ' + group(T.sub) + ' subscribers');
      setStat(2, p.hoursGap <= 0 ? 'Met' : group(Math.ceil(p.hoursGap)) + ' h', (p.hoursGap <= 0 ? '' : 'to go \u00b7 ') + group(Math.round(c.hours)) + ' of ' + group(T.hours) + (c.hoursMo > 0 ? ' \u00b7 +' + group(Math.round(c.hoursMo)) + ' h a month' : ''));
      setStat(3, p.shortsGap <= 0 ? 'Met' : shortNum(p.shortsGap), (p.shortsGap <= 0 ? '' : 'to go \u00b7 ') + shortNum(c.shorts) + ' of ' + shortNum(T.shorts) + (c.shortsMo > 0 ? ' \u00b7 +' + shortNum(c.shortsMo) + ' a month' : ''));
      setStat(4, 'Now', 'meets the ' + (c.rules === 'next' ? 'February 2027' : 'current') + ' threshold');
    }

    // Planner
    buildPlanner(c, p);

    // Routes
    var bestClass = eligible ? '' : (p.best === 'long' ? ' is-best' : '');
    var longBars =
      barHtml('Subscribers', c.subs, T.sub, group(c.subs), group(T.sub)) +
      barHtml('Qualified watch hours', c.hours, T.hours, group(Math.round(c.hours)), group(T.hours));
    var shortsBars =
      barHtml('Subscribers', c.subs, T.sub, group(c.subs), group(T.sub)) +
      barHtml('Qualified Shorts views (90 d)', c.shorts, T.shorts, shortNum(c.shorts), shortNum(T.shorts));
    var lowerBars =
      barHtml('Subscribers', c.subs, LOWER.sub, group(c.subs), group(LOWER.sub)) +
      barHtml('Public uploads (90 d)', c.uploads, LOWER.uploads, group(c.uploads), group(LOWER.uploads)) +
      barHtml('Watch hours (either)', c.hours, LOWER.hours, group(Math.round(c.hours)), group(LOWER.hours)) +
      barHtml('Shorts views (either)', c.shorts, LOWER.shorts, shortNum(c.shorts), shortNum(LOWER.shorts));

    var longBadge, longBadgeClass, longFoot;
    if (p.longReached) { longBadge = 'Reached'; longBadgeClass = 'green'; longFoot = 'Meets the threshold \u2014 apply in YouTube Studio \u2192 Earn.'; }
    else if (isFinite(p.longMonths)) { longBadge = p.best === 'long' ? 'Soonest' : 'On track'; longBadgeClass = p.best === 'long' ? 'green' : 'gray'; longFoot = 'Est. ' + fmtMonthYear(estDate(p.longMonths)) + ' \u00b7 about ' + fmtMonths(p.longMonths) + ' at your current pace.'; }
    else { longBadge = 'No pace'; longBadgeClass = 'gray'; longFoot = c.hoursMo > 0 || p.hoursGap <= 0 ? (p.subsGap > 0 && c.subsMo <= 0 ? 'Subscribers are not growing yet.' : 'Add a long-form cadence.') : 'Add long-form videos a week and average views to project this route.'; }

    var shortsBadge, shortsBadgeClass, shortsFoot;
    if (p.shortsReached) { shortsBadge = 'Reached'; shortsBadgeClass = 'green'; shortsFoot = 'Meets the threshold \u2014 apply in YouTube Studio \u2192 Earn.'; }
    else if (isFinite(p.shortsMonths)) { shortsBadge = p.best === 'shorts' ? 'Soonest' : 'On track'; shortsBadgeClass = p.best === 'shorts' ? 'green' : 'gray'; shortsFoot = 'Est. ' + fmtMonthYear(estDate(p.shortsMonths)) + ' \u00b7 about ' + fmtMonths(p.shortsMonths) + ' at your current pace.'; }
    else { shortsBadge = 'No pace'; shortsBadgeClass = 'gray'; shortsFoot = c.shortsMo > 0 || p.shortsGap <= 0 ? (p.subsGap > 0 && c.subsMo <= 0 ? 'Subscribers are not growing yet.' : 'Add a Shorts cadence.') : 'Add Shorts a week and average views to project this route.'; }

    var lowerBadge, lowerBadgeClass, lowerFoot;
    if (p.lowerReached) { lowerBadge = 'Reached'; lowerBadgeClass = 'green'; lowerFoot = 'Unlocks memberships, Super Chat, Super Stickers, Super Thanks and Shopping \u2014 not ad revenue.'; }
    else if (c.uploads < LOWER.uploads) { lowerBadge = 'Uploads first'; lowerBadgeClass = 'gray'; lowerFoot = 'Needs ' + group(LOWER.uploads - c.uploads) + ' more public upload' + (LOWER.uploads - c.uploads === 1 ? '' : 's') + ' in the last 90 days. Fan funding and Shopping do not include watch-page or Shorts Feed ads.'; }
    else if (isFinite(p.lowerMonths)) { lowerBadge = 'On track'; lowerBadgeClass = 'gray'; lowerFoot = 'Est. ' + fmtMonthYear(estDate(p.lowerMonths)) + ' \u00b7 about ' + fmtMonths(p.lowerMonths) + ' via ' + (p.lowerMetricName === 'long' ? 'watch hours' : 'Shorts views') + '. Fan funding and Shopping only \u2014 not ad revenue.'; }
    else { lowerBadge = 'No pace'; lowerBadgeClass = 'gray'; lowerFoot = 'Unlocks fan funding and Shopping only \u2014 ad revenue still needs 1,000 subscribers and the full threshold.'; }

    $('ypp-routes').innerHTML =
      routeCard({
        title: 'Long-form route', req: '1,000 subscribers + ' + group(T.hours) + ' qualified watch hours ' + T.window,
        badge: longBadge, badgeClass: longBadgeClass, bars: longBars, foot: longFoot, best: p.best === 'long'
      }) +
      routeCard({
        title: 'Shorts route', req: '1,000 subscribers + ' + shortNum(T.shorts) + ' qualified Shorts views in the last 90 days',
        badge: shortsBadge, badgeClass: shortsBadgeClass, bars: shortsBars, foot: shortsFoot, best: p.best === 'shorts'
      }) +
      routeCard({
        title: 'Fan funding & Shopping', req: '500 subscribers + 3 public uploads in 90 days + either 3,000 watch hours or 3M Shorts views (unchanged by the 2027 update)',
        badge: lowerBadge, badgeClass: lowerBadgeClass, bars: lowerBars, foot: lowerFoot, best: false
      });

    // Horizon table — Feb 1, 2027 row uses today's thresholds, later rows the 2027 thresholds
    var rows = [];
    var changeDays = daysBetween(NOW, CHANGE_DATE);
    if (changeDays > 0) {
      rows.push(horizonHtml('Feb 1, 2027', 'in ' + group(changeDays) + (changeDays === 1 ? ' day' : ' days') + ' \u00b7 today\u2019s rules', changeDays, RULES.current, c));
    }
    [3, 6, 12, 18, 24].forEach(function (n) {
      var d = addMonths(NOW, n);
      var days = daysBetween(NOW, d);
      rows.push(horizonHtml(fmtDate(d), 'in ' + group(days) + ' days \u00b7 2027 rules', days, RULES.next, c));
    });
    $('ypp-horizon-rows').innerHTML = rows.join('');

    // Copy summary
    lastSummary = summaryText(c, p);
    $('ypp-copy').disabled = false;
  }

  function horizonHtml(label, sub, days, T, c) {
    var months = days / DAYS_PER_MONTH;
    var hGap = Math.max(0, T.hours - c.hours);
    var sGap = Math.max(0, T.shorts - c.shorts);
    var subGap = Math.max(0, T.sub - c.subs);
    var reqHoursMo = hGap / months;
    var reqViewsDay = sGap / days;
    var reqSubsMo = subGap / months;
    var lfPerMonth = c.lfWeek * WEEKS_PER_MONTH;
    var perVideo = (lfPerMonth * c.lfAvd) > 0 ? reqHoursMo * 60 / (lfPerMonth * c.lfAvd) : null;
    var perShort = c.shWeek > 0 ? reqViewsDay * 7 / c.shWeek : null;

    var subsCell = subGap <= 0 ? 'subscribers met' : '+' + group(Math.ceil(reqSubsMo)) + ' subscribers / mo';
    var longCell, longSub;
    if (hGap <= 0) { longCell = 'Met'; longSub = group(Math.round(c.hours)) + ' of ' + group(T.hours) + ' h'; }
    else {
      longCell = group(Math.ceil(reqHoursMo)) + ' h / mo';
      longSub = perVideo === null ? 'add cadence for views / video' : '\u2248 ' + shortNum(perVideo) + ' views per long-form video';
    }
    var shortsCell, shortsSub;
    if (sGap <= 0) { shortsCell = 'Met'; shortsSub = shortNum(c.shorts) + ' of ' + shortNum(T.shorts) + ' views'; }
    else {
      shortsCell = group(Math.ceil(reqViewsDay)) + ' / day';
      shortsSub = perShort === null ? 'add Shorts cadence for views / Short' : '\u2248 ' + shortNum(perShort) + ' views per Short';
    }

    return '<tr>' +
      '<td><strong>' + label + '</strong><span class="ypp-sub">' + sub + '</span><span class="ypp-sub">' + subsCell + '</span></td>' +
      '<td><span>' + longCell + '</span><span class="ypp-sub">' + longSub + '</span></td>' +
      '<td><span>' + shortsCell + '</span><span class="ypp-sub">' + shortsSub + '</span></td>' +
      '</tr>';
  }

  function summaryText(c, p) {
    var T = p.T;
    var L = [];
    L.push('YouTube Partner Program check (' + (c.rules === 'next' ? '2027 rules' : 'today\u2019s rules') + ', ' + fmtDate(NOW) + ')');
    L.push('Channel: ' + group(c.subs) + ' subscribers \u00b7 ' + group(Math.round(c.hours)) + ' qualified watch hours (365 d) \u00b7 ' + shortNum(c.shorts) + ' qualified Shorts views (90 d) \u00b7 ' + group(c.uploads) + ' uploads (90 d)');
    L.push('Thresholds: ' + group(T.sub) + ' subscribers + ' + group(T.hours) + ' watch hours ' + T.window + ' or ' + shortNum(T.shorts) + ' Shorts views in the last 90 days');
    L.push('Gaps: ' + (p.subsGap <= 0 ? 'subscribers met' : group(Math.ceil(p.subsGap)) + ' subscribers') + ' \u00b7 ' + (p.hoursGap <= 0 ? 'hours met' : group(Math.ceil(p.hoursGap)) + ' watch hours') + ' \u00b7 ' + (p.shortsGap <= 0 ? 'Shorts met' : shortNum(p.shortsGap) + ' Shorts views'));
    if (c.subsMo > 0 || c.hoursMo > 0 || c.shortsMo > 0) {
      L.push('Pace: +' + group(c.subsMo) + ' subscribers, +' + group(Math.round(c.hoursMo)) + ' watch hours, +' + shortNum(c.shortsMo) + ' Shorts views a month');
    }
    if (p.longReached || p.shortsReached) {
      L.push('Status: eligible to apply (' + (p.longReached ? 'long-form' : 'Shorts') + ' threshold met).');
    } else if (p.best) {
      L.push('Soonest route: ' + (p.best === 'long' ? 'long-form' : 'Shorts') + ' \u2014 est. ' + fmtMonthYear(estDate(p.bestMonths)) + ' (~' + fmtMonths(p.bestMonths) + ').');
    } else {
      L.push('Soonest route: no pace set.');
    }
    if (c.targetDays > 0 && !(c.rules === 'next' && c.target < CHANGE_DATE)) {
      var months = c.targetMonths;
      L.push('Target ' + fmtDate(c.target) + ' (' + group(c.targetDays) + ' days): ' + group(Math.ceil(p.hoursGap / months)) + ' watch hours / mo and ' + group(Math.ceil(p.subsGap / months)) + ' subscribers / mo, or ' + group(Math.ceil(p.shortsGap / c.targetDays)) + ' Shorts views / day.');
    }
    L.push('Rules: YouTube Help, read December 22, 2026. Planning estimate only.');
    return L.join('\n');
  }

  /* ---------- wiring ---------- */

  function setTargetFromDate(d) {
    $('ypp-target').value = toDateInput(d);
    render();
  }

  function markChip(btn) {
    $$('.ypp-chip').forEach(function (b) { b.setAttribute('data-active', 'false'); });
    if (btn) btn.setAttribute('data-active', 'true');
    updateChips();
  }

  function setSample() {
    $('ypp-partner').checked = false;
    $('ypp-rules').value = 'next';
    $('ypp-subs').value = '640';
    $('ypp-hours').value = '1850';
    $('ypp-shorts').value = '1200000';
    $('ypp-uploads').value = '18';
    $('ypp-subs-mo').value = '45';
    $('ypp-lf-week').value = '1';
    $('ypp-lf-views').value = '1500';
    $('ypp-lf-avd').value = '3';
    $('ypp-sh-week').value = '3';
    $('ypp-sh-views').value = '5000';
    $('ypp-target').value = toDateInput(addMonths(NOW, 12));
    markChip($$('.ypp-chip').filter(function (b) { return b.getAttribute('data-months') === '12'; })[0]);
    render();
  }

  function clearAll() {
    $('ypp-partner').checked = false;
    $('ypp-rules').value = 'next';
    ['ypp-subs', 'ypp-hours', 'ypp-shorts', 'ypp-uploads', 'ypp-subs-mo',
      'ypp-lf-week', 'ypp-lf-views', 'ypp-lf-avd', 'ypp-sh-week', 'ypp-sh-views'].forEach(function (id) {
      $(id).value = '';
    });
    $('ypp-target').value = toDateInput(addMonths(NOW, 12));
    markChip($$('.ypp-chip').filter(function (b) { return b.getAttribute('data-months') === '12'; })[0]);
    render();
  }

  function init() {
    if (!$('ypp-subs')) return;
    if (!$('ypp-target').value) $('ypp-target').value = toDateInput(addMonths(NOW, 12));

    $$('.ypp-shell input, .ypp-shell select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    $$('.ypp-chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var change = btn.getAttribute('data-target') === 'change';
        var months = parseInt(btn.getAttribute('data-months') || '0', 10);
        var d = change ? new Date(2027, 1, 1) : addMonths(NOW, months);
        markChip(btn);
        setTargetFromDate(d);
      });
    });

    $('ypp-target').addEventListener('change', function () {
      markChip(null);
      render();
    });
    $('ypp-sample').addEventListener('click', setSample);
    $('ypp-clear').addEventListener('click', clearAll);
    $('ypp-copy').addEventListener('click', function () {
      if (!lastSummary) return;
      window.cfCopy(lastSummary, this, 'Copy summary');
    });

    updateChips();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
