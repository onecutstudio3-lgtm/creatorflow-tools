/* YouTube Title & Description Length Checker
   Pure client-side: canvas text measurement + greedy line wrapping.
   Nothing leaves the browser. */
(function () {
  'use strict';

  var LIMIT_TITLE = 100;
  var LIMIT_DESC = 5000;
  var DESC_LINES = 3;
  var DESC_FONT = '400 14px Roboto, Arial, "Helvetica Neue", sans-serif';
  var DESC_WIDTH = 600;

  var SURFACES = [
    {
      key: 'search',
      label: 'Search results · desktop',
      short: 'Search (desktop)',
      font: '500 20px Roboto, Arial, "Helvetica Neue", sans-serif',
      width: 600,
      lines: 1
    },
    {
      key: 'mobile',
      label: 'Search results · mobile',
      short: 'Search (mobile)',
      font: '500 16px Roboto, Arial, "Helvetica Neue", sans-serif',
      width: 340,
      lines: 2
    },
    {
      key: 'feed',
      label: 'Home feed card',
      short: 'Home feed',
      font: '500 16px Roboto, Arial, "Helvetica Neue", sans-serif',
      width: 300,
      lines: 2
    },
    {
      key: 'sidebar',
      label: 'Suggested · sidebar',
      short: 'Sidebar',
      font: '500 14px Roboto, Arial, "Helvetica Neue", sans-serif',
      width: 202,
      lines: 2
    }
  ];

  var titleInput = document.getElementById('title-input');
  var descInput = document.getElementById('desc-input');
  if (!titleInput || !descInput) return;

  /* ---------- measurement ---------- */
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d');

  function measure(text, font) {
    ctx.font = font;
    return ctx.measureText(text == null ? '' : String(text)).width;
  }

  function cpLength(text) {
    return Array.from(String(text)).length;
  }

  // Greedy word wrap at a pixel width. Long unbroken words stay on their own line.
  function wrapLines(text, font, maxWidth) {
    var out = [];
    var cur = '';
    var words = String(text).split(' ');
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!cur) {
        cur = w;
        continue;
      }
      var test = cur + ' ' + w;
      if (measure(test, font) <= maxWidth) {
        cur = test;
      } else {
        out.push(cur);
        cur = w;
      }
    }
    out.push(cur);
    return out;
  }

  // Longest run that fits a width, preferring a whole-word cut and leaving room for an ellipsis.
  function trimToWord(str, font, maxWidth) {
    var avail = maxWidth - measure('…', font);
    if (measure(str, font) <= avail) return str;
    var words = String(str).split(' ');
    while (words.length > 1) {
      words.pop();
      var joined = words.join(' ');
      if (measure(joined, font) <= avail) return joined;
    }
    var w = words[0] || '';
    var guard = 0;
    while (w.length > 1 && measure(w, font) > avail && guard < 500) {
      w = w.slice(0, -1);
      guard++;
    }
    return w.replace(/\s+$/, '');
  }

  // Cut a title to a surface: max lines, ellipsis on the last visible line.
  function clampToSurface(text, surface) {
    var src = String(text);
    if (!src) return { shown: '', visible: 0, truncated: false, total: 0 };
    var lines = wrapLines(src, surface.font, surface.width);
    var total = cpLength(src);
    var lastLineWidth = measure(lines[lines.length - 1], surface.font);
    if (lines.length <= surface.lines && lastLineWidth <= surface.width) {
      return { shown: src, visible: total, truncated: false, total: total };
    }
    var kept = lines.slice(0, surface.lines);
    var idx = kept.length - 1;
    var last = trimToWord(kept[idx], surface.font, surface.width);
    var ell = '…';
    var visibleText = kept.slice(0, idx).concat([last]).join(' ');
    kept[idx] = last + ell;
    return {
      shown: kept.join(' '),
      visible: cpLength(visibleText),
      truncated: true,
      total: total
    };
  }

  // Description: keep paragraph breaks, clamp to a number of rendered lines.
  function clampDescription(text, font, maxWidth, maxLines) {
    var src = String(text);
    if (!src) return { shown: '', visible: 0, truncated: false, total: 0, lines: 0 };
    var paragraphs = src.split(/\r?\n/);
    var lines = [];
    var truncated = false;

    for (var i = 0; i < paragraphs.length; i++) {
      if (truncated) break;
      var para = paragraphs[i];
      if (para === '') {
        if (lines.length < maxLines) lines.push('');
        else truncated = true;
        continue;
      }
      var wrapped = wrapLines(para, font, maxWidth);
      for (var j = 0; j < wrapped.length; j++) {
        if (lines.length < maxLines) {
          lines.push(wrapped[j]);
        } else {
          truncated = true;
          break;
        }
      }
    }

    // The cut is signalled by the "Show more" control, so the last line keeps its text.
    var shown = lines.join('\n');
    return {
      shown: shown,
      visible: cpLength(shown),
      truncated: truncated,
      total: cpLength(src),
      lines: lines.length
    };
  }

  /* ---------- helpers ---------- */
  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function fmt(n) {
    return cfNum(n, 0);
  }

  function hashtagsOf(text) {
    var re = /(?:^|[\s(])#([^\s#]+)/g;
    var out = [];
    var m;
    while ((m = re.exec(text)) !== null) out.push(m[1]);
    return out;
  }

  function linkCount(text) {
    var m = text.match(/(https?:\/\/|www\.)[^\s<>"']+/gi);
    return m ? m.length : 0;
  }

  function timestampCount(text) {
    var m = text.match(/(^|\n)\s*(?:\d{1,2}:)?\d{1,2}:\d{2}(?=\s|$|[^\d:])/g);
    return m ? m.length : 0;
  }

  function firstTimestamp(text) {
    var m = text.match(/(^|\n)\s*((?:\d{1,2}:)?\d{1,2}:\d{2})/);
    return m ? m[2] : '';
  }

  function isZeroTimestamp(stamp) {
    var parts = stamp.split(':');
    for (var i = 0; i < parts.length; i++) {
      if (Number(parts[i]) !== 0) return false;
    }
    return true;
  }

  /* ---------- title render ---------- */
  function renderTitle() {
    var raw = titleInput.value;
    var chars = cpLength(raw);
    var searchSurface = SURFACES[0];
    var px = raw ? measure(raw, searchSurface.font) : 0;
    var tags = hashtagsOf(raw).length;

    setText('t-chars', fmt(chars));
    setText('t-badge', fmt(chars) + ' / ' + LIMIT_TITLE);
    setText('t-px', fmt(Math.round(px)) + ' px');
    setText('t-px-sub', 'measured at 20 px, 600 px column');
    setText('t-words', fmt(raw.trim() ? raw.trim().split(/\s+/).length : 0));
    setText('t-tags', fmt(tags));

    var pct = Math.min(100, (chars / LIMIT_TITLE) * 100);
    var gauge = document.getElementById('t-gauge-fill');
    var gval = document.getElementById('t-gauge-val');
    var gnote = document.getElementById('t-gauge-note');
    if (gauge) {
      gauge.style.width = pct + '%';
      gauge.classList.toggle('is-warn', chars <= LIMIT_TITLE && chars > 0 && clampToSurface(raw, searchSurface).truncated);
      gauge.classList.toggle('is-over', chars > LIMIT_TITLE);
    }
    if (gval) gval.textContent = Math.round((chars / LIMIT_TITLE) * 100) + '%';
    if (gnote) {
      gnote.classList.remove('is-warn', 'is-over');
      var searchCut = clampToSurface(raw, searchSurface);
      if (!chars) {
        gnote.textContent = 'Type a title to see the count.';
      } else if (chars > LIMIT_TITLE) {
        gnote.classList.add('is-over');
        gnote.textContent = 'Over YouTube’s 100-character limit by ' + (chars - LIMIT_TITLE) +
          '. The upload form stops accepting characters here.';
      } else if (searchCut.truncated) {
        gnote.classList.add('is-warn');
        gnote.textContent = 'Inside the limit, but a desktop search result shows only the first ' +
          fmt(searchCut.visible) + ' of ' + fmt(chars) + ' characters. ' +
          (LIMIT_TITLE - chars) + ' characters until the limit.';
      } else {
        gnote.textContent = 'The whole title fits a desktop search result. ' +
          (LIMIT_TITLE - chars) + ' characters until the limit.';
      }
    }

    // previews
    SURFACES.forEach(function (s) {
      var res = clampToSurface(raw, s);
      var box = document.getElementById('pv-' + s.key);
      var cap = document.getElementById('cap-' + s.key);
      if (box) {
        box.textContent = res.shown || 'Your title appears here.';
        box.style.color = res.shown ? '' : '#9aa0a6';
      }
      if (cap) {
        if (!res.shown) {
          cap.textContent = '—';
        } else if (res.truncated) {
          cap.innerHTML = 'Shows <strong>' + fmt(res.visible) + '</strong> of ' + fmt(res.total) +
            ' characters · cut at ' + s.width + ' px';
        } else {
          cap.innerHTML = 'Whole title fits · <strong>' + fmt(res.total) + '</strong> characters';
        }
      }
    });

    // table
    var tbody = document.getElementById('surface-table');
    if (tbody) {
      tbody.innerHTML = SURFACES.map(function (s) {
        var res = clampToSurface(raw, s);
        return '<tr><td>' + s.short + '</td>' +
          '<td>' + s.width + ' px</td>' +
          '<td>' + s.lines + '</td>' +
          '<td class="num">' + (raw ? fmt(res.visible) + ' / ' + fmt(res.total) : '—') + '</td>' +
          '<td>' + (!raw ? '—' : (res.truncated ? '<span style="color:var(--red);font-weight:650">Cut</span>' : '<span style="color:var(--green);font-weight:650">Fits</span>')) + '</td></tr>';
      }).join('');
    }
  }

  /* ---------- description render ---------- */
  function renderDescription() {
    var raw = descInput.value;
    var chars = cpLength(raw);
    var words = raw.trim() ? raw.trim().split(/\s+/).length : 0;
    var lineCount = raw ? raw.split(/\r?\n/).length : 0;
    var links = linkCount(raw);
    var tags = hashtagsOf(raw).length;
    var titleTags = hashtagsOf(titleInput.value).length;
    var allTags = tags + titleTags;

    setText('d-chars', fmt(chars));
    setText('d-badge', fmt(chars) + ' / 5,000');
    setText('d-words', fmt(words));
    setText('d-lines-sub', fmt(lineCount) + (lineCount === 1 ? ' line' : ' lines'));
    setText('d-links', fmt(links));
    setText('d-tags', fmt(allTags));

    var pct = Math.min(100, (chars / LIMIT_DESC) * 100);
    var gauge = document.getElementById('d-gauge-fill');
    var gval = document.getElementById('d-gauge-val');
    var gnote = document.getElementById('d-gauge-note');
    if (gauge) {
      gauge.style.width = pct + '%';
      gauge.classList.toggle('is-warn', chars > LIMIT_DESC * 0.8 && chars <= LIMIT_DESC);
      gauge.classList.toggle('is-over', chars > LIMIT_DESC);
    }
    if (gval) gval.textContent = chars ? Math.round((chars / LIMIT_DESC) * 100) + '%' : '0%';
    if (gnote) {
      gnote.classList.remove('is-warn', 'is-over');
      if (!chars) {
        gnote.textContent = 'Only the opening lines show before “Show more”.';
      } else if (chars > LIMIT_DESC) {
        gnote.classList.add('is-over');
        gnote.textContent = 'Over the 5,000-character limit by ' + fmt(chars - LIMIT_DESC) +
          ' characters. The upload form will not take more.';
      } else {
        gnote.textContent = fmt(LIMIT_DESC - chars) + ' characters spare. ' +
          (links ? fmt(links) + (links === 1 ? ' link' : ' links') + ' counted.' : 'No links detected.');
      }
    }

    // issues
    var issues = [];
    if (!chars) {
      issues.push(['info', 'i', 'Paste a description to check it.']);
    }
    if (/[<>]/.test(raw) || /[<>]/.test(titleInput.value)) {
      issues.push(['err', '×', 'Your title or description contains angle brackets (&lt; or &gt;), which YouTube rejects. Use a dash or square brackets instead.']);
    }
    if (chars > LIMIT_DESC) {
      issues.push(['err', '×', 'The description is over 5,000 characters and will not save as is.']);
    }
    if (allTags > 60) {
      issues.push(['err', '×', 'You have ' + fmt(allTags) + ' hashtags. Over 60, YouTube ignores every hashtag on the video.']);
    } else if (allTags > 3) {
      issues.push(['info', 'i', fmt(allTags) + ' hashtags. Up to three appear above the title and YouTube picks which, so the extra ones cost space without adding reach.']);
    } else if (allTags > 0) {
      issues.push(['ok', '✓', fmt(allTags) + (allTags === 1 ? ' hashtag' : ' hashtags') + ' — inside the three that can show above the title.']);
    }
    if (/#\s/.test(raw) || /#\s/.test(titleInput.value)) {
      issues.push(['warn', '!', 'A # followed by a space is not a hashtag. Join the words: #two_words or #twowords.']);
    }
    if (links > 0) {
      issues.push(['info', 'i', fmt(links) + (links === 1 ? ' link' : ' links') + '. Put the one you care about in the opening lines; links further down are clicked far less.']);
    }
    var stamps = timestampCount(raw);
    if (stamps > 0) {
      var first = firstTimestamp(raw);
      if (stamps < 3) {
        issues.push(['warn', '!', 'Only ' + stamps + ' timestamp' + (stamps === 1 ? '' : 's') + ' found. Chapters need at least three, and the first must be 00:00.']);
      } else if (first && !isZeroTimestamp(first)) {
        issues.push(['warn', '!', 'Your first timestamp is ' + first + '. Chapters only work when the first one is 00:00.']);
      } else {
        issues.push(['ok', '✓', 'Timestamps look like chapters: ' + stamps + ' found, starting at ' + first + '.']);
      }
    }
    if (!issues.length) {
      issues.push(['ok', '✓', 'No character, hashtag or link problems found.']);
    }

    var list = document.getElementById('d-issues');
    if (list) {
      list.innerHTML = issues.map(function (it) {
        return '<li class="' + it[0] + '"><span class="ic">' + it[1] + '</span><span>' + it[2] + '</span></li>';
      }).join('');
    }

    // opening-lines preview
    var res = clampDescription(raw, DESC_FONT, DESC_WIDTH, DESC_LINES);
    var preview = document.getElementById('desc-preview');
    var more = document.getElementById('desc-more');
    var cap = document.getElementById('cap-desc');
    if (preview) {
      preview.textContent = res.shown || 'Your description’s opening lines appear here.';
      preview.style.color = res.shown ? '' : '#9aa0a6';
    }
    if (more) more.hidden = !res.truncated;
    if (cap) {
      if (!res.shown) {
        cap.textContent = 'Paste a description to see the opening lines.';
      } else if (res.truncated) {
        cap.innerHTML = 'About <strong>' + fmt(res.visible) + '</strong> of ' + fmt(res.total) +
          ' characters show before “Show more”.';
      } else {
        cap.innerHTML = 'The whole description fits in the opening view · <strong>' + fmt(res.total) + '</strong> characters';
      }
    }
  }

  function renderAll() {
    renderTitle();
    renderDescription();
  }

  /* ---------- interactions ---------- */
  titleInput.addEventListener('input', renderAll);
  descInput.addEventListener('input', renderDescription);

  var copyTitle = document.getElementById('copy-title');
  if (copyTitle) {
    copyTitle.addEventListener('click', function () {
      if (!titleInput.value) return;
      cfCopy(titleInput.value, copyTitle, 'Copy title');
    });
  }

  var copyDesc = document.getElementById('copy-desc');
  if (copyDesc) {
    copyDesc.addEventListener('click', function () {
      if (!descInput.value) return;
      cfCopy(descInput.value, copyDesc, 'Copy description');
    });
  }

  var sample = document.getElementById('sample-btn');
  if (sample) {
    sample.addEventListener('click', function () {
      titleInput.value = 'How to Light a Product Shot With One Window (No Softbox, No Studio)';
      descInput.value = [
        'One window, one sheet of white foam board, and a phone is enough to make a small product look lit on purpose. This is the setup I use for client reels when the budget has no room for a studio.',
        '',
        'Chapters',
        '0:00 The 30-second version',
        '0:35 Where to put the window',
        '1:20 The bounce card trick',
        '2:05 Common mistakes',
        '',
        'Links',
        'Lighting checklist: https://onecutstudio3-lgtm.github.io/creatorflow-tools/',
        '',
        '#videolighting #smallbusinesstips #shotonphone'
      ].join('\n');
      renderAll();
    });
  }

  var clear = document.getElementById('clear-btn');
  if (clear) {
    clear.addEventListener('click', function () {
      titleInput.value = '';
      descInput.value = '';
      renderAll();
      titleInput.focus();
    });
  }

  renderAll();

  // Exposed for debugging and automated checks in the live page.
  window.cfTitleCheck = {
    measure: measure,
    clampToSurface: clampToSurface,
    clampDescription: clampDescription,
    surfaces: SURFACES
  };
})();
