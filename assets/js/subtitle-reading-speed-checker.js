/* CreatorFlow Tools — Subtitle reading speed & cue checker
   Parses SRT / WebVTT caption files, measures reading speed (CPS and WPM),
   line length, line count and duration against the Netflix, BBC, TED and DCMP
   guides, and can re-wrap, split, borrow gap time and trim overlaps.
   Everything runs in the browser. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    '1',
    '00:00:00,000 --> 00:00:02,200',
    'Most creators paste a subtitle file',
    '',
    '2',
    '00:00:02,300 --> 00:00:05,300',
    'Nobody checks how fast a subtitle',
    'reads on screen.',
    '',
    '3',
    '00:00:05,400 --> 00:00:07,900',
    'This line is far too long for a single subtitle line at forty-two characters.',
    '',
    '4',
    '00:00:08,000 --> 00:00:10,000',
    'Here is a cue that races past the limit and nobody notices.',
    '',
    '5',
    '00:00:12,000 --> 00:00:14,600',
    'Line one of this cue',
    'Line two of this cue',
    'Line three is one too many',
    '',
    '6',
    '00:00:14,700 --> 00:00:15,200',
    'Too brief',
    '',
    '7',
    '00:00:15,300 --> 00:00:17,300',
    'Read time is simply characters divided by seconds.',
    '',
    '8',
    '00:00:17,000 --> 00:00:19,500',
    'This cue starts before the one above it ends.',
    '',
    '9',
    '00:00:19,600 --> 00:00:24,600',
    'Subtitles that carry more than two full lines of text in one event have to be split into two cues before delivery.',
    '',
    '10',
    '00:00:24,800 --> 00:00:27,800',
    'Read time is simply characters divided by seconds.',
    '',
    '11',
    '00:00:27,900 --> 00:00:35,400',
    'This cue stays on screen far longer than seven seconds.'
  ].join('\n');

  var PRESETS = {
    'netflix-adult': { cps: 20, wpm: null, charsPerLine: 42, maxLines: 2, minDur: 5 / 6, maxDur: 7 },
    'netflix-kids': { cps: 17, wpm: null, charsPerLine: 42, maxLines: 2, minDur: 5 / 6, maxDur: 7 },
    'ted': { cps: 21, wpm: null, charsPerLine: 42, maxLines: 2, minDur: null, maxDur: null },
    'bbc-broadcast': { cps: null, wpm: 180, charsPerLine: 37, maxLines: 2, minDur: null, maxDur: null },
    'bbc-vertical': { cps: null, wpm: 180, charsPerLine: 25, maxLines: 3, minDur: null, maxDur: null },
    'dcmp': { cps: null, wpm: 160, charsPerLine: 32, maxLines: 2, minDur: 40 / 30, maxDur: 6 }
  };

  var PRESET_NAMES = {
    'netflix-adult': 'Netflix English · Adult',
    'netflix-kids': 'Netflix English · Children\u2019s',
    'ted': 'TED talks',
    'bbc-broadcast': 'BBC broadcast 16:9',
    'bbc-vertical': 'BBC vertical 9:16',
    'dcmp': 'DCMP educational',
    'custom': 'Custom limits'
  };

  var LIMIT_IDS = ['sr-max-cps', 'sr-max-wpm', 'sr-cpl', 'sr-max-lines', 'sr-min-dur', 'sr-max-dur'];

  var state = { cues: [], analysis: null, snapshot: null };

  /* ---------- small helpers ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function pad3(n) { return (n < 10 ? '00' : n < 100 ? '0' : '') + n; }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function plural(n, one, many) { return n === 1 ? one : (many || one + 's'); }

  function fmt1(n) { return isFinite(n) ? n.toFixed(1) : '\u2014'; }
  function fmt2(n) { return isFinite(n) ? n.toFixed(2) : '\u2014'; }

  function shortClock(sec) {
    if (sec === null || !isFinite(sec)) return '\u2014';
    if (sec < 0) sec = 0;
    var tenths = Math.round(sec * 10);
    var h = Math.floor(tenths / 36000); tenths -= h * 36000;
    var m = Math.floor(tenths / 600); tenths -= m * 600;
    var s = Math.floor(tenths / 10); tenths -= s * 10;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s) + '.' + tenths;
    return m + ':' + pad2(s) + '.' + tenths;
  }

  function srtTime(sec) {
    if (sec === null || !isFinite(sec) || sec < 0) sec = 0;
    var ms = Math.round(sec * 1000);
    var h = Math.floor(ms / 3600000); ms -= h * 3600000;
    var m = Math.floor(ms / 60000); ms -= m * 60000;
    var s = Math.floor(ms / 1000); ms -= s * 1000;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s) + ',' + pad3(ms);
  }

  function decodeEntities(s) {
    return String(s)
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");
  }

  function stripTags(s) {
    return String(s)
      .replace(/<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, '')   /* WebVTT karaoke timestamps */
      .replace(/<\/?[a-zA-Z][^>]*>/g, '');                       /* <i>, <b>, <c.foo>, <v Speaker> */
  }

  /* ---------- parsing ---------- */

  function parseTime(raw) {
    var t = String(raw || '').trim().replace(',', '.');
    var m = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/.exec(t);
    if (!m) return null;
    var h = m[1] ? parseInt(m[1], 10) : 0;
    var mi = parseInt(m[2], 10);
    var s = parseInt(m[3], 10);
    var ms = m[4] ? parseInt((m[4] + '000').slice(0, 3), 10) : 0;
    if (mi > 59 || s > 59) return null;
    return h * 3600 + mi * 60 + s + ms / 1000;
  }

  function parseSubtitles(raw) {
    var text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var lines = text.split('\n');
    var cues = [];
    var ignored = 0;
    var format = 'srt';
    var i = 0;

    while (i < lines.length) {
      var line = lines[i].trim();
      if (line === '') { i++; continue; }
      if (/^WEBVTT\b/i.test(line)) { format = 'vtt'; i++; continue; }
      if (/^(NOTE|STYLE|REGION)(\s|$)/i.test(line)) {
        i++;
        while (i < lines.length && lines[i].trim() !== '') i++;
        continue;
      }
      if (line.indexOf('-->') === -1) {
        /* An SRT index or a WebVTT cue identifier sits on the line before the timing line. */
        if (i + 1 < lines.length && lines[i + 1].indexOf('-->') !== -1) { i++; continue; }
        ignored++;
        i++;
        continue;
      }

      var arrow = line.indexOf('-->');
      var start = parseTime(line.slice(0, arrow));
      var rightRaw = line.slice(arrow + 3).trim();
      var rightTok = rightRaw.split(/\s+/)[0] || '';
      var end = parseTime(rightTok);

      i++;
      var body = [];
      while (i < lines.length) {
        var tt = lines[i].trim();
        if (tt === '') break;
        if (tt.indexOf('-->') !== -1) break;
        if (/^\d+$/.test(tt) && i + 1 < lines.length && lines[i + 1].indexOf('-->') !== -1) break;
        body.push(tt);
        i++;
      }

      var clean = body.map(function (l) {
        return decodeEntities(stripTags(l)).replace(/\s+/g, ' ').trim();
      }).filter(function (l) { return l.length > 0; });

      cues.push({ start: start, end: end, lines: clean });
    }

    return { cues: cues, ignored: ignored, format: format };
  }

  function serializeSRT(cues) {
    return cues.map(function (c, i) {
      var timing = srtTime(c.start) + ' --> ' + srtTime(c.end);
      return (i + 1) + '\n' + timing + '\n' + c.lines.join('\n');
    }).join('\n\n') + '\n';
  }

  /* ---------- limits ---------- */

  function numValue(id) {
    var el = $(id);
    if (!el) return null;
    var raw = String(el.value === undefined || el.value === null ? '' : el.value).trim();
    if (raw === '') return null;
    var n = parseFloat(raw);
    if (!isFinite(n) || n <= 0) return null;
    return n;
  }

  function intValue(id) {
    var n = numValue(id);
    if (n === null) return null;
    var v = Math.floor(n);
    return v >= 1 ? v : null;
  }

  function readLimits() {
    return {
      cps: numValue('sr-max-cps'),
      wpm: numValue('sr-max-wpm'),
      charsPerLine: intValue('sr-cpl'),
      maxLines: intValue('sr-max-lines'),
      minDur: numValue('sr-min-dur'),
      maxDur: numValue('sr-max-dur')
    };
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    setField('sr-max-cps', p.cps);
    setField('sr-max-wpm', p.wpm);
    setField('sr-cpl', p.charsPerLine);
    setField('sr-max-lines', p.maxLines);
    setField('sr-min-dur', p.minDur === null ? null : Math.round(p.minDur * 100) / 100);
    setField('sr-max-dur', p.maxDur);
  }

  function setField(id, v) {
    var el = $(id);
    if (!el) return;
    el.value = v === null || v === undefined ? '' : String(v);
  }

  function ruleSummary(limits) {
    var parts = [];
    if (limits.cps !== null) parts.push('max ' + limits.cps + ' CPS');
    if (limits.wpm !== null) parts.push('max ' + limits.wpm + ' WPM');
    if (limits.charsPerLine !== null) parts.push(limits.charsPerLine + ' chars/line');
    if (limits.maxLines !== null) parts.push('max ' + limits.maxLines + ' lines');
    if (limits.minDur !== null && limits.maxDur !== null) parts.push(fmt2(limits.minDur) + '\u2013' + limits.maxDur + ' s per cue');
    else if (limits.minDur !== null) parts.push('min ' + fmt2(limits.minDur) + ' s per cue');
    else if (limits.maxDur !== null) parts.push('max ' + limits.maxDur + ' s per cue');
    return parts.length ? parts.join(' \u00b7 ') : 'no limits set';
  }

  /* ---------- analysis ---------- */

  function analyze(cues, limits) {
    var n = cues.length;
    var mode = limits.cps !== null ? 'cps' : (limits.wpm !== null ? 'wpm' : null);
    var rows = [];

    var maxCps = 0, maxCpsIdx = -1;
    var maxWpm = 0, maxWpmIdx = -1;
    var overCps = 0, overWpm = 0, nearCps = 0, nearWpm = 0;
    var totalDur = 0, totalChars = 0, measured = 0;
    var longestLine = 0, longestLineCue = -1, lineOverCount = 0, lineOverCues = 0;
    var linesOverCues = 0, maxLinesSeen = 0, maxLinesIdx = -1;
    var gridOver = 0, gridOverChars = 0, gridOverIdx = -1;
    var shortCount = 0, shortestDur = Infinity, shortestIdx = -1;
    var longCount = 0, longestDur = 0, longestDurIdx = -1;
    var overlapCount = 0, badTimeCount = 0, emptyCount = 0;
    var fixCues = 0, watchCues = 0;
    var worstRatio = 0, worstIdx = -1, worstKind = null;

    cues.forEach(function (c, i) {
      var hasTimes = c.start !== null && c.end !== null;
      var dur = hasTimes ? c.end - c.start : null;
      var validDur = dur !== null && dur > 0;
      var chars = c.lines.join('').length;
      var words = c.lines.join(' ').split(/\s+/).filter(Boolean).length;
      var cps = validDur ? chars / dur : null;
      var wpm = validDur ? (words * 60) / dur : null;
      var lineLens = c.lines.map(function (l) { return l.length; });
      var maxLine = lineLens.length ? Math.max.apply(null, lineLens) : 0;

      var flags = [];
      var hasFix = false, hasWatch = false;
      function addFix(label, title) { flags.push({ level: 'fix', label: label, title: title || '' }); hasFix = true; }
      function addWatch(label, title) { flags.push({ level: 'watch', label: label, title: title || '' }); hasWatch = true; }

      if (c.lines.length === 0) { addFix('Empty cue', 'This cue has no text.'); emptyCount++; }

      if (!hasTimes) {
        addFix('Bad timecode', 'The timing line could not be read as a timecode.');
        badTimeCount++;
      } else if (dur <= 0) {
        addFix('End before start', 'The end time is not after the start time.');
        badTimeCount++;
      }

      if (i > 0) {
        var prev = cues[i - 1];
        if (hasTimes && prev.end !== null && validDur && c.start < prev.end - 0.0005) {
          var ov = prev.end - c.start;
          addFix('Overlap ' + fmt2(ov) + ' s', 'This cue starts ' + fmt2(ov) + ' s before the previous cue ends.');
          overlapCount++;
        }
      }

      if (validDur) {
        measured++;
        totalDur += dur;
        totalChars += chars;

        if (cps > maxCps) { maxCps = cps; maxCpsIdx = i; }
        if (wpm > maxWpm) { maxWpm = wpm; maxWpmIdx = i; }

        if (limits.cps !== null) {
          var needCps = chars / limits.cps;
          if (cps > limits.cps + 1e-9) {
            overCps++;
            addFix('Too fast', fmt1(cps) + ' CPS against a ' + limits.cps + ' CPS limit \u2014 ' + chars + ' characters need ' + fmt2(needCps) + ' s on screen at that speed, but this cue has ' + fmt2(dur) + ' s.');
            var r1 = cps / limits.cps;
            if (r1 > worstRatio) { worstRatio = r1; worstIdx = i; worstKind = 'cps'; }
          } else if (cps > limits.cps * 0.9 + 1e-9) {
            nearCps++;
            addWatch('Near limit', fmt1(cps) + ' CPS is within 10% of the ' + limits.cps + ' CPS limit.');
          }
        }

        if (limits.wpm !== null) {
          var needWpm = (words * 60) / limits.wpm;
          if (wpm > limits.wpm + 1e-9) {
            overWpm++;
            addFix('Too fast', Math.round(wpm) + ' WPM against a ' + limits.wpm + ' WPM limit \u2014 ' + words + ' ' + plural(words, 'word') + ' need ' + fmt2(needWpm) + ' s on screen at that speed, but this cue has ' + fmt2(dur) + ' s.');
            var r2 = wpm / limits.wpm;
            if (r2 > worstRatio) { worstRatio = r2; worstIdx = i; worstKind = 'wpm'; }
          } else if (wpm > limits.wpm * 0.9 + 1e-9) {
            nearWpm++;
            addWatch('Near limit', Math.round(wpm) + ' WPM is within 10% of the ' + limits.wpm + ' WPM limit.');
          }
        }

        if (limits.minDur !== null && dur < limits.minDur - 1e-9) {
          shortCount++;
          addFix('Short ' + fmt2(dur) + ' s', 'On screen for ' + fmt2(dur) + ' s; the minimum is ' + fmt2(limits.minDur) + ' s.');
        }
        if (limits.maxDur !== null && dur > limits.maxDur + 1e-9) {
          longCount++;
          addFix('Long ' + fmt2(dur) + ' s', 'On screen for ' + fmt2(dur) + ' s; the maximum is ' + limits.maxDur + ' s.');
        }

        if (dur < shortestDur) { shortestDur = dur; shortestIdx = i; }
        if (dur > longestDur) { longestDur = dur; longestDurIdx = i; }
      }

      if (maxLine > longestLine) { longestLine = maxLine; longestLineCue = i; }
      if (limits.charsPerLine !== null && maxLine > limits.charsPerLine) {
        lineOverCount += lineLens.filter(function (l) { return l > limits.charsPerLine; }).length;
        lineOverCues++;
        addFix('Line ' + maxLine + '/' + limits.charsPerLine, 'The longest line in this cue is ' + maxLine + ' characters; the limit is ' + limits.charsPerLine + '.');
      }
      if (limits.maxLines !== null) {
        if (c.lines.length > maxLinesSeen) { maxLinesSeen = c.lines.length; maxLinesIdx = i; }
        if (c.lines.length > limits.maxLines) {
          linesOverCues++;
          addFix(c.lines.length + ' lines', 'This cue uses ' + c.lines.length + ' lines; the limit is ' + limits.maxLines + '.');
        }
        if (limits.charsPerLine !== null) {
          var cap = limits.charsPerLine * limits.maxLines;
          if (chars > cap && c.lines.length > 0) {
            gridOver++;
            if (chars > gridOverChars) { gridOverChars = chars; gridOverIdx = i; }
            addFix('Needs split', chars + ' characters will not fit on ' + limits.maxLines + ' lines of ' + limits.charsPerLine + ' (' + cap + ' max). Split the cue or shorten the text.');
          }
        }
      }

      if (hasFix) fixCues++;
      else if (hasWatch) watchCues++;

      rows.push({
        i: i,
        start: c.start,
        end: c.end,
        dur: dur,
        validDur: validDur,
        chars: chars,
        words: words,
        cps: cps,
        wpm: wpm,
        lineCount: c.lines.length,
        maxLine: maxLine,
        lines: c.lines,
        flags: flags,
        hasFix: hasFix,
        hasWatch: hasWatch
      });
    });

    var checks = [];

    function validRows() { return rows.filter(function (r) { return r.validDur; }); }

    if (limits.cps !== null) {
      if (!measured) {
        checks.push({ status: n ? 'idle' : 'idle', label: 'Reading speed \u2014 max ' + limits.cps + ' CPS', note: n ? 'No cue has a valid duration to measure.' : 'Paste a subtitle file to measure it.' });
      } else if (overCps > 0) {
        var wr = rows[maxCpsIdx];
        checks.push({ status: 'fix', label: 'Reading speed \u2014 max ' + limits.cps + ' CPS', note: overCps + ' ' + plural(overCps, 'cue') + ' ' + (overCps === 1 ? 'runs' : 'run') + ' faster than ' + limits.cps + ' CPS. Worst: cue #' + (maxCpsIdx + 1) + ' at ' + fmt1(maxCps) + ' CPS \u2014 ' + wr.chars + ' characters in ' + fmt2(wr.dur) + ' s; at the limit that text needs ' + fmt2(wr.chars / limits.cps) + ' s.' });
      } else if (nearCps > 0) {
        checks.push({ status: 'watch', label: 'Reading speed \u2014 max ' + limits.cps + ' CPS', note: nearCps + ' ' + plural(nearCps, 'cue') + ' sit' + (nearCps === 1 ? 's' : '') + ' at 90% of the limit or closer. Highest: cue #' + (maxCpsIdx + 1) + ' at ' + fmt1(maxCps) + ' CPS.' });
      } else {
        checks.push({ status: 'pass', label: 'Reading speed \u2014 max ' + limits.cps + ' CPS', note: 'Every cue runs at or under ' + limits.cps + ' CPS. Highest: cue #' + (maxCpsIdx + 1) + ' at ' + fmt1(maxCps) + ' CPS.' });
      }
    }

    if (limits.wpm !== null) {
      if (!measured) {
        checks.push({ status: 'idle', label: 'Reading speed \u2014 max ' + limits.wpm + ' WPM', note: n ? 'No cue has a valid duration to measure.' : 'Paste a subtitle file to measure it.' });
      } else if (overWpm > 0) {
        var ww = rows[maxWpmIdx];
        checks.push({ status: 'fix', label: 'Reading speed \u2014 max ' + limits.wpm + ' WPM', note: overWpm + ' ' + plural(overWpm, 'cue') + ' ' + (overWpm === 1 ? 'runs' : 'run') + ' faster than ' + limits.wpm + ' WPM. Worst: cue #' + (maxWpmIdx + 1) + ' at ' + Math.round(maxWpm) + ' WPM \u2014 ' + ww.words + ' ' + plural(ww.words, 'word') + ' in ' + fmt1(ww.dur) + ' s; at the limit that takes ' + fmt2((ww.words * 60) / limits.wpm) + ' s.' });
      } else if (nearWpm > 0) {
        checks.push({ status: 'watch', label: 'Reading speed \u2014 max ' + limits.wpm + ' WPM', note: nearWpm + ' ' + plural(nearWpm, 'cue') + ' sit' + (nearWpm === 1 ? 's' : '') + ' at 90% of the limit or closer. Highest: cue #' + (maxWpmIdx + 1) + ' at ' + Math.round(maxWpm) + ' WPM.' });
      } else {
        checks.push({ status: 'pass', label: 'Reading speed \u2014 max ' + limits.wpm + ' WPM', note: 'Every cue runs at or under ' + limits.wpm + ' WPM. Highest: cue #' + (maxWpmIdx + 1) + ' at ' + Math.round(maxWpm) + ' WPM.' });
      }
    }

    if (limits.charsPerLine !== null) {
      if (lineOverCount > 0) {
        checks.push({ status: 'fix', label: 'Line length \u2014 max ' + limits.charsPerLine + ' characters', note: lineOverCount + ' ' + plural(lineOverCount, 'line') + ' across ' + lineOverCues + ' ' + plural(lineOverCues, 'cue') + ' ' + (lineOverCount === 1 ? 'is' : 'are') + ' longer than ' + limits.charsPerLine + ' characters. Longest: ' + longestLine + ' characters on cue #' + (longestLineCue + 1) + '.' });
      } else if (n) {
        checks.push({ status: 'pass', label: 'Line length \u2014 max ' + limits.charsPerLine + ' characters', note: 'Longest line is ' + longestLine + ' characters.' });
      } else {
        checks.push({ status: 'idle', label: 'Line length \u2014 max ' + limits.charsPerLine + ' characters', note: 'Paste a subtitle file to measure it.' });
      }
    }

    if (limits.maxLines !== null) {
      if (linesOverCues > 0) {
        checks.push({ status: 'fix', label: 'Lines per cue \u2014 max ' + limits.maxLines, note: linesOverCues + ' ' + plural(linesOverCues, 'cue') + ' ' + (linesOverCues === 1 ? 'uses' : 'use') + ' more than ' + limits.maxLines + ' lines. Longest: ' + maxLinesSeen + ' lines on cue #' + (maxLinesIdx + 1) + '.' });
      } else if (n) {
        checks.push({ status: 'pass', label: 'Lines per cue \u2014 max ' + limits.maxLines, note: 'No cue uses more than ' + limits.maxLines + ' lines.' });
      } else {
        checks.push({ status: 'idle', label: 'Lines per cue \u2014 max ' + limits.maxLines, note: 'Paste a subtitle file to measure it.' });
      }
    }

    if (limits.charsPerLine !== null && limits.maxLines !== null) {
      var capAll = limits.charsPerLine * limits.maxLines;
      if (!n) {
        checks.push({ status: 'idle', label: 'Text fits the line grid \u2014 ' + limits.maxLines + ' \u00d7 ' + limits.charsPerLine + ' = ' + capAll + ' characters', note: 'Paste a subtitle file to measure it.' });
      } else if (gridOver > 0) {
        checks.push({ status: 'fix', label: 'Text fits the line grid \u2014 ' + limits.maxLines + ' \u00d7 ' + limits.charsPerLine + ' = ' + capAll + ' characters', note: gridOver + ' ' + plural(gridOver, 'cue') + ' ' + (gridOver === 1 ? 'carries' : 'carry') + ' more text than ' + limits.maxLines + ' lines of ' + limits.charsPerLine + ' can hold. Longest: cue #' + (gridOverIdx + 1) + ' with ' + gridOverChars + ' characters \u2014 split it or shorten the text.' });
      } else {
        checks.push({ status: 'pass', label: 'Text fits the line grid \u2014 ' + limits.maxLines + ' \u00d7 ' + limits.charsPerLine + ' = ' + capAll + ' characters', note: 'Every cue fits inside ' + limits.maxLines + ' lines of ' + limits.charsPerLine + ' characters.' });
      }
    }

    if (limits.minDur !== null) {
      if (!measured) {
        checks.push({ status: 'idle', label: 'Minimum duration \u2014 ' + fmt2(limits.minDur) + ' s', note: n ? 'No cue has a valid duration to measure.' : 'Paste a subtitle file to measure it.' });
      } else if (shortCount > 0) {
        checks.push({ status: 'fix', label: 'Minimum duration \u2014 ' + fmt2(limits.minDur) + ' s', note: shortCount + ' ' + plural(shortCount, 'cue') + ' ' + (shortCount === 1 ? 'is' : 'are') + ' on screen for less than ' + fmt2(limits.minDur) + ' s. Shortest: ' + fmt2(shortestDur) + ' s on cue #' + (shortestIdx + 1) + '.' });
      } else {
        checks.push({ status: 'pass', label: 'Minimum duration \u2014 ' + fmt2(limits.minDur) + ' s', note: 'Shortest cue is ' + fmt2(shortestDur) + ' s.' });
      }
    }

    if (limits.maxDur !== null) {
      if (!measured) {
        checks.push({ status: 'idle', label: 'Maximum duration \u2014 ' + limits.maxDur + ' s', note: n ? 'No cue has a valid duration to measure.' : 'Paste a subtitle file to measure it.' });
      } else if (longCount > 0) {
        checks.push({ status: 'fix', label: 'Maximum duration \u2014 ' + limits.maxDur + ' s', note: longCount + ' ' + plural(longCount, 'cue') + ' ' + (longCount === 1 ? 'stays' : 'stay') + ' on screen longer than ' + limits.maxDur + ' s. Longest: ' + fmt2(longestDur) + ' s on cue #' + (longestDurIdx + 1) + '.' });
      } else {
        checks.push({ status: 'pass', label: 'Maximum duration \u2014 ' + limits.maxDur + ' s', note: 'Longest cue is ' + fmt2(longestDur) + ' s.' });
      }
    }

    if (!n) {
      checks.push({ status: 'idle', label: 'Overlaps & timing', note: 'Paste a subtitle file to measure it.' });
    } else if (overlapCount > 0 || badTimeCount > 0 || emptyCount > 0) {
      var partsNote = [];
      if (overlapCount > 0) partsNote.push(overlapCount + ' ' + plural(overlapCount, 'cue') + ' ' + (overlapCount === 1 ? 'starts' : 'start') + ' before the previous cue ends');
      if (badTimeCount > 0) partsNote.push(badTimeCount + ' ' + plural(badTimeCount, 'cue') + ' ' + (badTimeCount === 1 ? 'has' : 'have') + ' an invalid timecode');
      if (emptyCount > 0) partsNote.push(emptyCount + ' ' + plural(emptyCount, 'cue') + ' ' + (emptyCount === 1 ? 'has' : 'have') + ' no text');
      checks.push({ status: 'fix', label: 'Overlaps & timing', note: partsNote.join('; ') + '.' });
    } else {
      checks.push({ status: 'pass', label: 'Overlaps & timing', note: 'No overlaps: every cue starts after the previous one ends.' });
    }

    return {
      n: n,
      rows: rows,
      checks: checks,
      mode: mode,
      limits: limits,
      presetName: state.presetName || PRESET_NAMES['custom'],
      fixCues: fixCues,
      watchCues: watchCues,
      overCps: overCps, overWpm: overWpm,
      maxCps: maxCps, maxCpsIdx: maxCpsIdx,
      maxWpm: maxWpm, maxWpmIdx: maxWpmIdx,
      worstRatio: worstRatio, worstIdx: worstIdx, worstKind: worstKind,
      totalDur: totalDur, totalChars: totalChars, measured: measured,
      longestLine: longestLine, longestLineCue: longestLineCue, lineOverCount: lineOverCount,
      linesOverCues: linesOverCues, maxLinesSeen: maxLinesSeen, maxLinesIdx: maxLinesIdx,
      gridOver: gridOver,
      shortCount: shortCount, shortestDur: shortestDur, shortestIdx: shortestIdx,
      longCount: longCount, longestDur: longestDur, longestDurIdx: longestDurIdx,
      overlapCount: overlapCount, badTimeCount: badTimeCount, emptyCount: emptyCount
    };
  }

  /* ---------- word wrapping ---------- */

  function lineLen(words, a, b) {
    var len = -1;
    for (var t = a; t < b; t++) len += words[t].length + 1;
    return len;
  }

  function minMaxLines(words, k, limit) {
    var n = words.length;
    if (k > n) return null;
    var INF = 1e9;
    var f = [];
    for (var j = 0; j <= k; j++) {
      f[j] = [];
      for (var i = 0; i <= n; i++) f[j][i] = INF;
    }
    f[0][0] = 0;
    for (var j2 = 1; j2 <= k; j2++) {
      for (var i2 = 1; i2 <= n; i2++) {
        for (var t = j2 - 1; t < i2; t++) {
          if (f[j2 - 1][t] === INF) continue;
          var len = lineLen(words, t, i2);
          if (len > limit) continue;
          var val = Math.max(f[j2 - 1][t], len);
          if (val < f[j2][i2]) f[j2][i2] = val;
        }
      }
    }
    return f[k][n] === INF ? null : f[k][n];
  }

  /* Wrap words into at most maxLines lines of at most limit characters.
     Returns an array of lines, or null when the text cannot fit. */
  function partitionWords(words, limit, maxLines) {
    var n = words.length;
    if (n === 0) return [];
    if (!limit || limit <= 0) return [words.join(' ')];
    if (!maxLines || maxLines < 1) maxLines = 1;
    for (var w = 0; w < n; w++) if (words[w].length > limit) return null;

    for (var k = 1; k <= maxLines; k++) {
      if (k > n) break;
      var M = minMaxLines(words, k, limit);
      if (M === null) continue;

      var memo = {};
      function canFit(start, left) {
        if (left === 1) return lineLen(words, start, n) <= M;
        var key = start + ':' + left;
        if (Object.prototype.hasOwnProperty.call(memo, key)) return memo[key];
        var ok = false;
        for (var t = start + 1; t <= n - (left - 1); t++) {
          if (lineLen(words, start, t) > M) break;
          if (canFit(t, left - 1)) { ok = true; break; }
        }
        memo[key] = ok;
        return ok;
      }

      var out = [];
      var start = 0, left = k, failed = false;
      for (var li = 0; li < k - 1; li++) {
        var picked = false;
        var minWordsTop = (li === 0 && n >= 6) ? 3 : 1;
        for (var pass = 0; pass < 2 && !picked; pass++) {
          var lo = start + (pass === 0 ? minWordsTop : 1);
          for (var t2 = lo; t2 <= n - (left - 1); t2++) {
            if (lineLen(words, start, t2) > M) break;
            if (canFit(t2, left - 1)) {
              out.push(words.slice(start, t2).join(' '));
              start = t2; left--; picked = true; break;
            }
          }
        }
        if (!picked) { failed = true; break; }
      }
      if (!failed) {
        out.push(words.slice(start, n).join(' '));
        return out;
      }
    }
    return null;
  }

  function splitWordsByChars(words, k) {
    var groups = [];
    var total = words.join(' ').length;
    var cap = Math.ceil(total / k) + 2;
    var cur = [];
    var curLen = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var add = cur.length ? w.length + 1 : w.length;
      var groupsLeft = k - groups.length - 1;
      var wordsLeftAfter = words.length - i - 1;
      if (cur.length && (curLen + add > cap) && groupsLeft > 0 && wordsLeftAfter >= groupsLeft) {
        groups.push(cur);
        cur = [w];
        curLen = w.length;
      } else {
        cur.push(w);
        curLen += add;
      }
    }
    if (cur.length) groups.push(cur);
    while (groups.length > k) {
      var last = groups.pop();
      groups[groups.length - 1] = groups[groups.length - 1].concat(last);
    }
    return groups;
  }

  /* ---------- fixes ---------- */

  function cloneCues(cues) {
    return cues.map(function (c) { return { start: c.start, end: c.end, lines: c.lines.slice() }; });
  }

  function setNote(text) {
    var el = $('sr-fix-note');
    if (el) el.textContent = text || '';
  }

  function applyFixed(cues, note) {
    var ta = $('sr-input');
    state.snapshot = ta.value;
    ta.value = serializeSRT(cues);
    setNote(note);
    render(true);
  }

  function fixReflow() {
    var limits = readLimits();
    if (!limits.charsPerLine) { setNote('No character-per-line limit is set.'); return; }
    var cues = cloneCues(state.cues);
    var changed = 0, skipped = 0;
    var maxLines = limits.maxLines || 99;
    cues.forEach(function (c) {
      if (!c.lines.length) return;
      var words = c.lines.join(' ').split(/\s+/).filter(Boolean);
      var wrapped = partitionWords(words, limits.charsPerLine, maxLines);
      if (!wrapped) { skipped++; return; }
      if (wrapped.join('\n') !== c.lines.join('\n')) { c.lines = wrapped; changed++; }
    });
    if (!changed) {
      setNote(skipped ? 'No cue could be re-wrapped within the line limits \u2014 ' + skipped + ' ' + plural(skipped, 'cue') + ' still ' + (skipped === 1 ? 'carries' : 'carry') + ' too much text to fit.' : 'Every cue already fits ' + limits.charsPerLine + ' characters per line.');
      return;
    }
    applyFixed(cues, 'Re-wrapped ' + changed + ' ' + plural(changed, 'cue') + ' to fit ' + limits.charsPerLine + ' characters per line' + (skipped ? '; ' + skipped + ' ' + plural(skipped, 'cue') + ' still ' + (skipped === 1 ? 'carries' : 'carry') + ' too much text to fit.' : '.'));
  }

  function fixSplit() {
    var limits = readLimits();
    if (!limits.charsPerLine || !limits.maxLines) { setNote('Splitting needs both a characters-per-line limit and a line-count limit.'); return; }
    var cap = limits.charsPerLine * limits.maxLines;
    var out = [];
    var changed = 0, skipped = 0, piecesTotal = 0;
    state.cues.forEach(function (c) {
      var chars = c.lines.join('').length;
      var dur = (c.start !== null && c.end !== null) ? c.end - c.start : null;
      if (chars <= cap || !c.lines.length) { out.push(c); return; }
      if (dur === null || dur <= 0) { out.push(c); skipped++; return; }
      var words = c.lines.join(' ').split(/\s+/).filter(Boolean);
      var k = Math.ceil(chars / cap);
      if (k > words.length) k = words.length;
      if (k < 2) { out.push(c); return; }
      var groups = splitWordsByChars(words, k);
      var pieces = [];
      var allFit = true;
      groups.forEach(function (g) {
        var lines = partitionWords(g, limits.charsPerLine, limits.maxLines);
        if (!lines) allFit = false;
        pieces.push({ lines: lines || [g.join(' ')] });
      });
      if (!allFit) { out.push(c); skipped++; return; }
      var totalPieceChars = 0;
      pieces.forEach(function (p) { p.chars = p.lines.join('').length; totalPieceChars += p.chars; });
      var t = c.start;
      pieces.forEach(function (p, pi) {
        var pDur = dur * (p.chars / totalPieceChars);
        var start = t;
        var end = pi === pieces.length - 1 ? c.end : t + pDur;
        out.push({ start: start, end: end, lines: p.lines });
        t = end;
      });
      changed++;
      piecesTotal += pieces.length;
    });
    if (!changed) {
      setNote(skipped ? 'No cue could be split cleanly within the line grid.' : 'No cue carries more text than the line grid holds.');
      return;
    }
    applyFixed(out, 'Split ' + changed + ' over-long ' + plural(changed, 'cue') + ' into ' + piecesTotal + ' cues, with the time shared by character count.' + (skipped ? ' ' + skipped + ' could not be split.' : ''));
  }

  function fixBorrow() {
    var limits = readLimits();
    if (limits.cps === null && limits.wpm === null) { setNote('This preset sets no reading-speed limit.'); return; }
    var cues = cloneCues(state.cues);
    var changed = 0, fixed = 0, still = 0;
    for (var i = 0; i < cues.length; i++) {
      var c = cues[i];
      if (c.start === null || c.end === null) continue;
      var dur = c.end - c.start;
      if (dur <= 0) continue;
      var chars = c.lines.join('').length;
      var words = c.lines.join(' ').split(/\s+/).filter(Boolean).length;
      var need = 0;
      if (limits.cps !== null) need = Math.max(need, chars / limits.cps);
      if (limits.wpm !== null) need = Math.max(need, (words * 60) / limits.wpm);
      if (dur >= need - 1e-9) continue;
      var target = need;
      if (limits.maxDur !== null) target = Math.min(target, limits.maxDur);
      var newStart = c.start, newEnd = c.end;
      if (i < cues.length - 1 && cues[i + 1].start !== null) {
        var roomEnd = cues[i + 1].start - newEnd;
        if (roomEnd > 1e-9) {
          var add = Math.min(roomEnd, target - (newEnd - newStart));
          if (add > 0) newEnd += add;
        }
      }
      if (newEnd - newStart < target - 1e-9 && i > 0 && cues[i - 1].end !== null) {
        var roomStart = newStart - cues[i - 1].end;
        if (roomStart > 1e-9) {
          var add2 = Math.min(roomStart, target - (newEnd - newStart));
          if (add2 > 0) newStart -= add2;
        }
      }
      if (newEnd > c.end + 1e-9 || newStart < c.start - 1e-9) {
        c.start = newStart; c.end = newEnd; changed++;
      }
      var newDur = newEnd - newStart;
      if (newDur >= need - 1e-9) fixed++; else still++;
    }
    if (!changed) {
      setNote(still ? 'No free gap around the fast cues to borrow from \u2014 shorten the text or move the neighbouring cues.' : 'No cue runs over the reading-speed limit.');
      return;
    }
    applyFixed(cues, 'Borrowed free time for ' + changed + ' fast ' + plural(changed, 'cue') + ': ' + fixed + ' now fit the speed limit' + (still ? ', ' + still + ' still too fast.' : '.'));
  }

  function fixTrim() {
    var cues = cloneCues(state.cues);
    var changed = 0, skipped = 0;
    for (var i = 1; i < cues.length; i++) {
      var prev = cues[i - 1], cur = cues[i];
      if (prev.end === null || cur.start === null || prev.start === null) continue;
      if (cur.start < prev.end - 0.0005) {
        if (cur.start > prev.start + 0.0005) {
          prev.end = cur.start;
          changed++;
        } else {
          skipped++;
        }
      }
    }
    if (!changed) {
      setNote(skipped ? 'The overlapping cues start at the same time, so there is nothing to trim.' : 'No cue overlaps the one before it.');
      return;
    }
    applyFixed(cues, 'Trimmed ' + changed + ' overlapping ' + plural(changed, 'cue') + ' at the next cue\u2019s start time \u2014 shortened cues may now read faster.');
  }

  /* ---------- rendering ---------- */

  function badge(el, text, cls) {
    if (!el) return;
    el.textContent = text;
    el.className = 'badge ' + (cls || 'gray');
  }

  function renderChecks(checks) {
    var box = $('sr-checks');
    if (!box) return;
    box.innerHTML = checks.map(function (c) {
      var mark = c.status === 'fix' ? '\u2715' : c.status === 'watch' ? '!' : c.status === 'pass' ? '\u2713' : '\u2013';
      return '<li class="sr-check is-' + c.status + '">' +
        '<span class="sr-check-mark" aria-hidden="true">' + mark + '</span>' +
        '<div><strong>' + esc(c.label) + '</strong>' +
        '<p>' + esc(c.note) + '</p></div></li>';
    }).join('');
  }

  function renderTable(a) {
    var body = $('sr-rows');
    if (!body) return;
    var th = $('sr-th-speed');
    if (th) th.textContent = a.mode === 'wpm' ? 'WPM' : (a.mode === 'cps' ? 'CPS' : 'Speed');
    if (!a.rows.length) {
      body.innerHTML = '<tr><td colspan="7" class="sr-empty">No cues yet \u2014 paste an SRT or WebVTT file to see every cue measured here.</td></tr>';
      return;
    }
    body.innerHTML = a.rows.map(function (r) {
      var speedCell = '\u2014';
      if (r.validDur) {
        if (a.mode === 'wpm') speedCell = String(Math.round(r.wpm));
        else if (a.mode === 'cps') speedCell = fmt1(r.cps);
        else speedCell = fmt1(r.cps) + ' / ' + Math.round(r.wpm);
      }
      var flagHtml = r.flags.length
        ? r.flags.map(function (f) {
          var cls = f.level === 'fix' ? 'sr-flag is-fix' : 'sr-flag is-watch';
          return '<span class="' + cls + '"' + (f.title ? ' title="' + esc(f.title) + '"' : '') + '>' + esc(f.label) + '</span>';
        }).join(' ')
        : '<span class="muted">\u2014</span>';
      var rowCls = r.hasFix ? 'is-fix' : (r.hasWatch ? 'is-watch' : '');
      var timeCell = (r.start === null || r.end === null)
        ? '\u2014'
        : shortClock(r.start) + ' \u2192 ' + shortClock(r.end);
      return '<tr class="' + rowCls + '">' +
        '<td class="num">' + (r.i + 1) + '</td>' +
        '<td class="num sr-time">' + timeCell + '</td>' +
        '<td class="num">' + (r.validDur ? fmt2(r.dur) + ' s' : '\u2014') + '</td>' +
        '<td class="num">' + (r.validDur ? String(r.chars) : '\u2014') + '</td>' +
        '<td class="num">' + speedCell + '</td>' +
        '<td class="num">' + r.lineCount + '</td>' +
        '<td class="sr-flags">' + flagHtml + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderHero(a) {
    var v = $('sr-hero-v'), b = $('sr-hero-badge'), s = $('sr-hero-sub');
    if (!a.n) {
      if (v) v.textContent = '\u2014';
      badge(b, 'Waiting', 'gray');
      if (s) s.textContent = 'Paste an SRT or WebVTT file on the left \u2014 or load the sample \u2014 and every cue is measured against the limits you picked.';
      return;
    }
    if (a.fixCues === 0 && a.watchCues === 0) {
      if (v) v.textContent = '0';
      badge(b, 'All clear', 'green');
      var tail = '';
      if (a.mode === 'cps' && a.maxCpsIdx >= 0) tail = ' Fastest cue: #' + (a.maxCpsIdx + 1) + ' at ' + fmt1(a.maxCps) + ' CPS.';
      else if (a.mode === 'wpm' && a.maxWpmIdx >= 0) tail = ' Fastest cue: #' + (a.maxWpmIdx + 1) + ' at ' + Math.round(a.maxWpm) + ' WPM.';
      if (s) s.textContent = 'All ' + a.n + ' cues pass ' + a.presetName + '.' + tail;
      return;
    }
    if (a.fixCues === 0) {
      if (v) v.textContent = '0';
      badge(b, a.watchCues + ' near limit', 'amber');
      if (s) s.textContent = a.watchCues + ' ' + plural(a.watchCues, 'cue') + ' ' + (a.watchCues === 1 ? 'sits' : 'sit') + ' at 90% of a limit or closer. Nothing is over yet \u2014 read the checks below before you trim.';
      return;
    }
    if (v) v.textContent = String(a.fixCues);
    badge(b, a.fixCues + ' ' + (a.fixCues === 1 ? 'cue flagged' : 'cues flagged'), 'red');
    var sub = '';
    if (a.worstIdx >= 0 && a.worstRatio > 1) {
      var r = a.rows[a.worstIdx];
      if (a.worstKind === 'wpm') {
        sub = 'Worst: cue #' + (a.worstIdx + 1) + ' at ' + Math.round(r.wpm) + ' WPM against a ' + a.limits.wpm + ' WPM limit \u2014 ' + r.words + ' ' + plural(r.words, 'word') + ' need ' + fmt2((r.words * 60) / a.limits.wpm) + ' s at that rate but have ' + fmt2(r.dur) + ' s on screen.';
      } else {
        sub = 'Worst: cue #' + (a.worstIdx + 1) + ' at ' + fmt1(r.cps) + ' CPS against a ' + a.limits.cps + ' CPS limit \u2014 ' + r.chars + ' characters need ' + fmt2(r.chars / a.limits.cps) + ' s at that speed but have ' + fmt2(r.dur) + ' s on screen.';
      }
    } else {
      var firstFix = null;
      for (var i = 0; i < a.rows.length; i++) { if (a.rows[i].hasFix) { firstFix = a.rows[i]; break; } }
      if (firstFix) {
        var ff = firstFix.flags.filter(function (f) { return f.level === 'fix'; })[0];
        sub = 'Cue #' + (firstFix.i + 1) + ': ' + (ff ? ff.title || ff.label : 'flagged') + ' ' + a.fixCues + ' of ' + a.n + ' cues ' + (a.fixCues === 1 ? 'needs' : 'need') + ' a look.';
      }
    }
    if (s) s.textContent = sub;
  }

  function renderStats(a) {
    function set(id, v, s) {
      var ve = $(id + '-v'), se = $(id + '-s');
      if (ve) ve.textContent = v;
      if (se) se.textContent = s;
    }
    if (!a.n) {
      set('sr-st1', '\u2014', 'cues in the file');
      set('sr-st2', '\u2014', a.mode === 'cps' ? 'limit ' + a.limits.cps + ' CPS' : (a.mode === 'wpm' ? 'limit ' + a.limits.wpm + ' WPM' : 'no speed limit'));
      set('sr-st3', '\u2014', a.limits.charsPerLine !== null ? 'limit ' + a.limits.charsPerLine + ' chars' : 'longest line');
      set('sr-st4', '\u2014', a.limits.minDur !== null ? 'min ' + fmt2(a.limits.minDur) + ' s' : 'shortest cue');
      return;
    }
    set('sr-st1', String(a.n), a.measured ? fmt1(a.totalDur) + ' s on screen' : 'no valid durations');
    if (a.mode === 'cps' && a.maxCpsIdx >= 0) set('sr-st2', fmt1(a.maxCps) + ' CPS', 'limit ' + a.limits.cps + ' \u00b7 cue #' + (a.maxCpsIdx + 1));
    else if (a.mode === 'wpm' && a.maxWpmIdx >= 0) set('sr-st2', Math.round(a.maxWpm) + ' WPM', 'limit ' + a.limits.wpm + ' \u00b7 cue #' + (a.maxWpmIdx + 1));
    else set('sr-st2', '\u2014', 'no speed limit');
    if (a.limits.charsPerLine !== null) set('sr-st3', String(a.longestLine), 'limit ' + a.limits.charsPerLine + ' \u00b7 ' + a.lineOverCount + ' ' + plural(a.lineOverCount, 'line') + ' over');
    else set('sr-st3', String(a.longestLine), 'no character limit');
    if (a.shortestIdx >= 0) set('sr-st4', fmt2(a.shortestDur) + ' s', (a.limits.minDur !== null ? 'min ' + fmt2(a.limits.minDur) + ' s' : 'no minimum') + ' \u00b7 cue #' + (a.shortestIdx + 1));
    else set('sr-st4', '\u2014', a.limits.minDur !== null ? 'min ' + fmt2(a.limits.minDur) + ' s' : 'no minimum');
  }

  function render(skipPresetSync) {
    var input = $('sr-input');
    if (!input) return;
    var parsed = parseSubtitles(input.value);
    if (!skipPresetSync) {
      /* keep state.presetName in step with the select */
      var sel = $('sr-preset');
      if (sel) state.presetName = PRESET_NAMES[sel.value] || PRESET_NAMES['custom'];
    }
    var limits = readLimits();
    var a = analyze(parsed.cues, limits);
    state.cues = parsed.cues;
    state.analysis = a;

    renderHero(a);
    renderStats(a);
    renderChecks(a.checks);
    renderTable(a);

    var noteEl = $('sr-parse-note');
    if (noteEl) {
      if (parsed.ignored > 0) {
        noteEl.hidden = false;
        noteEl.textContent = parsed.ignored + ' ' + plural(parsed.ignored, 'line') + ' outside cues ' + (parsed.ignored === 1 ? 'was' : 'were') + ' ignored.';
      } else {
        noteEl.hidden = true;
        noteEl.textContent = '';
      }
    }

    var copySrt = $('sr-copy-srt');
    if (copySrt) copySrt.disabled = !a.n;
    var copyRep = $('sr-copy-report');
    if (copyRep) copyRep.disabled = !a.n;
    var undo = $('sr-undo');
    if (undo) undo.disabled = state.snapshot === null;
  }

  function buildReport(a) {
    if (!a.n) return '';
    var out = [];
    out.push('Subtitle reading speed check \u2014 ' + a.presetName);
    out.push('Rules: ' + ruleSummary(a.limits));
    out.push('');
    out.push('Cues: ' + a.n + ' \u00b7 flagged: ' + a.fixCues + ' \u00b7 total on screen: ' + fmt1(a.totalDur) + ' s');
    if (a.mode === 'cps' && a.maxCpsIdx >= 0) out.push('Worst reading speed: ' + fmt1(a.maxCps) + ' CPS at cue #' + (a.maxCpsIdx + 1) + ' (limit ' + a.limits.cps + ')');
    if (a.mode === 'wpm' && a.maxWpmIdx >= 0) out.push('Worst reading speed: ' + Math.round(a.maxWpm) + ' WPM at cue #' + (a.maxWpmIdx + 1) + ' (limit ' + a.limits.wpm + ')');
    out.push('');
    a.checks.forEach(function (c) {
      var tag = c.status === 'fix' ? 'FIX ' : c.status === 'watch' ? 'NEAR' : c.status === 'pass' ? 'PASS' : '--  ';
      out.push('[' + tag + '] ' + c.label + ' \u2014 ' + c.note);
    });
    out.push('');
    out.push('CreatorFlow Tools \u2014 subtitle-reading-speed-checker.html');
    return out.join('\n');
  }

  /* ---------- wiring ---------- */

  function init() {
    var input = $('sr-input');
    if (!input) return;

    var sel = $('sr-preset');
    if (sel) {
      state.presetName = PRESET_NAMES[sel.value] || PRESET_NAMES['netflix-adult'];
      sel.addEventListener('change', function () {
        state.presetName = PRESET_NAMES[sel.value] || PRESET_NAMES['custom'];
        applyPreset(sel.value);
        render(true);
      });
    }

    LIMIT_IDS.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', function () {
        if (sel && sel.value !== 'custom') {
          sel.value = 'custom';
          state.presetName = PRESET_NAMES['custom'];
        }
        render(true);
      });
    });

    input.addEventListener('input', function () {
      state.snapshot = null;
      setNote('');
      render();
    });

    if ($('sr-sample')) $('sr-sample').addEventListener('click', function () {
      if (sel) { sel.value = 'netflix-adult'; state.presetName = PRESET_NAMES['netflix-adult']; applyPreset('netflix-adult'); }
      state.snapshot = null;
      input.value = SAMPLE;
      setNote('');
      render(true);
    });

    if ($('sr-clear')) $('sr-clear').addEventListener('click', function () {
      state.snapshot = null;
      input.value = '';
      setNote('');
      render();
    });

    if ($('sr-fix-reflow')) $('sr-fix-reflow').addEventListener('click', fixReflow);
    if ($('sr-fix-split')) $('sr-fix-split').addEventListener('click', fixSplit);
    if ($('sr-fix-borrow')) $('sr-fix-borrow').addEventListener('click', fixBorrow);
    if ($('sr-fix-trim')) $('sr-fix-trim').addEventListener('click', fixTrim);
    if ($('sr-undo')) $('sr-undo').addEventListener('click', function () {
      if (state.snapshot === null) return;
      input.value = state.snapshot;
      state.snapshot = null;
      setNote('Undone \u2014 back to the previous version.');
      render();
    });

    if ($('sr-copy-srt')) $('sr-copy-srt').addEventListener('click', function () {
      var btn = $('sr-copy-srt');
      if (!state.cues.length) return;
      window.cfCopy(serializeSRT(state.cues), btn, btn.getAttribute('data-label') || 'Copy SRT');
    });
    if ($('sr-copy-report')) $('sr-copy-report').addEventListener('click', function () {
      var btn = $('sr-copy-report');
      if (!state.analysis || !state.analysis.n) return;
      window.cfCopy(buildReport(state.analysis), btn, btn.getAttribute('data-label') || 'Copy report');
    });

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
