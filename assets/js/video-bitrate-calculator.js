/* Video File Size & Bitrate Estimator
   Pure client-side arithmetic. Nothing is sent anywhere.
   Units: bitrates in kbps/Mbps as decimal, file sizes as decimal MB (1 MB = 1,000,000 bytes). */
(function () {
  'use strict';

  /* ---------- data ---------- */

  var PRESETS = [
    { id: 'y1080p30', label: 'YouTube 1080p · 30 fps', short: '1080p30', mbps: 8 },
    { id: 'y1080p60', label: 'YouTube 1080p · 60 fps', short: '1080p60', mbps: 12 },
    { id: 'shorts1080', label: 'Shorts / Reels / TikTok 1080×1920 · 30 fps', short: 'Vertical 1080p30', mbps: 8 },
    { id: 'vertical12', label: 'Reels / TikTok 1080×1920 · high motion', short: 'Vertical 1080p, high motion', mbps: 12 },
    { id: 'y720p30', label: 'YouTube 720p · 30 fps', short: '720p30', mbps: 5 },
    { id: 'y1440p30', label: 'YouTube 1440p · 30 fps', short: '1440p30', mbps: 16 },
    { id: 'y4k30', label: 'YouTube 4K · 30 fps', short: '4K30', mbps: 40 },
    { id: 'y4k60', label: 'YouTube 4K · 60 fps', short: '4K60', mbps: 60 },
    { id: 'custom', label: 'Custom bitrate', short: 'Custom', mbps: null }
  ];

  var PRESET_NOTES = {
    y1080p30: 'YouTube’s published recommendation for 1080p at 24–30 fps. Many editors export around 12 Mbps so the second encoding pass keeps the picture clean.',
    y1080p60: 'YouTube’s published recommendation for 1080p at 48–60 fps. Only worth it if you actually shot at 60.',
    shorts1080: 'Vertical 1080 has the same pixel count as 1080p. 8 Mbps is the widely used safe target; Instagram publishes no bitrate for app uploads and caps API uploads at 25 Mbps.',
    vertical12: 'For fast pans, grain, confetti or water, where compression shows first. Meta’s publishing API caps Reels at 25 Mbps.',
    y720p30: 'YouTube’s published recommendation for 720p at 24–30 fps. The right choice when a chat or email size limit is the real constraint.',
    y1440p30: 'YouTube’s published recommendation for 1440p at 24–30 fps.',
    y4k30: 'YouTube publishes 35–45 Mbps for 4K at 24–30 fps; 40 is the middle of that range.',
    y4k60: 'YouTube publishes 53–68 Mbps for 4K at 48–60 fps; 60 sits inside that range.',
    custom: 'Type any video bitrate in the field below — the figure your editor preset or a client asked for.'
  };

  var CAPS = [
    { label: 'Discord free upload', mb: 10 },
    { label: 'Email attachment (Gmail)', mb: 25 },
    { label: 'Discord Nitro Basic', mb: 50 },
    { label: 'WhatsApp video message', mb: 64 },
    { label: 'KakaoTalk video', mb: 300 },
    { label: 'X / Twitter upload', mb: 512 },
    { label: 'Slack free file', mb: 1024 }
  ];

  var EFFICIENCY = 0.85;   // usable share of the advertised upload speed

  /* ---------- elements ---------- */

  var el = {
    min: document.getElementById('vb-min'),
    sec: document.getElementById('vb-sec'),
    preset: document.getElementById('vb-preset'),
    video: document.getElementById('vb-video'),
    audio: document.getElementById('vb-audio'),
    upload: document.getElementById('vb-upload'),
    cap: document.getElementById('vb-cap'),
    capCustom: document.getElementById('vb-cap-custom'),
    capCustomWrap: document.getElementById('cap-custom-wrap')
  };
  if (!el.video) return;

  var els = {
    chips: Array.prototype.slice.call(document.querySelectorAll('.vb-len-chip')),
    lenBadge: document.getElementById('len-badge'),
    presetHint: document.getElementById('preset-hint'),
    heroPill: document.getElementById('hero-pill'),
    heroValue: document.getElementById('hero-value'),
    heroUnit: document.getElementById('hero-unit'),
    heroSub: document.getElementById('hero-sub'),
    gaugeName: document.getElementById('gauge-name'),
    gaugeVal: document.getElementById('gauge-val'),
    gaugeFill: document.getElementById('gauge-fill'),
    gaugeNote: document.getElementById('gauge-note'),
    statBitrate: document.getElementById('stat-bitrate'),
    statBitrateSub: document.getElementById('stat-bitrate-sub'),
    statMinute: document.getElementById('stat-minute'),
    statMinuteSub: document.getElementById('stat-minute-sub'),
    statUpload: document.getElementById('stat-upload'),
    statUploadSub: document.getElementById('stat-upload-sub'),
    statCapMax: document.getElementById('stat-capmax'),
    statCapMaxSub: document.getElementById('stat-capmax-sub'),
    capBody: document.getElementById('cap-body'),
    presetBody: document.getElementById('preset-body'),
    summary: document.getElementById('summary'),
    tipText: document.getElementById('tip-text')
  };

  var lastSummary = '';

  /* ---------- helpers ---------- */

  function parseNum(value) {
    if (value == null) return 0;
    var raw = String(value).trim().toLowerCase().replace(/\s+/g, '').replace(/,/g, '');
    var mult = 1;
    if (/k$/.test(raw)) mult = 1e3;
    else if (/m$/.test(raw)) mult = 1e6;
    else if (/g$/.test(raw)) mult = 1e9;
    var cleaned = raw.replace(/[^0-9.]/g, '');
    var parts = cleaned.split('.');
    if (parts.length > 2) cleaned = parts[0] + '.' + parts.slice(1).join('');
    var n = parseFloat(cleaned);
    return isFinite(n) && n > 0 ? n * mult : 0;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmtSize(mb) {
    if (!isFinite(mb) || mb <= 0) return '—';
    if (mb >= 1000) return (mb / 1000).toFixed(2) + ' GB';
    if (mb >= 100) return Math.round(mb) + ' MB';
    if (mb >= 10) return mb.toFixed(1) + ' MB';
    return mb.toFixed(2) + ' MB';
  }

  // split into value + unit for the big hero number
  function sizeParts(mb) {
    if (!isFinite(mb) || mb <= 0) return { v: '—', u: 'MB' };
    if (mb >= 1000) return { v: (mb / 1000).toFixed(2), u: 'GB' };
    if (mb >= 100) return { v: String(Math.round(mb)), u: 'MB' };
    if (mb >= 10) return { v: mb.toFixed(1), u: 'MB' };
    return { v: mb.toFixed(2), u: 'MB' };
  }

  function fmtClock(sec) {
    if (!isFinite(sec) || sec <= 0) return '0 s';
    var s = Math.round(sec);
    if (s < 60) return s + ' s';
    if (s < 3600) return Math.floor(s / 60) + ' min ' + pad(s % 60) + ' s';
    return Math.floor(s / 3600) + ' h ' + pad(Math.floor((s % 3600) / 60)) + ' min';
  }

  function fmtRate(mbps) {
    if (!isFinite(mbps) || mbps <= 0) return '—';
    if (mbps >= 10) return mbps.toFixed(1) + ' Mbps';
    return mbps.toFixed(2) + ' Mbps';
  }

  function currentPreset() {
    var id = el.preset.value;
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return PRESETS[PRESETS.length - 1];
  }

  function durationSeconds() {
    var m = Math.round(parseNum(el.min.value));
    var s = Math.round(parseNum(el.sec.value));
    var total = m * 60 + s;
    return total > 0 ? total : 0;
  }

  function capLimit() {
    if (el.cap.value === 'custom') return parseNum(el.capCustom.value);
    return parseNum(el.cap.value);
  }

  function capLabel() {
    if (el.cap.value === 'custom') {
      var mb = parseNum(el.capCustom.value);
      return mb > 0 ? 'Custom limit · ' + fmtSize(mb) : 'Custom limit';
    }
    for (var i = 0; i < CAPS.length; i++) {
      if (String(CAPS[i].mb) === el.cap.value) return CAPS[i].label + ' · ' + fmtSize(CAPS[i].mb);
    }
    return 'Size limit';
  }

  /* ---------- calculation ---------- */

  function compute() {
    var dur = durationSeconds();
    var videoMbps = parseNum(el.video.value);
    var audioKbps = parseNum(el.audio.value);
    var uploadMbps = parseNum(el.upload.value);
    var preset = currentPreset();

    var totalKbps = videoMbps * 1000 + audioKbps;
    var bytes = totalKbps > 0 && dur > 0 ? totalKbps * 1000 / 8 * dur : 0;
    var mb = bytes / 1e6;

    var uploadSec = bytes > 0 && videoMbps > 0 && uploadMbps > 0 ? bytes * 8 / (uploadMbps * 1e6 * EFFICIENCY) : NaN;

    var limit = capLimit();
    var fits = limit > 0 && mb > 0 && videoMbps > 0 ? mb <= limit : null;
    var maxVideoMbps = limit > 0 && dur > 0 ? (limit * 8 / dur) - audioKbps / 1000 : NaN;
    var longestSec = limit > 0 && videoMbps > 0 && totalKbps > 0 ? limit * 1e6 * 8 / (totalKbps * 1000) : NaN;

    return {
      dur: dur,
      videoMbps: videoMbps,
      audioKbps: audioKbps,
      uploadMbps: uploadMbps,
      totalKbps: totalKbps,
      bytes: bytes,
      mb: mb,
      uploadSec: uploadSec,
      limit: limit,
      fits: fits,
      maxVideoMbps: maxVideoMbps,
      longestSec: longestSec,
      preset: preset
    };
  }

  /* ---------- render ---------- */

  function render() {
    var r = compute();
    var parts = sizeParts(r.mb);

    els.lenBadge.textContent = r.dur > 0 ? fmtClock(r.dur) : 'no length';

    // duration chips
    els.chips.forEach(function (chip) {
      var sec = Number(chip.getAttribute('data-sec'));
      chip.classList.toggle('is-active', sec === r.dur);
      chip.setAttribute('aria-pressed', sec === r.dur ? 'true' : 'false');
    });

    // hero
    els.heroValue.textContent = parts.v;
    els.heroUnit.textContent = parts.v === '—' ? '' : parts.u;
    els.heroPill.textContent = r.dur > 0 && r.videoMbps > 0
      ? r.preset.short + ' · ' + fmtRate(r.videoMbps)
      : '—';

    if (r.dur <= 0) {
      els.heroSub.textContent = 'Enter a length in minutes and seconds to see the file size.';
    } else if (r.videoMbps <= 0) {
      els.heroSub.textContent = 'Enter a video bitrate (or pick a preset) to see the file size.';
    } else {
      els.heroSub.textContent = fmtClock(r.dur) + ' of video at ' + fmtRate(r.videoMbps) + ' plus ' +
        (r.audioKbps > 0 ? r.audioKbps + ' kbps audio' : 'no audio') + ' — ' + fmtSize(r.mb) + '.';
    }

    // gauge
    var limit = r.limit;
    els.gaugeName.textContent = capLabel() + (limit > 0 ? '' : '');
    if (limit > 0 && r.mb > 0) {
      var pct = r.mb / limit * 100;
      els.gaugeVal.textContent = fmtSize(r.mb) + ' of ' + fmtSize(limit);
      els.gaugeFill.style.width = Math.min(100, pct) + '%';
      els.gaugeFill.className = 'gauge-fill' + (pct > 100 ? ' is-over' : (pct > 85 ? ' is-warn' : ''));
      if (r.fits) {
        els.gaugeNote.textContent = 'Fits with ' + fmtSize(limit - r.mb) + ' to spare. The cap itself allows up to ' +
          fmtRate(r.maxVideoMbps) + ' of video at this runtime.';
        els.gaugeNote.className = 'gauge-note';
      } else {
        els.gaugeNote.textContent = r.maxVideoMbps > 0
          ? 'About ' + fmtSize(r.mb - limit) + ' over the limit. To fit, keep the video bitrate at ' + fmtRate(r.maxVideoMbps) +
            ' or lower, or trim the clip to ' + fmtClock(r.longestSec) + '.'
          : 'About ' + fmtSize(r.mb - limit) + ' over the limit. Even a near-zero video bitrate would not fit at this runtime: at the current bitrate the clip has to be ' + fmtClock(r.longestSec) + ' or shorter.';
        els.gaugeNote.className = 'gauge-note is-over';
      }
    } else {
      els.gaugeVal.textContent = '—';
      els.gaugeFill.style.width = '0';
      els.gaugeFill.className = 'gauge-fill';
      els.gaugeNote.textContent = limit <= 0
        ? 'Enter a size limit to see how much room the clip leaves.'
        : 'Enter a length and a bitrate first.';
      els.gaugeNote.className = 'gauge-note';
    }

    // stats
    els.statBitrate.textContent = r.videoMbps > 0 ? fmtRate(r.totalKbps / 1000) : '—';
    els.statBitrateSub.textContent = r.videoMbps > 0
      ? fmtRate(r.videoMbps) + ' video + ' + (r.audioKbps > 0 ? r.audioKbps + ' kbps' : '0 kbps') + ' audio'
      : 'video + audio';

    els.statMinute.textContent = r.totalKbps > 0 && r.videoMbps > 0 ? fmtSize(r.totalKbps * 1000 / 8 * 60 / 1e6) : '—';
    els.statMinuteSub.textContent = r.totalKbps > 0 && r.videoMbps > 0
      ? fmtSize(r.totalKbps * 1000 / 8 / 1e6) + ' per second'
      : 'depends on the bitrate';

    els.statUpload.textContent = isFinite(r.uploadSec) ? fmtClock(r.uploadSec) : '—';
    els.statUploadSub.textContent = r.uploadMbps > 0
      ? 'at ' + r.uploadMbps + ' Mbps (' + (r.uploadMbps * EFFICIENCY).toFixed(1) + ' Mbps usable)'
      : 'enter your upload speed';

    els.statCapMax.textContent = isFinite(r.maxVideoMbps) && r.maxVideoMbps > 0 ? fmtRate(r.maxVideoMbps) : '—';
    els.statCapMaxSub.textContent = limit > 0
      ? 'for ' + fmtSize(limit) + ' at ' + (r.dur > 0 ? fmtClock(r.dur) : 'this runtime')
      : 'pick a size limit';

    // cap table
    els.capBody.innerHTML = CAPS.map(function (cap) {
      var isTarget = String(cap.mb) === el.cap.value;
      var maxV = r.dur > 0 ? (cap.mb * 8 / r.dur) - r.audioKbps / 1000 : NaN;
      var longest = r.videoMbps > 0 && r.totalKbps > 0 ? cap.mb * 1e6 * 8 / (r.totalKbps * 1000) : NaN;
      var verdict;
      if (r.mb <= 0 || r.videoMbps <= 0) {
        verdict = '<span class="vb-fit na">add a length</span>';
      } else if (r.mb <= cap.mb) {
        verdict = '<span class="vb-fit ok">fits · ' + fmtSize(cap.mb - r.mb) + ' spare</span>';
      } else {
        verdict = '<span class="vb-fit over">over by ' + fmtSize(r.mb - cap.mb) + '</span>';
      }
      return '<tr' + (isTarget ? ' class="is-target"' : '') + '>' +
        '<td>' + cap.label + '</td>' +
        '<td class="num">' + fmtSize(cap.mb) + '</td>' +
        '<td class="num">' + (isFinite(maxV) && maxV > 0 ? fmtRate(maxV) : '—') + '</td>' +
        '<td class="num">' + (isFinite(longest) ? fmtClock(longest) : '—') + '</td>' +
        '<td>' + verdict + '</td>' +
        '</tr>';
    }).join('');

    // preset table
    els.presetBody.innerHTML = PRESETS.filter(function (p) { return p.mbps; }).map(function (p) {
      var bytes = (p.mbps * 1000 + r.audioKbps) * 1000 / 8 * (r.dur || 0);
      var size = bytes / 1e6;
      var up = r.uploadMbps > 0 && bytes > 0 ? bytes * 8 / (r.uploadMbps * 1e6 * EFFICIENCY) : NaN;
      var isCurrent = r.preset.id === p.id;
      return '<tr' + (isCurrent ? ' class="is-target"' : '') + '>' +
        '<td>' + p.short + '</td>' +
        '<td class="num">' + p.mbps + ' Mbps</td>' +
        '<td class="num">' + (r.dur > 0 ? fmtSize(size) : '—') + '</td>' +
        '<td class="num">' + (isFinite(up) ? fmtClock(up) : '—') + '</td>' +
        '</tr>';
    }).join('');

    // contextual tip
    if (r.dur <= 0 || r.videoMbps <= 0) {
      els.tipText.textContent = 'The file size is a constant-bitrate estimate. A real VBR export usually lands a little under it on simple scenes.';
    } else if (isFinite(r.uploadSec) && r.uploadSec > 600) {
      els.tipText.textContent = 'This upload takes over ten minutes at your stated speed. If the destination re-encodes anyway, a lower bitrate saves time and costs nothing visible.';
    } else if (r.fits === false) {
      els.tipText.textContent = 'The clip is over the selected limit. Under a hard cap the picture goes first: drop the resolution to 720p or trim the runtime rather than starving the encoder mid-scene.';
    } else if (r.fits === true) {
      els.tipText.textContent = 'It fits, with room to spare. That spare room is free quality: you could raise the video bitrate to ' + fmtRate(r.maxVideoMbps) + ' and still land inside the limit.';
    } else {
      els.tipText.textContent = 'The file size is a constant-bitrate estimate. A real VBR export usually lands a little under it on simple scenes.';
    }

    // summary
    var lines = [];
    lines.push('Video size estimate — ' + (r.preset.id === 'custom' ? 'custom bitrate' : r.preset.label));
    if (r.dur <= 0 || r.videoMbps <= 0) {
      lines.push('Enter a length and a video bitrate to get a figure.');
    } else {
      lines.push('Length: ' + fmtClock(r.dur));
      lines.push('Video: ' + fmtRate(r.videoMbps) + ' · Audio: ' + r.audioKbps + ' kbps');
      lines.push('File size: ' + fmtSize(r.mb) + ' (' + fmtSize(r.totalKbps * 1000 / 8 / 1e6) + ' per second, ' + fmtSize(r.totalKbps * 1000 / 8 * 60 / 1e6) + ' per minute)');
      if (isFinite(r.uploadSec)) lines.push('Upload at ' + r.uploadMbps + ' Mbps: about ' + fmtClock(r.uploadSec));
      if (limit > 0) {
        lines.push('Limit ' + fmtSize(limit) + ': ' + (r.fits ? 'fits, ' + fmtSize(limit - r.mb) + ' spare' : 'over by ' + fmtSize(r.mb - limit)));
        if (r.maxVideoMbps > 0) lines.push('Highest video bitrate for that limit at this runtime: ' + fmtRate(r.maxVideoMbps) + ' (audio held at ' + r.audioKbps + ' kbps)');
        else lines.push('No positive video bitrate fits that limit at this runtime — shorten the clip.');
      }
    }
    lines.push('Calculated with CreatorFlow Tools — video-bitrate-calculator');
    lastSummary = lines.join('\n');
    els.summary.textContent = lastSummary;
  }

  /* ---------- events ---------- */

  els.chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var sec = Number(chip.getAttribute('data-sec'));
      el.min.value = String(Math.floor(sec / 60));
      el.sec.value = String(sec % 60);
      render();
    });
  });

  el.preset.addEventListener('change', function () {
    var p = currentPreset();
    els.presetHint.textContent = PRESET_NOTES[p.id] || '';
    if (p.mbps) {
      el.video.value = String(p.mbps);
      render();
    } else {
      el.video.focus();
      el.video.select();
      render();
    }
  });

  el.video.addEventListener('input', function () {
    var v = parseNum(el.video.value);
    var matched = null;
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].mbps && Math.abs(PRESETS[i].mbps - v) < 0.0001) { matched = PRESETS[i]; break; }
    }
    if (matched) {
      if (el.preset.value !== matched.id) {
        el.preset.value = matched.id;
        els.presetHint.textContent = PRESET_NOTES[matched.id] || '';
      }
    } else if (el.preset.value !== 'custom') {
      el.preset.value = 'custom';
      els.presetHint.textContent = PRESET_NOTES.custom;
    }
    render();
  });

  el.cap.addEventListener('change', function () {
    var custom = el.cap.value === 'custom';
    el.capCustomWrap.style.display = custom ? '' : 'none';
    if (custom && !el.capCustom.value) {
      el.capCustom.focus();
    }
    render();
  });

  [el.min, el.sec, el.audio, el.upload, el.capCustom].forEach(function (node) {
    node.addEventListener('input', render);
  });

  document.getElementById('sample-btn').addEventListener('click', function () {
    el.min.value = '0';
    el.sec.value = '45';
    el.preset.value = 'shorts1080';
    el.video.value = '10';
    el.audio.value = '128';
    el.upload.value = '20';
    el.cap.value = '25';
    el.capCustomWrap.style.display = 'none';
    els.presetHint.textContent = PRESET_NOTES.shorts1080;
    render();
  });

  document.getElementById('clear-btn').addEventListener('click', function () {
    el.min.value = '';
    el.sec.value = '';
    el.video.value = '';
    el.upload.value = '';
    render();
    el.sec.focus();
  });

  function copySummary(btn) {
    if (window.cfCopy) window.cfCopy(lastSummary, btn, 'Copy summary');
  }
  document.getElementById('copy-btn').addEventListener('click', function () { copySummary(this); });
  document.getElementById('copy-btn-2').addEventListener('click', function () { copySummary(this); });

  /* ---------- init ---------- */

  els.presetHint.textContent = PRESET_NOTES[el.preset.value] || '';
  render();
})();
