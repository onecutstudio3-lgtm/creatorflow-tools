/* Engagement Rate Calculator
   Pure client-side arithmetic. Nothing is sent anywhere. */
(function () {
  'use strict';

  /* ---------- data ---------- */

  var TIERS = [
    { key: 'nano', label: 'Nano', size: 'under 10K', min: 0, max: 9999 },
    { key: 'micro', label: 'Micro', size: '10K–100K', min: 10000, max: 99999 },
    { key: 'mid', label: 'Mid-tier', size: '100K–500K', min: 100000, max: 499999 },
    { key: 'macro', label: 'Macro', size: '500K–1M', min: 500000, max: 999999 },
    { key: 'mega', label: 'Mega', size: '1M+', min: 1000000, max: Infinity }
  ];

  // Typical [low, high] engagement rate per follower tier.
  // Instagram and TikTok are by followers; YouTube is by views.
  var BENCH = {
    instagram: [[3.0, 6.0], [1.5, 3.5], [1.0, 2.5], [0.8, 2.0], [0.5, 1.5]],
    tiktok: [[8, 18], [5, 12], [3, 8], [2, 6], [1.5, 4]],
    youtube: [[3, 8], [2, 6], [2, 5], [2, 4], [1.5, 3.5]]
  };

  var PLATFORMS = {
    instagram: {
      name: 'Instagram',
      saves: true,
      basis: 'followers',
      hint: 'Instagram benchmarks count likes, comments, saves and shares against followers.',
      caption: 'Instagram follower-tier ranges, engagement by followers',
      note: 'Ranges are collated practitioner figures, not platform-published thresholds. They move with niche, format and year — use them as a rough sanity check.',
      sample: { followers: 12400, posts: 1, likes: 640, comments: 38, saves: 52, shares: 9, views: 17300 }
    },
    tiktok: {
      name: 'TikTok',
      saves: true,
      basis: 'followers',
      hint: 'TikTok rates run much higher than Instagram: likes, comments, saves and shares all count, and non-followers are shown the post.',
      caption: 'TikTok follower-tier ranges, engagement by followers',
      note: 'Ranges are collated practitioner figures, not platform-published thresholds. TikTok rates vary widely by niche and by how much the clip was pushed to non-followers.',
      sample: { followers: 8300, posts: 3, likes: 4200, comments: 96, saves: 310, shares: 180, views: 96000 }
    },
    youtube: {
      name: 'YouTube',
      saves: false,
      basis: 'reach',
      hint: 'YouTube has no public saves, so likes and comments are counted against views — the standard measure for the platform.',
      caption: 'YouTube follower-tier ranges, engagement per view',
      note: 'Ranges are collated practitioner figures, not platform-published thresholds. Shorts accumulate many more views than long-form, so their like-to-view ratio usually sits at the low end.',
      sample: { followers: 5400, posts: 1, likes: 410, comments: 62, saves: 0, shares: 0, views: 12800 }
    }
  };

  var FIELDS = ['followers', 'posts', 'likes', 'comments', 'saves', 'shares', 'views'];

  /* ---------- elements ---------- */

  var el = {};
  FIELDS.forEach(function (k) {
    el[k] = document.getElementById('er-' + k);
  });
  if (!el.followers) return;

  var els = {
    platform: Array.prototype.slice.call(document.querySelectorAll('.er-platform button')),
    hint: document.getElementById('platform-hint'),
    tierBadge: document.getElementById('tier-badge'),
    basisBadge: document.getElementById('basis-badge'),
    heroLabel: document.getElementById('hero-label'),
    heroValue: document.getElementById('hero-value'),
    heroPct: document.getElementById('hero-pct'),
    heroSub: document.getElementById('hero-sub'),
    heroVerdict: document.getElementById('hero-verdict'),
    band: document.getElementById('scale-band'),
    marker: document.getElementById('scale-marker'),
    scaleMin: document.getElementById('scale-min'),
    scaleMid: document.getElementById('scale-mid'),
    scaleMax: document.getElementById('scale-max'),
    scaleNote: document.getElementById('scale-note'),
    statReach: document.getElementById('stat-reach'),
    statReachSub: document.getElementById('stat-reach-sub'),
    statTotal: document.getElementById('stat-total'),
    statTotalSub: document.getElementById('stat-total-sub'),
    statPerPost: document.getElementById('stat-perpost'),
    statPerPostSub: document.getElementById('stat-perpost-sub'),
    statDeep: document.getElementById('stat-deep'),
    statDeepSub: document.getElementById('stat-deep-sub'),
    breakdown: document.getElementById('breakdown-body'),
    bench: document.getElementById('benchmark-body'),
    benchCaption: document.getElementById('bench-caption'),
    benchNote: document.getElementById('bench-note'),
    summary: document.getElementById('summary'),
    tipText: document.getElementById('tip-text'),
    savesField: document.getElementById('saves-field')
  };

  var platform = 'instagram';
  var lastSummary = '';

  /* ---------- helpers ---------- */

  function parseNum(value) {
    if (value == null) return 0;
    var raw = String(value).trim().toLowerCase().replace(/\s+/g, '');
    var mult = 1;
    if (/k$/.test(raw)) mult = 1e3;
    else if (/m$/.test(raw)) mult = 1e6;
    else if (/b$/.test(raw)) mult = 1e9;
    var cleaned = raw.replace(/[^0-9.]/g, '');
    // Keep only the first decimal point if someone pastes "1.2.3k"
    var parts = cleaned.split('.');
    if (parts.length > 2) cleaned = parts[0] + '.' + parts.slice(1).join('');
    var n = parseFloat(cleaned);
    return isFinite(n) && n > 0 ? n * mult : 0;
  }

  function fmtInt(n) {
    if (!isFinite(n)) return '—';
    return Math.round(n).toLocaleString('en-US');
  }

  function fmtPct(v) {
    if (!isFinite(v)) return '—';
    if (v >= 100) return v.toFixed(0) + '%';
    if (v >= 10) return v.toFixed(1) + '%';
    return v.toFixed(2) + '%';
  }

  function fmtRange(v) {
    var rounded = Math.round(v * 10) / 10;
    return String(rounded).replace(/\.0$/, '');
  }
  function tierFor(followers) {
    for (var i = 0; i < TIERS.length; i++) {
      if (followers >= TIERS[i].min && followers <= TIERS[i].max) return TIERS[i];
    }
    return TIERS[0];
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function verdictFor(value, tier) {
    var bench = BENCH[platform][TIERS.indexOf(tier)];
    var low = bench[0];
    var high = bench[1];
    if (!isFinite(value) || value <= 0) {
      return { text: '—', cls: 'na', low: low, high: high };
    }
    if (value < low * 0.6) return { text: 'Well below typical', cls: 'down', low: low, high: high };
    if (value < low) return { text: 'Below typical', cls: 'low', low: low, high: high };
    if (value <= high) return { text: 'Inside typical range', cls: 'in', low: low, high: high };
    if (value <= high * 1.5) return { text: 'Above typical', cls: 'up', low: low, high: high };
    return { text: 'Well above typical', cls: 'up', low: low, high: high };
  }

  /* ---------- calculation ---------- */

  function compute() {
    var p = PLATFORMS[platform];
    var followers = parseNum(el.followers.value);
    var posts = Math.max(1, Math.round(parseNum(el.posts.value) || 1));
    var likes = parseNum(el.likes.value);
    var comments = parseNum(el.comments.value);
    var saves = p.saves ? parseNum(el.saves.value) : 0;
    var shares = parseNum(el.shares.value);
    var views = parseNum(el.views.value);

    var total = likes + comments + saves + shares;
    var perPost = total / posts;
    var viewsPerPost = views / posts;

    var erFollowers = followers > 0 && total > 0 ? (perPost / followers) * 100 : NaN;
    var erReach = viewsPerPost > 0 && total > 0 ? (perPost / viewsPerPost) * 100 : NaN;

    var tier = tierFor(followers);
    var basis = p.basis;
    var comparable = true;
    // YouTube without a view count falls back to subscribers, but its benchmarks are per view,
    // so the verdict waits for a view count instead of comparing the wrong things.
    if (basis === 'reach' && !isFinite(erReach)) {
      basis = 'followers';
      comparable = false;
    }
    var primary = basis === 'reach' ? erReach : erFollowers;
    var verdict = comparable
      ? verdictFor(primary, tier)
      : { text: 'Add views to compare', cls: 'na', low: BENCH[platform][TIERS.indexOf(tier)][0], high: BENCH[platform][TIERS.indexOf(tier)][1] };

    return {
      p: p,
      followers: followers,
      posts: posts,
      likes: likes,
      comments: comments,
      saves: saves,
      shares: shares,
      views: views,
      total: total,
      perPost: perPost,
      viewsPerPost: viewsPerPost,
      erFollowers: erFollowers,
      erReach: erReach,
      tier: tier,
      basis: basis,
      comparable: comparable,
      primary: primary,
      verdict: verdict
    };
  }

  /* ---------- render ---------- */

  function render() {
    var r = compute();
    var p = r.p;

    els.tierBadge.textContent = r.followers > 0
      ? r.tier.label + ' · ' + fmtInt(r.followers) + ' followers'
      : '— followers';
    els.basisBadge.textContent = r.basis === 'reach'
      ? 'by views / reach'
      : (platform === 'youtube' ? 'by subscribers' : 'by followers');

    els.heroLabel.textContent = r.basis === 'reach'
      ? (platform === 'youtube' ? 'Engagement rate per view' : 'Engagement rate by reach')
      : (platform === 'youtube' ? 'Engagement rate by subscribers' : 'Engagement rate by followers');
    els.heroValue.textContent = isFinite(r.primary) ? fmtPct(r.primary).replace('%', '') : '—';
    els.heroPct.style.display = isFinite(r.primary) ? '' : 'none';

    els.heroVerdict.textContent = r.verdict.text;
    els.heroVerdict.className = 'er-verdict ' + r.verdict.cls;

    if (r.followers <= 0) {
      els.heroSub.textContent = 'Enter the follower count (and at least one interaction) to calculate.';
    } else if (r.total <= 0) {
      els.heroSub.textContent = 'Add at least one like, comment, save or share.';
    } else if (r.posts > 1) {
      els.heroSub.textContent = fmtInt(r.total) + ' interactions over ' + r.posts + ' posts = ' + fmtInt(r.perPost) + ' per post, against ' + fmtInt(r.followers) + ' followers.';
    } else {
      els.heroSub.textContent = fmtInt(r.total) + ' interactions against ' + fmtInt(r.followers) + ' followers.';
    }

    // benchmark position bar
    var low = r.verdict.low;
    var high = r.verdict.high;
    var value = isFinite(r.primary) ? r.primary : 0;
    var max = Math.max(high * 1.6, value * 1.15, low * 2, 1);
    var hasFollowers = r.followers > 0;
    els.band.style.left = (low / max) * 100 + '%';
    els.band.style.width = hasFollowers ? ((high - low) / max) * 100 + '%' : '0';
    els.marker.style.left = clamp((value / max) * 100, 0, 99.6) + '%';
    els.marker.style.opacity = value > 0 && r.comparable && hasFollowers ? '1' : '0';
    els.scaleMin.textContent = '0%';
    els.scaleMid.textContent = fmtPct((low + high) / 2);
    els.scaleMax.textContent = fmtPct(max);
    els.scaleNote.textContent = !hasFollowers
      ? 'Enter the follower count to see the typical range for that account size.'
      : !r.comparable
        ? 'YouTube rates are measured per view. Add the view count to see where this post sits.'
        : 'Green band: typical ' + fmtPct(low) + '–' + fmtPct(high) + ' for ' + r.tier.label.toLowerCase() + ' accounts (' + r.tier.size + ')' +
          (r.basis === 'reach' ? ', measured per view.' : ', measured against followers.');

    // stats
    els.statReach.textContent = isFinite(r.erReach) ? fmtPct(r.erReach) : '—';
    els.statReachSub.textContent = isFinite(r.erReach)
      ? 'against ' + fmtInt(r.viewsPerPost) + ' views per post'
      : 'add views to see this';

    els.statTotal.textContent = fmtInt(r.total);
    els.statTotalSub.textContent = p.saves ? 'likes + comments + saves + shares' : 'likes + comments + shares';

    els.statPerPost.textContent = fmtInt(r.perPost);
    els.statPerPostSub.textContent = 'across ' + r.posts + (r.posts === 1 ? ' post' : ' posts');

    var deep = r.saves + r.shares;
    els.statDeep.textContent = fmtInt(deep);
    els.statDeepSub.textContent = p.saves ? 'saves ' + fmtInt(r.saves) + ' · shares ' + fmtInt(r.shares) : 'shares ' + fmtInt(r.shares);

    // breakdown
    var rows = [
      { name: 'Likes', total: r.likes },
      { name: 'Comments', total: r.comments }
    ];
    if (p.saves) rows.push({ name: 'Saves / collects', total: r.saves });
    rows.push({ name: 'Shares / sends', total: r.shares });
    rows.push({ name: 'All engagement', total: r.total, strong: true });

    els.breakdown.innerHTML = rows.map(function (row) {
      var per = row.total / r.posts;
      var rate = r.followers > 0 ? (per / r.followers) * 100 : NaN;
      return '<tr' + (row.strong ? ' class="is-current"' : '') + '>' +
        '<td>' + row.name + '</td>' +
        '<td class="num">' + fmtInt(row.total) + '</td>' +
        '<td class="num">' + fmtInt(per) + '</td>' +
        '<td class="num">' + (isFinite(rate) ? fmtPct(rate) : '—') + '</td>' +
        '</tr>';
    }).join('');

    // benchmark table
    var bench = BENCH[platform];
    els.benchCaption.textContent = p.caption;
    els.bench.innerHTML = TIERS.map(function (t, i) {
      var current = t.key === r.tier.key && r.followers > 0;
      var range = fmtRange(bench[i][0]) + '–' + fmtRange(bench[i][1]) + '%';
      var cell = current ? r.verdict.text : '—';
      return '<tr' + (current ? ' class="is-current"' : '') + '>' +
        '<td>' + t.label + '</td>' +
        '<td>' + t.size + '</td>' +
        '<td class="num">' + range + '</td>' +
        '<td>' + cell + '</td>' +
        '</tr>';
    }).join('');
    els.benchNote.textContent = p.note;

    // contextual tip
    if (r.total > 0 && r.saves > 0 && r.saves >= r.likes * 0.25) {
      els.tipText.textContent = 'Saves are running high against likes. That ratio is the clearest sign the post was useful enough to keep — make more of whatever it taught.';
    } else if (r.total > 0 && r.shares > 0 && r.shares >= r.likes * 0.15) {
      els.tipText.textContent = 'Unusually many shares against likes: the post is being used as a way to talk to someone else. Those are the posts worth turning into a series.';
    } else if (r.total > 0 && r.comments > 0 && r.comments >= r.likes * 0.1) {
      els.tipText.textContent = 'Comments are high relative to likes, which usually means the post asked something or took a position. Either way, reply while it is warm.';
    } else if (r.total > 0) {
      els.tipText.textContent = 'Saves and shares are the strongest signals: they cost the viewer something. If those dwarf likes, the post travelled; if likes dwarf them, it was pleasant and forgettable.';
    } else {
      els.tipText.textContent = 'Fill in the numbers to see which signal is doing the work — likes, comments, saves or shares.';
    }

    // summary text
    var lines = [];
    lines.push('Engagement rate — ' + p.name + (r.followers > 0 ? ' (' + r.tier.label + ', ' + r.tier.size + ' followers)' : ''));
    if (r.followers <= 0 || r.total <= 0) {
      lines.push(r.followers <= 0 ? 'Add the follower count to start.' : 'Add at least one like, comment, save or share.');
    } else {
      lines.push('Followers: ' + fmtInt(r.followers));
      lines.push('Posts covered: ' + r.posts);
      lines.push('Engagement: ' + fmtInt(r.likes) + ' likes + ' + fmtInt(r.comments) + ' comments' +
        (p.saves ? ' + ' + fmtInt(r.saves) + ' saves' : '') + ' + ' + fmtInt(r.shares) + ' shares = ' + fmtInt(r.total));
      if (r.posts > 1) lines.push('Average per post: ' + fmtInt(r.perPost) + ' interactions');
      lines.push('By followers: ' + (isFinite(r.erFollowers) ? fmtPct(r.erFollowers) : '—'));
      lines.push('By reach: ' + (isFinite(r.erReach) ? fmtPct(r.erReach) + ' (' + fmtInt(r.viewsPerPost) + ' views per post)' : '— add a view count'));
      lines.push(r.comparable
        ? 'Typical range for this tier: ' + fmtPct(r.verdict.low) + '–' + fmtPct(r.verdict.high) + ' — ' + r.verdict.text.toLowerCase()
        : 'Typical range (per view): ' + fmtPct(r.verdict.low) + '–' + fmtPct(r.verdict.high) + ' — add a view count to compare');
    }
    lines.push('Calculated with CreatorFlow Tools — engagement-rate-calculator');
    lastSummary = lines.join('\n');
    els.summary.textContent = lastSummary;
  }

  /* ---------- events ---------- */

  els.platform.forEach(function (btn) {
    btn.addEventListener('click', function () {
      platform = btn.getAttribute('data-platform');
      els.platform.forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      els.hint.textContent = PLATFORMS[platform].hint;
      els.savesField.style.display = PLATFORMS[platform].saves ? '' : 'none';
      render();
    });
  });

  FIELDS.forEach(function (k) {
    el[k].addEventListener('input', render);
  });

  document.getElementById('sample-btn').addEventListener('click', function () {
    var s = PLATFORMS[platform].sample;
    el.followers.value = s.followers.toLocaleString('en-US');
    el.posts.value = String(s.posts);
    el.likes.value = s.likes.toLocaleString('en-US');
    el.comments.value = s.comments.toLocaleString('en-US');
    el.saves.value = s.saves.toLocaleString('en-US');
    el.shares.value = s.shares.toLocaleString('en-US');
    el.views.value = s.views ? s.views.toLocaleString('en-US') : '';
    render();
  });

  document.getElementById('clear-btn').addEventListener('click', function () {
    el.followers.value = '';
    el.posts.value = '1';
    el.likes.value = '';
    el.comments.value = '';
    el.saves.value = '';
    el.shares.value = '';
    el.views.value = '';
    render();
    el.followers.focus();
  });

  function copySummary(btn) {
    if (window.cfCopy) window.cfCopy(lastSummary, btn, 'Copy summary');
  }
  document.getElementById('copy-btn').addEventListener('click', function () { copySummary(this); });
  document.getElementById('copy-btn-2').addEventListener('click', function () { copySummary(this); });

  /* ---------- init ---------- */

  els.savesField.style.display = PLATFORMS[platform].saves ? '' : 'none';
  render();
})();
