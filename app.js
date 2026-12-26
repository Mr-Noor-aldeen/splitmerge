(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'full_name,address,city,postcode',
    'Ana Ruiz,"1 Main Street, Flat 2",Lisbon,1100-148',
    'Ben Carter,"14 High Road, Unit 3B",Manchester,M1 4AB',
    'Chiara Rossi,"Via Roma 5, Scala B",Milan,20121'
  ].join('\n');

  var state = { rows: null, mode: 'split', output: null, fileName: 'data.csv' };

  function parse(text) {
    var source = String(text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function load(text, name) {
    var rows = parse(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildControls() {
    var head = SPLITMERGE.headerNames(state.rows);
    var select = $('split-column');
    select.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      select.appendChild(option);
    });
    var guess = 0;
    head.forEach(function (name, index) {
      if (/name|address|full|title|key/i.test(name) && guess === 0) guess = index;
    });
    select.value = String(guess);

    var box = $('merge-columns');
    box.innerHTML = '';
    head.forEach(function (name, index) {
      var label = document.createElement('label');
      var check = document.createElement('input');
      check.type = 'checkbox';
      check.value = String(index);
      check.checked = index < 2;
      check.addEventListener('change', render);
      label.appendChild(check);
      label.appendChild(document.createTextNode(name));
      box.appendChild(label);
    });
  }

  function splitOptions() {
    var delimiter = $('split-delimiter').value;
    if (delimiter === 'custom') delimiter = $('split-custom').value || ',';
    return {
      delimiter: delimiter,
      maxPieces: Number($('split-max').value) || 0,
      dropOriginal: $('split-drop').checked
    };
  }

  function mergeIndexes() {
    return Array.prototype.slice.call($('merge-columns').querySelectorAll('input'))
      .filter(function (input) { return input.checked; })
      .map(function (input) { return Number(input.value); });
  }

  function render() {
    var result;
    if (state.mode === 'split') {
      result = SPLITMERGE.splitColumn(state.rows, Number($('split-column').value), splitOptions());
      $('summary').innerHTML = 'Split into <span class="count">' + result.width + '</span> column' +
        (result.width === 1 ? '' : 's') + ' across <span class="count">' + Math.max(0, result.rows.length - 1) + '</span> rows.';
    } else {
      var indexes = mergeIndexes();
      if (!indexes.length) {
        $('summary').textContent = 'Tick at least two columns to join.';
        $('preview').innerHTML = '';
        state.output = null;
        return;
      }
      result = SPLITMERGE.mergeColumns(state.rows, indexes, {
        separator: $('merge-separator').value,
        skipEmpty: $('merge-skip').checked,
        label: $('merge-label').value || 'combined'
      });
      var joinedRows = Math.max(0, result.rows.length - 1);
      $('summary').innerHTML = 'Joined <span class="count">' + indexes.length + '</span> ' + (indexes.length === 1 ? 'column' : 'columns') +
        ' into one, across <span class="count">' + joinedRows + '</span> ' + (joinedRows === 1 ? 'row' : 'rows') + '.';
    }

    var html = '<tr>' + result.rows[0].map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(result.rows.length, 8);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + result.rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    state.output = toCSV(result.rows);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function setMode(mode) {
    state.mode = mode;
    $('mode-split').classList.toggle('on', mode === 'split');
    $('mode-merge').classList.toggle('on', mode === 'merge');
    $('split-panel').classList.toggle('hidden', mode !== 'split');
    $('merge-panel').classList.toggle('hidden', mode !== 'merge');
    if (state.rows) render();
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = SPLITMERGE.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-addresses.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  $('mode-split').addEventListener('click', function () { setMode('split'); });
  $('mode-merge').addEventListener('click', function () { setMode('merge'); });
  $('split-delimiter').addEventListener('change', function () {
    $('custom-wrap').classList.toggle('hidden', this.value !== 'custom');
    if (state.rows) render();
  });
  ['split-column', 'split-max', 'split-drop', 'split-custom', 'merge-separator', 'merge-label', 'merge-skip'].forEach(function (id) {
    $(id).addEventListener('input', function () { if (state.rows) render(); });
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-' + state.mode + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
