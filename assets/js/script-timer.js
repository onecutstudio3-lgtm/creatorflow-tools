/* Script Timer & Word Counter */
(function () {
  'use strict';

  var input = document.getElementById('script');
  var clearBtn = document.getElementById('clear-btn');
  var copyBtn = document.getElementById('copy-summary');
  var modeHint = document.getElementById('mode-hint');
  var wordsEl = document.getElementById('stat-words');
  var charsEl = document.getElementById('stat-chars');
  var mainRuntime = document.getElementById('main-runtime');
  var mainSpeed = document.getElementById('main-speed');
  var speedTable = document.getElementById('speed-table');
  var fitHint = document.getElementById('fit-hint');
  var gaugeEls = Array.prototype.slice.call(document.querySelectorAll('.gauge'));

  var WPM = { slow: 120, normal: 150, fast: 180 };
  var SPM = { slow: 300, normal: 380, fast: 460 }; // Korean syllables per minute

  var SAMPLES = {
    short: "Most people film vertically and lose half the frame. Here is the fix.\nTurn the phone sideways, then rotate the clip in the editor instead of cropping it. You keep the full width, the subject stays centred, and the caption does not sit under the buttons. Try it on your next reel and compare the two versions side by side.",
    long: "So I have been making vertical video for about four years now, and honestly the biggest lesson I have learned — and it took me a really long time to get here, because I kept making the same mistake over and over — is that almost every problem you think is a camera problem is actually a framing problem, or a timing problem, or a script problem. Let me walk through all of it, starting with the hook, then the pacing, then the call to action, because once you fix those three things your retention curve starts to look completely different and the algorithm finally has a reason to push the video out to people who are not already following you.",
    korean: "세로 영상 찍을 때 화면 절반을 날리는 분들이 정말 많아요. 해결법은 간단합니다. 촬영할 때 폰을 가로로 돌리고, 편집에서 자르지 말고 회전만 시켜보세요. 화면 폭을 다 살릴 수 있고, 피사체가 가운데에 남고, 자막이 버튼에 가려지지 않습니다. 다음 릴스에 바로 적용해보시고 두 버전을 나란히 비교해보세요."
  };

  function countWords(text) {
    var tokens = text.trim().split(/\s+/).filter(function (t) {
      return /[A-Za-z0-9\u00C0-\u024F\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFF]/.test(t);
    });
    return tokens.length;
  }

  function countSyllables(text) {
    var hangul = (text.match(/[\uAC00-\uD7A3]/g) || []).length;
    return hangul;
  }

  function latinLetters(text) {
    return (text.match(/[A-Za-z]/g) || []).length;
  }

  function fmt(seconds) {
    if (!isFinite(seconds) || seconds <= 0) return '0:00';
    var s = Math.round(seconds);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' + r : r);
  }

  function fmtShort(seconds) {
    if (!isFinite(seconds) || seconds <= 0) return '0s';
    if (seconds < 60) return (Math.round(seconds * 10) / 10) + 's';
    return fmt(seconds) + ' min';
  }

  function compute() {
    var text = input.value || '';
    var words = countWords(text);
    var chars = text.length;
    var charsNoSpace = text.replace(/\s/g, '').length;
    var hangul = countSyllables(text);
    var latin = latinLetters(text);
    var koreanMode = hangul > 0 && hangul >= latin;

    var unit, rates, isKorean;
    if (koreanMode) {
      unit = hangul;
      rates = SPM;
      isKorean = true;
    } else {
      unit = words;
      rates = WPM;
      isKorean = false;
    }

    var durations = {
      slow: unit === 0 ? 0 : (unit / rates.slow) * 60,
      normal: unit === 0 ? 0 : (unit / rates.normal) * 60,
      fast: unit === 0 ? 0 : (unit / rates.fast) * 60
    };

    return {
      text: text,
      words: words,
      chars: chars,
      charsNoSpace: charsNoSpace,
      unit: unit,
      isKorean: isKorean,
      rates: rates,
      durations: durations
    };
  }

  function render() {
    var r = compute();

    wordsEl.textContent = cfNum(r.words);
    charsEl.textContent = cfNum(r.chars) + ' characters · ' + cfNum(r.charsNoSpace) + ' without spaces';
    mainRuntime.textContent = fmt(r.durations.normal);
    mainSpeed.textContent = r.isKorean
      ? cfNum(r.rates.normal) + ' syllables / min (Korean)'
      : cfNum(r.rates.normal) + ' words / min';

    modeHint.textContent = r.isKorean
      ? 'Korean text detected — timing uses syllables per minute (300 / 380 / 460). Nothing is uploaded or saved.'
      : 'Runs in your browser — nothing is uploaded or saved.';

    fitHint.textContent = r.isKorean
      ? 'Korean voiceover usually lands between 350 and 450 syllables per minute once you allow for pauses — faster than English word rates suggest.'
      : 'Short-form voiceover usually lands between 150 and 180 words per minute once you allow for pauses.';

    // gauges
    gaugeEls.forEach(function (g) {
      var target = Number(g.getAttribute('data-target'));
      var d = r.durations.normal;
      var valEl = g.querySelector('[data-val]');
      var fillEl = g.querySelector('[data-fill]');
      var noteEl = g.querySelector('[data-note]');
      var ratio = d / target;
      var pct = Math.min(ratio, 1) * 100;

      fillEl.style.width = (r.text.trim() ? Math.max(pct, r.text.trim() ? 2 : 0) : 0) + '%';
      fillEl.classList.remove('is-over', 'is-warn');
      noteEl.classList.remove('is-over', 'is-warn');

      if (!r.text.trim()) {
        valEl.textContent = '—';
        noteEl.textContent = 'Paste a script to see the fit.';
        return;
      }

      if (ratio > 1) {
        fillEl.classList.add('is-over');
        noteEl.classList.add('is-over');
        valEl.textContent = Math.round(pct) + '% of ' + target + 's';
        noteEl.textContent = 'Over by ' + fmtShort(d - target) + ' at normal speed — cut about ' +
          Math.max(1, Math.round(r.unit - (target / 60) * r.rates.normal)) + (r.isKorean ? ' syllables' : ' words') + '.';
      } else if (ratio > 0.85) {
        fillEl.classList.add('is-warn');
        noteEl.classList.add('is-warn');
        valEl.textContent = Math.round(pct) + '% of ' + target + 's';
        noteEl.textContent = 'Very close to the limit — a pause will push this over.';
      } else {
        valEl.textContent = Math.round(pct) + '% of ' + target + 's';
        noteEl.textContent = 'Fits with ' + fmtShort(target - d) + ' to spare at normal speed.';
      }
    });

    // speed table
    var rows = [
      { name: 'Slow — ' + r.rates.slow + (r.isKorean ? ' syl/min' : ' wpm'), d: r.durations.slow },
      { name: 'Normal — ' + r.rates.normal + (r.isKorean ? ' syl/min' : ' wpm'), d: r.durations.normal },
      { name: 'Fast — ' + r.rates.fast + (r.isKorean ? ' syl/min' : ' wpm'), d: r.durations.fast }
    ];
    speedTable.innerHTML = rows.map(function (row) {
      var fits = row.d > 0 && row.d <= 30;
      var badge = r.text.trim()
        ? (fits ? '<span class="badge green">Fits</span>' : '<span class="badge red">Over</span>')
        : '—';
      return '<tr><td>' + row.name + '</td><td class="num">' + fmt(row.d) + '</td><td>' + badge + '</td></tr>';
    }).join('');
  }

  function summary() {
    var r = compute();
    if (!r.text.trim()) return 'CreatorFlow Tools — Script Timer: no script entered.';
    return [
      'CreatorFlow Tools — Script Timer',
      (r.isKorean ? 'Syllables: ' : 'Words: ') + r.unit,
      'Characters: ' + r.chars + ' (' + r.charsNoSpace + ' without spaces)',
      'Slow (' + r.rates.slow + '): ' + fmt(r.durations.slow),
      'Normal (' + r.rates.normal + '): ' + fmt(r.durations.normal),
      'Fast (' + r.rates.fast + '): ' + fmt(r.durations.fast),
      'Fit at normal speed — 15s: ' + (r.durations.normal <= 15 ? 'fits' : 'over') +
        ', 30s: ' + (r.durations.normal <= 30 ? 'fits' : 'over') +
        ', 60s: ' + (r.durations.normal <= 60 ? 'fits' : 'over')
    ].join('\n');
  }

  input.addEventListener('input', render);
  clearBtn.addEventListener('click', function () {
    input.value = '';
    input.focus();
    render();
  });
  copyBtn.addEventListener('click', function () {
    cfCopy(summary(), copyBtn, 'Copy summary');
  });

  document.querySelectorAll('[data-sample]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-sample');
      input.value = SAMPLES[key] || '';
      document.querySelectorAll('[data-sample]').forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
      render();
      input.focus();
    });
  });

  render();
})();
