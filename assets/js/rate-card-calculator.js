/* Creator Rate Card & Brand Deal Fee Estimator
   Pure client-side arithmetic. Nothing is sent anywhere.

   Benchmarks: Kolect, "Influencer rates 2026" (120,000+ collaborations agreed
   August 2025 - October 2026, mostly US/EU, consumer tech, home, DIY, lifestyle).
   Add-on ranges: UGC Bloom (Aug 2026), Gigapay (Oct 2026), Toptal (2026),
   InfluencerFee / Influencer Marketing Hub, Talentir creator survey 2025-26. */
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

  // Median agreed fee per single post, with the middle half (25th-75th percentile).
  var FEE = {
    tiktok: [
      { m: 138, q1: 50, q3: 250 }, { m: 300, q1: 175, q3: 500 }, { m: 500, q1: 300, q3: 700 },
      { m: 550, q1: 375, q3: 1450 }, { m: 1000, q1: 500, q3: 1800 }
    ],
    instagram: [
      { m: 250, q1: 168, q3: 386 }, { m: 400, q1: 250, q3: 504 }, { m: 600, q1: 400, q3: 1120 },
      { m: 1095, q1: 512, q3: 2557 }, { m: 1599, q1: 750, q3: 2900 }
    ],
    youtube: [
      { m: 300, q1: 150, q3: 500 }, { m: 500, q1: 300, q3: 800 }, { m: 800, q1: 488, q3: 1430 },
      { m: 1100, q1: 633, q3: 1994 }, { m: 1800, q1: 1175, q3: 4000 }
    ]
  };

  // Price per 1,000 average views, median with the middle half.
  var CPM = {
    tiktok: [
      { m: 196.5, q1: 79.23, q3: 511.03 }, { m: 52.36, q1: 13.74, q3: 197.66 }, { m: 16.34, q1: 6.4, q3: 51.51 },
      { m: 13.02, q1: 3.92, q3: 35.22 }, { m: 6.85, q1: 2.49, q3: 24.26 }
    ],
    instagram: [
      { m: 33.88, q1: 9.08, q3: 83.43 }, { m: 21.69, q1: 7.57, q3: 51.07 }, { m: 8.91, q1: 3.44, q3: 22.83 },
      { m: 5.87, q1: 3.03, q3: 14.51 }, { m: 3.7, q1: 1.4, q3: 13.9 }
    ],
    youtube: [
      { m: 105.01, q1: 39.86, q3: 297.63 }, { m: 47.4, q1: 21.44, q3: 99.94 }, { m: 39.02, q1: 20.98, q3: 82.3 },
      { m: 33.33, q1: 19.77, q3: 57.6 }, { m: 31.32, q1: 15.57, q3: 64.95 }
    ]
  };

  // Median views per post as a share of followers, by tier.
  var VPF = {
    tiktok: [0.3159, 0.1747, 0.1089, 0.0789, 0.0514],
    instagram: [0.7471, 0.2944, 0.208, 0.1989, 0.1544],
    youtube: [0.3414, 0.1923, 0.0973, 0.0659, 0.0459]
  };

  // Niche multiplier from Kolect's price per 1,000 average views by category,
  // divided by the all-niche median of $22.83.
  var NICHE = {
    all: { label: 'all niches', mult: 1 },
    beauty: { label: 'beauty', mult: 0.9 },
    fashion: { label: 'fashion', mult: 0.99 },
    tech: { label: 'tech', mult: 1.16 },
    home: { label: 'home & living', mult: 1.17 },
    diy: { label: 'DIY & crafts', mult: 1.25 },
    education: { label: 'education', mult: 1.06 },
    fitness: { label: 'health & fitness', mult: 1.21 },
    parenting: { label: 'parenting & family', mult: 0.96 },
    lifestyle: { label: 'lifestyle', mult: 0.78 },
    gaming: { label: 'gaming', mult: 1.14 },
    travel: { label: 'travel', mult: 1.07 },
    business: { label: 'business', mult: 1.4 },
    finance: { label: 'finance', mult: 1.6 },
    auto: { label: 'auto', mult: 2.1 },
    art: { label: 'art & creative', mult: 0.58 }
  };

  var USAGE = {
    none: { label: 'organic only', q: 'Usage rights — none', pct: 0, low: 0, high: 0, note: 'no reuse beyond your own post' },
    organic: { label: "brand's own channels, 90 days", q: 'Brand channels, 90 days', pct: 8, low: 0, high: 15, note: 'organic repost, 0–15% in 2026 guides' },
    paid30: { label: 'paid ads, 30 days', q: 'Paid ads, 30 days', pct: 25, low: 20, high: 30, note: '20–30% per UGC Bloom, Aug 2026' },
    paid90: { label: 'paid ads, 90 days', q: 'Paid ads, 90 days', pct: 38, low: 30, high: 45, note: '30–45% per UGC Bloom, Aug 2026' },
    paid365: { label: 'paid ads, 12 months', q: 'Paid ads, 12 months', pct: 85, low: 70, high: 100, note: '70–100% per UGC Bloom, Aug 2026' },
    perpetual: { label: 'perpetual, all channels', q: 'Perpetual, all channels', pct: 225, low: 150, high: 300, note: '150–300% buyout; most creators refuse' }
  };

  var EXCL = {
    none: { label: 'none', pct: 0, low: 0, high: 0 },
    d30: { label: '30 days', pct: 27, low: 20, high: 35 },
    d90: { label: '90 days', pct: 62, low: 50, high: 75 },
    d180: { label: '6 months', pct: 87, low: 75, high: 100 }
  };

  var WHITELIST = { label: 'Whitelisting / Spark Ads, 30 days', pct: 35, low: 25, high: 50 };
  var FOOTAGE = { label: 'Raw footage', pct: 40, low: 30, high: 50 };
  var RUSH = { label: 'Rush, under 72 hours', pct: 35, low: 25, high: 50 };

  var PLATFORMS = {
    tiktok: {
      name: 'TikTok',
      noun: 'video',
      nounPlural: 'videos',
      hint: 'TikTok videos, including Spark-ready posts. Benchmarks are per single video.',
      sample: { followers: 46000, views: 9400, posts: 1, usage: 'paid30', excl: 'none', whitelist: false, footage: false, rush: false, niche: 'all', method: 'tier', agency: '0', handle: '@yourhandle' }
    },
    instagram: {
      name: 'Instagram',
      noun: 'Reel',
      nounPlural: 'Reels',
      hint: 'Instagram Reels and feed posts. Benchmarks are per single post.',
      sample: { followers: 128000, views: 26600, posts: 1, usage: 'paid90', excl: 'd30', whitelist: false, footage: false, rush: false, niche: 'all', method: 'tier', agency: '0', handle: '@yourhandle' }
    },
    youtube: {
      name: 'YouTube',
      noun: 'integration',
      nounPlural: 'integrations',
      hint: 'YouTube integrations — a 60–90 second sponsored segment. Benchmarks are per video.',
      sample: { followers: 34000, views: 6500, posts: 1, usage: 'paid90', excl: 'd30', whitelist: false, footage: false, rush: false, niche: 'all', method: 'tier', agency: '0', handle: '@yourhandle' }
    }
  };

  /* ---------- elements ---------- */

  var el = {
    followers: document.getElementById('rc-followers'),
    views: document.getElementById('rc-views'),
    niche: document.getElementById('rc-niche'),
    method: document.getElementById('rc-method'),
    posts: document.getElementById('rc-posts'),
    bundle: document.getElementById('rc-bundle'),
    usage: document.getElementById('rc-usage'),
    excl: document.getElementById('rc-excl'),
    whitelist: document.getElementById('rc-whitelist'),
    footage: document.getElementById('rc-footage'),
    rush: document.getElementById('rc-rush'),
    agency: document.getElementById('rc-agency'),
    handle: document.getElementById('rc-handle')
  };
  if (!el.followers) return;

  var els = {
    platBtns: Array.prototype.slice.call(document.querySelectorAll('.rc-plat button')),
    platHint: document.getElementById('plat-hint'),
    tierBadge: document.getElementById('tier-badge'),
    viewsHint: document.getElementById('views-hint'),
    heroValue: document.getElementById('hero-value'),
    heroBasis: document.getElementById('hero-basis'),
    heroSub: document.getElementById('hero-sub'),
    heroRange: document.getElementById('hero-range'),
    heroVerdict: document.getElementById('hero-verdict'),
    scaleBand: document.getElementById('scale-band'),
    scaleMarker: document.getElementById('scale-marker'),
    scaleMin: document.getElementById('scale-min'),
    scaleMid: document.getElementById('scale-mid'),
    scaleMax: document.getElementById('scale-max'),
    scaleNote: document.getElementById('scale-note'),
    tableCaption: document.getElementById('table-caption'),
    body: document.getElementById('breakdown-body'),
    stCpm: document.getElementById('st-cpm'),
    stCpmSub: document.getElementById('st-cpm-sub'),
    stCpf: document.getElementById('st-cpf'),
    stCpfSub: document.getElementById('st-cpf-sub'),
    stViews: document.getElementById('st-views'),
    stViewsSub: document.getElementById('st-views-sub'),
    stVs: document.getElementById('st-vs'),
    stVsSub: document.getElementById('st-vs-sub'),
    methodNote: document.getElementById('method-note'),
    quote: document.getElementById('quote-text'),
    copyBtn: document.getElementById('copy-btn'),
    copyBtn2: document.getElementById('copy-btn-2'),
    sampleBtn: document.getElementById('sample-btn'),
    clearBtn: document.getElementById('clear-btn')
  };

  var platform = 'instagram';
  var lastQuote = '';

  /* ---------- helpers ---------- */

  function parseNum(value) {
    if (value == null) return 0;
    var raw = String(value).trim().toLowerCase().replace(/\s+/g, '');
    if (!raw) return 0;
    var mult = 1;
    if (/k$/.test(raw)) mult = 1e3;
    else if (/m$/.test(raw)) mult = 1e6;
    else if (/b$/.test(raw)) mult = 1e9;
    var cleaned = raw.replace(/[^0-9.]/g, '');
    var parts = cleaned.split('.');
    if (parts.length > 2) cleaned = parts[0] + '.' + parts.slice(1).join('');
    var n = parseFloat(cleaned);
    return isFinite(n) && n > 0 ? n * mult : 0;
  }

  function fmtInt(n) {
    if (!isFinite(n)) return '—';
    return Math.round(n).toLocaleString('en-US');
  }

  function fmtMoney(n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtSignedMoney(n) {
    if (!isFinite(n)) return '—';
    return (n >= 0 ? '+' : '−') + fmtMoney(Math.abs(n));
  }

  function fmtUnit(n) {
    if (!isFinite(n)) return '—';
    var digits = n < 10 ? 2 : (n < 100 ? 2 : 0);
    return fmtMoney(n, digits);
  }

  function tierIndexFor(followers) {
    for (var i = 0; i < TIERS.length; i++) {
      if (followers >= TIERS[i].min && followers <= TIERS[i].max) return i;
    }
    return 0;
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function padRight(s, n) {
    s = String(s);
    while (s.length < n) s += ' ';
    return s;
  }

  function padLeft(s, n) {
    s = String(s);
    while (s.length < n) s = ' ' + s;
    return s;
  }

  /* ---------- calculation ---------- */

  function compute() {
    var p = PLATFORMS[platform];
    var followers = parseNum(el.followers.value);
    var tierIdx = tierIndexFor(followers);
    var tier = TIERS[tierIdx];
    var ratio = VPF[platform][tierIdx];
    var autoViews = followers * ratio;
    var enteredViews = parseNum(el.views.value);
    var views = enteredViews > 0 ? enteredViews : autoViews;
    var viewsAuto = !(enteredViews > 0);

    var niche = NICHE[el.niche.value] || NICHE.all;
    var posts = clamp(Math.round(parseNum(el.posts.value) || 1), 1, 12);
    var bundle = parseNum(el.bundle.value);
    if (bundle < 0) bundle = 0;
    if (bundle > 60) bundle = 60;
    var postsMult = 1 + (posts - 1) * (1 - bundle / 100);

    var feeRow = FEE[platform][tierIdx];
    var cpmRow = CPM[platform][tierIdx];
    var method = el.method.value;

    var tierBase = { low: feeRow.q1, mid: feeRow.m, high: feeRow.q3 };
    var viewBase = {
      low: cpmRow.q1 * views / 1000,
      mid: cpmRow.m * views / 1000,
      high: cpmRow.q3 * views / 1000
    };
    var base;
    if (method === 'views') base = viewBase;
    else if (method === 'blend') base = {
      low: (tierBase.low + viewBase.low) / 2,
      mid: (tierBase.mid + viewBase.mid) / 2,
      high: (tierBase.high + viewBase.high) / 2
    };
    else base = tierBase;

    // Niche adjustment applies to every method.
    base = { low: base.low * niche.mult, mid: base.mid * niche.mult, high: base.high * niche.mult };

    var subtotal = { low: base.low * postsMult, mid: base.mid * postsMult, high: base.high * postsMult };

    var usage = USAGE[el.usage.value] || USAGE.none;
    var excl = EXCL[el.excl.value] || EXCL.none;
    var addons = [];
    addons.push({ label: 'Usage rights — ' + usage.label, qLabel: usage.q, pct: usage.pct, low: usage.low, high: usage.high, note: usage.note, always: true });
    addons.push({ label: 'Category exclusivity — ' + excl.label, qLabel: 'Exclusivity — ' + excl.label, pct: excl.pct, low: excl.low, high: excl.high, note: excl.pct ? '20–35% / 50–75% / 75–100% by term' : 'no restriction on competing work', always: true });
    if (el.whitelist.checked) addons.push({ label: WHITELIST.label, qLabel: 'Whitelisting / Spark Ads', pct: WHITELIST.pct, low: WHITELIST.low, high: WHITELIST.high, note: '25–50% per 30 days' });
    if (el.footage.checked) addons.push({ label: FOOTAGE.label, qLabel: FOOTAGE.label, pct: FOOTAGE.pct, low: FOOTAGE.low, high: FOOTAGE.high, note: '30–50% of the base' });
    if (el.rush.checked) addons.push({ label: RUSH.label, qLabel: RUSH.label, pct: RUSH.pct, low: RUSH.low, high: RUSH.high, note: '25–50% of the base' });

    addons.forEach(function (a) {
      a.amount = { low: subtotal.low * a.low / 100, mid: subtotal.mid * a.pct / 100, high: subtotal.high * a.high / 100 };
    });

    var creator = { low: subtotal.low, mid: subtotal.mid, high: subtotal.high };
    addons.forEach(function (a) {
      creator.low += a.amount.low; creator.mid += a.amount.mid; creator.high += a.amount.high;
    });

    var agencyPct = parseNum(el.agency.value);
    var brand = {
      low: creator.low * (1 + agencyPct / 100),
      mid: creator.mid * (1 + agencyPct / 100),
      high: creator.high * (1 + agencyPct / 100)
    };

    var totalViews = views * posts;
    var implied = totalViews > 0 ? subtotal.mid / (totalViews / 1000) : NaN;
    var verdict;
    if (!(followers > 0) || !isFinite(implied) || implied <= 0) {
      verdict = { text: '—', cls: 'na' };
    } else if (implied < cpmRow.q1) {
      verdict = { text: 'Below band', cls: 'low' };
    } else if (implied > cpmRow.q3) {
      verdict = { text: 'Above band', cls: 'up' };
    } else {
      verdict = { text: 'Inside band', cls: 'in' };
    }

    return {
      p: p, followers: followers, tier: tier, tierIdx: tierIdx, ratio: ratio,
      views: views, viewsAuto: viewsAuto, autoViews: autoViews, totalViews: totalViews,
      niche: niche, posts: posts, bundle: bundle, postsMult: postsMult,
      method: method, feeRow: feeRow, cpmRow: cpmRow,
      tierBase: tierBase, viewBase: viewBase, base: base,
      subtotal: subtotal, addons: addons, creator: creator,
      agencyPct: agencyPct, brand: brand, implied: implied, verdict: verdict,
      usage: usage, excl: excl
    };
  }

  /* ---------- render ---------- */

  function rowHtml(label, note, vals, cls) {
    var range = (vals[0] !== vals[2]) ? vals[0] + '–' + vals[2] : '';
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' +
      '<td class="rc-line"' + (range ? ' data-range="' + range + '"' : '') + '>' + label + (note ? '<span class="sm">' + note + '</span>' : '') + '</td>' +
      '<td class="rc-amt">' + vals[0] + '</td>' +
      '<td class="rc-amt">' + vals[1] + '</td>' +
      '<td class="rc-amt">' + vals[2] + '</td>' +
      '</tr>';
  }

  function render() {
    var r = compute();
    var p = r.p;
    var hasFollowers = r.followers > 0;

    els.platHint.textContent = p.hint;
    els.tierBadge.textContent = hasFollowers ? r.tier.label + ' · ' + fmtInt(r.followers) : '— followers';
    els.viewsHint.textContent = 'Leave views blank to use the tier typical: ' +
      Math.round(r.ratio * 1000) / 10 + '% of followers' +
      (hasFollowers ? ' (≈ ' + fmtInt(r.autoViews) + ')' : '') + '. Accepts 12.4K and 1.2M.';

    // hero
    els.heroValue.textContent = hasFollowers ? fmtMoney(r.creator.mid) : '—';
    els.heroBasis.textContent = hasFollowers ? 'total' : 'per deal';
    els.heroVerdict.textContent = r.verdict.text;
    els.heroVerdict.className = 'rc-verdict ' + r.verdict.cls;

    if (!hasFollowers) {
      els.heroSub.textContent = 'Enter your follower count to price the deal.';
      els.heroRange.textContent = '';
    } else {
      var pieces = [];
      pieces.push(p.name + ' · ' + fmtInt(r.followers) + ' · ' + r.tier.size);
      pieces.push(r.posts + ' ' + (r.posts > 1 ? p.nounPlural : p.noun));
      if (r.usage.pct > 0) pieces.push(r.usage.label);
      if (r.excl.pct > 0) pieces.push(r.excl.label + ' exclusivity');
      if (el.whitelist.checked) pieces.push('whitelisting');
      if (el.rush.checked) pieces.push('rush');
      els.heroSub.textContent = pieces.join(' · ');
      els.heroRange.textContent = 'Middle half ' + fmtMoney(r.creator.low) + ' – ' + fmtMoney(r.creator.high) +
        (r.agencyPct > 0 ? ' · brand pays ' + fmtMoney(r.brand.mid) + ' incl. ' + r.agencyPct + '% management' : '');
    }

    // scale
    var q1 = r.cpmRow.q1;
    var q3 = r.cpmRow.q3;
    var top = Math.max(q3 * 1.5, isFinite(r.implied) ? r.implied * 1.15 : 0, 1);
    if (isFinite(r.implied) && r.implied > q3 * 1.5) top = r.implied * 1.2;
    els.scaleBand.style.left = (q1 / top * 100) + '%';
    els.scaleBand.style.width = Math.max(1.5, (q3 - q1) / top * 100) + '%';
    els.scaleMarker.style.left = isFinite(r.implied) && r.implied > 0
      ? clamp(r.implied / top * 100, 0, 100) + '%'
      : '0%';
    els.scaleMin.textContent = '$0';
    els.scaleMid.textContent = fmtUnit(q1) + ' – ' + fmtUnit(q3);
    els.scaleMax.textContent = fmtUnit(top);
    els.scaleNote.textContent = hasFollowers
      ? 'Green band: the middle half of agreed prices per 1,000 average views for ' + p.name +
        ' ' + r.tier.label.toLowerCase() + ' creators; the marker is your content fee (' + fmtUnit(r.implied) +
        ' per 1,000) before add-ons. The band comes from a median of per-deal ratios, so it does not sit exactly at the tier median divided by typical views.'
      : 'The green band is the middle half of agreed prices per 1,000 average views for this platform and tier.';

    // breakdown table
    function money3(o) {
      if (!hasFollowers) return ['—', '—', '—'];
      return [fmtMoney(o.low), fmtMoney(o.mid), fmtMoney(o.high)];
    }
    var html = '';
    var baseNote = r.method === 'views'
      ? 'views × price per 1,000 for this tier'
      : (r.method === 'blend' ? 'midpoint of tier median and view-based fee' : 'median agreed fee for this tier');
    if (r.niche.mult !== 1) baseNote += ' · ' + r.niche.label + ' ×' + r.niche.mult.toFixed(2);
    html += rowHtml('Base content fee — 1 ' + p.noun, baseNote, money3(r.base));

    if (r.posts > 1) {
      var extra = {
        low: r.base.low * (r.postsMult - 1),
        mid: r.base.mid * (r.postsMult - 1),
        high: r.base.high * (r.postsMult - 1)
      };
      html += rowHtml('Extra ' + (r.posts - 1) + ' ' + (r.posts > 2 ? p.nounPlural : p.noun) + ' at ' + (100 - r.bundle) + '%',
        'of the base each' + (r.bundle > 0 ? ' (' + r.bundle + '% bundle discount)' : ''),
        money3(extra));
      html += rowHtml('<strong>Content subtotal</strong>', r.posts + ' deliverables', money3(r.subtotal), 'is-sub');
    }

    r.addons.forEach(function (a) {
      var note = a.pct > 0 ? '+' + a.pct + '% · ' + a.note : a.note;
      if (a.pct === 0) {
        html += rowHtml(a.label, note, ['$0', '$0', '$0']);
      } else {
        html += rowHtml(a.label, note, money3(a.amount));
      }
    });

    html += rowHtml('<strong>Creator fee</strong>', 'what you invoice for', money3(r.creator), 'is-sub');

    if (r.agencyPct > 0) {
      var feeLow = r.creator.low * r.agencyPct / 100;
      var feeMid = r.creator.mid * r.agencyPct / 100;
      var feeHigh = r.creator.high * r.agencyPct / 100;
      html += rowHtml('Management fee — ' + r.agencyPct + '%', 'added on top of the creator fee',
        money3({ low: feeLow, mid: feeMid, high: feeHigh }));
      html += rowHtml('<strong>Brand pays</strong>', 'creator fee plus management', money3(r.brand), 'is-total');
    } else {
      html += rowHtml('<strong>Brand pays</strong>', 'same as the creator fee', money3(r.creator), 'is-total');
    }
    els.body.innerHTML = html;

    els.tableCaption.textContent = hasFollowers
      ? 'Priced for ' + fmtInt(r.followers) + ' followers on ' + p.name + ' (' + r.tier.label + ', ' + r.tier.size + '), ' +
        fmtInt(r.views) + ' average views per ' + p.noun + '. Low and high follow the 25th and 75th percentile.'
      : 'Line by line. The low and high columns follow the 25th and 75th percentile of the same benchmark.';

    // stats
    els.stCpm.textContent = hasFollowers && isFinite(r.implied) ? fmtUnit(r.implied) : '—';
    els.stCpmSub.textContent = 'normal ' + fmtUnit(r.cpmRow.q1) + '–' + fmtUnit(r.cpmRow.q3);
    els.stCpf.textContent = hasFollowers ? fmtUnit(r.creator.mid / r.followers * 1000) : '—';
    els.stCpfSub.textContent = 'on the suggested total';
    els.stViews.textContent = hasFollowers ? fmtInt(r.views) : '—';
    els.stViewsSub.textContent = r.viewsAuto
      ? 'per post · ' + Math.round(r.ratio * 1000) / 10 + '% of followers'
      : 'per post · ' + fmtInt(r.totalViews) + ' across ' + r.posts + (r.posts > 1 ? ' posts' : ' post');
    var vsMedian = hasFollowers ? r.base.mid / r.feeRow.m - 1 : NaN;
    els.stVs.textContent = hasFollowers
      ? (vsMedian >= 0 ? '+' : '−') + Math.round(Math.abs(vsMedian) * 100) + '%'
      : '—';
    els.stVsSub.textContent = 'base fee of ' + fmtMoney(r.feeRow.m);

    // method note
    var tierFee = r.tierBase.mid * r.niche.mult;
    var viewFee = r.viewBase.mid * r.niche.mult;
    var nicheSuffix = r.niche.mult !== 1 ? ', with the ' + r.niche.label + ' ×' + r.niche.mult.toFixed(2) : '';
    if (!hasFollowers) {
      els.methodNote.textContent = 'The tier method reads the median fee for your follower band; the view method multiplies your average views by the price per 1,000 the market paid.';
    } else if (r.method === 'views') {
      els.methodNote.textContent = 'View method: ' + fmtInt(r.views) + ' views per post × ' + r.posts + ' × ' + fmtUnit(r.cpmRow.m) +
        ' per 1,000' + nicheSuffix + '. The tier median for ' + r.tier.label + ' ' + p.name + ' is ' + fmtMoney(r.feeRow.m) + ' per post.';
    } else if (r.method === 'blend') {
      els.methodNote.textContent = 'Blend: the tier median (' + fmtMoney(r.tierBase.mid) + ') and the view-based fee (' +
        fmtMoney(viewFee) + ') averaged' + nicheSuffix + '. Switch the method to see either on its own.';
    } else {
      els.methodNote.textContent = 'Tier method: the median agreed fee for ' + r.tier.label + ' ' + p.name +
        ' creators is ' + fmtMoney(r.feeRow.m) + ' per post. Your views would price at ' + fmtMoney(viewFee) +
        ' (' + fmtInt(r.views) + ' × ' + fmtUnit(r.cpmRow.m) + ' per 1,000' + nicheSuffix + ').';
    }

    // quote
    if (!hasFollowers) {
      els.quote.textContent = 'Fill in the fields to generate a quote.';
      lastQuote = '';
      return;
    }
    lastQuote = buildQuote(r);
    els.quote.textContent = lastQuote;
  }

  function buildQuote(r) {
    var p = r.p;
    var W = 44;
    var lines = [];
    var handle = (el.handle.value || '').trim() || 'your handle';

    lines.push('CREATOR RATE CARD');
    lines.push(handle + ' · ' + p.name + ' · ' + fmtInt(r.followers) + ' followers');
    lines.push(r.tier.label + ' (' + r.tier.size + ')' + (r.niche.mult !== 1 ? ' · ' + r.niche.label : '') +
      ' · ~' + fmtInt(r.views) + ' views per ' + p.noun);
    lines.push('');

    function line(label, value) {
      var v = String(value);
      var room = W - v.length;
      if (label.length > room - 1) label = label.slice(0, Math.max(1, room - 2)) + '… ';
      lines.push(padRight(label, room) + v);
    }

    line('Base fee — 1 ' + p.noun, fmtMoney(r.base.mid));
    if (r.posts > 1) {
      line('Extra ' + (r.posts - 1) + ' @' + (100 - r.bundle) + '%', fmtMoney(r.base.mid * (r.postsMult - 1)));
    }
    r.addons.forEach(function (a) {
      line(a.qLabel || a.label, a.pct === 0 ? 'included' : fmtSignedMoney(a.amount.mid));
    });
    lines.push(new Array(W + 1).join('-'));
    line('Creator fee', fmtMoney(r.creator.mid));
    if (r.agencyPct > 0) {
      line('Management fee (' + r.agencyPct + '%)', fmtSignedMoney(r.creator.mid * r.agencyPct / 100));
      lines.push(new Array(W + 1).join('-'));
      line('Brand pays', fmtMoney(r.brand.mid));
    }
    lines.push('');
    lines.push('Middle half for this tier: ' + fmtMoney(r.creator.low) + ' – ' + fmtMoney(r.creator.high));
    lines.push('Implied ' + fmtUnit(r.implied) + ' per 1,000 views across ' + r.posts +
      (r.posts > 1 ? ' posts' : ' post') + ' (normal ' +
      fmtUnit(r.cpmRow.q1) + '–' + fmtUnit(r.cpmRow.q3) + ').');
    lines.push('USD · quote valid 30 days · 2 revision rounds included.');
    lines.push('Prepared with CreatorFlow Tools');
    return lines.join('\n');
  }

  /* ---------- events ---------- */

  function setPlatform(next) {
    platform = next;
    els.platBtns.forEach(function (b) {
      var on = b.getAttribute('data-plat') === next;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    highlightTables();
    render();
  }

  function highlightTables() {
    var idx = tierIndexFor(parseNum(el.followers.value));
    var key = TIERS[idx].key;
    document.querySelectorAll('#fee-table-body tr, #cpm-table-body tr').forEach(function (tr) {
      tr.classList.toggle('is-current', tr.getAttribute('data-tier') === key);
    });
  }

  function loadSample() {
    var s = PLATFORMS[platform].sample;
    el.followers.value = String(s.followers);
    el.views.value = String(s.views);
    el.niche.value = s.niche;
    el.method.value = s.method;
    el.posts.value = String(s.posts);
    el.bundle.value = '15';
    el.usage.value = s.usage;
    el.excl.value = s.excl;
    el.whitelist.checked = s.whitelist;
    el.footage.checked = s.footage;
    el.rush.checked = s.rush;
    el.agency.value = s.agency;
    el.handle.value = s.handle;
    highlightTables();
    render();
  }

  function clearAll() {
    el.followers.value = '';
    el.views.value = '';
    el.niche.value = 'all';
    el.method.value = 'tier';
    el.posts.value = '1';
    el.bundle.value = '15';
    el.usage.value = 'none';
    el.excl.value = 'none';
    el.whitelist.checked = false;
    el.footage.checked = false;
    el.rush.checked = false;
    el.agency.value = '0';
    el.handle.value = '';
    highlightTables();
    render();
  }

  els.platBtns.forEach(function (b) {
    b.addEventListener('click', function () { setPlatform(b.getAttribute('data-plat')); });
  });

  ['input', 'change'].forEach(function (evt) {
    [el.followers, el.views, el.niche, el.method, el.posts, el.bundle,
      el.usage, el.excl, el.whitelist, el.footage, el.rush, el.agency, el.handle].forEach(function (node) {
      node.addEventListener(evt, function () {
        if (node === el.followers) highlightTables();
        render();
      });
    });
  });

  function copyQuote(btn) {
    if (!lastQuote) {
      render();
      if (!lastQuote) {
        btn.textContent = 'Add followers first';
        setTimeout(function () { btn.textContent = btn === els.copyBtn ? 'Copy quote' : 'Copy'; }, 1600);
        return;
      }
    }
    window.cfCopy(lastQuote, btn, btn === els.copyBtn ? 'Copy quote' : 'Copy');
  }

  els.copyBtn.addEventListener('click', function () { copyQuote(els.copyBtn); });
  els.copyBtn2.addEventListener('click', function () { copyQuote(els.copyBtn2); });
  els.sampleBtn.addEventListener('click', loadSample);
  els.clearBtn.addEventListener('click', clearAll);

  highlightTables();
  render();
})();
