/* CreatorFlow Tools — AI Credits & Per-Video Cost Calculator
   Turns a monthly video volume into what an AI video + voiceover + captions stack costs:
   - each tool's credits / characters / minutes per video are multiplied by the monthly volume
   - the cheapest published plan whose allowance (and, for Submagic, video and length limit) covers it is chosen
   - plan prices are added into a monthly total, a cost per video and a cost per finished minute
   Prices are the makers' published US list prices read in December 2026; sources are printed on the page. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- formatting helpers ---------- */

  // Accepts 750, 1,000, 2.5k, $10, 45s
  function num(v) {
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s\u00a0$]/g, '').replace(/[%sS]$/, '');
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

  // Plan prices: drop the cents when the number is whole.
  function money(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(n * 100) / 100;
    return '$' + group(r, Math.abs(r - Math.round(r)) < 0.005 ? 0 : 2);
  }

  // Per-video / per-minute figures: always two decimals.
  function money2(n) {
    if (!isFinite(n)) return '—';
    return '$' + group(n, 2);
  }

  function trimNum(n) {
    if (!isFinite(n)) return '—';
    return String(Math.round(n * 100) / 100);
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function pct(n) {
    if (!isFinite(n)) return '—';
    var r = Math.round(n);
    if (r < 0) r = 0;
    return r + '%';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* ---------- reference data (sources are printed on the page) ---------- */

  // Video models. kind: 'flow' = per-second, seconds 11–15 cost double (Omni Flash 1.2);
  // 'clip' = fixed-length clip billed per clip; 'ps' = flat credits per second.
  var VIDEO_MODELS = {
    flow_omni_360: {
      provider: 'flow', providerName: 'Google Flow', label: 'Omni Flash 1.2 · 360p',
      kind: 'flow', rate: 1, maxSecs: 15,
      hint: 'Google Flow · Omni Flash 1.2 charges 1 credit a second up to 10 s (360p); seconds 11–15 cost 2 a second for subscribers.'
    },
    flow_omni_720: {
      provider: 'flow', providerName: 'Google Flow', label: 'Omni Flash 1.2 · 720p',
      kind: 'flow', rate: 3, maxSecs: 15,
      hint: 'Google Flow · Omni Flash 1.2 charges 3 credits a second up to 10 s (720p); seconds 11–15 cost 6 a second for subscribers.'
    },
    flow_veo_lite: {
      provider: 'flow', providerName: 'Google Flow', label: 'Veo 3.1 Lite · 720p (8-s clip)',
      kind: 'clip', clip: 8, clipCost: 10,
      hint: 'Google Flow · Veo 3.1 Lite makes fixed 4, 6 or 8-second clips for 10 credits each (5 on Google AI Ultra). Seconds ÷ 8, rounded up.'
    },
    kling_720_silent: {
      provider: 'kling', providerName: 'Kling', label: 'Kling 3.0 · 720p · silent',
      kind: 'ps', rate: 6,
      hint: 'Kling 3.0 charges 6 credits a second at 720p silent — 9 with native audio, 8/12 at 1080p.'
    },
    kling_720_audio: {
      provider: 'kling', providerName: 'Kling', label: 'Kling 3.0 · 720p · native audio',
      kind: 'ps', rate: 9,
      hint: 'Kling 3.0 charges 9 credits a second at 720p with native audio — 6 silent, 8/12 at 1080p.'
    },
    kling_1080_silent: {
      provider: 'kling', providerName: 'Kling', label: 'Kling 3.0 · 1080p · silent',
      kind: 'ps', rate: 8,
      hint: 'Kling 3.0 charges 8 credits a second at 1080p silent — 12 with native audio, 6/9 at 720p.'
    },
    kling_1080_audio: {
      provider: 'kling', providerName: 'Kling', label: 'Kling 3.0 · 1080p · native audio',
      kind: 'ps', rate: 12,
      hint: 'Kling 3.0 charges 12 credits a second at 1080p with native audio — 8 silent, 6/9 at 720p.'
    },
    runway_gen45: {
      provider: 'runway', providerName: 'Runway', label: 'Gen-4.5 · 720p · silent',
      kind: 'ps', rate: 12, maxSecs: 10,
      hint: 'Runway Gen-4.5 charges 12 credits a second (60 credits per 5 s), 720p and silent; clips run 2–10 s.'
    }
  };

  // Published plans. monthly / annual are per-month USD; annual = yearly price ÷ 12 where the maker publishes one.
  var TIERS = {
    flow: [
      { name: 'Google AI Plus', monthly: 4.99, annual: 4.99, credits: 200 },
      { name: 'Google AI Pro', monthly: 19.99, annual: 16.67, credits: 1000 },
      { name: 'Google AI Ultra (5x)', monthly: 99.99, annual: 99.99, credits: 10000 },
      { name: 'Google AI Ultra (20x)', monthly: 199.99, annual: 199.99, credits: 25000 }
    ],
    kling: [
      { name: 'Standard', monthly: 8.80, annual: 6.60, credits: 660 },
      { name: 'Pro', monthly: 32.56, annual: 24.42, credits: 3000 },
      { name: 'Premier', monthly: 181.99, annual: 136.67, credits: 18000 },
      { name: 'Ultra+', monthly: 544.99, annual: 408.58, credits: 57000 }
    ],
    runway: [
      { name: 'Standard', monthly: 15, annual: 12, credits: 625 },
      { name: 'Pro', monthly: 35, annual: 28, credits: 2250 },
      { name: 'Max', monthly: 95, annual: 76, credits: 9500 }
    ],
    elevenlabs: [
      { name: 'Starter', monthly: 6, annual: 5, credits: 30000 },
      { name: 'Creator', monthly: 22, annual: 18.33, credits: 121000 },
      { name: 'Pro', monthly: 99, annual: 82.50, credits: 600000 },
      { name: 'Scale', monthly: 299, annual: 249.17, credits: 1800000 },
      { name: 'Business', monthly: 990, annual: 825, credits: 6000000 }
    ],
    cartesia: [
      { name: 'Pro', monthly: 5, annual: 5, credits: 100000 },
      { name: 'Startup', monthly: 49, annual: 49, credits: 1250000 },
      { name: 'Scale', monthly: 299, annual: 299, credits: 8000000 }
    ],
    murf: [
      { name: 'Creator', monthly: 29, annual: 19, minutes: 120 },
      { name: 'Business', monthly: 99, annual: 66, minutes: 480 }
    ],
    submagic: [
      { name: 'Starter', monthly: 19, annual: 12, credits: 45, videos: 15, maxLen: 120 },
      { name: 'Pro', monthly: 39, annual: 23, credits: 120, videos: 40, maxLen: 300 },
      { name: 'Business', monthly: 69, annual: 41, credits: 300, videos: 100, maxLen: 1800 }
    ],
    captions: [
      { name: 'Max', monthly: 29.99, annual: 29.99, credits: 500 },
      { name: 'Frontier', monthly: 69.99, annual: 69.99, credits: 1400 },
      { name: 'Frontier 2x', monthly: 139.99, annual: 139.99, credits: 2800 },
      { name: 'Frontier 4x', monthly: 279.99, annual: 279.99, credits: 5600 }
    ],
    descript: [
      { name: 'Free', monthly: 0, annual: 0, minutes: 60, credits: 100 },
      { name: 'Hobbyist', monthly: 24, annual: 16, minutes: 600, credits: 400 },
      { name: 'Creator', monthly: 35, annual: 24, minutes: 1800, credits: 800 },
      { name: 'Business', monthly: 65, annual: 50, minutes: 2400, credits: 1500 }
    ],
    capcut: [
      { name: 'Free', monthly: 0, annual: 0, credits: 0 },
      { name: 'Pro', monthly: 19.99, annual: 15, credits: 1200 },
      { name: 'Team (2 seats)', monthly: 24.98, annual: 17.92, credits: 2400 },
      { name: 'Ultra', monthly: 79, annual: 75, credits: 8645 }
    ]
  };

  var VOICE_NAMES = { elevenlabs: 'ElevenLabs', cartesia: 'Cartesia (Sonic-3.6)', murf: 'Murf' };
  var CAP_NAMES = { submagic: 'Submagic', captions: 'Captions', descript: 'Descript', capcut: 'CapCut' };

  function tierCost(t, billing) {
    return billing === 'annual' ? t.annual : t.monthly;
  }

  function videoCredits(model, secs) {
    if (model.kind === 'clip') return Math.ceil(secs / model.clip) * model.clipCost;
    if (model.kind === 'flow') {
      var first = Math.min(secs, 10) * model.rate;
      var extra = Math.max(0, secs - 10) * model.rate * 2;
      return first + extra;
    }
    return secs * model.rate;
  }

  // Cheapest tier whose allowance covers need (and which passes the extra constraints, if any).
  function pickTier(tiers, key, need, billing, fits) {
    var best = null;
    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i];
      if (t[key] < need - 1e-9) continue;
      if (fits && !fits(t)) continue;
      var cost = tierCost(t, billing);
      if (!best || cost < best.cost) best = { tier: t, cost: cost };
    }
    return best;
  }

  /* ---------- reading and validating inputs ---------- */

  function readRaw() {
    var addons = 0;
    $$('#ai-submagic-panel input[type="checkbox"]').forEach(function (c) {
      if (c.checked) addons += parseFloat(c.getAttribute('data-credit')) || 0;
    });
    return {
      videosRaw: $('ai-videos').value.trim(),
      lengthRaw: $('ai-length').value.trim(),
      videoOn: $('ai-video-on').checked,
      videoModel: $('ai-video-model').value,
      videoSecsRaw: $('ai-video-secs').value.trim(),
      voiceOn: $('ai-voice-on').checked,
      voiceProvider: $('ai-voice-provider').value,
      voiceFlash: $('ai-voice-flash').checked,
      voiceCharsRaw: $('ai-voice-chars').value.trim(),
      capOn: $('ai-cap-on').checked,
      capProvider: $('ai-cap-provider').value,
      addonCredits: addons,
      addonCount: $$('#ai-submagic-panel input[type="checkbox"]').filter(function (c) { return c.checked; }).length,
      captionsCreditsRaw: $('ai-captions-credits').value.trim(),
      capcutCreditsRaw: $('ai-capcut-credits').value.trim(),
      billing: $('ai-billing').value
    };
  }

  // Show/hide the sub-panels that belong to the chosen provider.
  function syncPanels(raw) {
    $('ai-video-panel').hidden = !raw.videoOn;
    $('ai-voice-panel').hidden = !raw.voiceOn;
    $('ai-cap-panel').hidden = !raw.capOn;
    var murf = raw.voiceProvider === 'murf';
    $('ai-voice-chars-field').hidden = murf;
    $('ai-voice-flash-row').hidden = raw.voiceProvider !== 'elevenlabs';
    $('ai-voice-murf-hint').hidden = !murf;
    $('ai-submagic-panel').hidden = raw.capProvider !== 'submagic';
    $('ai-captions-panel').hidden = raw.capProvider !== 'captions';
    $('ai-descript-panel').hidden = raw.capProvider !== 'descript';
    $('ai-capcut-panel').hidden = raw.capProvider !== 'capcut';
  }

  function updateHints(raw) {
    var len = num(raw.lengthRaw);
    var lenOk = isFinite(len) && len > 0;

    // Auto voiceover estimate
    var autoChars = lenOk ? Math.round(len * 16.7) : NaN;
    var charsHint = $('ai-voice-chars-hint');
    if (lenOk) {
      charsHint.textContent = 'Leave blank to estimate from length: ' + group(autoChars) +
        ' characters (≈ 1,000 per finished minute, or 16.7 a second).';
    } else {
      charsHint.textContent = 'Leave blank to estimate from length (≈ 16.7 characters a second, about 1,000 per finished minute).';
    }

    // Video model hint
    var model = VIDEO_MODELS[raw.videoModel];
    $('ai-video-hint').textContent = model.hint;

    // Submagic running count
    var sm = 3 + raw.addonCredits;
    var smText = sm + ' credits per video (' + raw.addonCount + (raw.addonCount === 1 ? ' add-on' : ' add-ons') + ')';
    var vids = num(raw.videosRaw);
    if (isFinite(vids) && vids > 0) smText += ' → ' + group(Math.ceil(sm * vids)) + ' credits a month at ' + trimNum(vids) + ' videos';
    $('ai-submagic-count').textContent = smText;

    // Descript running minutes
    var dText = 'Descript bills media hours, so this uses your finished minutes';
    if (lenOk && isFinite(vids) && vids > 0) {
      var mins = vids * len / 60;
      dText += ': ' + trimNum(round1(mins)) + ' minutes (' + trimNum(round1(mins / 60 * 10) / 10) + ' h) a month';
      var descFree = mins <= 60 ? ' — covered by the Free plan (60 min, 720p with a watermark)' : '';
      dText += descFree;
    }
    dText += '. Dynamic captions are unlimited on every plan; AI features draw on the plan\'s AI credits.';
    $('ai-descript-hint').textContent = dText;
  }

  // Validate the inputs. Returns { state, errors, clean }.
  function evaluate(raw) {
    var anyFilled = [raw.videosRaw, raw.lengthRaw, raw.videoSecsRaw, raw.voiceCharsRaw, raw.captionsCreditsRaw, raw.capcutCreditsRaw]
      .some(function (s) { return s !== ''; });
    if (!anyFilled) return { state: 'waiting', errors: [] };

    var errors = [];
    var videos = num(raw.videosRaw);
    if (raw.videosRaw === '') errors.push('Enter videos per month.');
    else if (!isFinite(videos)) errors.push('Videos per month is not a number.');
    else if (videos < 1) errors.push('Videos per month must be at least 1.');
    else if (videos > 100000) errors.push('Videos per month looks too large — check the number.');

    var len = num(raw.lengthRaw);
    if (raw.lengthRaw === '') errors.push('Enter the average video length in seconds.');
    else if (!isFinite(len)) errors.push('Average length is not a number.');
    else if (len <= 0) errors.push('Average length must be greater than 0 seconds.');
    else if (len > 3600) errors.push('Average length runs up to 3,600 seconds.');

    var clean = {
      videos: videos, length: len, billing: raw.billing,
      videoOn: raw.videoOn, voiceOn: raw.voiceOn, capOn: raw.capOn
    };

    if (raw.videoOn) {
      var model = VIDEO_MODELS[raw.videoModel];
      var secs = num(raw.videoSecsRaw);
      if (raw.videoSecsRaw === '') errors.push('Enter the generated seconds per video, or untick AI video clips.');
      else if (!isFinite(secs)) errors.push('Generated seconds per video is not a number.');
      else if (secs <= 0) errors.push('Generated seconds per video must be greater than 0.');
      else if (secs > 600) errors.push('Generated seconds per video looks too long — check the number.');
      else if (model.maxSecs && secs > model.maxSecs) {
        errors.push(model.providerName === 'Google Flow'
          ? 'Google Flow Omni Flash 1.2 clips run up to 15 seconds.'
          : 'Runway Gen-4.5 clips run 2–10 seconds.');
      }
      clean.videoModel = raw.videoModel;
      clean.videoSecs = secs;
    }

    if (raw.voiceOn) {
      clean.voiceProvider = raw.voiceProvider;
      clean.voiceFlash = raw.voiceFlash;
      if (raw.voiceProvider !== 'murf') {
        if (raw.voiceCharsRaw === '') {
          clean.voiceCharsAuto = true;
          clean.voiceChars = Math.round(len * 16.7);
        } else {
          var chars = num(raw.voiceCharsRaw);
          if (!isFinite(chars)) errors.push('Characters per video is not a number.');
          else if (chars <= 0) errors.push('Characters per video must be greater than 0 (or leave it blank to estimate from length).');
          else if (chars > 10000000) errors.push('Characters per video looks too large — check the number.');
          clean.voiceCharsAuto = false;
          clean.voiceChars = chars;
        }
      }
    }

    if (raw.capOn) {
      clean.capProvider = raw.capProvider;
      clean.addonCredits = raw.addonCredits;
      clean.addonCount = raw.addonCount;
      if (raw.capProvider === 'submagic') {
        clean.submagicCredits = 3 + raw.addonCredits;
      } else if (raw.capProvider === 'captions') {
        var cpe = num(raw.captionsCreditsRaw);
        if (raw.captionsCreditsRaw === '') errors.push('Enter credits per AI Edit (Quick 3–20, Standard 50–420, Advanced 350–1,800, Ultra 800–10,000).');
        else if (!isFinite(cpe)) errors.push('Credits per AI Edit is not a number.');
        else if (cpe <= 0) errors.push('Credits per AI Edit must be greater than 0.');
        else if (cpe > 10000) errors.push('Captions AI Edit runs up to 10,000 credits.');
        clean.captionsCredits = cpe;
      } else if (raw.capProvider === 'capcut') {
        var cc = raw.capcutCreditsRaw === '' ? 0 : num(raw.capcutCreditsRaw);
        if (!isFinite(cc)) errors.push('AI credits per video is not a number (use 0 for captions only).');
        else if (cc < 0) errors.push('AI credits per video must be 0 or more.');
        clean.capcutCredits = cc;
      }
    }

    if (errors.length) return { state: 'invalid', errors: errors, clean: clean };
    if (!raw.videoOn && !raw.voiceOn && !raw.capOn) return { state: 'none', errors: [], clean: clean };
    return { state: 'ok', errors: [], clean: clean };
  }

  /* ---------- the stack ---------- */

  function computeStack(s, billing) {
    var videos = s.videos, len = s.length;
    var rows = [];
    var total = 0;
    var over = false;

    // 1. AI video clips
    if (s.videoOn) {
      var model = VIDEO_MODELS[s.videoModel];
      var per = videoCredits(model, s.videoSecs);
      var need = per * videos;
      var tiers = TIERS[model.provider];
      var pick = pickTier(tiers, 'credits', need, billing);
      var row = {
        key: 'video', title: 'AI video',
        sub: model.providerName + ' · ' + model.label,
        needText: group(Math.ceil(need)) + ' credits',
        detail: trimNum(per) + ' credits per video'
      };
      if (pick) {
        row.status = 'ok';
        row.plan = pick.tier.name;
        row.cost = pick.cost;
        row.cap = pick.tier.credits;
        row.headroom = pick.tier.credits > 0 ? ((pick.tier.credits - need) / pick.tier.credits) * 100 : NaN;
      } else {
        var top = tiers[tiers.length - 1];
        over = true;
        row.status = 'over';
        row.plan = 'No plan covers it';
        row.cost = tierCost(top, billing);
        row.cap = top.credits;
        row.headroom = NaN;
        row.overText = group(Math.ceil(need)) + ' credits needed — the largest plan (' + top.name + ') includes ' + group(top.credits) + '.';
      }
      row.perVideo = row.cost / videos;
      total += row.cost;
      rows.push(row);
    }

    // 2. AI voiceover
    if (s.voiceOn) {
      var vp = s.voiceProvider;
      var vTiers = TIERS[vp];
      var vRow = { key: 'voice', title: 'AI voiceover' };
      var vNeed, vKey, vNeedText, vDetail, vSub;
      if (vp === 'murf') {
        vNeed = videos * len / 60;
        vKey = 'minutes';
        vNeedText = trimNum(round1(vNeed)) + ' min';
        vDetail = trimNum(round1(len)) + ' s per video · billed in minutes';
        vSub = 'Murf · audio minutes';
      } else {
        var chars = s.voiceChars;
        var perV = chars * (vp === 'elevenlabs' && s.voiceFlash ? 0.5 : 1);
        vNeed = perV * videos;
        vKey = 'credits';
        vNeedText = group(Math.round(vNeed)) + ' credits';
        vDetail = group(Math.round(chars)) + ' characters per video' + (vp === 'elevenlabs' && s.voiceFlash ? ' × 0.5' : '');
        vSub = VOICE_NAMES[vp] + (vp === 'elevenlabs' && s.voiceFlash ? ' · Flash / Turbo (0.5 per character)' : ' · 1 credit per character');
      }
      vRow.sub = vSub;
      vRow.needText = vNeedText;
      vRow.detail = vDetail;
      var vPick = pickTier(vTiers, vKey, vNeed, billing);
      if (vPick) {
        vRow.status = 'ok';
        vRow.plan = vPick.tier.name;
        vRow.cost = vPick.cost;
        vRow.cap = vPick.tier[vKey];
        vRow.headroom = vPick.tier[vKey] > 0 ? ((vPick.tier[vKey] - vNeed) / vPick.tier[vKey]) * 100 : NaN;
      } else {
        var vTop = vTiers[vTiers.length - 1];
        over = true;
        vRow.status = 'over';
        vRow.plan = 'No plan covers it';
        vRow.cost = tierCost(vTop, billing);
        vRow.cap = vTop[vKey];
        vRow.headroom = NaN;
        vRow.overText = (vKey === 'minutes' ? trimNum(round1(vNeed)) + ' minutes' : group(Math.round(vNeed)) + ' credits') +
          ' needed — the largest plan (' + vTop.name + ') includes ' +
          (vKey === 'minutes' ? trimNum(vTop.minutes) + ' minutes' : group(vTop.credits) + ' credits') + '.';
      }
      vRow.perVideo = vRow.cost / videos;
      total += vRow.cost;
      rows.push(vRow);
    }

    // 3. AI captions & editing
    if (s.capOn) {
      var cp = s.capProvider;
      var cTiers = TIERS[cp];
      var cRow = { key: 'cap', title: 'AI captions' };
      var cNeed, cKey, cNeedText, cDetail, cSub, cFits = null;
      if (cp === 'submagic') {
        cNeed = s.submagicCredits * videos;
        cKey = 'credits';
        cNeedText = group(Math.ceil(cNeed)) + ' credits';
        cDetail = s.submagicCredits + ' credits per video (3 + ' + s.addonCount + (s.addonCount === 1 ? ' add-on' : ' add-ons') + ')';
        cSub = 'Submagic · ' + trimNum(videos) + (videos === 1 ? ' video' : ' videos') + ', ' + trimNum(len) + ' s each';
        cFits = function (t) { return t.videos >= videos && t.maxLen >= len; };
      } else if (cp === 'captions') {
        cNeed = s.captionsCredits * videos;
        cKey = 'credits';
        cNeedText = group(Math.ceil(cNeed)) + ' credits';
        cDetail = trimNum(s.captionsCredits) + ' credits per AI Edit';
        cSub = 'Captions · per AI Edit';
      } else if (cp === 'descript') {
        cNeed = videos * len / 60;
        cKey = 'minutes';
        cNeedText = trimNum(round1(cNeed)) + ' min';
        cDetail = 'Media minutes · dynamic captions unlimited, AI credits included';
        cSub = 'Descript · media hours';
      } else { // capcut
        cNeed = s.capcutCredits * videos;
        cKey = 'credits';
        cNeedText = s.capcutCredits === 0 ? '0 credits' : group(Math.ceil(cNeed)) + ' credits';
        cDetail = s.capcutCredits === 0 ? 'Web auto captions (free)' : trimNum(s.capcutCredits) + ' AI credits per video';
        cSub = 'CapCut · AI credits';
      }
      cRow.sub = cSub;
      cRow.needText = cNeedText;
      cRow.detail = cDetail;
      var cPick = pickTier(cTiers, cKey, cNeed, billing, cFits);
      if (cPick) {
        cRow.status = 'ok';
        cRow.plan = cPick.tier.name;
        cRow.cost = cPick.cost;
        cRow.cap = cPick.tier[cKey];
        cRow.headroom = cPick.tier[cKey] > 0 ? ((cPick.tier[cKey] - cNeed) / cPick.tier[cKey]) * 100 : NaN;
      } else {
        var cTop = cTiers[cTiers.length - 1];
        over = true;
        cRow.status = 'over';
        cRow.plan = 'No plan covers it';
        cRow.cost = tierCost(cTop, billing);
        cRow.cap = cTop[cKey];
        cRow.headroom = NaN;
        var why = [];
        if (cNeed > cTop[cKey]) {
          why.push(cKey === 'minutes' ? trimNum(round1(cNeed)) + ' min vs ' + trimNum(cTop.minutes) + ' min' : group(Math.ceil(cNeed)) + ' credits vs ' + group(cTop.credits));
        }
        if (cp === 'submagic') {
          if (videos > cTop.videos) why.push(videos + ' videos vs ' + cTop.videos);
          if (len > cTop.maxLen) why.push(trimNum(len) + ' s vs a ' + (cTop.maxLen / 60) + '-minute limit');
        }
        cRow.overText = 'Largest plan (' + cTop.name + '): ' + why.join(', ') + '.';
      }
      cRow.perVideo = cRow.cost / videos;
      total += cRow.cost;
      rows.push(cRow);
    }

    return { rows: rows, total: total, over: over, minutes: videos * len / 60, billing: billing };
  }

  /* ---------- rendering ---------- */

  var lastSummary = '';

  function setHero(badgeText, badgeClass, value, sub) {
    var b = $('ai-hero-badge');
    b.textContent = badgeText;
    b.className = 'badge ' + badgeClass;
    $('ai-hero-v').textContent = value;
    $('ai-hero-sub').textContent = sub;
  }

  function setStat(i, value, sub) {
    $('ai-st' + i + '-v').textContent = value;
    if (sub !== undefined) $('ai-st' + i + '-s').textContent = sub;
  }

  function clearResults(message) {
    lastSummary = '';
    $('ai-copy').disabled = true;
    setHero('Waiting', 'gray', '—', 'Enter your monthly videos and length on the left, tick the tools you use, then compare plans — or load the sample.');
    setStat(1, '—', 'plans added together');
    setStat(2, '—', 'monthly total ÷ videos');
    setStat(3, '—', 'monthly total ÷ minutes');
    setStat(4, '—', 'on this billing');
    $('ai-stack-cap').textContent = 'Which plan covers each tool this month. Billed monthly.';
    $('ai-stack-rows').innerHTML = '<tr><td colspan="6" class="ai-empty">' + esc(message) + '</td></tr>';
  }

  function stackTable(rows, billing) {
    return rows.map(function (r) {
      var planCell, headText = isFinite(r.headroom) ? pct(r.headroom) : '—';
      if (r.status === 'over') {
        planCell = '<span class="badge red">Over limit</span><div class="ai-sub">' + esc(r.overText || '') + '</div>';
      } else {
        planCell = esc(r.plan);
      }
      return '<tr' + (r.status === 'over' ? ' class="is-over"' : '') + '>' +
        '<td><strong>' + esc(r.title) + '</strong>' +
          '<div class="ai-sub">' + esc(r.sub) + '</div>' +
          '<div class="ai-sm-only">' + esc(r.needText) + ' · ' + esc(r.detail) + (isFinite(r.headroom) ? ' · headroom ' + pct(r.headroom) : '') + '</div>' +
        '</td>' +
        '<td class="ai-c-need">' + esc(r.needText) + '<div class="ai-sub">' + esc(r.detail) + '</div></td>' +
        '<td class="ai-c-plan">' + planCell + '</td>' +
        '<td class="num">' + money(r.cost) + '</td>' +
        '<td class="num ai-c-video">' + money2(r.perVideo) + '</td>' +
        '<td class="num ai-c-head">' + headText + '</td>' +
      '</tr>';
    }).join('');
  }

  function summaryText(s, res) {
    var lines = [];
    lines.push('CreatorFlow Tools — AI credits & per-video cost (' + (s.billing === 'annual' ? 'yearly billing' : 'monthly billing') + ')');
    lines.push(trimNum(s.videos) + (s.videos === 1 ? ' video' : ' videos') + ' a month · ' + trimNum(s.length) + ' s each · ' +
      trimNum(round1(res.minutes * 10) / 10) + ' finished minutes');
    res.rows.forEach(function (r) {
      lines.push('• ' + r.title + ' — ' + r.sub + ': ' + r.needText + ' → ' +
        (r.status === 'over' ? 'over the largest plan' : r.plan) + ', ' + (r.status === 'over' ? 'from ' : '') + money(r.cost) + '/mo');
      if (r.status === 'over' && r.overText) lines.push('   ' + r.overText);
    });
    lines.push('Monthly total ' + money(res.total) + (res.over ? ' (floor — a tool is over its largest plan)' : '') +
      ' · ' + money2(res.total / s.videos) + ' per video · ' + money2(res.total / res.minutes) + ' per finished minute');
    if (res.alt && Math.abs(res.alt.total - res.total) > 0.004) {
      if (s.billing === 'monthly' && res.alt.total < res.total) {
        lines.push('Yearly billing: ' + money(res.alt.total) + '/mo (' + money2(res.alt.total / s.videos) + ' per video) — saves ' +
          money(res.total - res.alt.total) + ' a month, ' + money((res.total - res.alt.total) * 12) + ' a year.');
      } else if (s.billing === 'annual' && res.alt.total > res.total) {
        lines.push('Monthly billing would be ' + money(res.alt.total) + '/mo (' + money(res.alt.total - res.total) + ' more a month).');
      }
    }
    lines.push('List prices read December 2026 · planning estimate, not a quote.');
    return lines.join('\n');
  }

  function render() {
    var raw = readRaw();
    syncPanels(raw);
    updateHints(raw);

    var ev = evaluate(raw);
    var errBox = $('ai-invalid');

    if (ev.state === 'waiting') {
      errBox.hidden = true;
      errBox.textContent = '';
      clearResults('Fill in your monthly volume on the left — or load the sample — to see which plan covers each tool.');
      return;
    }

    if (ev.state === 'invalid') {
      errBox.textContent = ev.errors.join(' ');
      errBox.hidden = false;
      clearResults('Fix the highlighted inputs on the left to see the plans.');
      $('ai-hero-badge').textContent = 'Check inputs';
      $('ai-hero-sub').textContent = 'Fix the highlighted inputs on the left to see the plans.';
      return;
    }
    errBox.hidden = true;
    errBox.textContent = '';

    if (ev.state === 'none') {
      clearResults('No tools selected — tick AI video, AI voiceover or AI captions to price a stack.');
      var b = $('ai-hero-badge');
      b.textContent = 'No tools';
      b.className = 'badge gray';
      $('ai-hero-sub').textContent = 'Tick at least one tool on the left: AI video clips, AI voiceover or AI captions.';
      return;
    }

    var s = ev.clean;
    s.billing = raw.billing;
    var billing = raw.billing;
    var res = computeStack(s, billing);
    var altBilling = billing === 'monthly' ? 'annual' : 'monthly';
    res.alt = computeStack(s, altBilling);

    var videos = s.videos;
    var minutes = res.minutes;
    var perVideo = res.total / videos;
    var perMinute = res.total / minutes;

    // Hero
    var badgeText, badgeClass;
    if (res.over) { badgeText = 'Over limit'; badgeClass = 'red'; }
    else { badgeText = 'Covered'; badgeClass = 'green'; }
    var sub = money(res.total) + ' a month for ' + trimNum(videos) + (videos === 1 ? ' video' : ' videos') +
      ' (' + trimNum(round1(minutes * 10) / 10) + ' finished minutes) on ' + (billing === 'annual' ? 'yearly' : 'monthly') + ' billing.';
    if (res.over) sub += ' One tool needs more than its largest plan, so the total is a floor.';
    if (billing === 'monthly' && res.alt.total < res.total - 0.004) {
      sub += ' Yearly billing would bring it to ' + money(res.alt.total) + ' a month (' + money2(res.alt.total / videos) +
        ' a video) and save ' + money((res.total - res.alt.total) * 12) + ' a year.';
    } else if (billing === 'annual' && res.alt.total > res.total + 0.004) {
      sub += ' Monthly billing would cost ' + money(res.alt.total) + ' a month.';
    }
    setHero(badgeText, badgeClass, money2(perVideo), sub);

    // Stats
    setStat(1, money(res.total), billing === 'annual' ? 'yearly price ÷ 12' : 'monthly prices');
    setStat(2, money2(perVideo), 'monthly total ÷ ' + trimNum(videos) + (videos === 1 ? ' video' : ' videos'));
    setStat(3, money2(perMinute), trimNum(round1(minutes * 10) / 10) + ' finished minutes');
    var yearSub;
    if (billing === 'monthly' && res.alt.total < res.total - 0.004) {
      yearSub = 'yearly billing: ' + money(res.alt.total * 12);
    } else if (billing === 'annual') {
      yearSub = 'on yearly billing';
    } else {
      yearSub = '12 × monthly';
    }
    setStat(4, money(res.total * 12), yearSub);

    // Stack table
    $('ai-stack-cap').textContent = 'Which plan covers each tool this month — billed ' + (billing === 'annual' ? 'yearly' : 'monthly') + '.';
    $('ai-stack-rows').innerHTML = stackTable(res.rows, billing);

    lastSummary = summaryText(s, res);
    $('ai-copy').disabled = false;
  }

  /* ---------- wiring ---------- */

  function setSample() {
    $('ai-videos').value = '12';
    $('ai-length').value = '45';
    $('ai-video-on').checked = true;
    $('ai-video-model').value = 'flow_omni_720';
    $('ai-video-secs').value = '8';
    $('ai-voice-on').checked = true;
    $('ai-voice-provider').value = 'elevenlabs';
    $('ai-voice-flash').checked = false;
    $('ai-voice-chars').value = '';
    $('ai-cap-on').checked = true;
    $('ai-cap-provider').value = 'submagic';
    $$('#ai-submagic-panel input[type="checkbox"]').forEach(function (c) { c.checked = false; });
    $('ai-captions-credits').value = '';
    $('ai-capcut-credits').value = '';
    $('ai-billing').value = 'monthly';
    render();
  }

  function clearAll() {
    $('ai-videos').value = '';
    $('ai-length').value = '';
    $('ai-video-on').checked = true;
    $('ai-video-model').value = 'flow_omni_720';
    $('ai-video-secs').value = '';
    $('ai-voice-on').checked = true;
    $('ai-voice-provider').value = 'elevenlabs';
    $('ai-voice-flash').checked = false;
    $('ai-voice-chars').value = '';
    $('ai-cap-on').checked = true;
    $('ai-cap-provider').value = 'submagic';
    $$('#ai-submagic-panel input[type="checkbox"]').forEach(function (c) { c.checked = false; });
    $('ai-captions-credits').value = '';
    $('ai-capcut-credits').value = '';
    $('ai-billing').value = 'monthly';
    render();
  }

  function init() {
    if (!$('ai-videos')) return;
    $$('.ai-shell input, .ai-shell select').forEach(function (el) {
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    $('ai-sample').addEventListener('click', setSample);
    $('ai-clear').addEventListener('click', clearAll);
    $('ai-copy').addEventListener('click', function () {
      if (!lastSummary) return;
      window.cfCopy(lastSummary, this, 'Copy summary');
    });
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
