/* CreatorFlow Tools — Chapter timestamp formatter & validator
   Parses messy timestamp lists, cleans them, checks YouTube / Spotify / Apple rules
   and builds paste-ready chapter blocks. Everything runs in the browser. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'Intro (0:00)',
    '0:12 What a chapter actually is',
    '2:31 \u2013 The $0.03 clip',
    '[3:05] Kling vs Flow, line by line',
    '7:15 outro',
    '5:02 The catch nobody mentions',
    '5:06 Pipeline notes',
    '00:04:47 \u2014 Where the money goes',
    'Thanks for watching \u2014 full notes on the blog'
  ].join('\n');

  var TAB_IDS = { youtube: 'ct-tab-youtube', spotify: 'ct-tab-spotify', apple: 'ct-tab-apple', markdown: 'ct-tab-markdown', csv: 'ct-tab-csv' };

  var state = { outputs: {}, tab: 'youtube', chapters: [] };

  /* ---------- time helpers ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function clock(sec, style, padMin) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (style === 'hms' || (style === 'auto' && h > 0)) {
      return (padMin ? pad2(h) : String(h)) + ':' + pad2(m) + ':' + pad2(s);
    }
    if (style === 'mmss') return pad2(m + h * 60) + ':' + pad2(s);
    return (padMin ? pad2(m) : String(m)) + ':' + pad2(s);
  }

  function parseClockToken(tok) {
    var m = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/.exec(tok);
    if (!m) return null;
    var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
    if (m[3] === undefined) { if (b > 59) return null; return a * 60 + b; }
    var c = parseInt(m[3], 10);
    if (b > 59 || c > 59) return null;
    return a * 3600 + b * 60 + c;
  }

  function parseDuration(raw) {
    var t = String(raw || '').trim();
    if (!t) return null;
    var c = parseClockToken(t);
    if (c !== null) return c;
    if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t));
    var u = /^(?:(\d{1,2})\s*h(?:r|rs|our|ours)?)?\s*(?:(\d{1,3})\s*m(?:in|ins|inute|inutes)?)?\s*(?:(\d{1,2})\s*s(?:ec|ecs|econd|econds)?)?$/i.exec(t);
    if (u && (u[1] || u[2] || u[3])) {
      return (u[1] ? parseInt(u[1], 10) * 3600 : 0) + (u[2] ? parseInt(u[2], 10) * 60 : 0) + (u[3] ? parseInt(u[3], 10) : 0);
    }
    return null;
  }

  /* ---------- parsing ---------- */

  var RE_LEAD_COLON = /^[\s\u00a0\-–—•·*+>#|]*[\[\(（【]?\s*(\d{1,3})\s*:\s*(\d{1,2})(?:\s*:\s*(\d{1,2}))?\s*[\]\)）】]?(?=$|[\s\-–—:|·•>])/;
  var RE_LEAD_UNIT = /^[\s\u00a0\-–—•·*+>#|]*[\[\(]?((?:\d{1,2}\s*(?:h|hr|hrs|hour|hours)\s*)?(?:\d{1,3}\s*(?:m|min|mins|minute|minutes)\s*)?(?:\d{1,2}\s*(?:s|sec|secs|second|seconds)\s*)?)[\]\)]?(?=$|[\s\-–—:|·•>])/i;
  var RE_TAIL_COLON = /(?:^|[\s\-–—:|•·\(\[–])\s*(\d{1,3}:\d{1,2}(?::\d{1,2})?)\s*[\)\]]?\s*$/;

  function tidyTitle(t) {
    return String(t || '')
      .replace(/^[\s\-–—:|·•>–]+/, '')
      .replace(/[\s\-–—:|·•]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function stripNumbering(t) {
    return t.replace(/^(?:#?\d{1,2}\s*[\.\)]\s*|\d{1,2}\s*[-–—]\s*)/, '').trim();
  }

  function parseLine(raw, opts) {
    var line = String(raw).replace(/\u00a0/g, ' ').trim();
    if (!line) return null;

    var m = RE_LEAD_COLON.exec(line);
    if (m) {
      var secA = m[3] === undefined
        ? parseClockToken(m[1] + ':' + m[2])
        : parseClockToken(m[1] + ':' + m[2] + ':' + m[3]);
      if (secA !== null) {
        var titleA = tidyTitle(line.slice(m[0].length));
        if (opts.stripNum) titleA = stripNumbering(titleA);
        return { sec: secA, title: titleA };
      }
    }

    var u = RE_LEAD_UNIT.exec(line);
    if (u && u[1] && /\d/.test(u[1]) && /[a-z]/i.test(u[1])) {
      var token = u[1];
      var h = /(\d{1,2})\s*(?:h|hr|hrs|hour|hours)/i.exec(token);
      var mi = /(\d{1,3})\s*(?:m|min|mins|minute|minutes)/i.exec(token);
      var se = /(\d{1,2})\s*(?:s|sec|secs|second|seconds)/i.exec(token);
      var secB = (h ? parseInt(h[1], 10) * 3600 : 0) + (mi ? parseInt(mi[1], 10) * 60 : 0) + (se ? parseInt(se[1], 10) : 0);
      if (secB > 0 || (h || mi || se)) {
        var titleB = tidyTitle(line.slice(u[0].length));
        if (opts.stripNum) titleB = stripNumbering(titleB);
        return { sec: secB, title: titleB };
      }
    }

    var tail = RE_TAIL_COLON.exec(line);
    if (tail) {
      var secC = parseClockToken(tail[1]);
      if (secC !== null) {
        var titleC = tidyTitle(line.slice(0, tail.index));
        if (opts.stripNum) titleC = stripNumbering(titleC);
        return { sec: secC, title: titleC };
      }
    }

    return { untimed: line };
  }

  /* ---------- validation ---------- */

  function effectiveDuration(list, typedDur) {
    var last = list.length ? list[list.length - 1].sec : 0;
    if (typedDur !== null && typedDur > last) return typedDur;
    return null;
  }

  function gapsOf(list, dur) {
    return list.map(function (c, i) {
      var g = null;
      if (i < list.length - 1) g = list[i + 1].sec - c.sec;
      else if (dur !== null) g = dur - c.sec;
      return g !== null && g >= 0 ? g : null;
    });
  }

  function hasEmoji(s) {
    try { return /\p{Extended_Pictographic}/u.test(s); } catch (e) { return /[\u203c-\u3299\uD83C-\uDBFF]/.test(s); }
  }

  function hasHtml(s) { return /<\/?[a-z][^>]*>/i.test(s); }

  function buildChecks(list, dur) {
    var n = list.length;
    if (!n) {
      function idle(label) { return { status: 'idle', label: label, note: 'No chapters parsed yet.' }; }
      var ytIdle = [idle('At least three chapters'), idle('The first timestamp is 0:00'), idle('Ascending order'), idle('At least 10 seconds per chapter'), idle('Every timestamp has a title')];
      var spIdle = [idle('At least three chapters'), idle('The first chapter is 00:00'), idle('30 seconds between start times'), idle('Plain-text titles'), idle('Titles under 40 characters')];
      var apIdle = [idle('At least three chapters'), idle('The first chapter is 00:00:00'), idle('Two minutes or more each'), idle('No more than six chapters an hour'), idle('Titles under 45 characters, fewer than five words')];
      return { yt: ytIdle, sp: spIdle, ap: apIdle, gaps: [], minGap: null, below10: 0, below30: 0, runtime: 0, perHour: 0, fixes: 0 };
    }
    var gaps = gapsOf(list, dur);
    var known = gaps.filter(function (g) { return g !== null; });
    var minGap = known.length ? Math.min.apply(null, known) : null;
    var first = n ? list[0].sec : null;
    var last = n ? list[list.length - 1].sec : 0;
    var runtime = dur !== null ? dur : last;

    function countBelow(limit) {
      return gaps.filter(function (g) { return g !== null && g < limit; }).length;
    }
    var below10 = countBelow(10), below30 = countBelow(30), below120 = countBelow(120);
    var untitled = list.filter(function (c) { return !c.title; }).length;
    var emojiTitles = list.filter(function (c) { return hasEmoji(c.title) || hasHtml(c.title); }).length;
    var longSpotify = list.filter(function (c) { return c.title.length > 40; }).length;
    var longApple = list.filter(function (c) { return c.title.length > 45 || c.title.split(/\s+/).filter(Boolean).length >= 5; }).length;
    var hours = runtime > 0 ? runtime / 3600 : 0;
    var perHour = hours > 0 ? n / hours : 0;

    var yt = [
      {
        status: n >= 3 ? 'pass' : 'fix',
        label: 'At least three chapters',
        note: n >= 3 ? n + ' timestamps listed.' : 'YouTube draws nothing for two or fewer timestamps.'
      },
      {
        status: n && first === 0 ? 'pass' : 'fix',
        label: 'The first timestamp is 0:00',
        note: !n ? 'No chapters parsed yet.'
          : first === 0 ? 'Starts at the very beginning.'
            : 'Yours starts at ' + clock(first, 'auto', false) + '. A list that starts later is ignored.'
      },
      {
        status: n && !list.some(function (c, i) { return i && c.sec < list[i - 1].sec; }) ? 'pass' : 'fix',
        label: 'Ascending order',
        note: !list.some(function (c, i) { return i && c.sec < list[i - 1].sec; })
          ? 'Every line is in time order.'
          : (state.sorted ? 'Out-of-order lines were re-sorted for the block below.' : 'A timestamp starts before the one above it. Sort the list, or YouTube ignores the block.')
      },
      {
        status: n === 0 ? 'idle' : below10 === 0 ? 'pass' : 'fix',
        label: 'At least 10 seconds per chapter',
        note: n === 0 ? 'No chapters parsed yet.'
          : below10 === 0
            ? (gaps[gaps.length - 1] === null ? 'Every gap is 10 seconds or more — add the runtime to check the last chapter too.' : 'Every chapter is 10 seconds or longer.')
            : below10 + ' chapter' + (below10 > 1 ? 's are' : ' is') + ' shorter than 10 seconds.'
      },
      {
        status: n === 0 ? 'idle' : untitled === 0 ? 'pass' : 'fix',
        label: 'Every timestamp has a title',
        note: untitled === 0 ? 'All titled.' : untitled + ' line' + (untitled > 1 ? 's have' : ' has') + ' no title after the timestamp.'
      }
    ];

    var sp = [
      { status: n >= 3 ? 'pass' : 'fix', label: 'At least three chapters', note: n >= 3 ? n + ' chapters.' : 'Spotify needs three or more.' },
      { status: n && first === 0 ? 'pass' : 'fix', label: 'The first chapter is 00:00', note: n && first === 0 ? 'Starts at 00:00.' : 'Start the first chapter at 00:00.' },
      {
        status: n === 0 ? 'idle' : below30 === 0 ? 'pass' : 'watch',
        label: '30 seconds between start times',
        note: n === 0 ? 'No chapters parsed yet.'
          : below30 === 0 ? 'All start times are 30 seconds or more apart.'
            : below30 + ' chapter' + (below30 > 1 ? 's sit' : ' sits') + ' closer than 30 seconds to the next one. Spotify\'s own editor refuses that.'
      },
      {
        status: n === 0 ? 'idle' : emojiTitles === 0 ? 'pass' : 'fix',
        label: 'Plain-text titles',
        note: n === 0 ? 'No chapters parsed yet.'
          : emojiTitles === 0 ? 'No emoji or HTML in the titles.' : emojiTitles + ' title' + (emojiTitles > 1 ? 's contain' : ' contains') + ' emoji or HTML. Spotify strips or ignores those.'
      },
      {
        status: n === 0 ? 'idle' : longSpotify === 0 ? 'pass' : 'watch',
        label: 'Titles under 40 characters',
        note: n === 0 ? 'No chapters parsed yet.' : longSpotify === 0 ? 'All titles are short enough to read in a player.' : longSpotify + ' title' + (longSpotify > 1 ? 's are' : ' is') + ' longer than 40 characters.'
      }
    ];

    var ap = [
      { status: n >= 3 ? 'pass' : 'fix', label: 'At least three chapters', note: n >= 3 ? n + ' chapters.' : 'Apple asks for three or more.' },
      { status: n && first === 0 ? 'pass' : 'fix', label: 'The first chapter is 00:00:00', note: n && first === 0 ? 'Starts at 00:00:00.' : 'Start the first chapter at 00:00:00.' },
      {
        status: n === 0 ? 'idle' : below120 === 0 ? 'pass' : 'watch',
        label: 'Two minutes or more each',
        note: n === 0 ? 'No chapters parsed yet.'
          : below120 === 0 ? 'Every chapter lasts two minutes or more.'
            : below120 + ' chapter' + (below120 > 1 ? 's are' : ' is') + ' under two minutes — Apple\'s guide calls that too short to be useful.'
      },
      {
        status: n === 0 ? 'idle' : perHour <= 6 ? 'pass' : 'watch',
        label: 'No more than six chapters an hour',
        note: n === 0 ? 'No chapters parsed yet.'
          : perHour <= 6 ? perHour.toFixed(1) + ' chapters per hour.'
            : perHour.toFixed(1) + ' chapters per hour. Apple suggests six at most.'
      },
      {
        status: n === 0 ? 'idle' : longApple === 0 ? 'pass' : 'watch',
        label: 'Titles under 45 characters, fewer than five words',
        note: n === 0 ? 'No chapters parsed yet.' : longApple === 0 ? 'All titles fit Apple\'s guidance.' : longApple + ' title' + (longApple > 1 ? 's run' : ' runs') + ' long for Apple\'s guidance.'
      }
    ];

    return { yt: yt, sp: sp, ap: ap, gaps: gaps, minGap: minGap, below10: below10, below30: below30, runtime: runtime, perHour: perHour, fixes: yt.filter(function (c) { return c.status === 'fix'; }).length };
  }

  /* ---------- rendering ---------- */

  function readOpts() {
    return {
      style: $('ct-style') ? $('ct-style').value : 'auto',
      sep: ($('ct-sep') && $('ct-sep').value) || ' ',
      sort: $('ct-sort') ? $('ct-sort').checked : true,
      addZero: $('ct-zero') ? $('ct-zero').checked : true,
      stripNum: $('ct-stripnum') ? $('ct-stripnum').checked : false
    };
  }

  function emptyState() {
    var texts = {
      'ct-hero-v': '\u2014',
      'ct-hero-sub': 'Paste a list of timestamps on the left — one per line, any of the formats below — and the clean block appears here.',
      'ct-hero-badge': 'Waiting'
    };
    Object.keys(texts).forEach(function (id) { if ($(id)) $(id).textContent = texts[id]; });
    if ($('ct-hero-badge')) $('ct-hero-badge').className = 'badge gray';
  }

  function render() {
    var opts = readOpts();
    var text = $('ct-input') ? $('ct-input').value : '';
    var parsed = { chapters: [], untimed: [] };
    text.split(/\n/).forEach(function (line) {
      var r = parseLine(line, opts);
      if (!r) return;
      if (r.untimed !== undefined) parsed.untimed.push(r.untimed);
      else parsed.chapters.push(r);
    });

    var list = parsed.chapters.slice();
    var seen = {}, dupes = 0;
    list = list.filter(function (c) {
      if (seen[c.sec]) { dupes++; return false; }
      seen[c.sec] = 1;
      return true;
    });

    state.outOfOrder = false;
    for (var i = 1; i < list.length; i++) if (list[i].sec < list[i - 1].sec) state.outOfOrder = true;
    state.sorted = opts.sort;
    if (opts.sort) list.sort(function (a, b) { return a.sec - b.sec; });

    var addedZero = false;
    if (opts.addZero && list.length && list[0].sec !== 0) {
      list.unshift({ sec: 0, title: 'Intro', auto: true });
      addedZero = true;
    }

    var typedDur = parseDuration($('ct-duration') ? $('ct-duration').value : '');
    var dur = effectiveDuration(list, typedDur);
    var checks = buildChecks(list, dur);
    state.chapters = list;

    // hero
    if (!list.length) {
      emptyState();
    } else {
      $('ct-hero-v').textContent = String(list.length);
      var badge = $('ct-hero-badge');
      badge.textContent = checks.fixes === 0 ? 'Ready for YouTube' : checks.fixes + ' fix' + (checks.fixes > 1 ? 'es' : '');
      badge.className = 'badge ' + (checks.fixes === 0 ? 'green' : 'red');
      var shortest = checks.minGap === null ? null : checks.minGap;
      var bits = [];
      bits.push(list.length + ' chapter' + (list.length > 1 ? 's' : '') + ' from ' + (parsed.untimed.length + parsed.chapters.length) + ' line' + (parsed.untimed.length + parsed.chapters.length > 1 ? 's' : ''));
      bits.push('starting at ' + clock(list[0].sec, 'auto', false));
      if (shortest !== null) bits.push('shortest chapter ' + (shortest < 60 ? shortest + 's' : clock(shortest, 'auto', false)));
      if (addedZero) bits.push('a 0:00 chapter was added');
      if (dur === null) bits.push('add the runtime to check the last chapter');
      $('ct-hero-sub').textContent = bits.join(' \u00b7 ') + '.';
    }

    // stats
    var lastSec = list.length ? list[list.length - 1].sec : null;
    if ($('ct-st1-v')) $('ct-st1-v').textContent = list.length ? String(list.length) : '\u2014';
    if ($('ct-st1-s')) $('ct-st1-s').textContent = parsed.untimed.length ? parsed.untimed.length + ' untimed line' + (parsed.untimed.length > 1 ? 's' : '') + ' left out' : 'every line had a timestamp';
    if ($('ct-st2-v')) $('ct-st2-v').textContent = list.length ? (dur !== null ? clock(dur, 'auto', false) : clock(lastSec, 'auto', false)) : '\u2014';
    if ($('ct-st2-s')) $('ct-st2-s').textContent = dur !== null ? 'runtime you entered' : 'last timestamp — enter the runtime for the full length';
    if ($('ct-st3-v')) $('ct-st3-v').textContent = checks.minGap === null ? '\u2014' : (checks.minGap < 60 ? checks.minGap + 's' : clock(checks.minGap, 'auto', false));
    if ($('ct-st3-s')) $('ct-st3-s').textContent = checks.minGap === null ? 'no chapter length known yet' : 'YouTube needs 10s, Spotify 30s between starts';
    if ($('ct-st4-v')) $('ct-st4-v').textContent = list.length ? String(dupes + parsed.untimed.length) : '\u2014';
    if ($('ct-st4-s')) $('ct-st4-s').textContent = dupes ? dupes + ' duplicate start' + (dupes > 1 ? 's' : '') + ' removed' : 'lines not used in the block';

    // checks
    renderChecks('ct-checks-yt', checks.yt);
    renderChecks('ct-checks-sp', checks.sp);
    renderChecks('ct-checks-ap', checks.ap);
    ['yt', 'sp', 'ap'].forEach(function (k) {
      var el = $('ct-verdict-' + k);
      if (!el) return;
      var arr = checks[k];
      var fixes = arr.filter(function (c) { return c.status === 'fix'; }).length;
      var watches = arr.filter(function (c) { return c.status === 'watch'; }).length;
      el.textContent = !list.length ? 'Waiting' : fixes ? fixes + ' to fix' : watches ? watches + ' to review' : 'Passes';
      el.className = 'badge ' + (!list.length ? 'gray' : fixes ? 'red' : watches ? 'gray' : 'green');
    });

    // untimed list
    var un = $('ct-untimed');
    if (un) {
      var cnt = parsed.untimed.length;
      $('ct-untimed-count').textContent = String(cnt);
      un.hidden = cnt === 0;
      $('ct-untimed-list').innerHTML = parsed.untimed.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
    }

    // table
    renderTable(list, checks);

    // timeline
    renderTimeline(list, checks, dur);

    // outputs
    state.outputs = buildOutputs(list, opts, checks.gaps);
    renderOutput();
    var copyBtn = $('ct-copy');
    if (copyBtn) copyBtn.disabled = !list.length;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderChecks(containerId, arr) {
    var box = $(containerId);
    if (!box) return;
    box.innerHTML = arr.map(function (c) {
      var mark = c.status === 'fix' ? '!' : c.status === 'watch' ? '\u00b7' : c.status === 'pass' ? '\u2713' : '\u2013';
      return '<li class="ct-check is-' + c.status + '">' +
        '<span class="ct-check-mark" aria-hidden="true">' + mark + '</span>' +
        '<div><strong>' + esc(c.label) + '</strong>' +
        '<p>' + esc(c.note) + '</p></div></li>';
    }).join('');
  }

  function renderTable(list, checks) {
    var body = $('ct-rows');
    if (!body) return;
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="5" class="ct-empty">No chapters yet — paste a list to see it cleaned up here.</td></tr>';
      return;
    }
    body.innerHTML = list.map(function (c, i) {
      var gap = checks.gaps[i];
      var flags = [];
      if (gap !== null && gap < 10) flags.push('Under 10s');
      else if (gap !== null && gap < 30) flags.push('Under 30s');
      if (!c.title) flags.push('No title');
      if (hasEmoji(c.title) || hasHtml(c.title)) flags.push('Emoji/HTML');
      if (c.title.length > 45) flags.push('Long title');
      var flagHtml = flags.length
        ? flags.map(function (f) { return '<span class="badge gray">' + f + '</span>'; }).join(' ')
        : '<span class="muted">\u2014</span>';
      return '<tr>' +
        '<td class="num">' + (i + 1) + '</td>' +
        '<td class="num">' + clock(c.sec, 'auto', false) + (c.auto ? ' <span class="ct-auto">added</span>' : '') + '</td>' +
        '<td class="num">' + (gap === null ? '\u2014' : (gap < 60 ? gap + 's' : clock(gap, 'auto', false))) + '</td>' +
        '<td>' + (c.title ? esc(c.title) : '<em>(no title)</em>') + '</td>' +
        '<td>' + flagHtml + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderTimeline(list, checks, dur) {
    var box = $('ct-timeline');
    if (!box) return;
    if (!list.length) { box.innerHTML = ''; return; }
    var total = dur !== null ? dur : Math.max(1, list[list.length - 1].sec);
    box.innerHTML = list.map(function (c, i) {
      var gap = checks.gaps[i];
      var len = gap === null ? Math.max(6, total * 0.04) : gap;
      var pct = Math.max(1.2, (len / total) * 100);
      var cls = gap !== null && gap < 10 ? 'is-short' : (gap !== null && gap < 30 ? 'is-tight' : '');
      var label = clock(c.sec, 'auto', false) + ' ' + (c.title || '(no title)') + (gap === null ? '' : ' \u00b7 ' + (gap < 60 ? gap + 's' : clock(gap, 'auto', false)));
      return '<span class="ct-seg ' + cls + '" style="width:' + pct.toFixed(2) + '%" title="' + esc(label) + '"></span>';
    }).join('');
  }

  function buildOutputs(list, opts, gaps) {
    function stamp(s) { return clock(s, 'auto', false); }
    function styled(s) { return clock(s, opts.style, opts.style !== 'auto'); }
    var out = {};
    out.youtube = list.map(function (c) { return styled(c.sec) + opts.sep + (c.title || 'Untitled'); }).join('\n');
    out.spotify = list.map(function (c) { return '(' + clock(c.sec, 'auto', true) + ') ' + (c.title || 'Untitled'); }).join('\n');
    out.apple = list.map(function (c) { return clock(c.sec, 'hms', true) + ' ' + (c.title || 'Untitled'); }).join('\n');
    out.markdown = list.map(function (c) { return '- **' + styled(c.sec) + '** ' + (c.title || 'Untitled'); }).join('\n');
    out.csv = 'start,timestamp,length_seconds,title\n' + list.map(function (c, i) {
      var g = gaps && gaps[i] !== null && gaps[i] !== undefined ? gaps[i] : '';
      return [c.sec, stamp(c.sec), g, '"' + String(c.title || '').replace(/"/g, '""') + '"'].join(',');
    }).join('\n');
    return out;
  }

  function renderOutput() {
    var pre = $('ct-output');
    if (!pre) return;
    var list = state.chapters;
    if (!list.length) { pre.textContent = 'Paste a list of timestamps to get a chapter block.'; return; }
    var text = state.outputs[state.tab] || '';
    pre.textContent = state.tab === 'csv' ? text : text + '\n';
  }

  function setTab(id) {
    state.tab = id;
    Object.keys(TAB_IDS).forEach(function (k) {
      var b = $(TAB_IDS[k]);
      if (!b) return;
      var on = k === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderOutput();
  }

  function copyCurrent(btn) {
    if (!state.chapters.length) return;
    window.cfCopy(state.outputs[state.tab] || '', btn, btn.getAttribute('data-label') || 'Copy');
  }

  /* ---------- wiring ---------- */

  function init() {
    var input = $('ct-input');
    if (!input) return;

    ['ct-input', 'ct-duration'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('input', render);
    });
    ['ct-style', 'ct-sep'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });
    ['ct-sort', 'ct-zero', 'ct-stripnum'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', render);
    });

    if ($('ct-sample')) $('ct-sample').addEventListener('click', function () {
      input.value = SAMPLE;
      if ($('ct-duration')) $('ct-duration').value = '8:20';
      $('ct-style').value = 'auto';
      $('ct-sep').value = ' ';
      $('ct-sort').checked = true;
      $('ct-zero').checked = true;
      $('ct-stripnum').checked = false;
      render();
    });

    if ($('ct-clear')) $('ct-clear').addEventListener('click', function () {
      input.value = '';
      if ($('ct-duration')) $('ct-duration').value = '';
      render();
    });

    Object.keys(TAB_IDS).forEach(function (k) {
      var b = $(TAB_IDS[k]);
      if (b) b.addEventListener('click', function () { setTab(k); });
    });

    if ($('ct-copy')) $('ct-copy').addEventListener('click', function () { copyCurrent($('ct-copy')); });
    if ($('ct-copy-second')) $('ct-copy-second').addEventListener('click', function () { copyCurrent($('ct-copy-second')); });

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
