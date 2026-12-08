/* CreatorFlow Tools — shared helpers */
(function () {
  'use strict';

  // Footer year
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  // Copy helper: window.cfCopy(text, buttonEl, defaultLabel)
  window.cfCopy = function (text, btn, defaultLabel) {
    var label = btn ? (btn.getAttribute('data-label') || btn.textContent) : '';
    function done(ok) {
      if (!btn) return;
      btn.textContent = ok ? 'Copied!' : 'Press Ctrl+C';
      btn.classList.toggle('is-copied', ok);
      clearTimeout(btn._cfTimer);
      btn._cfTimer = setTimeout(function () {
        btn.textContent = defaultLabel || label;
        btn.classList.remove('is-copied');
      }, 1600);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }).catch(function () { legacy(); });
    } else {
      legacy();
    }
    function legacy() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
  };

  // Number formatting
  window.cfNum = function (n, digits) {
    if (!isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  // Mark current nav item
  var here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.site-nav a').forEach(function (a) {
    var href = a.getAttribute('href') || '';
    if (href === here) a.setAttribute('aria-current', 'page');
  });
})();
