/* CreatorFlow Tools — Email Subject Line & Inbox Preview Checker
   Pure client-side. No requests, no storage. */
(function () {
  'use strict';

  /* Where each inbox cuts. Character counts measured on real devices by
     independent tests (MailSlurp Dec 2026, Truncly Sep 2026, BuzzStream May 2026,
     EmailToolTester Nov 2026). No mail provider publishes a number, and the
     tests disagree by a few characters, so each row carries its range. */
  var INBOXES = [
    {
      id: 'gmail-ios',
      name: 'Gmail app · iPhone',
      device: 'phone',
      subject: 37,
      subjectRange: '32–37',
      preview: 39,
      previewRange: '35–39',
      note: 'The Gmail iOS row sets the subject in bold, so it fits fewer letters than the Android app.'
    },
    {
      id: 'gmail-android',
      name: 'Gmail app · Android',
      device: 'phone',
      subject: 33,
      subjectRange: '33–41',
      preview: 36,
      previewRange: '33–37',
      note: 'The narrowest of the inboxes tested. Treat 33 characters as your real budget.'
    },
    {
      id: 'apple-ios',
      name: 'Apple Mail · iPhone',
      device: 'phone',
      subject: 48,
      subjectRange: '36–48',
      preview: 98,
      previewRange: '90–110',
      note: 'The most generous phone client, and the one that gives the preheader two lines.'
    },
    {
      id: 'gmail-web',
      name: 'Gmail · desktop web',
      device: 'desktop',
      subject: 88,
      subjectRange: '60–92',
      preview: null,
      previewRange: null,
      note: 'A wide window shows almost any subject — and leaves your preview text almost no room on the same line.'
    }
  ];

  /* The checks that refer to a SpamAssassin rule use the rule name and its
     default score from the current ruleset (50_scores.cf, trunk). Scores are a
     fraction of the 5.0 that marks a message as spam by default. */
  var PHRASE_RULES = [
    { rule: 'SUBJ_ALL_CAPS', score: 0.5, re: null, detail: 'A subject with no lower-case letter at all. SpamAssassin scores it 0.5.' },
    { rule: 'SUBJ_BUY', score: 1.498, re: /^(buy|buying)\b/i, detail: 'A subject that starts with “Buy” scores 1.5 on its own. Start with the reader instead.' },
    { rule: 'SUBJ_DOLLARS', score: 0.1, re: /^\s*(us)?\$\s?\d/i, detail: 'A subject that opens with a dollar figure. A small score, but it reads like an ad.' },
    { rule: 'SUBJ_AS_SEEN', score: 3.099, re: /\bas seen\b/i, detail: '“As seen in…” is one of the heaviest subject rules in the default set — 3.1 points of the 5.0.' },
    { rule: 'SUBJ_YOUR_FAMILY', score: 2.999, re: /\byour family\b/i, detail: '3.0 points, left over from a decade of family-targeted spam.' },
    { rule: 'FS_AT_NO_COST', score: 2.499, re: /\bat no cost\b/i, detail: '2.5 points. “Free” in plain words scores nothing; this phrase does.' },
    { rule: 'SUBJECT_DIET', score: 1.563, re: /\b(lose|drop)\s+\d+\s*(lb|lbs|pounds|kg)\b|\bweight[\s-]?loss\b|\bdiet\b/i, detail: 'Weight-loss language in a subject scores about 1.6.' },
    { rule: 'TVD_PCT_OFF', score: 1, re: /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d+\s?%\s?off\b/i, detail: 'A month followed by a “% off” figure. 1 point.' }
  ];

  var MERGE_TAG = /\[[A-Za-z][A-Za-z _-]{0,20}\]|\{\{\s*[\w.]+\s*\}\}|\{\s*(first[_ ]?name|name|company|email)\s*\}|%(FIRSTNAME|LASTNAME|NAME|EMAIL)%/i;
  var BROWSER_PREHEADER = /^\s*view (this email )?in (your )?browser/i;

  var els = {
    sender: document.getElementById('sl-sender'),
    subject: document.getElementById('sl-subject'),
    preheader: document.getElementById('sl-preheader'),
    subjectCount: document.getElementById('sl-subject-count'),
    subjectWords: document.getElementById('sl-subject-words'),
    subjectEmoji: document.getElementById('sl-subject-emoji'),
    preCount: document.getElementById('sl-pre-count'),
    preWords: document.getElementById('sl-pre-words'),
    preGauge: document.getElementById('sl-pre-gauge'),
    preNote: document.getElementById('sl-pre-note'),
    rulerFill: document.getElementById('sl-ruler-fill'),
    rulerNote: document.getElementById('sl-ruler-note'),
    heroK: document.getElementById('sl-hero-k'),
    heroV: document.getElementById('sl-hero-v'),
    heroS: document.getElementById('sl-hero-sub'),
    heroBadge: document.getElementById('sl-hero-badge'),
    statChars: document.getElementById('sl-st1-v'),
    statCharsS: document.getElementById('sl-st1-s'),
    statWords: document.getElementById('sl-st2-v'),
    statWordsS: document.getElementById('sl-st2-s'),
    statFull: document.getElementById('sl-st3-v'),
    statFullS: document.getElementById('sl-st3-s'),
    statFix: document.getElementById('sl-st4-v'),
    statFixS: document.getElementById('sl-st4-s'),
    checks: document.getElementById('sl-checks'),
    checksBadge: document.getElementById('sl-checks-badge'),
    ruleNote: document.getElementById('sl-rule-note'),
    inboxGrid: document.getElementById('sl-inboxes'),
    templates: document.getElementById('sl-templates'),
    summary: document.getElementById('sl-summary'),
    copyReport: document.getElementById('sl-copy-report'),
    copySubject: document.getElementById('sl-copy-subject'),
    copyPre: document.getElementById('sl-copy-pre'),
    sample: document.getElementById('sl-sample'),
    clear: document.getElementById('sl-clear')
  };

  var CODES = [
    { k: 'SUBJ_ALL_CAPS', s: 0.5, d: 'Subject is all capitals' },
    { k: 'SUBJ_BUY', s: 1.498, d: 'Subject line starts with Buy or Buying' },
    { k: 'SUBJ_DOLLARS', s: 0.1, d: 'Subject starts with dollar amount' },
    { k: 'SUBJ_AS_SEEN', s: 3.099, d: 'Subject contains “As Seen”' },
    { k: 'SUBJ_YOUR_FAMILY', s: 2.999, d: 'Subject contains “Your Family”' },
    { k: 'FS_AT_NO_COST', s: 2.499, d: 'Subject says “At No Cost”' },
    { k: 'SUBJECT_DIET', s: 1.563, d: 'Subject talks about losing pounds' },
    { k: 'TVD_PCT_OFF', s: 1, d: 'Month plus “% off” in subject' },
    { k: 'PLING_PLING', s: 0.1, d: 'Subject has lots of exclamation marks' },
    { k: 'PLING_QUERY', s: 0.1, d: 'Subject has exclamation mark and question mark' }
  ];

  var TEMPLATES = [
    'Your invoice for October',
    'Maya, the folder is ready',
    '3 fixes before Friday',
    'Quick question about Q1',
    'This week: 2 new templates',
    'Did the numbers land?',
    'One page, no sign-up',
    'Your trial ends Thursday'
  ];

  var SAMPLE = {
    sender: 'Northwind Studio',
    subject: 'Your October export is ready — 14 clips',
    preheader: 'Download the folder before Friday and the November batch is on us.'
  };

  function chars(str) {
    return Array.from(str);
  }

  function charLen(str) {
    return chars(str).length;
  }

  function wordCount(str) {
    var t = str.trim();
    return t ? t.split(/\s+/).length : 0;
  }

  var EMOJI_RE;
  try {
    EMOJI_RE = new RegExp('\\p{Extended_Pictographic}', 'gu');
  } catch (e) {
    EMOJI_RE = null;
  }

  function emojiCount(str) {
    if (!EMOJI_RE) return 0;
    var m = str.match(EMOJI_RE);
    return m ? m.length : 0;
  }

  function cut(str, limit) {
    var list = chars(str);
    if (list.length <= limit) return { text: str, cut: false };
    return { text: list.slice(0, limit).join('').replace(/\s+$/, '') + '…', cut: true };
  }

  function esc(str) {
    return String(str).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function pl(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  function buildChecks(subject, preheader, preStatus) {
    var checks = [];
    var sub = subject.trim();
    var pre = preheader.trim();
    var len = charLen(subject);
    var words = wordCount(subject);
    var matched = {};

    if (!sub) {
      return { list: [], fix: 0, watch: 0, weight: 0, matched: matched };
    }

    /* Length against the narrowest inbox */
    if (len <= 33) {
      checks.push({
        status: 'pass',
        title: 'Survives the narrowest phone inbox',
        detail: 'The whole subject shows on Gmail for Android, which stopped at 33 characters in the device tests.'
      });
    } else if (len <= 48) {
      checks.push({
        status: 'watch',
        title: 'Cut on Gmail for Android',
        detail: len + ' characters. Gmail\'s Android app shows about 33, so whatever follows character 33 is invisible to that reader.'
      });
    } else {
      checks.push({
        status: 'watch',
        title: 'Only desktop and Apple Mail see the end',
        detail: len + ' characters. Every phone inbox tested cuts before ' + (len > 48 ? 48 : len) + '; Gmail on Android stops at 33.'
      });
    }

    /* Word count */
    if (words >= 3 && words <= 8) {
      checks.push({
        status: 'pass',
        title: 'Word count in the studied range',
        detail: pl(words, 'word', 'words') + '. Marketo\'s analysis of open and click data found 7 words (about 41 characters) performed best; AWeber found 82% of top marketers\' subjects at 60 characters or fewer.'
      });
    } else if (words > 0) {
      checks.push({
        status: 'watch',
        title: words > 8 ? 'More words than the studies favour' : 'Very short',
        detail: pl(words, 'word', 'words') + '. The reported sweet spot is 3–8 words, around 41 characters. It is a starting point, not a rule — a clear extra word beats a cryptic short one.'
      });
    }

    /* All capitals */
    if (/[A-Za-z]/.test(sub) && !/[a-z]/.test(sub)) {
      checks.push({
        status: 'fix',
        title: 'All capitals',
        detail: 'SpamAssassin rule SUBJ_ALL_CAPS (0.5). It also reads as shouting in a list of mixed-case subjects.'
      });
      matched.SUBJ_ALL_CAPS = true;
    }

    /* Phrase rules */
    PHRASE_RULES.forEach(function (r) {
      if (r.re && r.re.test(sub)) {
        checks.push({ status: 'fix', title: '“' + sub.match(r.re)[0] + '” is a scored phrase', detail: r.detail + ' Rule ' + r.rule + '.' });
        matched[r.rule] = true;
      }
    });

    /* Punctuation */
    var bangs = (sub.match(/!/g) || []).length;
    if (bangs >= 2) {
      checks.push({
        status: 'watch',
        title: pl(bangs, 'exclamation mark', 'exclamation marks'),
        detail: 'SpamAssassin rule PLING_PLING (0.1). Small on its own; it stacks with the other signals on this list.'
      });
      matched.PLING_PLING = true;
    }
    if (bangs >= 1 && /\?/.test(sub)) {
      checks.push({
        status: 'watch',
        title: 'Exclamation mark and question mark together',
        detail: 'SpamAssassin rule PLING_QUERY (0.1). Pick the one that matches the tone.'
      });
      matched.PLING_QUERY = true;
    }

    /* Merge tag left in */
    var tag = sub.match(MERGE_TAG);
    if (tag) {
      checks.push({
        status: 'fix',
        title: 'Unfilled merge tag: ' + tag[0],
        detail: 'If it reaches an inbox like this, every reader sees the tag instead of their name. Check the personalisation field and your fallback value.'
      });
    }

    /* Fake reply */
    if (/^(re|fw|fwd)\s*:/i.test(sub)) {
      checks.push({
        status: 'watch',
        title: 'Opens like a reply',
        detail: 'A subject that pretends to continue a thread can lift opens once and cost trust the next time. No SpamAssassin rule scores it; readers do.'
      });
    }

    /* Emoji */
    var emo = emojiCount(subject);
    if (emo > 2) {
      checks.push({
        status: 'watch',
        title: pl(emo, 'emoji', 'emoji'),
        detail: 'Each one draws wider than a letter, so the row fits fewer words. Some clients and screen readers drop them entirely.'
      });
    }

    /* Preheader */
    if (!pre) {
      checks.push({
        status: 'fix',
        title: 'No preview text',
        detail: 'An empty preheader lets the inbox pull the first line of your email instead — often “View this email in your browser” or a logo alt text.'
      });
    } else {
      if (BROWSER_PREHEADER.test(pre)) {
        checks.push({
          status: 'fix',
          title: 'Preheader starts with “View in browser”',
          detail: 'The most common wasted preview line. The browser link belongs in the header of the email, not in the 90 characters beside the subject.'
        });
      }
      var sameStart = sub && pre.toLowerCase().slice(0, 24) === sub.toLowerCase().slice(0, 24);
      if (sameStart) {
        checks.push({
          status: 'watch',
          title: 'Preheader repeats the subject',
          detail: 'The two lines sit next to each other. Use the second one to add the detail the subject had no room for.'
        });
      }
      if (preStatus && preStatus.level === 'pass') {
        checks.push({
          status: 'pass',
          title: 'Preview text length is right',
          detail: charLen(pre) + ' characters. The usable band is about 40–90; Apple Mail on iPhone shows close to 98.'
        });
      } else if (preStatus) {
        checks.push({ status: preStatus.level, title: preStatus.title, detail: preStatus.detail });
      }
    }

    var fix = checks.filter(function (c) { return c.status === 'fix'; }).length;
    var watch = checks.filter(function (c) { return c.status === 'watch'; }).length;
    var weight = 0;
    CODES.forEach(function (c) { if (matched[c.k]) weight += c.s; });

    return { list: checks, fix: fix, watch: watch, weight: Math.round(weight * 100) / 100, matched: matched };
  }

  function preheaderStatus(pre) {
    var len = charLen(pre);
    if (!pre.trim()) {
      return { level: 'watch', title: 'Preview text is empty', detail: 'Write 40–90 characters. An empty preheader hands the line to whatever text comes first in the email.' };
    }
    if (len < 40) {
      return { level: 'watch', title: 'Preview text is short', detail: len + ' characters. Under about 40, some clients keep pulling text from the email body after it.' };
    }
    if (len <= 90) {
      return { level: 'pass', title: 'Preview text fits every inbox measured', detail: '' };
    }
    if (len <= 130) {
      return { level: 'watch', title: 'Preview text runs past the phone inboxes', detail: len + ' characters. Phones show 36–98; the rest is desktop-only.' };
    }
    return { level: 'watch', title: 'Preview text is too long', detail: len + ' characters. Most of it will never be drawn anywhere; keep it under 130 and front-load the point.' };
  }

  function renderInboxes(subject, preheader, sender) {
    var sub = subject;
    var pre = preheader;
    var from = (sender || '').trim() || 'Your sender name';
    var initial = (from.charAt(0) || 'Y').toUpperCase();

    var html = INBOXES.map(function (box) {
      var s = cut(sub, box.subject);
      var p = box.preview ? cut(pre || 'No preview text', box.preview) : null;
      var status = !sub ? 'idle' : (s.cut ? 'cut' : 'full');
      var badge = !sub ? '<span class="badge gray">Waiting</span>'
        : (s.cut ? '<span class="badge red">cuts at ' + box.subject + '</span>' : '<span class="badge green">all ' + charLen(sub) + ' shown</span>');

      var prevHtml = box.preview
        ? '<div class="sl-prev" title="' + esc(pre || 'No preview text') + '">' + esc(p.text || 'No preview text') + '</div>'
        : '<div class="sl-prev sl-prev-inline">' + esc(pre || 'No preview text') + '</div>';

      return '' +
        '<article class="sl-inbox" data-status="' + status + '">' +
          '<div class="sl-inbox-head"><span class="sl-inbox-name">' + esc(box.name) + '</span>' + badge + '</div>' +
          '<div class="sl-device sl-' + box.device + '">' +
            '<div class="sl-avatar" aria-hidden="true">' + esc(initial) + '</div>' +
            '<div class="sl-row">' +
              '<div class="sl-row-top"><span class="sl-from">' + esc(from) + '</span><span class="sl-time">9:41</span></div>' +
              '<div class="sl-subj">' + esc(s.text || 'Your subject line appears here') + '</div>' +
              prevHtml +
            '</div>' +
          '</div>' +
          '<p class="sl-inbox-note">' + esc(box.note) + ' <span class="sl-range">Subject ' + box.subjectRange + ' characters' +
            (box.preview ? '; preview ' + box.previewRange : '') + '.</span></p>' +
        '</article>';
    }).join('');

    els.inboxGrid.innerHTML = html;
  }

  function render() {
    var subject = els.subject.value;
    var preheader = els.preheader.value;
    var sender = els.sender.value;
    var len = charLen(subject);
    var words = wordCount(subject);
    var emo = emojiCount(subject);
    var preLen = charLen(preheader);
    var preStatus = preheaderStatus(preheader);

    /* Counters */
    els.subjectCount.textContent = len;
    els.subjectWords.textContent = words;
    els.subjectEmoji.textContent = emo;

    els.preCount.textContent = preLen;
    els.preWords.textContent = wordCount(preheader);

    /* Preheader gauge: 0–130 scale with the 40–90 band marked */
    var pct = Math.max(0, Math.min(100, (preLen / 130) * 100));
    els.preGauge.style.width = pct + '%';
    els.preGauge.className = 'gauge-fill' + (preLen > 130 ? ' is-over' : (preLen < 40 || preLen > 90 ? ' is-warn' : ''));
    els.preNote.textContent = preLen === 0
      ? 'Aim for 40–90 characters. Empty means the inbox borrows text from your email.'
      : (preLen < 40 ? 'Short: ' + (40 - preLen) + ' more characters reach the 40 that phones reliably show.'
        : (preLen <= 90 ? 'In the 40–90 band that every inbox measured shows in full.'
          : (preLen <= 130 ? 'Past 90: only desktop and Apple Mail draw the tail.' : 'Past 130: the end is never shown anywhere.')));
    els.preNote.className = 'gauge-note' + (preLen > 130 ? ' is-over' : (preLen < 40 || preLen > 90 ? ' is-warn' : ''));

    /* The first 33 characters band */
    var first = chars(subject).slice(0, 33).join('');
    els.rulerFill.textContent = first;
    if (!len) {
      els.rulerNote.textContent = 'The first 33 characters are what Gmail on Android shows — the narrowest inbox measured.';
    } else if (len <= 33) {
      els.rulerNote.textContent = 'All ' + len + ' characters fit inside the narrowest inbox measured.';
    } else {
      els.rulerNote.textContent = 'Characters 1–33: everything after this point is hidden on Gmail for Android.';
    }

    /* Hero */
    var fullCount = INBOXES.filter(function (b) { return len <= b.subject; }).length;
    if (!subject.trim()) {
      els.heroK.textContent = 'Inboxes showing the whole subject';
      els.heroV.textContent = '—';
      els.heroS.textContent = 'Type a subject line to see where each inbox cuts it, and what the preview text does with the space that is left.';
      els.heroBadge.hidden = true;
    } else {
      var firstCut = INBOXES.filter(function (b) { return len > b.subject; })
        .sort(function (a, b) { return a.subject - b.subject; })[0];
      els.heroK.textContent = 'Inboxes showing the whole subject';
      els.heroV.textContent = fullCount + ' of ' + INBOXES.length;
      els.heroS.textContent = firstCut
        ? firstCut.name + ' cuts it after ' + firstCut.subject + ' characters: “' + cut(subject, firstCut.subject).text + '”'
        : 'Every inbox measured draws all ' + len + ' characters, including Gmail for Android at 33.';
      els.heroBadge.hidden = false;
      els.heroBadge.className = 'badge ' + (fullCount === INBOXES.length ? 'green' : (fullCount >= 2 ? 'gray' : 'red'));
      els.heroBadge.textContent = fullCount === INBOXES.length ? 'Fits everywhere' : (fullCount >= 2 ? 'Trimmed on phones' : 'Cut almost everywhere');
    }

    /* Stats */
    var checks = buildChecks(subject, preheader, preStatus);
    els.statChars.textContent = len ? len : '—';
    els.statCharsS.textContent = emo ? pl(emo, 'emoji counts as one', 'emoji count as one') : 'code points, not bytes';
    els.statWords.textContent = words ? words : '—';
    els.statWordsS.textContent = words ? (words >= 3 && words <= 8 ? 'inside the studied 3–8 range' : 'the studied range is 3–8') : 'about 41 characters is the reported sweet spot';
    els.statFull.textContent = len ? fullCount + '/' + INBOXES.length : '—';
    els.statFullS.textContent = len ? 'phone and desktop inboxes' : 'inboxes that draw every character';
    els.statFix.textContent = len ? checks.fix : '—';
    els.statFixS.textContent = len
      ? (checks.watch ? pl(checks.watch, 'thing to watch', 'things to watch') + (checks.fix ? ' besides' : '') : (checks.fix ? 'nothing else to watch' : 'all checks passed'))
      : 'changes worth making';

    /* Checks list */
    var order = { fix: 0, watch: 1, pass: 2 };
    var list = checks.list.slice().sort(function (a, b) { return order[a.status] - order[b.status]; });
    els.checks.innerHTML = list.map(function (c) {
      var label = c.status === 'fix' ? 'Fix' : (c.status === 'watch' ? 'Watch' : 'Pass');
      return '<li class="sl-check is-' + c.status + '">' +
        '<span class="sl-check-mark" aria-hidden="true">' + (c.status === 'fix' ? '!' : (c.status === 'watch' ? '~' : '✓')) + '</span>' +
        '<div><strong>' + esc(c.title) + '</strong> <span class="sl-check-status">' + label + '</span>' +
        '<p>' + esc(c.detail) + '</p></div></li>';
    }).join('') || '<li class="sl-check is-idle"><span class="sl-check-mark" aria-hidden="true">·</span><div><strong>Nothing to check yet</strong><p>Paste a subject line and the checks appear here.</p></div></li>';

    els.checksBadge.textContent = len ? (checks.fix ? checks.fix + ' to fix' : (checks.watch ? checks.watch + ' to watch' : 'all clear')) : 'Waiting';
    els.checksBadge.className = 'badge ' + (!len ? 'gray' : (checks.fix ? 'red' : (checks.watch ? 'gray' : 'green')));

    if (checks.weight > 0) {
      els.ruleNote.textContent = 'SpamAssassin rule weight: ' + checks.weight.toFixed(2) + ' of the 5.0 that marks a message as spam by default. Gmail and Outlook run their own filters, so treat this as a floor, not a verdict.';
      els.ruleNote.className = 'notice warn mt-4';
    } else if (len) {
      els.ruleNote.textContent = 'No SpamAssassin subject rule matched. Rules are one signal of many — authentication, complaints and sending history decide most of it.';
      els.ruleNote.className = 'notice ok mt-4';
    } else {
      els.ruleNote.textContent = 'The phrase checks use SpamAssassin rule names and default scores. They are one signal among many.';
      els.ruleNote.className = 'notice info mt-4';
    }

    renderInboxes(subject, preheader, sender);

    /* Summary */
    var lines = ['Email subject line check — ' + new Date().toISOString().slice(0, 10)];
    if (!subject.trim()) {
      lines.push('No subject typed yet.');
    } else {
      lines.push('Subject: "' + subject.trim() + '"');
      lines.push('  ' + pl(len, 'character', 'characters') + ', ' + pl(words, 'word', 'words') + (emo ? ', ' + pl(emo, 'emoji', 'emoji') : ''));
      lines.push('  Shown in full on ' + fullCount + ' of ' + INBOXES.length + ' inboxes measured');
      INBOXES.forEach(function (b) {
        lines.push('    ' + b.name + ': ' + (len <= b.subject ? 'all ' + len + ' shown' : 'cut after ' + b.subject));
      });
      lines.push('Preview: ' + (preheader.trim() ? '"' + preheader.trim() + '" (' + pl(preLen, 'character', 'characters') + ')' : 'empty'));
      lines.push('Checks: ' + (checks.fix ? checks.fix + ' to fix, ' : '') + checks.watch + ' to watch');
      list.filter(function (c) { return c.status !== 'pass'; }).forEach(function (c) {
        lines.push('  ' + (c.status === 'fix' ? '[fix] ' : '[watch] ') + c.title);
      });
      if (checks.weight > 0) lines.push('SpamAssassin rule weight: ' + checks.weight.toFixed(2) + ' / 5.0');
      lines.push('Make the first 33 characters carry the offer — that is all Gmail for Android shows.');
    }
    els.summary.textContent = lines.join('\n');

    els.copySubject.disabled = !subject.trim();
    els.copyPre.disabled = !preheader.trim();
  }

  function renderTemplates() {
    els.templates.innerHTML = TEMPLATES.map(function (t) {
      return '<button type="button" class="sl-template" data-text="' + esc(t) + '">' +
        '<span class="sl-template-text">' + esc(t) + '</span>' +
        '<span class="sl-template-meta">' + charLen(t) + ' characters</span></button>';
    }).join('');
  }

  /* Events */
  ['input', 'change'].forEach(function (ev) {
    els.subject.addEventListener(ev, render);
    els.preheader.addEventListener(ev, render);
    els.sender.addEventListener(ev, render);
  });

  els.sample.addEventListener('click', function () {
    els.sender.value = SAMPLE.sender;
    els.subject.value = SAMPLE.subject;
    els.preheader.value = SAMPLE.preheader;
    render();
    els.subject.focus();
  });

  els.clear.addEventListener('click', function () {
    els.sender.value = '';
    els.subject.value = '';
    els.preheader.value = '';
    render();
    els.subject.focus();
  });

  els.copySubject.addEventListener('click', function () {
    if (window.cfCopy) window.cfCopy(els.subject.value.trim(), els.copySubject, 'Copy subject');
  });

  els.copyPre.addEventListener('click', function () {
    if (window.cfCopy) window.cfCopy(els.preheader.value.trim(), els.copyPre, 'Copy preview text');
  });

  els.copyReport.addEventListener('click', function () {
    if (window.cfCopy) window.cfCopy(els.summary.textContent, els.copyReport, 'Copy report');
  });

  els.templates.addEventListener('click', function (e) {
    var btn = e.target.closest('.sl-template');
    if (!btn) return;
    els.subject.value = btn.getAttribute('data-text');
    render();
    els.subject.focus();
  });

  renderTemplates();
  render();
})();
