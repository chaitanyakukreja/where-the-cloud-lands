/* Page: About & methods (mostly static text). Limitations follow docs/06_ethics_and_neutrality.md §5. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show;

  function sourcesFromMeta(meta) {
    var src = meta.sources;
    if (!src) return '';
    var list = Array.isArray(src) ? src : Object.keys(src).map(function (k) {
      return typeof src[k] === 'object' ? Object.assign({ name: k }, src[k]) : { name: k, detail: src[k] };
    });
    if (!list.length) return '';
    return '<h3>Sources in this release (from meta.json)</h3><ul>' + list.map(function (s) {
      if (typeof s === 'string') return '<li>' + esc(s) + '</li>';
      var name = s.citation || s.name || s.source_id || 'Source';
      var url = WCL.safeUrl(s.url || s.source_url);
      var extra = ['n_rows', 'rows', 'count', 'detail'].filter(function (k) { return !WCL.isMissing(s[k]); })
        .map(function (k) { return esc(s[k]); }).join(', ');
      return '<li>' + esc(name) + (url ? ' <a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>' : '') +
        (extra ? ' <span class="muted">(' + extra + ')</span>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function metricsHtml(meta) {
    var m = meta.metrics || meta.verification_metrics;
    if (!m || typeof m !== 'object' || !Object.keys(m).length) {
      return '<p>Verification metrics (precision, recall, field accuracy against the hand-coded gold set) are <strong>not yet available</strong> for this release.</p>';
    }
    return '<div class="table-wrap"><table class="data"><thead><tr><th scope="col">Metric</th><th scope="col">Value</th></tr></thead><tbody>' +
      Object.keys(m).map(function (k) {
        var v = m[k];
        return '<tr><td>' + esc(WCL.label(k)) + '</td><td>' + (typeof v === 'object' && v !== null ? esc(JSON.stringify(v)) : show(v)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // APA reference list, generated from docs/09_references.md by the exporter (meta.references).
  // Markdown *italics* become <em>; URLs become links.
  function refsHtml(meta) {
    var refs = (meta && meta.references) || [];
    if (!refs.length) return '<p class="muted">Reference list not available in this build.</p>';
    return '<ul class="refs">' + refs.map(function (r) {
      var h = esc(r).replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/(https?:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
      return '<li>' + h + '</li>';
    }).join('') + '</ul>';
  }

  WCL.renderMethods = function (main, db) {
    WCL.setTitle('About & methods');
    var nApps = (db.applications || []).length;
    var unloc = (db.applications || []).filter(function (a) { return !a.located; });
    var nameMatched = (db.applications || []).filter(function (a) { return a.site_link_method === 'name_match'; });
    var meta = db.meta || {};
    var nDec = db.decisions.length;
    var nAgent = db.decisions.filter(function (d) { return /^agent:/i.test(d.coded_by || ''); }).length;
    var nUnver = db.decisions.filter(function (d) { return d.verification_status === 'unverified'; }).length;
    var nHumanVer = db.decisions.filter(function (d) { return d.verification_status === 'human_verified'; }).length;
    var models = WCL.uniq(db.decisions.map(function (d) { return /^agent:/i.test(d.coded_by || '') ? d.coded_by.replace(/^agent:/i, '') : null; }));

    main.innerHTML =
      '<h1>About &amp; methods</h1>' +
      '<div class="notice"><p><strong>Draft data.</strong> The decisions, conditions, public comment counts and county rules on this site were extracted by an AI agent from county documents and have <strong>not yet been checked by a person</strong>. ' +
      'Every item links to its source document and page so you can check it yourself.</p></div>' +
      '<p>This dataset is a shared factual record: where data center sites are, and what local public bodies decided about them, with a link to the source document behind every row. It describes actions; it does not judge them.</p>' +

      '<h2>How the data was built</h2>' +
      '<ol class="steps">' +
      '<li><strong>Find sites.</strong> Candidate data center sites are gathered from open data (for example OpenStreetMap, Overture Maps and the U.S. EPA’s ECHO facility records) and merged into one row per site. Each site records how many independent sources found it and a confidence level (high, medium, low).</li>' +
      '<li><strong>Find documents.</strong> Public records from the county (meeting minutes, agendas, staff reports, action summaries, ordinances) are located and saved exactly as published, with the link and the date retrieved.</li>' +
      '<li><strong>Extract decisions.</strong> Each formal action (for example a rezoning vote or a planning commission recommendation) becomes one row, with its conditions and commitments, an aggregate of public comment, and the exact sentence and page from the source that support it. Most rows are extracted by an AI agent following a written codebook.</li>' +
      '<li><strong>Verify.</strong> Rows are checked automatically (allowed values, dates, links, quotes found in the document) and a sample is compared with a hand-coded “gold set”. Each row shows its verification status.</li>' +
      '<li><strong>Publish.</strong> The tables are exported to this site and to the Download page as CSV and Parquet.</li>' +
      '</ol>' +

      '<h2>Verification</h2>' +
      '<p>In this release: <a href="#/decisions">' + esc(WCL.plural(nDec, 'decision')) + '</a> in total; ' +
      '<a href="' + WCL.hashFor('decisions', { coded: 'agent' }) + '">' + esc(nAgent) + ' coded by an AI agent</a>; ' +
      '<a href="' + WCL.hashFor('decisions', { verification: 'unverified' }) + '">' + esc(nUnver) + ' not yet verified</a>; ' +
      '<a href="' + WCL.hashFor('decisions', { verification: 'human_verified' }) + '">' + esc(nHumanVer) + ' verified by a person</a>.</p>' +
      metricsHtml(meta) +

      '<h2>Limitations</h2>' +
      '<ul class="limits">' +
      '<li><strong>Draft, AI-coded.</strong> Decision records were extracted by an AI agent following a written codebook. Until a person checks each one against its source they are labelled “Unverified – AI-coded”. They can contain mistakes.</li>' +
      '<li><strong>Single coder.</strong> The hand-coded comparison set was coded by one person, so we cannot measure how often two people would code the same document differently.</li>' +
      '<li><strong>Not every case is on the map.</strong> ' + (unloc.length ?
        esc(unloc.length + ' of ' + nApps) + ' cases could not be located from the documents used (' + unloc.map(function (a) { return '<a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a>'; }).join(', ') + '). Their decisions are still listed.' :
        'All cases in this release could be located.') + '</li>' +
      (nameMatched.length ? '<li><strong>Some locations are linked by name only.</strong> ' + nameMatched.map(function (a) { return '<a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a>'; }).join(', ') +
        ' is linked to a map point by company name only (medium confidence); the application’s parcels were not found in the current county parcel layer.</li>' : '') +
      '<li><strong>Coverage.</strong> The pilot covers one county (Loudoun County, Virginia) and a small set of cases. Open data misses sites that are not labelled as data centers, and the grey candidate sites have no decisions coded yet.</li>' +
      '<li><strong>Recording practices differ.</strong> What minutes include varies by meeting and year, so public comment counts are rough and not comparable across documents.</li>' +
      '<li><strong>Snapshot in time.</strong> This is a snapshot; statuses change. The footer shows when the data was last updated.</li>' +
      '<li><strong>Absence is not evidence.</strong> “Not recorded in source” means the document we used does not state the value. “Public comment not recorded” does not mean there was no support or opposition.</li>' +
      '<li><strong>Commitments are not compliance.</strong> We record what was committed or required, not whether it was later met.</li>' +
      '<li><strong>Not legal advice</strong>, and not an assessment of any decision, company or person.</li>' +
      '</ul>' +

      '<h2>Privacy</h2>' +
      '<p>Public bodies, officials acting in office, applicants and organizations are named as recorded. Private individuals who spoke or wrote at public meetings are counted, never named. Vote totals are shown, not individual votes. Original documents are not redistributed here; each row links to the county’s own copy.</p>' +

      '<h2>Use of AI</h2>' +
      '<p>AI agents were used to find candidate documents and to extract decision rows from them. Every agent-produced row carries a <code>coded_by</code> value of the form <code>agent:&lt;name&gt;@&lt;version&gt;</code>' +
      (models.length ? ' (in this release: ' + models.map(esc).join(', ') + ')' : '') +
      ', plus its source quote and page, so it can be checked. Site and decision descriptions are written in neutral language.</p>' +

      WCL.ATTRIBUTION_HTML +
      '<h2>References</h2>' +
      '<p>APA 7th edition. Every record on this site also links to its own source document.</p>' +
      refsHtml(meta) +
      sourcesFromMeta(meta) +

      '<h2>How to cite</h2>' +
      '<p class="cite">' + esc(WCL.CITATION) + '</p>' +

      '<h2>How to report an error</h2>' +
      '<p>If a record is wrong or missing, please send: (1) the record ID shown on the page (for example the “Record VA-LOU-D-0001” text at the bottom of each timeline step), (2) the field that is wrong, and (3) the source document and page that shows the correct value. Corrections are made in the data pipeline, never by editing this site by hand, and the row’s verification status is updated. Contact details for reports will be added before public release.</p>';
  };
})();
