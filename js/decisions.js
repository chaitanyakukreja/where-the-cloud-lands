/* Page: All decisions. Simple table, filters (case, body, outcome, year), sort, CSV of filtered rows.
   Clicking a row opens its case page. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, isMissing = WCL.isMissing;

  // Column order for the CSV (schema order, docs/03_schema.md). Any extra columns are appended.
  var CSV_ORDER = ['decision_id', 'application_key', 'jurisdiction_name', 'jurisdiction_fips', 'state', 'decision_body', 'body_type',
    'case_number', 'application_name', 'applicant_name', 'decision_type', 'action_type', 'outcome', 'decision_date',
    'vote_yes', 'vote_no', 'vote_abstain', 'vote_absent', 'acreage', 'proposed_building_sqft', 'proposed_power_mw',
    'n_commitments', 'summary_neutral', 'site_ids', 'source_url', 'source_doc_type', 'source_page', 'source_quote',
    'retrieved_at', 'raw_sha256', 'coded_by', 'coded_at', 'verification_status', 'notes'];

  var COLUMNS = [
    { key: 'decision_date', label: 'Date' },
    { key: '_caseName', label: 'Case' },
    { key: 'decision_body', label: 'Body' },
    { key: '_plain', label: 'What happened' },
    { key: null, label: 'Vote' },
    { key: null, label: 'Source' }
  ];

  // Visible filters + hidden ones that other pages link to (site, verification, coded, q).
  var FILTER_KEYS = ['case', 'body', 'outcome', 'year', 'site', 'verification', 'coded', 'q', 'sort', 'dir'];

  function readFilters(params) {
    var f = {};
    FILTER_KEYS.forEach(function (k) { f[k] = params.get(k) || ''; });
    if (!f.sort) { f.sort = 'decision_date'; f.dir = f.dir || 'desc'; }
    if (f.dir !== 'asc' && f.dir !== 'desc') f.dir = 'asc';
    return f;
  }

  function caseName(d) { return d._app ? (d._app.application_name || d._app.application_key) : (d.application_name || ''); }

  function applyFilters(db, f) {
    var q = f.q.trim().toLowerCase();
    return db.decisions.filter(function (d) {
      if (f['case'] && !(d._app && d._app.application_key === f['case'])) return false;
      if (f.body && d.decision_body !== f.body) return false;
      if (f.outcome && d.outcome !== f.outcome) return false;
      if (f.year && String(d._year) !== f.year) return false;
      if (f.site && !d._siteIds[f.site]) return false;
      if (f.verification && d.verification_status !== f.verification) return false;
      if (f.coded === 'agent' && !/^agent:/i.test(d.coded_by || '')) return false;
      if (f.coded === 'human' && !/^human:/i.test(d.coded_by || '')) return false;
      if (q) {
        var hay = [d.case_number, d.application_name, d.decision_id].filter(Boolean).join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function sortRows(rows, f) {
    var key = f.sort, dir = f.dir === 'desc' ? -1 : 1;
    rows.forEach(function (d) { d._caseName = caseName(d); d._plain = WCL.outcomePlain(d.outcome); });
    return rows.sort(function (a, b) {
      var av = a[key], bv = b[key];
      var am = isMissing(av), bm = isMissing(bv);
      if (am && bm) return String(a.decision_id).localeCompare(String(b.decision_id));
      if (am) return 1;  // missing values always last
      if (bm) return -1;
      var c = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return c * dir || String(a.decision_date || '').localeCompare(String(b.decision_date || ''));
    });
  }

  function options(pairs, selected, allLabel) {
    return '<option value="">' + esc(allLabel) + '</option>' + pairs.map(function (p) {
      return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === selected ? ' selected' : '') + '>' + esc(p[1]) + '</option>';
    }).join('');
  }

  WCL.renderDecisions = function (main, db, params) {
    WCL.setTitle('All decisions');
    var f = readFilters(params);
    var cases = db.applications.slice().sort(function (a, b) { return String(a.application_name).localeCompare(String(b.application_name)); })
      .map(function (a) { return [a.application_key, a.application_name || a.application_key]; });
    var bodies = WCL.uniq(db.decisions.map(function (d) { return d.decision_body; })).map(function (b) { return [b, b]; });
    var outcomes = WCL.uniq(db.decisions.map(function (d) { return d.outcome; })).map(function (o) { return [o, WCL.outcomePlain(o)]; });
    var years = WCL.uniq(db.decisions.map(function (d) { return d._year === null ? null : String(d._year); })).map(function (y) { return [y, y]; });

    main.innerHTML =
      '<h1>All decisions</h1>' +
      '<p>Every recorded step by a public body, one row each. A Planning Commission recommendation and the Board’s later vote are separate rows. ' +
      'Click a row to open its case timeline, with conditions, public comment and the source quote.</p>' +
      '<form class="filters" id="dec-filters" role="search" aria-label="Filter decisions">' +
      '<label>Case<select name="case">' + options(cases, f['case'], 'All cases') + '</select></label>' +
      '<label>Body<select name="body">' + options(bodies, f.body, 'All bodies') + '</select></label>' +
      '<label>What happened<select name="outcome">' + options(outcomes, f.outcome, 'Any outcome') + '</select></label>' +
      '<label>Year<select name="year">' + options(years, f.year, 'All years') + '</select></label>' +
      '<button type="button" id="dec-reset">Clear filters</button>' +
      '</form>' +
      '<div id="dec-extra"></div>' +
      '<div class="result-line"><span id="dec-count" aria-live="polite"></span><button type="button" id="dec-csv">Download these rows (CSV)</button></div>' +
      '<div class="table-wrap"><table class="data clickable" id="dec-table"><caption class="visually-hidden">Decisions matching the current filters</caption><thead><tr></tr></thead><tbody></tbody></table></div>' +
      '<p class="small muted">Case numbers are listed on each case page. The CSV includes every column, including case numbers and the source quote.</p>';

    var form = main.querySelector('#dec-filters');
    var current = [];

    function syncHash() {
      history.replaceState(null, '', location.pathname + location.search + WCL.hashFor('decisions', f));
    }

    function renderExtra() {
      var bits = [];
      if (f.site) {
        var s = db.siteById[f.site];
        bits.push('site <a href="#/site/' + encodeURIComponent(f.site) + '">' + esc(s && s.site_name ? s.site_name : f.site) + '</a>');
      }
      if (f.verification) bits.push('verification status “' + esc(WCL.label(f.verification)) + '”');
      if (f.coded) bits.push(f.coded === 'agent' ? 'rows coded by an AI agent' : 'rows coded by a person');
      if (f.q) bits.push('search “' + esc(f.q) + '”');
      main.querySelector('#dec-extra').innerHTML = bits.length ?
        '<p class="notice">Also filtered to ' + bits.join('; ') + '. <button type="button" class="link-like" id="dec-clear-extra">Remove this filter</button></p>' : '';
      var btn = main.querySelector('#dec-clear-extra');
      if (btn) btn.addEventListener('click', function () { f.site = ''; f.verification = ''; f.coded = ''; f.q = ''; syncHash(); renderExtra(); renderTable(); });
    }

    function renderHead() {
      var tr = main.querySelector('#dec-table thead tr');
      tr.innerHTML = COLUMNS.map(function (c) {
        if (!c.key) return '<th scope="col">' + esc(c.label) + '</th>';
        var sorted = f.sort === c.key;
        var aria = sorted ? (f.dir === 'asc' ? 'ascending' : 'descending') : 'none';
        var arrow = sorted ? (f.dir === 'asc' ? ' ↑' : ' ↓') : '';
        return '<th scope="col" aria-sort="' + aria + '"><button type="button" class="sort" data-sort="' + c.key + '">' + esc(c.label) + '<span aria-hidden="true">' + arrow + '</span><span class="visually-hidden">, sort</span></button></th>';
      }).join('');
      Array.prototype.forEach.call(tr.querySelectorAll('button.sort'), function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-sort');
          if (f.sort === k) f.dir = f.dir === 'asc' ? 'desc' : 'asc'; else { f.sort = k; f.dir = 'asc'; }
          syncHash(); renderHead(); renderTable();
          var again = main.querySelector('button.sort[data-sort="' + k + '"]');
          if (again) again.focus();
        });
      });
    }

    function renderTable() {
      current = sortRows(applyFilters(db, f), f);
      main.querySelector('#dec-count').textContent = 'Showing ' + WCL.plural(current.length, 'decision') + ' of ' + db.decisions.length + '.';
      main.querySelector('#dec-csv').disabled = current.length === 0;
      var tbody = main.querySelector('#dec-table tbody');
      if (!current.length) {
        tbody.innerHTML = '<tr><td colspan="' + COLUMNS.length + '" class="muted">No decisions match these filters.</td></tr>';
        return;
      }
      tbody.innerHTML = current.map(function (d) {
        var a = d._app;
        var href = a ? WCL.hashFor('case/' + encodeURIComponent(a.application_key), { d: d.decision_id }) : '';
        var v = WCL.votesPlain(d);
        return '<tr' + (href ? ' data-href="' + esc(href) + '"' : '') + '>' +
          '<td class="nowrap">' + (isMissing(d.decision_date) ? show(null) : esc(WCL.longDate(d.decision_date))) + '</td>' +
          '<td>' + (a ? '<a href="' + esc(href) + '">' + show(a.application_name || a.application_key) + '</a>' :
            (isMissing(d.application_name) ? '<span class="missing">Not linked to a case</span>' : esc(d.application_name))) + '</td>' +
          '<td>' + show(d.decision_body) + '</td>' +
          '<td>' + WCL.outcome(d.outcome, WCL.outcomePlain(d.outcome)) + '</td>' +
          '<td class="nowrap">' + (v ? esc(v) : '<span class="missing">' + WCL.MISSING + '</span>') + '</td>' +
          '<td>' + WCL.source(d, { noQuote: true, prefix: false }) + '</td>' +
          '</tr>';
      }).join('');
    }

    // Whole row opens the case page (the case link inside is the keyboard route).
    main.querySelector('#dec-table tbody').addEventListener('click', function (e) {
      if (e.target.closest('a, button')) return;
      var tr = e.target.closest('tr[data-href]');
      if (tr) location.hash = tr.getAttribute('data-href');
    });

    function onInput() {
      var fd = new FormData(form);
      ['case', 'body', 'outcome', 'year'].forEach(function (k) { f[k] = (fd.get(k) || '').toString(); });
      syncHash(); renderTable();
    }
    form.addEventListener('change', onInput);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    main.querySelector('#dec-reset').addEventListener('click', function () {
      if (location.hash === '#/decisions') WCL.renderDecisions(main, db, new URLSearchParams(''));
      else location.hash = '#/decisions';
    });
    main.querySelector('#dec-csv').addEventListener('click', function () {
      var seen = {};
      current.forEach(function (d) { Object.keys(d).forEach(function (k) { seen[k] = true; }); });
      var cols = CSV_ORDER.filter(function (c) { return seen[c] || c === 'site_ids' || c === 'application_key'; });
      Object.keys(seen).sort().forEach(function (k) {
        if (k.charAt(0) !== '_' && cols.indexOf(k) < 0 && k !== 'commitments' && k !== 'public_voice') cols.push(k);
      });
      var rows = current.map(function (d) {
        var r = Object.assign({}, d);
        r.site_ids = Object.keys(d._siteIds).sort();
        r.application_key = d._app ? d._app.application_key : null;
        return r;
      });
      var stamp = new Date().toISOString().slice(0, 10);
      WCL.downloadText(WCL.toCsv(rows, cols), (WCL.SAMPLE ? 'SAMPLE_' : '') + 'decisions_filtered_' + stamp + '.csv');
    });

    renderExtra();
    renderHead();
    renderTable();
  };
})();
