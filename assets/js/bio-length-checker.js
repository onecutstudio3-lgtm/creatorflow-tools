/* CreatorFlow Tools — Social bio & profile field length checker */
(function () {
  'use strict';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* Every limit below was read from the platform's own page, or is marked
     "reported" where the platform publishes no number. See the source table
     at the bottom of the page for the wording and the date it was checked. */
  var PLATFORMS = [
    {
      id: 'instagram', label: 'Instagram',
      bio: {
        limit: 150, status: 'published',
        rule: 'Instagram publishes 150 for the bio. Links added in Edit profile sit in a separate field — up to five of them — so a URL does not eat the 150. Line breaks and emoji do.',
        visible: 'The whole bio shows on your profile.'
      },
      links: 'Up to 5 links, separate from the bio',
      name: {
        label: 'Display name', limit: 30, status: 'reported',
        hint: 'Instagram publishes no length for the Name field; guides agree on 30. It is searchable, so keep the plain keyword in it rather than a styled version.'
      },
      user: {
        label: 'Username', limit: 30, min: 1, status: 'reported',
        charset: /^[A-Za-z0-9._]*$/, chars: 'letters, numbers, periods and underscores',
        hint: 'No spaces. A username cannot start or end with a period and two periods cannot sit together (reported, not published).'
      }
    },
    {
      id: 'tiktok', label: 'TikTok',
      bio: {
        limit: 80, status: 'published',
        rule: 'TikTok\'s Help Center says "Bios cannot exceed 80 characters." Its Creator Academy page says 160, so write to 80 and both are satisfied. The nickname can change once every 7 days, the username once every 30.',
        visible: 'The whole bio shows on your profile.'
      },
      links: 'One website field, separate from the bio',
      name: {
        label: 'Nickname', limit: 30, status: 'published',
        hint: 'TikTok calls this your name or nickname: up to 30 characters, changeable once every 7 days. It shows in the For You feed, comments and messages.'
      },
      user: {
        label: 'Username', limit: 24, min: 2, status: 'published',
        charset: /^[A-Za-z0-9._]*$/, chars: 'letters, numbers, underscores and periods',
        hint: '2 to 24 characters. A period cannot be the last character. Changing it also changes your profile link.'
      }
    },
    {
      id: 'x', label: 'X',
      bio: {
        limit: 160, status: 'published',
        rule: 'X Help gives the bio a maximum of 160 characters. It publishes no separate rule for how emoji are counted in the bio, so this page counts characters one by one.',
        visible: 'The whole bio shows on your profile.'
      },
      links: 'One website field, separate from the bio',
      name: {
        label: 'Display name', limit: 50, status: 'published',
        hint: 'Up to 50 characters, and unlike the username it may be shorter than four. It is the bold line above your handle and it is what people search.'
      },
      user: {
        label: 'Username', limit: 15, min: 5, status: 'published',
        charset: /^[A-Za-z0-9_]*$/, chars: 'letters, numbers and underscores',
        hint: 'More than 4 and up to 15 characters. Letters, numbers and underscores only — no spaces, dashes or other symbols.'
      }
    },
    {
      id: 'youtube', label: 'YouTube',
      bio: {
        limit: 1000, status: 'published',
        rule: 'The channel description holds 1,000 characters in the YouTube Data API. YouTube Help explains how to edit it but prints no number, so 1,000 is the figure to plan with.',
        visible: 'The description is folded on the channel page — only the opening lines show before the rest is hidden.'
      },
      links: 'Up to 14 links in the channel header (reported)',
      name: {
        label: 'Channel name', limit: 100, status: 'reported',
        hint: 'Guides report 100 characters; the Data API title field still caps at 30, so keep it short if you change it through an app. YouTube lets you change it twice in 14 days.'
      },
      user: {
        label: 'Handle', limit: 30, min: 3, status: 'published',
        charset: /^[A-Za-z0-9._\u00B7-]*$/, chars: 'letters, numbers, underscores, hyphens, periods and middle dots',
        hint: '3 to 30 characters (Han and Hangul 1 to 10, Hiragana/Katakana/Ethiopic 2 to 20). Separators cannot be the first or last character.'
      }
    },
    {
      id: 'linkedin', label: 'LinkedIn',
      bio: {
        limit: 2600, status: 'reported',
        rule: 'LinkedIn\'s Talent Blog calls the About section "2,600 characters max". The Help page explains the section but prints no number. Only the opening lines show before "see more".',
        visible: 'About 300 characters show before "See more" (reported).'
      },
      links: 'One website field, separate from About',
      name: {
        label: 'Headline', limit: 220, status: 'reported',
        hint: 'The headline is the text under your name and holds 220 characters, per LinkedIn\'s Talent Blog. About 60 to 80 of them show in search results (reported).'
      }
    },
    {
      id: 'threads', label: 'Threads',
      bio: {
        limit: 150, status: 'reported',
        rule: 'Meta publishes no bio length for Threads. 150 is the figure every guide and counter uses — treat it as a safe working cap and check the field in the app before you save.',
        visible: 'The whole bio shows on your profile.'
      },
      links: 'Up to 5 links, separate from the bio',
      name: {
        label: 'Display name', limit: 30, status: 'reported',
        hint: 'Meta publishes no length for the Threads name. 30 is what guides report; it can differ from your Instagram name.'
      }
    },
    {
      id: 'bluesky', label: 'Bluesky',
      bio: {
        limit: 256, byteLimit: 2560, count: 'grapheme', status: 'published',
        rule: 'The AT Protocol lexicon caps the profile description at 256 graphemes and 2,560 bytes. An emoji-heavy or non-Latin bio hits the byte cap first, so both counters are shown.',
        visible: 'The whole bio shows on your profile.'
      },
      links: 'One link field on the profile',
      name: {
        label: 'Display name', limit: 64, byteLimit: 640, count: 'grapheme', status: 'published',
        hint: '64 graphemes and 640 bytes, straight from the lexicon. Handles are domains and are checked separately.'
      }
    },
    {
      id: 'pinterest', label: 'Pinterest',
      bio: {
        limit: 500, status: 'published',
        rule: 'Pinterest\'s Help Center says to "enter your bio (up to 500 characters)" under About. The 160 figure still repeated around the web is out of date.',
        visible: 'About 140 characters show on the profile before the rest is cut (reported).'
      },
      links: 'One website field, separate from About',
      name: {
        label: 'Profile name', limit: 65, status: 'reported',
        hint: 'Pinterest publishes no length for the profile name; about 65 characters is the figure guides report (it was 30 before). A personal account needs a first name.'
      },
      user: {
        label: 'Username', limit: 30, min: 3, status: 'published',
        charset: /^[A-Za-z0-9_]*$/, chars: 'letters, numbers and underscores',
        hint: '3 to 30 characters, letters, numbers and underscores, with no spaces and not all numbers.'
      }
    }
  ];

  var BY_ID = {};
  PLATFORMS.forEach(function (p) { BY_ID[p.id] = p; });

  var graphemeSegmenter = (typeof Intl !== 'undefined' && Intl.Segmenter)
    ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
  var encoder = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;

  function codePoints(text) { return Array.from(text).length; }
  function graphemes(text) {
    if (graphemeSegmenter) return Array.from(graphemeSegmenter.segment(text)).length;
    return codePoints(text);
  }
  function byteLength(text) {
    if (encoder) return Array.from(encoder.encode(text)).length;
    return text.length;
  }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function fieldCount(text, field) {
    return (field && field.count === 'grapheme') ? graphemes(text) : codePoints(text);
  }

  function measure(text, field) {
    var used = fieldCount(text, field);
    var m = {
      used: used,
      limit: field.limit,
      left: Math.max(0, field.limit - used),
      over: Math.max(0, used - field.limit),
      ratio: field.limit ? used / field.limit : 0,
      bytes: null, byteLimit: field.byteLimit || 0, bytesOver: 0
    };
    if (field.byteLimit) {
      m.bytes = byteLength(text);
      m.bytesOver = Math.max(0, m.bytes - field.byteLimit);
      m.ratio = Math.max(m.ratio, m.bytes / field.byteLimit);
      if (m.bytesOver > 0) m.over = Math.max(m.over, m.bytesOver);
    }
    return m;
  }

  function statusOf(m) {
    if (m.byteLimit && m.bytesOver > 0) return { cls: 'over', text: 'Over the byte cap by ' + fmt(m.bytesOver) };
    if (m.over > 0) return { cls: 'over', text: 'Over by ' + fmt(m.over) };
    if (m.ratio >= 0.9) return { cls: 'warn', text: 'Near the limit · ' + fmt(m.left) + ' left' };
    return { cls: 'ok', text: 'Fits · ' + fmt(m.left) + ' left' };
  }

  var state = { plat: 'instagram', sync: true, bio: {}, name: {}, user: {}, lastTrim: null };
  PLATFORMS.forEach(function (p) { state.bio[p.id] = ''; state.name[p.id] = ''; state.user[p.id] = ''; });

  var el = {};

  function current() { return BY_ID[state.plat]; }

  function fillInputs() {
    el.textarea.value = state.bio[state.plat] || '';
    el.name.value = state.name[state.plat] || '';
    el.user.value = state.user[state.plat] || '';
  }

  function renderPanel() {
    var p = current();
    $$('[data-plat]').forEach(function (b) {
      var on = b.getAttribute('data-plat') === state.plat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var unitWord = p.bio.count === 'grapheme' ? 'graphemes' : 'characters';
    el.bioLabel.textContent = (p.bio.limit >= 1000 ? fmt(p.bio.limit) : 'up to ' + fmt(p.bio.limit)) + ' ' + unitWord;
    el.bioRule.textContent = p.bio.rule;
    el.bioVisible.textContent = p.bio.visible + ' ' + p.links + '.';

    if (p.name) {
      el.nameField.hidden = false;
      el.nameLabel.innerHTML = escapeHtml(p.name.label) + ' <span class="bio-cap">' + p.name.limit + '</span>';
      el.nameHint.textContent = p.name.hint;
    } else {
      el.nameField.hidden = true;
    }

    if (p.user) {
      el.userField.hidden = false;
      el.userLabel.innerHTML = escapeHtml(p.user.label) + ' <span class="bio-cap">' + p.user.limit + '</span>';
      el.userHint.textContent = p.user.hint;
    } else {
      el.userField.hidden = true;
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function paintGauge(gauge, m) {
    var fill = gauge.querySelector('.gauge-fill');
    var pct = Math.min(100, Math.round(m.ratio * 100));
    fill.style.width = pct + '%';
    fill.classList.toggle('is-warn', m.ratio < 1 && m.ratio >= 0.9);
    fill.classList.toggle('is-over', m.ratio >= 1);
  }

  function setCounter(node, m, unit) {
    if (!m.used) {
      node.className = 'bio-count';
      node.innerHTML = '<span class="used">0 / ' + fmt(m.limit) + (unit ? ' ' + unit : '') + '</span><span class="bio-muted">nothing typed</span>';
      return;
    }
    var st = statusOf(m);
    node.className = 'bio-count is-' + st.cls;
    node.innerHTML = '<span class="used">' + fmt(m.used) + ' / ' + fmt(m.limit) + (unit ? ' ' + unit : '') + '</span><span>' + st.text + '</span>';
  }

  function renderCounters() {
    var p = current();
    var bio = state.bio[state.plat] || '';
    var mb = measure(bio, p.bio);
    setCounter(el.bioCount, mb, p.bio.count === 'grapheme' ? 'graphemes' : '');
    paintGauge(el.bioGauge, mb);
    el.bytesRow.hidden = !p.bio.byteLimit;
    if (p.bio.byteLimit) {
      el.bytesRow.textContent = mb.bytes + ' bytes of ' + mb.byteLimit.toLocaleString('en-US') + ' allowed'
        + (mb.bytesOver ? ' — ' + mb.bytesOver + ' over' : '');
      el.bytesRow.className = 'bio-bytes' + (mb.bytesOver ? ' is-over' : '');
    }

    if (p.name) {
      var mn = measure(state.name[state.plat] || '', p.name);
      setCounter(el.nameCount, mn, p.name.byteLimit ? 'graphemes' : '');
      paintGauge(el.nameGauge, mn);
    }

    if (p.user) {
      var text = state.user[state.plat] || '';
      var mu = measure(text, p.user);
      mu.ratio = p.user.limit ? Math.min(1.2, mu.used / p.user.limit) : 0;
      setCounter(el.userCount, mu);
      paintGauge(el.userGauge, mu);
      var problems = [];
      if (text && p.user.min && mu.used < p.user.min) problems.push('at least ' + p.user.min + ' characters');
      if (text && p.user.charset && !p.user.charset.test(text)) problems.push('only ' + p.user.chars);
      if (problems.length) {
        el.userNotice.hidden = false;
        el.userNotice.textContent = 'This handle will be refused: it needs ' + problems.join(', and ') + '.';
      } else {
        el.userNotice.hidden = true;
      }
    }
  }

  function renderFit() {
    var rows = [];
    PLATFORMS.forEach(function (p) {
      var text = state.bio[p.id] || '';
      var m = measure(text, p.bio);
      rows.push({ p: p, m: m, st: statusOf(m), empty: !text });
    });

    /* table */
    el.fitBody.innerHTML = rows.map(function (r) {
      var used = r.empty ? '—' : (r.m.used + (r.p.bio.byteLimit ? ' g' : ''));
      var status = r.empty ? '<span class="bio-muted">—</span>' : '<span class="bio-' + r.st.cls + '">' + r.st.text + '</span>';
      return '<tr' + (r.p.id === state.plat ? ' class="is-current"' : '') + '>'
        + '<td>' + escapeHtml(r.p.label) + '</td>'
        + '<td class="num">' + r.p.bio.limit.toLocaleString('en-US') + '</td>'
        + '<td class="num">' + used + '</td>'
        + '<td>' + status + '</td></tr>';
    }).join('');

    /* hero */
    var hasText = rows.some(function (r) { return !r.empty; });
    if (!hasText) {
      el.heroV.textContent = '—';
      el.heroSub.textContent = 'Write a bio on the left and this table fills in: which of the eight profiles accept it, and by how much the tightest one is over.';
      el.heroK.textContent = 'Tightest profile';
      el.heroBadge.hidden = true;
    } else {
      var sorted = rows.slice().sort(function (a, b) {
        var ra = a.m.ratio, rb = b.m.ratio;
        return rb - ra || a.p.bio.limit - b.p.bio.limit;
      });
      var worst = sorted[0];
      var over = rows.filter(function (r) { return r.m.over > 0; });
      el.heroBadge.hidden = false;
      el.heroBadge.textContent = worst.p.label + ' · ' + worst.p.bio.limit;
      var filled = rows.filter(function (r) { return !r.empty; });
      if (over.length === 0 && filled.length < 8) {
        el.heroK.textContent = 'Filled so far';
        el.heroV.textContent = filled.length + ' of 8';
        el.heroSub.textContent = 'The tightest filled profile is ' + worst.p.label + ' with ' + fmt(worst.m.left)
          + ' to spare. Switch the same-bio option back on to check all eight at once.';
      } else if (over.length === 0) {
        el.heroK.textContent = 'Fits all eight';
        el.heroV.textContent = 'Yes';
        el.heroSub.textContent = 'The smallest spare is on ' + worst.p.label + ': '
          + fmt(worst.m.left) + ' characters left. ' + (worst.m.ratio >= 0.9 ? 'That one is nearly full, so do not add anything else.' : 'Nothing needs cutting.');
      } else {
        el.heroK.textContent = over.length === 1 ? 'Over on one profile' : 'Over on ' + over.length + ' of 8';
        el.heroV.textContent = worst.m.byteLimit && worst.m.bytesOver ? worst.m.bytesOver + ' bytes over'
          : worst.m.over + (worst.m.over === 1 ? ' character over' : ' characters over');
        el.heroSub.textContent = worst.p.label + ' allows ' + worst.p.bio.limit
          + (worst.p.bio.byteLimit ? ' graphemes' : ' characters') + ' and this bio is '
          + worst.m.used + (worst.p.bio.byteLimit ? ' graphemes' : '') + '. Cut it there and every profile accepts it.';
      }
    }

    /* trim buttons */
    var chips = [];
    rows.filter(function (r) { return !r.empty && r.m.over > 0; })
      .sort(function (a, b) { return a.p.bio.limit - b.p.bio.limit; })
      .forEach(function (r) {
        chips.push('<button type="button" class="chip" data-trim="' + r.p.id + '">Trim to ' + r.p.bio.limit + ' · ' + r.p.label + '</button>');
      });
    if (state.lastTrim) chips.push('<button type="button" class="chip" data-undo="1">Undo trim</button>');
    el.trims.innerHTML = chips.join('');
    el.trims.hidden = chips.length === 0;
    if (el.trimHint) el.trimHint.hidden = chips.length === 0;

    el.summary.textContent = buildReport(rows);
  }

  function buildReport(rows) {
    var p = current();
    var bio = state.bio[state.plat] || '';
    if (!bio.trim() && !(state.name[state.plat] || '').trim()) {
      return 'Fill in a bio to get a report.';
    }
    var lines = ['CreatorFlow profile check — ' + p.label, ''];
    var mb = measure(bio, p.bio);
    lines.push('Bio: ' + fmt(mb.used) + ' / ' + fmt(p.bio.limit) + (p.bio.byteLimit ? ' (' + fmt(mb.bytes) + ' bytes)' : '') + ' — ' + statusOf(mb).text);
    if (p.name) {
      var mn = measure(state.name[state.plat] || '', p.name);
      lines.push(p.name.label + ': ' + fmt(mn.used) + ' / ' + fmt(p.name.limit) + ' — ' + statusOf(mn).text);
    }
    if (p.user) {
      var mu = measure(state.user[state.plat] || '', p.user);
      lines.push(p.user.label + ': ' + fmt(mu.used) + ' / ' + fmt(p.user.limit));
    }
    lines.push('');
    lines.push('On all eight profiles:');
    rows.forEach(function (r) {
      if (r.empty) { lines.push('- ' + r.p.label + ': —'); return; }
      lines.push('- ' + r.p.label + ' (' + fmt(r.p.bio.limit) + '): ' + fmt(r.m.used) + ' · ' + r.st.text);
    });
    return lines.join('\n');
  }

  /* Cut to a limit without landing mid-word. */
  function trimToFit(text, limit) {
    var chars = Array.from(text);
    if (chars.length <= limit) return text;
    var cut = chars.slice(0, limit).join('');
    var space = cut.lastIndexOf(' ');
    if (space > limit * 0.6) cut = cut.slice(0, space);
    var trailing = ' ,;:·|/-–—';
    while (cut && trailing.indexOf(cut.slice(-1)) !== -1) cut = cut.slice(0, -1);
    while (cut && '.,;:!?'.indexOf(cut.slice(-1)) !== -1) cut = cut.slice(0, -1);
    return cut.trim();
  }

  function copyText(text, btn, fallback) {
    if (!text) return;
    if (window.cfCopy) window.cfCopy(text, btn, fallback);
  }

  var SAMPLE = {
    bio: 'Short-form video for local shops · 300+ Reels edited for cafés and salons · Book a free 15-min call ↓',
    name: 'One Cut Studio · Reels',
    user: 'onecutstudio'
  };

  function setAllBio(text) {
    PLATFORMS.forEach(function (p) { state.bio[p.id] = text; });
  }

  function init() {
    el.textarea = $('#bio-text');
    el.name = $('#bio-name');
    el.user = $('#bio-user');
    el.nameField = $('#bio-name-field');
    el.userField = $('#bio-user-field');
    el.nameLabel = $('#bio-name-label');
    el.userLabel = $('#bio-user-label');
    el.nameHint = $('#bio-name-hint');
    el.userHint = $('#bio-user-hint');
    el.bioLabel = $('#bio-limit');
    el.bioRule = $('#bio-rule');
    el.bioVisible = $('#bio-visible');
    el.bioCount = $('#bio-count');
    el.bioGauge = $('#bio-gauge');
    el.nameCount = $('#bio-name-count');
    el.nameGauge = $('#bio-name-gauge');
    el.userCount = $('#bio-user-count');
    el.userGauge = $('#bio-user-gauge');
    el.userNotice = $('#bio-user-notice');
    el.bytesRow = $('#bio-bytes');
    el.fitBody = $('#bio-fit-body');
    el.heroK = $('#bio-hero-k');
    el.heroV = $('#bio-hero-v');
    el.heroSub = $('#bio-hero-sub');
    el.heroBadge = $('#bio-hero-badge');
    el.trims = $('#bio-trims');
    el.trimHint = $('#bio-trim-hint');
    el.summary = $('#bio-summary');
    el.sync = $('#bio-sync');

    $$('[data-plat]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.plat = b.getAttribute('data-plat');
        fillInputs();
        renderPanel();
        renderCounters();
        renderFit();
      });
    });

    el.sync.addEventListener('change', function () {
      state.sync = el.sync.checked;
      if (state.sync) {
        var text = state.bio[state.plat] || '';
        setAllBio(text);
      }
      renderCounters();
      renderFit();
    });

    el.textarea.addEventListener('input', function () {
      var v = el.textarea.value;
      if (state.sync) setAllBio(v); else state.bio[state.plat] = v;
      state.lastTrim = null;
      renderCounters();
      renderFit();
    });

    el.name.addEventListener('input', function () {
      state.name[state.plat] = el.name.value;
      renderCounters();
      renderFit();
    });

    el.user.addEventListener('input', function () {
      state.user[state.plat] = el.user.value;
      renderCounters();
      renderFit();
    });

    $('#bio-copy').addEventListener('click', function (e) {
      copyText(state.bio[state.plat] || '', e.currentTarget, 'Copy bio');
    });
    $('#bio-copy-2').addEventListener('click', function (e) {
      copyText(el.summary.textContent, e.currentTarget, 'Copy report');
    });

    $('#bio-sample').addEventListener('click', function () {
      setAllBio(SAMPLE.bio);
      PLATFORMS.forEach(function (p) {
        if (p.name) state.name[p.id] = SAMPLE.name;
        if (p.user) state.user[p.id] = SAMPLE.user;
      });
      state.lastTrim = null;
      fillInputs();
      renderPanel();
      renderCounters();
      renderFit();
    });

    $('#bio-clear').addEventListener('click', function () {
      PLATFORMS.forEach(function (p) { state.bio[p.id] = ''; state.name[p.id] = ''; state.user[p.id] = ''; });
      state.lastTrim = null;
      fillInputs();
      renderCounters();
      renderFit();
    });

    el.trims.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      if (btn.hasAttribute('data-undo')) {
        if (state.lastTrim) {
          if (state.sync) setAllBio(state.lastTrim.text);
          else state.bio[state.lastTrim.id] = state.lastTrim.text;
          state.lastTrim = null;
          fillInputs();
          renderCounters();
          renderFit();
        }
        return;
      }
      var id = btn.getAttribute('data-trim');
      if (!id || !BY_ID[id]) return;
      var platform = BY_ID[id];
      var source = state.bio[state.plat] || '';
      var cut = trimToFit(source, platform.bio.limit);
      if (state.sync) {
        state.lastTrim = { text: state.bio[state.plat] || '', id: state.plat };
        setAllBio(cut);
      } else {
        state.lastTrim = { text: state.bio[id] || '', id: id };
        state.bio[id] = cut;
      }
      fillInputs();
      renderCounters();
      renderFit();
    });

    renderPanel();
    renderCounters();
    renderFit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
