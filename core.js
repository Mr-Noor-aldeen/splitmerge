/* Splitting one column into several, and joining several into one. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SPLITMERGE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NAMED = {
    comma: ',',
    semicolon: ';',
    tab: '\t',
    pipe: '|',
    space: ' ',
    dash: '-',
    slash: '/'
  };

  function resolveDelimiter(name) {
    if (!name) return ',';
    if (NAMED[name] !== undefined) return NAMED[name];
    return String(name);
  }

  function splitValue(value, options) {
    options = options || {};
    var text = String(value == null ? '' : value);
    if (text === '') return [];
    var delimiter = resolveDelimiter(options.delimiter);
    var trim = options.trim !== false;
    var pieces;

    if (delimiter === ' ' && options.collapseSpaces !== false) {
      pieces = text.split(/\s+/);
    } else {
      pieces = text.split(delimiter);
    }

    if (trim) pieces = pieces.map(function (piece) { return piece.trim(); });

    var max = Number(options.maxPieces) || 0;
    if (max > 0 && pieces.length > max) {
      // Everything past the limit stays together in the last column, so nothing is lost.
      var head = pieces.slice(0, max - 1);
      var tail = pieces.slice(max - 1).join(delimiter);
      pieces = head.concat([tail]);
    }
    return pieces;
  }

  function splitColumn(rows, index, options) {
    options = options || {};
    var header = rows[0] || [];
    var results = [];
    var width = 1;
    for (var r = 1; r < rows.length; r++) {
      var pieces = splitValue(rows[r][index], options);
      results.push(pieces);
      if (pieces.length > width) width = pieces.length;
    }

    var name = String(header[index] == null ? 'column ' + (index + 1) : header[index]);
    var prefix = options.prefix || name;
    var newHeaders = [];
    for (var c = 0; c < width; c++) newHeaders.push(prefix + ' ' + (c + 1));

    var out = [];
    var head = [];
    for (var i = 0; i < header.length; i++) {
      if (i === index && options.dropOriginal) {
        for (var k = 0; k < newHeaders.length; k++) head.push(newHeaders[k]);
        continue;
      }
      head.push(header[i]);
      if (i === index) {
        for (var k2 = 0; k2 < newHeaders.length; k2++) head.push(newHeaders[k2]);
      }
    }
    out.push(head);

    for (var r2 = 1; r2 < rows.length; r2++) {
      var row = [];
      var pieces2 = results[r2 - 1];
      for (var c2 = 0; c2 < header.length; c2++) {
        if (c2 === index && options.dropOriginal) {
          for (var k3 = 0; k3 < width; k3++) row.push(pieces2[k3] == null ? '' : pieces2[k3]);
          continue;
        }
        row.push(rows[r2][c2] == null ? '' : rows[r2][c2]);
        if (c2 === index) {
          for (var k4 = 0; k4 < width; k4++) row.push(pieces2[k4] == null ? '' : pieces2[k4]);
        }
      }
      out.push(row);
    }

    return { rows: out, width: width, headers: newHeaders };
  }

  function mergeColumns(rows, indexes, options) {
    options = options || {};
    var separator = options.separator === undefined ? ' ' : options.separator;
    var skipEmpty = options.skipEmpty !== false;
    var header = rows[0] || [];
    var label = options.label || indexes.map(function (i) {
      return String(header[i] == null ? 'column ' + (i + 1) : header[i]);
    }).join(' + ');

    var out = [header.concat([label])];
    for (var r = 1; r < rows.length; r++) {
      var parts = [];
      for (var i = 0; i < indexes.length; i++) {
        var value = rows[r][indexes[i]];
        var text = value == null ? '' : String(value);
        if (skipEmpty && text.trim() === '') continue;
        parts.push(options.trim === false ? text : text.trim());
      }
      var row = [];
      for (var c = 0; c < header.length; c++) row.push(rows[r][c] == null ? '' : rows[r][c]);
      row.push(parts.join(separator));
      out.push(row);
    }
    return { rows: out, label: label };
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    resolveDelimiter: resolveDelimiter,
    splitValue: splitValue,
    splitColumn: splitColumn,
    mergeColumns: mergeColumns,
    headerNames: headerNames,
    decodeBytes: decodeBytes
  };
});
