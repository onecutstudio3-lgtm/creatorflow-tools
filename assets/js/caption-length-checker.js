/* Social Caption Length & Line-Break Formatter
   Pure client-side counting and formatting. Nothing is sent anywhere. */
(function () {
  'use strict';

  /* ---------- platform data ----------
     limit   = hard maximum the platform enforces (documented figure)
     count   = how that platform counts: code points, UTF-16 units or X's weighted rule
     cut     = roughly how much text the feed shows before "more" (observed, not a rule)
     clamp   = how many lines the feed renders before folding (visual preview)
  */
  var PLATFORMS = [
    {
      key: 'instagram', name: 'Instagram', field: 'caption',
      limit: 2200, count: 'cp',
      cut: 125, cutLabel: 'about 125 characters', clamp: 2, more: 'more',
      tags: 5, mentions: 20,
      tagNote: 'Instagram\'s Help Center lists 5 hashtags per post or Reel (down from 30, rolling out since December 2025); Meta\'s developer documentation still says 30.',
      handle: 'yourhandle', meta: 'Original audio · 2h',
      feedNote: 'The phone feed shows about 125 characters — roughly two lines — before “more”. Everything after it is one tap away, and most people never tap.'
    },
    {
      key: 'tiktok', name: 'TikTok', field: 'caption',
      limit: 2200, count: 'utf16',
      cut: null, cutLabel: 'about two or three lines', clamp: 3, more: 'more',
      tags: 5, mentions: null,
      tagNote: 'TikTok publishes no hashtag count; 5 is the most the app is reported to accept, and hashtags share the caption\'s 2,200 characters.',
      handle: 'yourhandle', meta: 'original sound · 2h',
      feedNote: 'TikTok does not publish where the caption folds; on a phone it is around two or three lines. The rest sits behind “more”.'
    },
    {
      key: 'x', name: 'X (Twitter)', field: 'post',
      limit: 280, count: 'x',
      cut: null, cutLabel: 'the whole post', clamp: 8, more: null,
      tags: null, mentions: null,
      tagNote: 'No hashtag count is enforced; each tag spends characters from the same 280.',
      handle: 'yourhandle', meta: '2h',
      feedNote: 'A standard X post is capped at 280 weighted characters, so the whole thing shows. A link counts as 23 characters however long it is.'
    },
    {
      key: 'linkedin', name: 'LinkedIn', field: 'post',
      limit: 3000, count: 'cp',
      cut: 140, cutLabel: 'about 140 characters on a phone', clamp: 3, more: '…see more',
      tags: null, mentions: null,
      tagNote: 'LinkedIn enforces no hashtag count; most posts use three to five.',
      handle: 'Your Name', meta: '2h · 🌐',
      feedNote: 'The mobile feed folds at roughly 140 characters or three lines (about 210 on desktop). Blank lines count as lines, so an airy opener folds sooner.'
    },
    {
      key: 'threads', name: 'Threads', field: 'post',
      limit: 500, count: 'cp',
      cut: null, cutLabel: 'about three lines', clamp: 3, more: 'more',
      tags: null, mentions: null,
      tagNote: 'No hashtag count. Threads calls them topic tags and allows one topic per post.',
      handle: 'yourhandle', meta: '2h',
      feedNote: 'A Threads post holds 500 characters; longer text can be attached separately as a 10,000-character text attachment.'
    },
    {
      key: 'facebook', name: 'Facebook', field: 'Page post',
      limit: 5000, count: 'cp',
      cut: 477, cutLabel: 'about 477 characters', clamp: 3, more: 'See more',
      tags: null, mentions: null,
      tagNote: 'No hashtag count. Hashtags on Facebook do little for reach.',
      handle: 'Your Page', meta: '2h · 🌐',
      feedNote: 'A Page post through Meta\'s API caps at 5,000 characters (a personal profile allows far more); the feed folds at roughly 477 characters.'
    },
    {
      key: 'pinterest', name: 'Pinterest', field: 'Pin description',
      limit: 500, count: 'cp',
      cut: null, cutLabel: 'about three lines', clamp: 3, more: 'more',
      tags: null, mentions: null,
      tagNote: 'No hashtag count. Keywords in the description matter more than tags.',
      handle: 'yourbrand', meta: '2h',
      feedNote: 'Pinterest\'s help centre lists 800 characters for a description, while scheduling tools validate at 500 — plan for 500 so a scheduler accepts it.'
    },
    {
      key: 'bluesky', name: 'Bluesky', field: 'post',
      limit: 300, count: 'grapheme',
      cut: null, cutLabel: 'the whole post', clamp: 8, more: null,
      tags: null, mentions: null,
      tagNote: 'No hashtag count; tags are ordinary text with a # in front.',
      handle: 'yourhandle.bsky.social', meta: '2h',
      feedNote: 'Bluesky counts 300 graphemes, so a family emoji that takes several code points still counts as one visible character.'
    }
  ];

  var SAMPLE = 'We rebuilt our little coffee cart from scratch this week.\n\n\n\nThree years of the same plywood counter, the same squeaky wheel, and one very patient regular who kept telling us the espresso was worth the queue. So we finally did it: new counter, quieter grinder, and a second tap so the queue moves twice as fast. #smallbusiness #coffee #seoul #slowmornings #newshop';

  /* ---------- elements ---------- */

  var input = document.getElementById('cap-input');
  if (!input) return;

  var els = {
    platChips: Array.prototype.slice.call(document.querySelectorAll('.cap-plat .chip')),
    platBadge: document.getElementById('plat-badge'),
    limitNote: document.getElementById('limit-note'),
    heroLabel: document.getElementById('hero-label'),
    heroValue: document.getElementById('hero-value'),
    heroLimit: document.getElementById('hero-limit'),
    heroSub: document.getElementById('hero-sub'),
    gaugeFill: document.getElementById('gauge-fill'),
    gaugeName: document.getElementById('gauge-name'),
    gaugeVal: document.getElementById('gauge-val'),
    gaugeNote: document.getElementById('gauge-note'),
    stChars: document.getElementById('st-chars'),
    stCharsSub: document.getElementById('st-chars-sub'),
    stWords: document.getElementById('st-words'),
    stWordsSub: document.getElementById('st-words-sub'),
    stLines: document.getElementById('st-lines'),
    stLinesSub: document.getElementById('st-lines-sub'),
    stTags: document.getElementById('st-tags'),
    stTagsSub: document.getElementById('st-tags-sub'),
    metaLine: document.getElementById('meta-line'),
    feedLabel: document.getElementById('feed-label'),
    feedName: document.getElementById('feed-name'),
    feedMeta: document.getElementById('feed-meta'),
    feedText: document.getElementById('feed-text'),
    feedMore: document.getElementById('feed-more'),
    feedNote: document.getElementById('feed-note'),
    flags: document.getElementById('flags'),
    copyBtn: document.getElementById('copy-btn'),
    copyVisBtn: document.getElementById('copy-visible-btn'),
    sampleBtn: document.getElementById('sample-btn'),
    clearBtn: document.getElementById('clear-btn'),
    tidyBtn: document.getElementById('fmt-tidy'),
    tagsBtn: document.getElementById('fmt-tags'),
    perlineBtn: document.getElementById('fmt-perline'),
    joinBtn: document.getElementById('fmt-join'),
    undoBtn: document.getElementById('fmt-undo')
  };

  var current = 'instagram';
  var undoText = null;
  var visibleText = '';

  /* ---------- counting ---------- */

  function codePoints(text) {
    return Array.from(text).length;
  }

  function graphemes(text) {
    if (window.Intl && Intl.Segmenter) {
      var seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      var n = 0;
      var it = seg.segment(text);
      for (var s of it) { n++; }
      return n;
    }
    return codePoints(text);
  }

  // X's weighted count: links are 23, CJK and emoji count 2, everything else 1.
  function xWeight(text) {
    var links = 0;
    var stripped = text.replace(/https?:\/\/[^\s]+|www\.[^\s]+/gi, function () { links++; return ''; });
    var n = 0;
    for (var ch of stripped) {
      var cp = ch.codePointAt(0);
      var wide = (cp >= 0x1100 && cp <= 0x115F) ||
        (cp >= 0x2E80 && cp <= 0x303E) ||
        (cp >= 0x3041 && cp <= 0x33FF) ||
        (cp >= 0x3400 && cp <= 0x4DBF) ||
        (cp >= 0x4E00 && cp <= 0x9FFF) ||
        (cp >= 0xA000 && cp <= 0xA4CF) ||
        (cp >= 0xAC00 && cp <= 0xD7A3) ||
        (cp >= 0xF900 && cp <= 0xFAFF) ||
        (cp >= 0xFE30 && cp <= 0xFE4F) ||
        (cp >= 0xFF00 && cp <= 0xFF60) ||
        (cp >= 0xFFE0 && cp <= 0xFFE6) ||
        (cp >= 0x1F000 && cp <= 0x1FAFF) ||
        (cp >= 0x2600 && cp <= 0x27BF) ||
        cp > 0xFFFF;
      n += wide ? 2 : 1;
    }
    return n + links * 23;
  }

  function platform() {
    for (var i = 0; i < PLATFORMS.length; i++) {
      if (PLATFORMS[i].key === current) return PLATFORMS[i];
    }
    return PLATFORMS[0];
  }

  function usedChars(text, p) {
    if (p.count === 'x') return xWeight(text);
    if (p.count === 'utf16') return text.length;
    if (p.count === 'grapheme') return graphemes(text);
    return codePoints(text);
  }

  function countWords(text) {
    var t = text.trim();
    if (!t) return 0;
    return t.split(/\s+/).length;
  }

  function countTags(text) {
    var m = text.match(/#[\p{L}\p{N}_]+/gu);
    return m ? m.length : 0;
  }

  function countMentions(text) {
    var m = text.match(/(^|[\s(])@[\p{L}\p{N}_.]+/gu);
    return m ? m.length : 0;
  }

  function countLinks(text) {
    var m = text.match(/https?:\/\/[^\s]+|www\.[^\s]+/gi);
    return m ? m.length : 0;
  }

  function lineCounts(text) {
    if (!text) return { lines: 0, paragraphs: 0 };
    var lines = text.split('\n');
    var paragraphs = text.split(/\n\s*\n/).filter(function (s) { return /\S/.test(s); }).length;
    return { lines: lines.length, paragraphs: paragraphs };
  }

  /* ---------- formatting ---------- */

  function tidy(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+$/gm, '')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+/, '')
      .replace(/\s+$/, '');
  }

  // Find the trailing run of hashtags (tags separated only by whitespace) and
  // put a blank line before it, so the tag block becomes its own paragraph.
  function breakTags(text) {
    var re = /#[\p{L}\p{N}_]+/gu;
    var matches = [];
    var m;
    while ((m = re.exec(text)) !== null) {
      matches.push({ start: m.index, end: m.index + m[0].length });
    }
    if (matches.length < 2) return text;

    var first = matches.length - 1;
    while (first > 0) {
      var between = text.slice(matches[first - 1].end, matches[first].start);
      if (/^\s*$/.test(between)) first--;
      else break;
    }
    var start = matches[first].start;
    var before = text.slice(0, start);
    if (!/\S/.test(before)) return text;

    var body = before.replace(/[ \t]+$/, '');
    var block = text.slice(start).replace(/\s+$/, '');
    if (/\n\s*$/.test(body)) {
      body = body.replace(/\n+$/, '\n\n');
    } else {
      body = body + '\n\n';
    }
    return body + block;
  }

  function oneTagPerLine(text) {
    return text
      .replace(/([ \t]+)(?=#[\p{L}\p{N}_])/gu, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\s+$/, '');
  }

  function joinLines(text) {
    return text.replace(/\s*\n+\s*/g, ' ').replace(/ {2,}/g, ' ').trim();
  }

  function flash(btn, message) {
    if (!btn) return;
    var original = btn.getAttribute('data-label') || btn.textContent;
    if (!btn.getAttribute('data-label')) btn.setAttribute('data-label', original);
    btn.textContent = message;
    clearTimeout(btn._capTimer);
    btn._capTimer = setTimeout(function () {
      btn.textContent = original;
    }, 1600);
  }

  function applyFormat(fn, btn) {
    var before = input.value;
    if (!before.trim()) {
      flash(btn, 'Add a caption first');
      return;
    }
    var after = fn(before);
    if (after === before) {
      flash(btn, 'No change needed');
      return;
    }
    undoText = before;
    input.value = after;
    els.undoBtn.disabled = false;
    render();
    flash(btn, 'Done');
  }

  /* ---------- render ---------- */

  function render() {
    var p = platform();
    var text = input.value;
    var used = usedChars(text, p);
    var limit = p.limit;
    var over = used > limit;
    var pct = limit > 0 ? (used / limit) * 100 : 0;

    // header + hero
    els.platBadge.textContent = p.name + ' · ' + p.field;
    els.heroLabel.textContent = p.count === 'x' ? 'Weighted characters used' :
      p.count === 'utf16' ? 'Characters used (UTF-16)' :
      p.count === 'grapheme' ? 'Graphemes used' : 'Characters used';
    els.heroValue.textContent = used.toLocaleString('en-US');
    els.heroLimit.textContent = 'of ' + limit.toLocaleString('en-US');
    els.heroValue.classList.toggle('is-over', over);

    if (!text.length) {
      els.heroSub.textContent = 'Paste a caption to check it against ' + p.name + '\'s limit.';
    } else if (over) {
      els.heroSub.textContent = (used - limit).toLocaleString('en-US') + ' over the limit — trim it before posting.';
    } else {
      els.heroSub.textContent = (limit - used).toLocaleString('en-US') + ' characters left.';
    }
    els.heroSub.classList.toggle('is-over', over);

    // gauge
    var showPct = Math.min(pct, 100);
    els.gaugeFill.style.width = (over ? 100 : showPct) + '%';
    els.gaugeFill.classList.toggle('is-over', over);
    els.gaugeFill.classList.toggle('is-warn', !over && pct >= 90);
    els.gaugeName.textContent = p.name + ' ' + p.field + ' limit';
    els.gaugeVal.textContent = used.toLocaleString('en-US') + ' / ' + limit.toLocaleString('en-US');
    els.gaugeVal.classList.toggle('is-over', over);
    if (over) {
      els.gaugeNote.textContent = 'Over by ' + (used - limit).toLocaleString('en-US') + ' characters. ' + p.name + ' will not accept it.';
      els.gaugeNote.className = 'gauge-note is-over';
    } else if (!text.length) {
      els.gaugeNote.textContent = 'Nothing typed yet. The limit is the hard maximum ' + p.name + ' accepts.';
      els.gaugeNote.className = 'gauge-note';
    } else if (pct >= 90) {
      els.gaugeNote.textContent = 'You are in the last 10% of the limit. One more sentence and it goes over.';
      els.gaugeNote.className = 'gauge-note is-warn';
    } else {
      els.gaugeNote.textContent = 'Room to spare. The hard limit is not the number that decides whether people read — the fold is.';
      els.gaugeNote.className = 'gauge-note';
    }

    // stats
    var lc = lineCounts(text);
    var tags = countTags(text);
    var mentions = countMentions(text);
    var links = countLinks(text);

    els.stChars.textContent = used.toLocaleString('en-US');
    els.stCharsSub.textContent = p.count === 'x' ? 'links count as 23' : p.count === 'utf16' ? 'UTF-16 units' : 'as ' + p.name + ' counts';
    els.stWords.textContent = countWords(text).toLocaleString('en-US');
    els.stWordsSub.textContent = 'space-separated';
    els.stLines.textContent = lc.lines.toLocaleString('en-US');
    els.stLinesSub.textContent = lc.paragraphs + (lc.paragraphs === 1 ? ' paragraph' : ' paragraphs');
    els.stTags.textContent = tags.toLocaleString('en-US');
    els.stTagsSub.textContent = p.tags ? 'cap: ' + p.tags + ' per post' : 'no documented cap';

    var extras = [];
    if (mentions) extras.push(mentions + (mentions === 1 ? ' mention' : ' mentions') + (p.mentions ? ' (limit ' + p.mentions + ')' : ''));
    if (links) extras.push(links + (links === 1 ? ' link' : ' links'));
    if (p.count !== 'utf16' && text.length !== codePoints(text)) extras.push(text.length + ' UTF-16 units');
    els.metaLine.textContent = extras.length ? extras.join(' · ') : 'No mentions or links in this caption.';

    // platform note
    els.limitNote.textContent = p.tagNote;

    // feed preview
    renderFeed(text, p, used);
    renderFlags(text, p, used, tags, mentions, links);
  }

  function renderFeed(text, p, used) {
    els.feedLabel.textContent = p.name + ' feed preview';
    els.feedName.textContent = p.handle;
    els.feedMeta.textContent = p.meta;
    els.feedText.style.webkitLineClamp = String(p.clamp);
    els.feedText.style.lineClamp = String(p.clamp);
    if (p.more) els.feedMore.textContent = p.more;

    if (!text.trim()) {
      els.feedText.textContent = 'Your caption shows up here.';
      els.feedText.classList.add('is-empty');
      els.feedMore.hidden = true;
      visibleText = '';
      els.feedNote.textContent = p.feedNote;
      return;
    }
    els.feedText.classList.remove('is-empty');

    var shown = text;
    var cutByChars = false;
    if (p.cut && text.length > p.cut) {
      shown = text.slice(0, p.cut);
      var breakAt = Math.max(shown.lastIndexOf(' '), shown.lastIndexOf('\n'));
      if (breakAt > p.cut * 0.55) shown = shown.slice(0, breakAt);
      shown = shown.replace(/\s+$/, '');
      cutByChars = true;
    }
    visibleText = shown;
    els.feedText.textContent = shown;

    if (cutByChars) {
      els.feedMore.hidden = !p.more;
    } else {
      els.feedMore.hidden = true;
      requestAnimationFrame(function () {
        var clipped = els.feedText.scrollHeight - els.feedText.clientHeight > 2;
        els.feedMore.hidden = !(clipped && p.more);
      });
    }

    var note = p.feedNote;
    if (p.cut && text.length) {
      note = 'Visible before “' + p.more + '”: ' + visibleText.length + ' characters (' + p.cutLabel + ' in practice).';
    }
    els.feedNote.textContent = note;
  }

  function notice(kind, icon, html) {
    return '<div class="notice ' + kind + '"><span aria-hidden="true">' + icon + '</span><div>' + html + '</div></div>';
  }

  function renderFlags(text, p, used, tags, mentions, links) {
    var out = [];
    if (!text.trim()) {
      out.push(notice('info', 'i', 'Nothing to check yet. Paste a caption, or <a href="#" id="flags-sample">load a sample</a>.'));
      els.flags.innerHTML = out.join('');
      var link = document.getElementById('flags-sample');
      if (link) {
        link.addEventListener('click', function (e) { e.preventDefault(); loadSample(); });
      }
      return;
    }

    if (used > p.limit) {
      out.push(notice('error', '×', '<strong>Over the limit by ' + (used - p.limit).toLocaleString('en-US') + ' characters.</strong> ' + p.name + ' will refuse the ' + p.field + ' until it fits. Cut a sentence or move the hashtag block to the first comment.'));
    } else if (used > p.limit * 0.9) {
      out.push(notice('warn', '!', (p.limit - used).toLocaleString('en-US') + ' characters left. That is close enough that one added line will push it over.'));
    }

    if (p.tags && tags > p.tags) {
      out.push(notice('warn', '#', '<strong>' + tags + ' hashtags.</strong> ' + p.name + ' lists a cap of ' + p.tags + '. ' + p.tagNote));
    }

    if (p.mentions && mentions > p.mentions) {
      out.push(notice('warn', '@', mentions + ' mentions. ' + p.name + ' allows ' + p.mentions + ' @mentions in one ' + p.field + '.'));
    }

    var firstLine = text.split('\n')[0] || '';
    if (p.cut && firstLine.length > p.cut) {
      out.push(notice('warn', '…', 'Your first line is ' + firstLine.length.toLocaleString('en-US') + ' characters — longer than the ' + p.cutLabel + ' the feed shows. Put the point in the opening sentence, not at the end of a long line.'));
    }

    if (p.key === 'linkedin' && links && firstLine.indexOf('http') !== -1) {
      out.push(notice('info', 'i', 'A link in the first line is hidden behind “see more” on a phone. Move it to the first comment or below the fold.'));
    }

    if (tags && !p.tags) {
      // nothing to warn about on platforms without a cap
    }

    if (!out.length) {
      out.push(notice('ok', '✓', '<strong>Fits ' + p.name + '.</strong> ' + p.limit.toLocaleString('en-US') + ' characters available, ' + (p.limit - used).toLocaleString('en-US') + ' left. Check where the fold lands in the preview before you post.'));
    }
    els.flags.innerHTML = out.join('');
  }

  /* ---------- actions ---------- */

  function loadSample() {
    undoText = null;
    els.undoBtn.disabled = true;
    input.value = SAMPLE;
    render();
    input.focus();
  }

  function clearAll() {
    undoText = null;
    els.undoBtn.disabled = true;
    input.value = '';
    render();
    input.focus();
  }

  els.platChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      current = chip.getAttribute('data-plat');
      els.platChips.forEach(function (c) {
        c.classList.toggle('is-active', c === chip);
        c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
      });
      render();
    });
  });

  input.addEventListener('input', render);

  els.copyBtn.addEventListener('click', function () {
    if (!input.value.trim()) { flash(els.copyBtn, 'Nothing to copy'); return; }
    window.cfCopy(input.value, els.copyBtn, 'Copy caption');
  });

  els.copyVisBtn.addEventListener('click', function () {
    if (!visibleText) { flash(els.copyVisBtn, 'Nothing to copy'); return; }
    window.cfCopy(visibleText, els.copyVisBtn, 'Copy visible text');
  });

  els.sampleBtn.addEventListener('click', loadSample);
  els.clearBtn.addEventListener('click', clearAll);

  els.tidyBtn.addEventListener('click', function () { applyFormat(tidy, els.tidyBtn); });
  els.tagsBtn.addEventListener('click', function () { applyFormat(breakTags, els.tagsBtn); });
  els.perlineBtn.addEventListener('click', function () { applyFormat(oneTagPerLine, els.perlineBtn); });
  els.joinBtn.addEventListener('click', function () { applyFormat(joinLines, els.joinBtn); });

  els.undoBtn.addEventListener('click', function () {
    if (undoText === null) return;
    input.value = undoText;
    undoText = null;
    els.undoBtn.disabled = true;
    render();
    flash(els.undoBtn, 'Undone');
  });

  window.addEventListener('resize', function () {
    clearTimeout(window._capResize);
    window._capResize = setTimeout(function () { renderFeed(input.value, platform(), usedChars(input.value, platform())); }, 150);
  });

  render();
})();
