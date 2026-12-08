/* Video Aspect Ratio & Safe Zone Calculator */
(function () {
  'use strict';

  var widthEl = document.getElementById('width');
  var heightEl = document.getElementById('height');
  var platformEl = document.getElementById('platform');
  var ratioOut = document.getElementById('ratio-out');
  var ratioDec = document.getElementById('ratio-dec');
  var orientOut = document.getElementById('orient-out');
  var mpOut = document.getElementById('mp-out');
  var ratioBadge = document.getElementById('ratio-badge');
  var safeTable = document.getElementById('safe-table');
  var sizeTable = document.getElementById('size-table');
  var frame = document.getElementById('frame');
  var safeRect = document.getElementById('safe-rect');
  var blockedTop = document.getElementById('blocked-top');
  var blockedBottom = document.getElementById('blocked-bottom');
  var blockedRight = document.getElementById('blocked-right');
  var labelTop = document.getElementById('label-top');
  var labelBottom = document.getElementById('label-bottom');

  // Approximate UI coverage for a typical phone. Conservative on purpose.
  var PLATFORMS = {
    tiktok: { name: 'TikTok', top: 0.08, bottom: 0.25, right: 0.15, native: 9 / 16 },
    reels: { name: 'Instagram Reels', top: 0.10, bottom: 0.22, right: 0.14, native: 9 / 16 },
    shorts: { name: 'YouTube Shorts', top: 0.08, bottom: 0.20, right: 0.12, native: 9 / 16 },
    yt: { name: 'YouTube long-form', top: 0.02, bottom: 0.12, right: 0.0, native: 16 / 9 },
    feed: { name: 'Instagram feed', top: 0.03, bottom: 0.08, right: 0.0, native: 4 / 5 },
    none: { name: 'No platform', top: 0, bottom: 0, right: 0, native: null }
  };

  var SHORT_SIDES = [
    { px: 720, label: '720p HD' },
    { px: 1080, label: '1080p Full HD' },
    { px: 1440, label: '1440p QHD' },
    { px: 2160, label: '2160p 4K UHD' }
  ];

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  function even(n) {
    var r = Math.round(n);
    return r % 2 === 0 ? r : r + 1;
  }

  function ratioLabel(w, h) {
    var g = gcd(Math.round(w), Math.round(h));
    var a = Math.round(w) / g;
    var b = Math.round(h) / g;
    if (a <= 40 && b <= 40) return a + ':' + b;
    return (w / h).toFixed(2) + ':1';
  }

  function render() {
    var w = Math.max(16, Math.round(Number(widthEl.value) || 1080));
    var h = Math.max(16, Math.round(Number(heightEl.value) || 1920));
    var ratio = w / h;

    ratioOut.textContent = ratioLabel(w, h);
    ratioDec.textContent = (w / h).toFixed(4) + ' : 1  ·  ' + even(w) + ' × ' + even(h);
    orientOut.textContent = ratio > 1.02 ? 'Landscape' : ratio < 0.98 ? 'Vertical' : 'Square';
    mpOut.textContent = ((w * h) / 1000000).toFixed(2) + ' MP  ·  ' + (w > h ? w + ' wide' : h + ' tall');
    ratioBadge.textContent = even(w) + ' × ' + even(h);

    var p = PLATFORMS[platformEl.value] || PLATFORMS.none;
    var topPx = Math.round(h * p.top);
    var bottomPx = Math.round(h * p.bottom);
    var rightPx = Math.round(w * p.right);
    var safeW = Math.max(0, w - rightPx);
    var safeH = Math.max(0, h - topPx - bottomPx);

    // frame preview size
    var maxSide = 290;
    var fw, fh;
    if (ratio >= 1) { fw = maxSide; fh = maxSide / ratio; }
    else { fh = maxSide; fw = maxSide * ratio; }
    frame.style.width = Math.round(fw) + 'px';
    frame.style.height = Math.round(fh) + 'px';

    // overlays
    blockedTop.style.height = (p.top * 100) + '%';
    blockedTop.style.top = '0';
    blockedBottom.style.height = (p.bottom * 100) + '%';
    blockedBottom.style.bottom = '0';
    blockedRight.style.width = (p.right * 100) + '%';
    blockedRight.style.display = p.right > 0 ? 'block' : 'none';

    safeRect.style.top = (p.top * 100) + '%';
    safeRect.style.left = '0';
    safeRect.style.width = ((1 - p.right) * 100) + '%';
    safeRect.style.height = ((1 - p.top - p.bottom) * 100) + '%';

    labelTop.style.top = Math.max(2, p.top * 50) + '%';
    labelTop.textContent = p.top > 0 ? 'TOP UI ' + Math.round(p.top * 100) + '%' : '';
    labelBottom.style.bottom = Math.max(2, p.bottom * 40) + '%';
    labelBottom.textContent = p.bottom > 0 ? 'CAPTION & CONTROLS ' + Math.round(p.bottom * 100) + '%' : '';

    // safe table
    var rows = [];
    if (p.top > 0) rows.push(['Top UI band', '0 – ' + cfNum(topPx) + ' px from top', Math.round(p.top * 100) + '%']);
    if (p.bottom > 0) rows.push(['Bottom caption & controls', cfNum(h - bottomPx) + ' – ' + cfNum(h) + ' px', Math.round(p.bottom * 100) + '%']);
    if (p.right > 0) rows.push(['Right button column', 'x ' + cfNum(safeW) + ' – ' + cfNum(w) + ' px', Math.round(p.right * 100) + '%']);
    rows.push(['<strong>Safe area</strong>', '<strong>' + cfNum(safeW) + ' × ' + cfNum(safeH) + ' px</strong>', (Math.round((safeW / w) * (safeH / h) * 1000) / 10) + '% of frame']);
    if (p.native && Math.abs(ratio - p.native) > 0.02) {
      rows.push(['Ratio check', p.name + ' expects about ' + (p.native < 1 ? '9:16' : p.native > 1.5 ? '16:9' : '4:5'), 'This frame differs']);
    }
    safeTable.innerHTML = rows.map(function (r) {
      return '<tr><td>' + r[0] + '</td><td class="num">' + r[1] + '</td><td class="num">' + r[2] + '</td></tr>';
    }).join('');

    // delivery sizes
    sizeTable.innerHTML = SHORT_SIDES.map(function (s) {
      var outW, outH;
      if (ratio > 1) { outH = s.px; outW = even(s.px * ratio); }
      else if (ratio < 1) { outW = s.px; outH = even(s.px / ratio); }
      else { outW = s.px; outH = s.px; }
      return '<tr><td>' + s.label + '</td><td class="num">' + cfNum(outW) + ' × ' + cfNum(outH) + '</td><td class="num">' + ratioLabel(outW, outH) + '</td></tr>';
    }).join('');
  }

  widthEl.addEventListener('input', function () {
    document.querySelectorAll('#ratio-chips .chip').forEach(function (b) { b.classList.remove('is-active'); });
    render();
  });
  heightEl.addEventListener('input', function () {
    document.querySelectorAll('#ratio-chips .chip').forEach(function (b) { b.classList.remove('is-active'); });
    render();
  });
  platformEl.addEventListener('change', render);

  document.querySelectorAll('#ratio-chips .chip').forEach(function (btn) {
    btn.addEventListener('click', function () {
      widthEl.value = btn.getAttribute('data-w');
      heightEl.value = btn.getAttribute('data-h');
      document.querySelectorAll('#ratio-chips .chip').forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
      render();
    });
  });

  render();
})();
