/* Campaign & Affiliate UTM Link Builder */
(function () {
  'use strict';

  var ids = ['base', 'source', 'medium', 'campaign', 'content', 'term'];
  var el = {};
  ids.forEach(function (id) { el[id] = document.getElementById(id); });
  var lower = document.getElementById('lower');
  var trim = document.getElementById('trim');
  var output = document.getElementById('output');
  var paramList = document.getElementById('param-list');
  var messages = document.getElementById('messages');
  var badge = document.getElementById('status-badge');
  var copyBtn = document.getElementById('copy-btn');
  var openBtn = document.getElementById('open-btn');
  var resetBtn = document.getElementById('reset-btn');

  var PRESETS_EXAMPLES = {};

  function clean(value) {
    var v = value || '';
    if (trim.checked) v = v.trim().replace(/\s+/g, ' ');
    if (lower.checked) v = v.toLowerCase();
    return v;
  }

  function normaliseBase(raw) {
    var v = (raw || '').trim();
    if (!v) return { url: null, error: null };
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(v)) v = 'https://' + v;
    try {
      var u = new URL(v);
      if (!u.hostname || u.hostname.indexOf('.') === -1) {
        return { url: null, error: 'That does not look like a full web address — check the domain.' };
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return { url: null, error: 'Only http and https links can be tagged.' };
      }
      return { url: u, error: null };
    } catch (e) {
      return { url: null, error: 'The destination URL could not be parsed. Example: https://example.com/offer' };
    }
  }

  function build() {
    var notes = [];
    var base = normaliseBase(el.base.value);
    var values = {
      utm_source: clean(el.source.value),
      utm_medium: clean(el.medium.value),
      utm_campaign: clean(el.campaign.value),
      utm_content: clean(el.content.value),
      utm_term: clean(el.term.value)
    };
    var labels = {
      utm_source: 'Source', utm_medium: 'Medium', utm_campaign: 'Campaign',
      utm_content: 'Content', utm_term: 'Term'
    };

    var hasAny = Object.keys(values).some(function (k) { return values[k]; });

    if (!el.base.value.trim() && !hasAny) {
      output.textContent = 'Fill in the destination URL to start.';
      paramList.innerHTML = '';
      messages.innerHTML = '';
      badge.className = 'badge gray';
      badge.textContent = 'Waiting';
      openBtn.removeAttribute('href');
      return null;
    }

    if (base.error) notes.push({ type: 'error', text: base.error });
    if (!el.base.value.trim()) notes.push({ type: 'warn', text: 'Add the destination URL — the link needs a place to go.' });

    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
      if (!values[k] && el.base.value.trim()) {
        notes.push({ type: 'warn', text: 'Missing ' + k + ' — most reports will not attribute this traffic without it.' });
      }
    });

    var rawBase = el.base.value.trim();
    if (rawBase && !/^https?:\/\//i.test(rawBase) && !base.error) {
      notes.push({ type: 'info', text: 'No protocol given — https:// was added automatically.' });
    }

    Object.keys(values).forEach(function (k) {
      var raw = (el[k === 'utm_source' ? 'source' : k === 'utm_medium' ? 'medium' : k === 'utm_campaign' ? 'campaign' : k === 'utm_content' ? 'content' : 'term'].value || '');
      if (raw && !values[k]) {
        notes.push({ type: 'warn', text: labels[k] + ' is empty after cleaning.' });
      }
      if (values[k] && /[A-Z]/.test(raw) && lower.checked) {
        notes.push({ type: 'info', text: 'Lowercased ' + labels[k] + ' value “' + raw.trim() + '”.' });
      }
      if (/[^\w\-.~%/:]/.test(values[k])) {
        notes.push({ type: 'warn', text: labels[k] + ' contains unusual characters that will be percent-encoded. Hyphens are safer.' });
      }
      if (values[k].length > 60) {
        notes.push({ type: 'info', text: labels[k] + ' is long (' + values[k].length + ' characters). Shorter values read better in reports.' });
      }
    });

    var finalUrl = '';
    if (base.url) {
      var u = base.url;
      Object.keys(values).forEach(function (k) {
        if (values[k]) u.searchParams.set(k, values[k]);
        else u.searchParams.delete(k);
      });
      // URLSearchParams encodes spaces as '+'; %20 is friendlier in reports and shorteners
      finalUrl = u.toString().replace(/\+/g, '%20');
    }

    // render output
    if (finalUrl) {
      var parts = finalUrl.split('?');
      output.innerHTML = '<span style="color:#e2e8f0">' + escapeHtml(parts[0]) + '</span>' +
        (parts[1] ? '<span class="k">?</span>' + parts[1].split('&').map(function (p) {
          var kv = p.split('=');
          return '<span class="k">' + escapeHtml(kv[0]) + '</span>=<span style="color:#fca5a5">' + escapeHtml(kv.slice(1).join('=')) + '</span>';
        }).join('<span class="k">&amp;</span>') : '');
    } else {
      output.textContent = el.base.value.trim() ? 'Fix the destination URL to build the link.' : 'Fill in the destination URL to start.';
    }

    paramList.innerHTML = Object.keys(values).map(function (k) {
      var v = values[k];
      return '<li><span class="pk">' + k + '</span><span class="pv">' + (v ? escapeHtml(encodeURIComponent(v)) : '<span class="muted">— not set</span>') + '</span></li>';
    }).join('');

    messages.innerHTML = notes.map(function (n) {
      var icon = n.type === 'error' ? '✕' : n.type === 'warn' ? '⚠' : 'ⓘ';
      return '<div class="notice ' + n.type + '"><span aria-hidden="true">' + icon + '</span><div>' + escapeHtml(n.text) + '</div></div>';
    }).join('');

    var errorCount = notes.filter(function (n) { return n.type === 'error'; }).length;
    var warnCount = notes.filter(function (n) { return n.type === 'warn'; }).length;

    if (errorCount) {
      badge.className = 'badge red';
      badge.textContent = 'Needs a fix';
    } else if (finalUrl && !warnCount) {
      badge.className = 'badge green';
      badge.textContent = 'Ready';
    } else if (finalUrl) {
      badge.className = 'badge';
      badge.textContent = warnCount + (warnCount === 1 ? ' warning' : ' warnings');
    } else {
      badge.className = 'badge gray';
      badge.textContent = 'Waiting';
    }

    if (finalUrl) openBtn.setAttribute('href', finalUrl);
    else openBtn.removeAttribute('href');

    return finalUrl;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  ids.forEach(function (id) { el[id].addEventListener('input', build); });
  lower.addEventListener('change', build);
  trim.addEventListener('change', build);

  copyBtn.addEventListener('click', function () {
    var url = build();
    if (!url) {
      copyBtn.textContent = 'Nothing to copy';
      setTimeout(function () { copyBtn.textContent = 'Copy link'; }, 1500);
      return;
    }
    cfCopy(url, copyBtn, 'Copy link');
  });

  openBtn.addEventListener('click', function (e) {
    if (!openBtn.getAttribute('href')) {
      e.preventDefault();
      build();
    }
  });

  resetBtn.addEventListener('click', function () {
    ids.forEach(function (id) { el[id].value = ''; });
    build();
    el.base.focus();
  });

  document.querySelectorAll('[data-src]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      el.source.value = btn.getAttribute('data-src');
      el.medium.value = btn.getAttribute('data-med');
      document.querySelectorAll('[data-src]').forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
      build();
    });
  });

  build();
})();
