/* RPM & Revenue Estimator */
(function () {
  'use strict';

  var viewsInput = document.getElementById('views');
  var rpmInput = document.getElementById('rpm');
  var formatSelect = document.getElementById('format');

  var outMonth = document.getElementById('out-month');
  var outYear = document.getElementById('out-year');
  var outDay = document.getElementById('out-day');
  var outPer100 = document.getElementById('out-per100');
  var outPer1k = document.getElementById('out-per1k');
  var outBreakeven = document.getElementById('out-breakeven');
  var capRpm = document.getElementById('cap-rpm');
  var capViews = document.getElementById('cap-views');
  var viewTable = document.getElementById('view-table');
  var rpmTable = document.getElementById('rpm-table');
  var scaleHint = document.getElementById('scale-hint');

  var VIEW_LEVELS = [10000, 50000, 100000, 500000, 1000000, 5000000, 10000000];
  var RPM_TIERS = [0.03, 0.07, 0.25, 1, 3, 6];

  var FORMAT_DEFAULT = { shorts: 0.07, longform: 3, mixed: 1 };

  function money(n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : (Math.abs(n) >= 1000000 ? 0 : 2);
    return '$' + cfNum(n, d);
  }

  function rpmLabel(n) {
    return '$' + cfNum(n, n > 0 && n < 0.01 ? 3 : 2);
  }

  function compactMoney(n) {
    if (!isFinite(n)) return '—';
    if (n >= 1000000) return '$' + cfNum(n / 1000000, 2) + 'M';
    if (n >= 10000) return '$' + cfNum(n / 1000, 1) + 'k';
    return '$' + cfNum(n, 2);
  }

  function viewsLabel(v) {
    if (v >= 1000000) return cfNum(v / 1000000, v % 1000000 === 0 ? 0 : 1) + 'M';
    if (v >= 1000) return cfNum(v / 1000, 0) + 'K';
    return cfNum(v, 0);
  }

  function render() {
    var views = Math.max(0, Number(viewsInput.value) || 0);
    var rpm = Math.max(0, Number(rpmInput.value) || 0);
    var month = (views / 1000) * rpm;
    var year = month * 12;
    var day = month / 30.44;

    outMonth.textContent = money(month);
    outYear.textContent = money(year);
    outDay.textContent = money(day);
    outPer1k.textContent = rpmLabel(rpm) + ' per 1,000 views';
    outPer100.textContent = rpm > 0 ? cfNum((100 / rpm) * 1000, 0) : '—';
    outBreakeven.textContent = rpm > 0
      ? '$1,000/mo needs ' + viewsLabel((1000 / rpm) * 1000) + ' views'
      : 'Set an RPM above zero';

    capRpm.textContent = rpmLabel(rpm);
    capViews.textContent = cfNum(views, 0);

    viewTable.innerHTML = VIEW_LEVELS.map(function (v) {
      var m = (v / 1000) * rpm;
      var isCurrent = views > 0 && Math.abs(v - views) / views < 0.05;
      return '<tr' + (isCurrent ? ' style="background:#eef2ff"' : '') + '><td>' + viewsLabel(v) +
        '</td><td class="num">' + money(m) + '</td><td class="num">' + money(m * 12) + '</td></tr>';
    }).join('');

    rpmTable.innerHTML = RPM_TIERS.map(function (r) {
      var m = (views / 1000) * r;
      var isCurrent = Math.abs(r - rpm) < 0.005;
      return '<tr' + (isCurrent ? ' style="background:#eef2ff"' : '') + '><td>' + rpmLabel(r) +
        '</td><td class="num">' + money(m) + '</td><td class="num">' + money(m * 12) + '</td></tr>';
    }).join('');

    if (rpm > 0 && views > 0) {
      var perYear = month * 12;
      scaleHint.textContent = 'At this rate: ' + compactMoney(month) + ' a month, ' + compactMoney(perYear) +
        ' a year. To double it, double views or double RPM — views are usually the cheaper lever.';
    } else {
      scaleHint.textContent = 'Enter monthly views and an RPM above zero to see the comparisons.';
    }
  }

  viewsInput.addEventListener('input', render);
  rpmInput.addEventListener('input', function () {
    document.querySelectorAll('[data-rpm]').forEach(function (b) { b.classList.remove('is-active'); });
    render();
  });
  formatSelect.addEventListener('change', function () {
    var def = FORMAT_DEFAULT[formatSelect.value];
    if (typeof def === 'number') {
      rpmInput.value = String(def);
      document.querySelectorAll('[data-rpm]').forEach(function (b) {
        b.classList.toggle('is-active', Math.abs(Number(b.getAttribute('data-rpm')) - def) < 0.005);
      });
    }
    render();
  });

  document.querySelectorAll('[data-rpm]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      rpmInput.value = btn.getAttribute('data-rpm');
      document.querySelectorAll('[data-rpm]').forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
      render();
    });
  });

  render();
})();
