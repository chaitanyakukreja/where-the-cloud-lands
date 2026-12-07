/* Page: Download. Links to each exported table (CSV + Parquet) with row counts from meta.json. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show;

  WCL.CITATION = 'Kukreja, C. (2026). Where the Cloud Lands: Mapping U.S. data center sites and the local decisions behind them [Data set and code]. NYU Center for Urban Science + Progress.';

  var TABLES = [
    { name: 'sites', desc: 'One row per candidate data center site (campus or building).', view: '#/map', viewLabel: 'see them on the map' },
    { name: 'decisions', desc: 'One row per formal action by one public body on one date.', view: '#/decisions', viewLabel: 'see them in the table' },
    { name: 'decision_site', desc: 'Bridge table: which decisions concern which sites.' },
    { name: 'commitments', desc: 'One row per condition or applicant commitment attached to a decision.' },
    { name: 'public_voice', desc: 'Aggregated public input per decision (counts and themes; no private names).' },
    { name: 'policies', desc: 'Jurisdiction-wide rules (zoning text amendments, plans, incentives).' }
  ];

  function localCount(db, name) {
    switch (name) {
      case 'sites': return db.sites.length;
      case 'decisions': return db.decisions.length;
      case 'policies': return db.policies.length;
      case 'commitments': return db.decisions.reduce(function (n, d) { return n + d.commitments.length; }, 0);
      case 'public_voice': return db.decisions.reduce(function (n, d) { return n + d.public_voice.length; }, 0);
      case 'decision_site': return db.decisions.reduce(function (n, d) { return n + Object.keys(d._siteIds).length; }, 0);
    }
    return null;
  }

  function exists(url) {
    return fetch(url, { method: 'HEAD', cache: 'no-cache' }).then(function (r) { return r.ok; }, function () { return false; });
  }

  function fileCell(url, label) {
    return '<span data-check="' + esc(url) + '"><a href="' + esc(url) + '" download>' + esc(label) + '</a></span>';
  }

  // Shown on Download and on About & methods.
  WCL.ATTRIBUTION_HTML =
    '<h2>Data attribution</h2><ul>' +
    '<li>Site locations and the basemap include data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>, available under the Open Database License (ODbL).</li>' +
    '<li>Site candidates include data from the <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a> (buildings and places themes); see Overture’s <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener noreferrer">attribution and licensing</a> page.</li>' +
    '<li>Facility records from the U.S. Environmental Protection Agency, <a href="https://echo.epa.gov/tools/data-downloads" target="_blank" rel="noopener noreferrer">Enforcement and Compliance History Online (ECHO)</a>.</li>' +
    '<li>Basemap: <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> vector tiles in the OpenMapTiles schema, © OpenMapTiles, data © OpenStreetMap contributors.</li>' +
    '<li>Map context layers: power lines, substations, waterways, water bodies and schools from OpenStreetMap (ODbL); zoning districts and the county boundary from Loudoun County GIS; 2020 block-group boundaries and population from the U.S. Census Bureau (TIGER/Line and P.L. 94-171).</li>' +
    '<li>Decisions, conditions, public comment counts and county rules come from Loudoun County, Virginia public records, linked individually from each item.</li>' +
    '</ul>';

  WCL.renderDownload = function (main, db) {
    WCL.setTitle('Download');
    var meta = db.meta || {};
    var counts = meta.counts || {};
    var base = WCL.DOWNLOAD_BASE;

    var rows = TABLES.map(function (t) {
      var n = (typeof counts[t.name] === 'number') ? counts[t.name] : localCount(db, t.name);
      var csv = base + t.name + '.csv';
      var countHtml = WCL.isMissing(n) ? show(null) :
        '<a href="' + esc(csv) + '" download aria-label="' + esc(n + ' rows: download ' + t.name + '.csv') + '">' + esc(n) + '</a>';
      return '<tr><th scope="row">' + esc(t.name) + '</th>' +
        '<td>' + esc(t.desc) + (t.view ? ' <a href="' + t.view + '">' + esc(t.viewLabel) + '</a>' : '') + '</td>' +
        '<td class="num">' + countHtml + '</td>' +
        '<td>' + fileCell(csv, 'CSV') + '</td>' +
        '<td>' + fileCell(base + t.name + '.parquet', 'Parquet') + '</td></tr>';
    }).join('');

    var nApps = (db.applications || []).length;
    rows += '<tr><th scope="row">cases (applications)</th><td>One object per land-use application, with its decision IDs in date order. JSON only (the file this site reads). <a href="#/cases">see the cases</a></td>' +
      '<td class="num"><a href="' + esc(WCL.DATA_BASE + 'applications.json') + '" download aria-label="' + esc(nApps + ' cases: download applications.json') + '">' + esc(nApps) + '</a></td>' +
      '<td colspan="2"><a href="' + esc(WCL.DATA_BASE + 'applications.json') + '" download>JSON</a></td></tr>';

    var vs = meta.verification_status || meta.verification_status_counts;
    var vsHtml = '';
    if (vs && typeof vs === 'object') {
      var flat = Object.keys(vs).every(function (k) { return typeof vs[k] === 'number'; });
      var groups = flat ? { 'all rows': vs } : vs;
      vsHtml = '<h2>Verification status</h2><p class="muted">How many rows have been checked. Agent-coded rows remain “unverified” until a person checks them against the source.</p>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th scope="col">Table</th><th scope="col">Status</th><th scope="col" class="num">Rows</th></tr></thead><tbody>' +
        Object.keys(groups).map(function (g) {
          var obj = groups[g] || {};
          return Object.keys(obj).map(function (st) {
            var n = obj[st];
            var link = g === 'decisions' ?
              '<a href="' + WCL.hashFor('decisions', { verification: st }) + '">' + esc(n) + '</a>' : esc(n);
            return '<tr><td>' + esc(g) + '</td><td>' + esc(WCL.label(st)) + '</td><td class="num">' + link + '</td></tr>';
          }).join('');
        }).join('') + '</tbody></table></div>';
    }

    main.innerHTML =
      '<h1>Download the data</h1>' +
      '<p>Last updated: ' + show(meta.generated_at) + '. Each table is available as CSV (opens in any spreadsheet) and Parquet (typed, compact; for Python, R or DuckDB). Row counts link to the file that contains those rows.</p>' +
      '<div class="table-wrap"><table class="data"><caption class="visually-hidden">Downloadable tables</caption><thead><tr>' +
      '<th scope="col">Table</th><th scope="col">What it holds</th><th scope="col" class="num">Rows</th><th scope="col">CSV</th><th scope="col">Parquet</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<h2>Documentation</h2><ul>' +
      '<li>' + fileCell(base + 'data_dictionary.md', 'Data dictionary (every column, type and allowed value)') + '</li>' +
      '<li>' + fileCell(base + 'codebook.md', 'Codebook (how documents were turned into rows)') + '</li>' +
      '</ul>' +
      vsHtml +
      '<h2>License</h2>' +
      '<p>Decision tables (decisions, decision_site, commitments, public_voice, policies): <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. ' +
      'Site geometry derived from OpenStreetMap: <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a>, © OpenStreetMap contributors. ' +
      'Other sources keep their own terms; see each row’s <code>source_url</code>.</p>' +
      WCL.ATTRIBUTION_HTML +
      '<h2>How to cite</h2><p class="cite">' + esc(WCL.CITATION) + '</p>';

    // Replace links for files the exporter has not written yet.
    Array.prototype.forEach.call(main.querySelectorAll('[data-check]'), function (el) {
      exists(el.getAttribute('data-check')).then(function (ok) {
        if (!ok) el.innerHTML = '<span class="missing">Not yet exported</span>';
      });
    });
  };
})();
