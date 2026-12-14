/* CreatorFlow Tools — Voiceover & Podcast Recording Time, Cost & File Size Estimator
   Pure client-side arithmetic: words <-> runtime, booth and edit hours, a quoted
   range from published 2026 rate guides, and delivery file size from bitrate. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- helpers ---------- */

  // Accepts 1800, 1,800, 1.8K, 12.5, "150 wpm"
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

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  // 12:00 or 1:12:30 — finished running time
  function clock(min) {
    if (!isFinite(min) || min <= 0) return '—';
    var total = Math.round(min * 60);
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }

  // 24 min / 1 h 12 min — work time
  function durLong(min) {
    if (!isFinite(min) || min <= 0) return '—';
    if (min < 60) return Math.round(min) + ' min';
    var h = Math.floor(min / 60), m = Math.round(min - h * 60);
    if (m === 60) { h += 1; m = 0; }
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }

  function money(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(n * 100) / 100;
    return '$' + group(r, Math.abs(r - Math.round(r)) < 0.005 ? 0 : 2);
  }

  function mbSize(mb) {
    if (!isFinite(mb) || mb <= 0) return '—';
    if (mb >= 1000) return group(mb / 1000, 2) + ' GB';
    if (mb >= 100) return group(Math.round(mb)) + ' MB';
    return group(mb, 1) + ' MB';
  }

  /* ---------- formats ---------- */

  var FORMATS = {
    'wav24-48-st': {
      bps: 48000 * 24 * 2,
      name: 'WAV 24-bit / 48 kHz stereo',
      note: 'This is the master you keep, not the file you deliver. A platform will re-encode it anyway, so the size is a disk and backup problem rather than an upload one.'
    },
    'wav24-48-mo': {
      bps: 48000 * 24 * 1,
      name: 'WAV 24-bit / 48 kHz mono',
      note: 'Half the size of the stereo master and all a single voice needs — two identical channels were never carrying anything extra.'
    },
    'wav16-44-st': {
      bps: 44100 * 16 * 2,
      name: 'WAV 16-bit / 44.1 kHz stereo',
      note: 'The CD format. Smaller than a 24-bit master, but still far above anything a streaming platform delivers.'
    },
    'wav16-44-mo': {
      bps: 44100 * 16 * 1,
      name: 'WAV 16-bit / 44.1 kHz mono',
      note: 'A practical working file for a spoken-word edit: lossless, and about a third of the 24-bit stereo master.'
    },
    'mp3-320': {
      bps: 320000,
      name: 'MP3 320 kbps',
      note: 'Worth it only when music or sound design has to survive the encode. Speech gains almost nothing over 128 kbps.'
    },
    'mp3-192': {
      bps: 192000,
      name: 'MP3 192 kbps',
      note: 'ACX asks for MP3 at 192 kbps or higher, constant bitrate, 44.1 kHz — this is the audiobook delivery floor.'
    },
    'mp3-128': {
      bps: 128000,
      name: 'MP3 128 kbps',
      note: 'The usual podcast stereo delivery. Apple’s feed guidance starts at 128 kbps for stereo; Castos publishes 128 kbps as its default.'
    },
    'mp3-96-mo': {
      bps: 96000,
      name: 'MP3 96 kbps mono',
      note: 'What Buzzsprout re-encodes spoken word to, and what many hosts call the industry default. An hour lands around 43 MB.'
    }
  };

  /* ---------- rate guides (checked December 2026) ---------- */

  var BASIS = {
    narration: {
      unit: 'min', unitLabel: 'per finished minute', section: 'Corporate narration',
      low: 33, mid: 36.5, high: 40, floor: [0, 0, 0],
      steps: [
        { max: 2, v: [350, 400, 450], label: '1–2 minute bracket' },
        { max: 5, v: [450, 500, 550], label: '3–5 minute bracket' },
        { max: 10, v: [600, 650, 700], label: '5–10 minute bracket' },
        { max: 15, v: [700, 750, 800], label: '10–15 minute bracket' },
        { max: 20, v: [800, 875, 950], label: '15–20 minute bracket' }
      ],
      note: 'GVAA prices corporate scripted work up to 20 minutes as a flat bracket per length, and only above 20 minutes at $33–$40 a finished minute. A home-studio read for paid online placement sits at the lower end.'
    },
    elearning: {
      unit: 'min', unitLabel: 'per finished minute', section: 'E-learning module',
      low: 30, mid: 42.5, high: 55, floor: [350, 400, 450],
      note: 'GVAA lists e-learning at $30–$55 a finished minute (or $0.25–$0.50 a word) with a $350–$450 project minimum, so a short module still lands on the minimum.'
    },
    medical: {
      unit: 'min', unitLabel: 'per finished minute', section: 'Medical / technical',
      low: 35, mid: 42.5, high: 50, floor: [0, 0, 0],
      steps: [
        { max: 2, v: [400, 500, 600], label: '1–2 minute bracket' },
        { max: 5, v: [600, 700, 800], label: '3–5 minute bracket' },
        { max: 10, v: [800, 900, 1000], label: '5–10 minute bracket' },
        { max: 15, v: [1000, 1100, 1200], label: '10–15 minute bracket' },
        { max: 20, v: [1200, 1300, 1400], label: '15–20 minute bracket' }
      ],
      note: 'GVAA prices medical and technical narration in length brackets up to 20 minutes — $400–$600 for 1–2 minutes — and at $35–$50 a finished minute beyond that, because drug names and clinical terms need preparation.'
    },
    audiobook: {
      unit: 'fh', unitLabel: 'per finished hour', section: 'Audiobook narration',
      low: 150, mid: 225, high: 300, floor: [0, 0, 0],
      note: 'Working non-union narrators report $150–$300 per finished hour. ACX starts paying SAG-AFTRA health and retirement contributions at $250 a finished hour.'
    },
    retail: {
      unit: 'fh', unitLabel: 'per finished hour', section: 'Audiobook, retail-ready',
      low: 300, mid: 400, high: 500, floor: [0, 0, 0], editingOff: true,
      note: 'Narration, editing, proofing and mastering quoted as one price land around $400 a finished hour; the separate editing and QC lines are already inside it.'
    },
    word: {
      unit: 'word', unitLabel: 'per word', section: 'Per word',
      low: 0.25, mid: 0.425, high: 0.60, floor: [0, 0, 0],
      note: 'Per-word pricing is common for e-learning and medical work: GVAA quotes $0.25–$0.50 a word, and up to $0.60 for dense technical scripts.'
    },
    hour: {
      unit: 'hour', unitLabel: 'per studio hour', section: 'Session talent or engineer',
      low: 75, mid: 125, high: 200, floor: [0, 0, 0],
      note: 'Charging by the hour of studio time: AIR’s 2025 rate guide puts audio engineers and mixing at $75–$200 an hour.'
    },
    flat: {
      unit: 'flat', unitLabel: 'flat project fee', section: 'Flat project fee',
      low: 350, mid: 500, high: 750, floor: [0, 0, 0],
      note: 'Most short corporate jobs are actually quoted as one number rather than a rate. These three are placeholders — type your own.'
    }
  };

  /* ---------- state ---------- */

  var state = { mode: 'words' };
  var lastSummary = '';

  /* ---------- reading ---------- */

  function readSession() {
    var wpm = num($('vo-wpm').value);
    var rec = num($('vo-record').value);
    var editFactor = parseFloat($('vo-edit').value);
    var words, minutes, empty = false;

    if (state.mode === 'words') {
      words = num($('vo-words').value);
      if (!(words > 0)) empty = true;
      minutes = words / wpm;
    } else {
      var m = num($('vo-min').value), s = num($('vo-sec').value);
      minutes = (isFinite(m) ? m : 0) + (isFinite(s) ? s : 0) / 60;
      if (!(minutes > 0)) empty = true;
      words = minutes * wpm;
    }

    return {
      empty: empty, words: words, minutes: minutes, wpm: wpm,
      rec: rec, editFactor: isFinite(editFactor) ? editFactor : 0,
      goodSpeed: wpm >= 60 && wpm <= 260,
      goodRec: rec >= 1 && rec <= 10
    };
  }

  /* ---------- time + size rendering ---------- */

  function renderSession() {
    var s = readSession();
    var invalid = $('vo-invalid');
    invalid.hidden = true;

    if (s.empty) { emptySession(); return; }
    if (!s.goodSpeed) {
      invalid.textContent = 'Speaking speed should be between 60 and 260 words per minute — below that it is an audiobook crawl, above it an auctioneer.';
      invalid.hidden = false;
      emptySession();
      return;
    }
    if (!s.goodRec) {
      invalid.textContent = 'The retake factor should be between 1 and 10. It is how many minutes you spend in the booth for each finished minute.';
      invalid.hidden = false;
      emptySession();
      return;
    }

    var booth = s.minutes * s.rec;          // minutes
    var edit = s.minutes * s.editFactor;    // minutes
    var total = booth + edit;

    $('vo-hero').textContent = clock(s.minutes);
    $('vo-hero-sub').textContent = group(Math.round(s.words)) + ' words at ' + group(s.wpm) + ' wpm · ' +
      durLong(booth) + ' in the booth · ' + durLong(edit) + ' editing';
    $('vo-st-words').textContent = group(Math.round(s.words));
    $('vo-st-booth').textContent = durLong(booth);
    $('vo-st-edit').textContent = durLong(edit);
    $('vo-st-total').textContent = durLong(total);

    var split = total > 0 ? booth / total : 0;
    $('vo-bar-booth').style.width = (split * 100).toFixed(1) + '%';
    $('vo-bar-edit').style.width = ((1 - split) * 100).toFixed(1) + '%';
    $('vo-bar-booth-lbl').textContent = 'Booth ' + durLong(booth);
    $('vo-bar-edit-lbl').textContent = 'Edit ' + durLong(edit);

    renderSize(s.minutes);
    renderCost(s);
    buildSummary(s, booth, edit);
  }

  function emptySession() {
    lastSummary = '';
    $('vo-hero').textContent = '—';
    $('vo-hero-sub').textContent = 'Enter a word count, or a target length, to see the finished runtime and the hours behind it.';
    $('vo-st-words').textContent = '—';
    $('vo-st-booth').textContent = '—';
    $('vo-st-edit').textContent = '—';
    $('vo-st-total').textContent = '—';
    $('vo-bar-booth').style.width = '0%';
    $('vo-bar-edit').style.width = '0%';
    $('vo-bar-booth-lbl').textContent = 'Booth —';
    $('vo-bar-edit-lbl').textContent = 'Edit —';
    $('vo-size').textContent = '—';
    $('vo-size-sub').textContent = 'Pick a format to see the delivery size.';
    $('vo-size-hour').textContent = '—';
    $('vo-size-note').textContent = FORMATS[$('vo-format').value].note;
    $('vo-units').textContent = 'the finished length above';
    $('vo-c-note').textContent = 'Fill in the script to price the job.';
    ['talent', 'edit', 'studio', 'usage', 'total'].forEach(function (k) {
      ['low', 'mid', 'high'].forEach(function (c) { $('vo-c-' + k + '-' + c).textContent = '—'; });
    });
    ['low', 'mid', 'high'].forEach(function (c) {
      var cell = $('vo-r-' + c);
      if (cell) cell.textContent = '';
    });
    $('vo-c-permin').textContent = '—';
    $('vo-summary').textContent = 'Enter a script to generate the estimate.';
  }

  function renderSize(minutes) {
    var f = FORMATS[$('vo-format').value];
    var seconds = minutes * 60;
    var mb = f.bps * seconds / 8 / 1e6;
    var mbHour = f.bps * 3600 / 8 / 1e6;
    var sub = f.name.indexOf('kbps') === -1 ? f.name + ' · ' + group(Math.round(f.bps / 1000)) + ' kbps' : f.name;
    $('vo-size').textContent = mbSize(mb);
    $('vo-size-sub').textContent = sub;
    $('vo-size-hour').textContent = mbSize(mbHour) + ' per finished hour';
    $('vo-size-note').textContent = f.note;
  }

  /* ---------- cost ---------- */

  function unitCount(basis, s) {
    if (basis.unit === 'min') return s.minutes;
    if (basis.unit === 'word') return s.words;
    if (basis.unit === 'fh') return s.minutes / 60;
    if (basis.unit === 'hour') return (s.minutes * s.rec + s.minutes * s.editFactor) / 60;
    return 1;
  }

  // The published minimum for this length: a length bracket where the guide
  // uses one (corporate and medical narration), otherwise a project minimum.
  function floorFor(basis, minutes) {
    if (basis.steps) {
      for (var i = 0; i < basis.steps.length; i++) {
        if (minutes <= basis.steps[i].max) return { v: basis.steps[i].v, label: basis.steps[i].label };
      }
      return { v: [0, 0, 0], label: '' };
    }
    return { v: basis.floor, label: '' };
  }

  function planCost(s) {
    var key = $('vo-basis').value;
    var basis = BASIS[key];
    var units = unitCount(basis, s);
    var fl = floorFor(basis, s.minutes);
    var out = { basisKey: key, basis: basis, units: units, floorBound: false, floorLabel: fl.label };

    ['low', 'mid', 'high'].forEach(function (c, i) {
      var rate = num($('vo-rate-' + c).value);
      var raw = isFinite(rate) ? rate * units : 0;
      var floor = fl.v[i];
      var talent = Math.max(raw, floor);
      if (floor > 0 && raw < floor) out.floorBound = true;
      out['talent_' + c] = talent;
      out['raw_' + c] = raw;

      var eHours = s.minutes * s.editFactor / 60;
      var eRate = num($('vo-edit-' + c).value);
      out['edit_' + c] = $('vo-edit-on').checked && eHours > 0 && isFinite(eRate) ? eHours * eRate : 0;

      var studio = num($('vo-studio').value);
      out['studio_' + c] = isFinite(studio) ? studio * (s.minutes * (s.rec + s.editFactor) / 60) : 0;

      var usage = num($('vo-usage').value);
      out['usage_' + c] = isFinite(usage) ? usage : 0;

      out['total_' + c] = out['talent_' + c] + out['edit_' + c] + out['studio_' + c] + out['usage_' + c];
    });
    return out;
  }

  function renderCost(s) {
    var c = planCost(s);
    ['talent', 'edit', 'studio', 'usage', 'total'].forEach(function (k) {
      $('vo-c-' + k + '-low').textContent = money(c[k + '_low']);
      $('vo-c-' + k + '-mid').textContent = money(c[k + '_mid']);
      $('vo-c-' + k + '-high').textContent = money(c[k + '_high']);
      var range = $('vo-r-' + k);
      if (range) range.textContent = money(c[k + '_low']) + ' – ' + money(c[k + '_high']);
    });

    $('vo-c-permin').textContent = s.minutes > 0 ? money(c.total_mid / s.minutes) : '—';

    var u = c.basis.unit;
    var unitWords = { min: 'finished minute', word: 'word', fh: 'finished hour', hour: 'studio hour' };
    var shown;
    if (u === 'flat') {
      shown = 'one project';
    } else {
      var digits = (u === 'fh' || u === 'hour') ? 2 : 0;
      var n = (u === 'fh' || u === 'hour') ? c.units : Math.round(c.units);
      shown = group(n, digits) + ' ' + (n === 1 ? unitWords[u] : unitWords[u] + 's');
    }

    var note = c.basis.note;
    if (c.floorBound) {
      note = (c.floorLabel ? 'A ' + clock(s.minutes) + ' script falls in the ' + c.floorLabel + '. ' : 'A minimum applies here. ') +
        'At these per-unit rates ' + shown + ' would come to ' + money(c.raw_low) + '–' + money(c.raw_high) + ', so the published figure takes over. ' + c.basis.note;
    }
    $('vo-c-note').textContent = note;
    $('vo-units').textContent = shown;
    $('vo-rate-unit').textContent = c.basis.unitLabel;
    $('vo-bracket-hint').textContent = c.basis.steps
      ? ' Up to 20 minutes, this job is quoted in length brackets, and the bracket overrides any lower per-minute figure.'
      : '';
  }

  /* ---------- summary ---------- */

  function buildSummary(s, booth, edit) {
    var c = planCost(s);
    var f = FORMATS[$('vo-format').value];
    var mb = f.bps * s.minutes * 60 / 8 / 1e6;

    var lines = [
      'Voiceover / podcast estimate',
      'Script: ' + group(Math.round(s.words)) + ' words at ' + group(s.wpm) + ' words per minute',
      'Finished length: ' + clock(s.minutes),
      'Booth time: ' + durLong(booth) + ' (×' + s.rec + ' retakes) · editing: ' + durLong(edit) + ' (' + s.editFactor + ' h per finished hour)',
      'Total work time: ' + durLong(booth + edit),
      'Delivery file: ' + f.name + ' — ' + mbSize(mb) + ' (' + mbSize(f.bps * 3600 / 8 / 1e6) + ' per finished hour)',
      'Rate: ' + c.basis.section + ' at ' + money(num($('vo-rate-low').value)) + '–' + money(num($('vo-rate-high').value)) + ' ' + c.basis.unitLabel,
      'Talent: ' + money(c.talent_low) + ' / ' + money(c.talent_mid) + ' / ' + money(c.talent_high),
      $('vo-edit-on').checked ? 'Editing: ' + money(c.edit_low) + ' / ' + money(c.edit_mid) + ' / ' + money(c.edit_high) : 'Editing: included in the talent fee',
      (c.studio_low > 0 ? 'Studio or engineer: ' + money(c.studio_low) + ' / ' + money(c.studio_mid) + ' / ' + money(c.studio_high) : ''),
      (c.usage_low > 0 ? 'Usage or licensing: ' + money(c.usage_low) : ''),
      'Quote: Low ' + money(c.total_low) + ' · Suggested ' + money(c.total_mid) + ' · High ' + money(c.total_high),
      'Suggested cost per finished minute: ' + money(c.total_mid / s.minutes),
      c.floorBound ? 'Note: ' + (c.floorLabel ? 'the ' + c.floorLabel + ' sets the price' : 'a project minimum sets the price') + ' — a short script does not scale down with the per-unit rate.' : '',
      'Estimates: GVAA rate guide (September 2026 update) for voice rates, 2026 podcast and audiobook editing ranges; file sizes are arithmetic (bitrate × time), not a guess.'
    ].filter(Boolean);

    lastSummary = lines.join('\n');
    $('vo-summary').textContent = lastSummary;
  }

  /* ---------- mode ---------- */

  function applyMode() {
    var words = state.mode === 'words';
    $('vo-field-words').hidden = !words;
    $('vo-field-length').hidden = words;
    document.querySelectorAll('[data-vo-mode]').forEach(function (b) {
      var on = b.getAttribute('data-vo-mode') === state.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('vo-mode-hint').textContent = words
      ? 'Paste the script into a word counter first — this page needs the count, not the text. 150 words per minute is an unhurried read.'
      : 'Type the length you have to fill. The word count you need is back-calculated at the chosen speed.';
  }

  function switchMode(next) {
    if (next === state.mode) return;
    var s = readSession();
    if (next === 'length' && isFinite(s.minutes) && s.minutes > 0) {
      var total = Math.round(s.minutes * 60);
      $('vo-min').value = String(Math.floor(total / 60));
      $('vo-sec').value = pad(total % 60);
    } else if (next === 'words' && isFinite(s.words) && s.words > 0) {
      $('vo-words').value = String(Math.round(s.words));
    }
    state.mode = next;
    applyMode();
    renderSession();
  }

  /* ---------- rate basis ---------- */

  function applyBasis(refill) {
    var b = BASIS[$('vo-basis').value];
    $('vo-rate-unit').textContent = b.unitLabel;
    if (refill) {
      $('vo-rate-low').value = String(b.low);
      $('vo-rate-mid').value = String(b.mid);
      $('vo-rate-high').value = String(b.high);
      $('vo-edit-on').checked = !b.editingOff;
    }
    // A new rate basis changes the quote and the summary together.
    renderSession();
  }

  /* ---------- sample / clear ---------- */

  function loadSample() {
    state.mode = 'words';
    applyMode();
    $('vo-words').value = '1800';
    $('vo-min').value = '';
    $('vo-sec').value = '';
    $('vo-wpm').value = '150';
    $('vo-record').value = '2';
    $('vo-edit').value = '1.5';
    $('vo-basis').value = 'narration';
    $('vo-format').value = 'mp3-192';
    $('vo-edit-on').checked = true;
    $('vo-edit-low').value = '45';
    $('vo-edit-mid').value = '60';
    $('vo-edit-high').value = '100';
    $('vo-studio').value = '0';
    $('vo-usage').value = '0';
    applyBasis(true);
    markChip('wpm', 150);
    markChip('rec', 2);
    renderSession();
  }

  function clearAll() {
    ['vo-words', 'vo-min', 'vo-sec', 'vo-studio', 'vo-usage'].forEach(function (id) { $(id).value = ''; });
    $('vo-wpm').value = '150';
    $('vo-record').value = '2';
    $('vo-edit').value = '1.5';
    $('vo-edit-on').checked = true;
    $('vo-basis').value = 'narration';
    $('vo-format').value = 'mp3-192';
    applyBasis(true);
    markChip('wpm', 150);
    markChip('rec', 2);
    $('vo-invalid').hidden = true;
    renderSession();
  }

  function markChip(kind, value) {
    document.querySelectorAll('[data-' + kind + ']').forEach(function (b) {
      b.classList.toggle('is-active', num(b.getAttribute('data-' + kind)) === value);
    });
  }

  /* ---------- wiring ---------- */

  document.addEventListener('DOMContentLoaded', function () {
    applyMode();
    applyBasis(false);
    renderSession();

    document.querySelectorAll('[data-vo-mode]').forEach(function (b) {
      b.addEventListener('click', function () { switchMode(b.getAttribute('data-vo-mode')); });
    });

    ['vo-words', 'vo-min', 'vo-sec'].forEach(function (id) {
      $(id).addEventListener('input', renderSession);
    });

    $('vo-wpm').addEventListener('input', function () {
      markChip('wpm', num(this.value));
      renderSession();
    });
    $('vo-record').addEventListener('input', function () {
      markChip('rec', num(this.value));
      renderSession();
    });
    $('vo-edit').addEventListener('change', renderSession);
    $('vo-format').addEventListener('change', renderSession);

    document.querySelectorAll('[data-wpm]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('vo-wpm').value = b.getAttribute('data-wpm');
        markChip('wpm', num(b.getAttribute('data-wpm')));
        renderSession();
      });
    });
    document.querySelectorAll('[data-rec]').forEach(function (b) {
      b.addEventListener('click', function () {
        $('vo-record').value = b.getAttribute('data-rec');
        markChip('rec', num(b.getAttribute('data-rec')));
        renderSession();
      });
    });

    $('vo-basis').addEventListener('change', function () { applyBasis(true); });
    ['vo-rate-low', 'vo-rate-mid', 'vo-rate-high', 'vo-edit-low', 'vo-edit-mid', 'vo-edit-high', 'vo-studio', 'vo-usage'].forEach(function (id) {
      $(id).addEventListener('input', renderSession);
    });
    $('vo-edit-on').addEventListener('change', renderSession);

    $('vo-sample').addEventListener('click', loadSample);
    $('vo-clear').addEventListener('click', clearAll);
    $('vo-copy').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Enter a script to generate the estimate.', this, 'Copy estimate');
    });
    $('vo-copy-2').addEventListener('click', function () {
      window.cfCopy(lastSummary || 'Enter a script to generate the estimate.', this, 'Copy');
    });
  });
})();
