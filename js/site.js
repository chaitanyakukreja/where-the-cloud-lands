/* Page: one site (#/site/<site_id>). Plain-language lead, link to its case (if any),
   a short list of its decisions, then the site record details. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, isMissing = WCL.isMissing;

  WCL.renderSite = function (main, db, siteId) {
    var s = db.siteById[siteId];
    if (!s) {
      WCL.setTitle('Site not found');
      main.innerHTML = '<h1>Site not found</h1><p>No site with ID “' + esc(siteId) + '” is in this dataset. <a href="#/map">Back to the map</a>.</p>';
      return;
    }
    WCL.setTitle(s.site_name || s.site_id);
    var a = db.appBySite[s.site_id];
    var decs = db.decisionsForSite(siteId).slice().sort(function (x, y) {
      return String(x.decision_date || '9999').localeCompare(String(y.decision_date || '9999'));
    });
    var fromDocs = s.source_doc_type && s.source_doc_type !== 'dataset_record';

    var lead = fromDocs ?
      'This site is the location of a land-use application, placed on the map from county documents.' :
      'This is a candidate data center site found in open data (' + (isMissing(s.n_sources) ? 'number of sources not recorded' : 'found by ' + s.n_sources + ' of 3 sources') + ').';

    var html =
      '<p class="breadcrumb"><a href="#/map">Map</a> / ' + show(s.site_name || s.site_id) + '</p>' +
      '<h1>' + show(s.site_name || s.site_id) + '</h1>' +
      '<p class="lead">' + esc(lead) + ' ' +
      (decs.length ? esc(WCL.plural(decs.length, 'local decision')) + ' recorded.' : 'No local decisions coded for this site yet.') + '</p>';

    if (a) {
      html += '<div class="notice"><p><strong>Part of a case: ' + show(a.application_name) + '.</strong> ' + esc(WCL.caseStatus(a)) + '.</p>' +
        '<p><a class="button" href="#/case/' + encodeURIComponent(a.application_key) + '">Open the case timeline</a></p>' +
        (a.site_link_method === 'name_match' ? '<p class="small">The case is linked to this site by company name only; the exact parcels are not confirmed.</p>' : '') +
        '</div>';
    }

    if (decs.length) {
      html += '<h2>Decisions for this site</h2><ol class="compact-list">' + decs.map(function (d) {
        var href = d._app ? WCL.hashFor('case/' + encodeURIComponent(d._app.application_key), { d: d.decision_id }) : WCL.hashFor('decisions', { q: d.decision_id });
        return '<li><span class="nowrap">' + esc(WCL.longDate(d.decision_date)) + '</span>: <a href="' + esc(href) + '">' + esc(WCL.plainDecision(d)) + '</a></li>';
      }).join('') + '</ol>';
    }

    html += '<h2>Site record</h2><dl class="facts">' +
      '<dt>Status</dt><dd>' + WCL.labelHtml(s.status) + ' <span class="muted">as of ' + show(s.status_as_of) + '</span></dd>' +
      '<dt>Operator (as recorded)</dt><dd>' + show(s.operator_name) + '</dd>' +
      '<dt>Address</dt><dd>' + show(s.address) + '</dd>' +
      '<dt>Confidence</dt><dd>' + esc(WCL.confidencePlain(s)) + '</dd>' +
      '<dt>Source</dt><dd>' + WCL.source(s) + '</dd>' +
      '<dt>Record</dt><dd>' + WCL.verification(s.verification_status, s.coded_by) + ' <span class="muted small">ID ' + esc(s.site_id) + '</span></dd>' +
      (isMissing(s.notes) ? '' : '<dt>Notes</dt><dd class="small">' + esc(s.notes) + '</dd>') +
      '</dl>' +
      (typeof s._lat === 'number' ? '<p><a href="' + WCL.hashFor('map', { site: s.site_id }) + '">Show on map</a></p>' : '<p class="missing">No coordinates recorded.</p>') +
      '<p class="small">County-wide rules apply to every site: <a href="#/rules">see County rules</a>.</p>';

    main.innerHTML = html;
  };
})();
