/* Pages: Cases list (#/cases) and one case (#/case/<application_key>).
   A "case" is one land-use application; it can have several decisions over time. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, isMissing = WCL.isMissing;

  WCL.renderCases = function (main, db) {
    WCL.setTitle('Cases');
    var n = db.applications.length;
    main.innerHTML =
      '<h1>Cases</h1>' +
      '<p>A case is one land-use application to the county, for example a request to rezone land for a data center. ' +
      'Each case usually goes to the Planning Commission (which recommends) and then to the Board of Supervisors (which decides), sometimes with postponements in between.</p>' +
      '<p class="muted small">' + esc(WCL.plural(n, 'case')) + ', newest activity first. Each has a page with its full timeline and sources. ' +
      '<a href="#/decisions">See all decisions in one table</a>.</p>' +
      WCL.caseListHtml(db, { detail: true });
  };

  function caseNumbersHtml(a) {
    var cs = a.case_numbers;
    if (!cs.length) return show(null);
    var first = cs.slice(0, 2).map(esc).join(', ');
    if (cs.length <= 2) return first;
    return first + '<details class="inline"><summary>Show all ' + cs.length + ' case numbers</summary><p class="case-numbers">' +
      cs.map(esc).join(', ') + '</p></details>';
  }

  function locationHtml(db, a) {
    var s = a.site_id && db.siteById[a.site_id];
    if (!s) {
      return '<p><strong>Location not found.</strong> This case could not be placed on the map. ' +
        (isMissing(a.address) ? 'The documents used do not give an address.' : 'The documents describe the location as: “' + esc(a.address) + '”.') + '</p>' +
        (isMissing(a.notes) ? '' : '<p class="small muted">Coder’s note: ' + esc(a.notes) + '</p>');
    }
    var how = '';
    if (a.site_link_method === 'name_match') {
      how = 'Linked to this map point by company name only (link confidence: ' + esc(WCL.label(a.site_link_confidence || 'not recorded').toLowerCase()) + '). The location is not confirmed by county parcel records.';
    } else if (a.site_link_method === 'parcel_id') {
      how = 'Placed on the map from the county parcel records listed in the application (link confidence: ' + esc(WCL.label(a.site_link_confidence || 'not recorded').toLowerCase()) + ').';
    } else if (!isMissing(a.site_link_method)) {
      how = 'Linked by ' + esc(WCL.label(a.site_link_method).toLowerCase()) + ' (link confidence: ' + esc(WCL.label(a.site_link_confidence || 'not recorded').toLowerCase()) + ').';
    }
    return '<p>' + (isMissing(a.address) ? '' : esc(a.address) + '. ') +
      '<a href="' + WCL.hashFor('map', { site: s.site_id }) + '">Show on map</a> · <a href="#/site/' + encodeURIComponent(s.site_id) + '">Site page</a></p>' +
      (how ? '<p class="small">' + how + '</p>' : '') +
      (isMissing(a.site_link_notes) ? '' : '<p class="small muted">Linking note: ' + esc(a.site_link_notes) + '</p>');
  }

  function commitmentsHtml(d) {
    var cs = d.commitments;
    if (!cs.length) {
      return '<p class="small">Conditions and commitments: ' +
        (isMissing(d.n_commitments) || d.n_commitments === 0 ? '<span class="missing">none recorded for this decision</span>' :
          esc(d.n_commitments) + ' counted in the source; text not included in this release') + '</p>';
    }
    var byCat = {};
    cs.forEach(function (c) { var k = c.category || 'other'; (byCat[k] = byCat[k] || []).push(c); });
    var cats = Object.keys(byCat).sort(function (a, b) {
      if (a === 'other') return 1; if (b === 'other') return -1;
      return WCL.label(a).localeCompare(WCL.label(b));
    });
    var nCond = cs.filter(function (c) { return c.kind === 'condition'; }).length;
    var nComm = cs.filter(function (c) { return c.kind === 'commitment'; }).length;
    var head = [nCond ? WCL.plural(nCond, 'condition') : null, nComm ? WCL.plural(nComm, 'commitment') : null].filter(Boolean).join(' and ') ||
      WCL.plural(cs.length, 'item');
    return '<details><summary>' + esc(head) + ', in ' + esc(WCL.plural(cats.length, 'topic')) + '</summary><div class="inner">' +
      '<p class="small muted">Condition = required by the public body. Commitment = offered by the applicant (a proffer). We record what was promised or required, not whether it was later met.</p>' +
      cats.map(function (cat) {
        return '<div class="cat-group"><h4>' + esc(WCL.label(cat)) + ' (' + byCat[cat].length + ')</h4><ul>' +
          byCat[cat].map(function (c) {
            return '<li><span class="badge">' + esc(WCL.label(c.kind)) + '</span> ' +
              (isMissing(c.text_summary) ? show(c.text_verbatim) : esc(c.text_summary)) +
              (!isMissing(c.text_summary) && !isMissing(c.text_verbatim) ?
                '<details><summary>Exact wording</summary><blockquote class="source-quote">' + esc(c.text_verbatim) + '</blockquote></details>' : '') +
              '<div class="small">' + WCL.source(c, { noQuote: c.source_quote === c.text_verbatim }) + '</div></li>';
          }).join('') + '</ul></div>';
      }).join('') + '</div></details>';
  }

  function voiceHtml(d) {
    var pv = d.public_voice;
    if (!pv.length) return '<p class="small">Public comment: <span class="missing">not recorded in this document</span></p>';
    var lines = pv.map(function (v) {
      var themes = Array.isArray(v.themes) && v.themes.length ? v.themes.map(WCL.label).join(', ') : null;
      var orgs = Array.isArray(v.organizations) && v.organizations.length ? v.organizations.join('; ') : null;
      var extra = '';
      if (v.record_type !== 'none_recorded') {
        extra = '<details><summary>Details and source</summary><div class="inner small">' +
          '<p>Topics raised: ' + (themes ? esc(themes) : '<span class="missing">' + WCL.MISSING + '</span>') + '<br>' +
          'Organizations that spoke: ' + (orgs ? esc(orgs) : '<span class="missing">' + WCL.MISSING + '</span>') + '</p>' +
          '<p>' + WCL.codedAs([['channel', v.channel], ['record_type', v.record_type], ['n_total', v.n_total], ['n_support', v.n_support],
            ['n_oppose', v.n_oppose], ['n_neutral_or_mixed', v.n_neutral_or_mixed], ['n_unclear', v.n_unclear]]) + '</p>' +
          '<p>' + WCL.source(v) + '</p></div></details>';
      }
      return '<li>' + esc(WCL.voicePlain(v)) + (v.channel && v.record_type !== 'none_recorded' ? ' <span class="muted">(' + esc(WCL.label(v.channel).toLowerCase()) + ')</span>' : '') + extra + '</li>';
    }).join('');
    return '<div class="small"><span class="tl-label">Public comment</span><ul class="voice-list">' + lines + '</ul></div>';
  }

  function decisionItem(d) {
    var v = WCL.votesPlain(d);
    return '<li id="' + esc(d.decision_id) + '">' +
      '<div class="tl-date">' + esc(WCL.longDate(d.decision_date)) + '</div>' +
      '<h3 class="tl-title">' + esc(WCL.plainDecision(d)) + '</h3>' +
      '<p class="tl-meta">Vote on the motion: ' + (v ? esc(v) : '<span class="missing">' + WCL.MISSING + '</span>') +
      (isMissing(d.acreage) ? '' : ' · Acreage stated: ' + esc(d.acreage)) + '</p>' +
      (isMissing(d.summary_neutral) ? '' : '<p class="tl-summary">' + esc(d.summary_neutral) + '</p>') +
      commitmentsHtml(d) +
      voiceHtml(d) +
      '<p class="small">' + WCL.source(d) + '</p>' +
      '<p class="tl-foot">' + '<span class="unverified">' + (d.verification_status === 'unverified' && /^agent:/i.test(d.coded_by || '') ? 'Unverified – AI-coded' : esc(WCL.label(d.verification_status))) + '</span> · ' +
      WCL.codedAs([['body', d.decision_body], ['decision_type', d.decision_type], ['action_type', d.action_type], ['outcome', d.outcome],
        ]) + ' · Record ' + esc(d.decision_id) + '</p>' +
      '</li>';
  }

  WCL.renderCase = function (main, db, key, params) {
    var a = db.appByKey[key];
    if (!a) {
      WCL.setTitle('Case not found');
      main.innerHTML = '<h1>Case not found</h1><p>No case with the key “' + esc(key) + '” is in this dataset. <a href="#/cases">See all cases</a>.</p>';
      return;
    }
    WCL.setTitle(a.application_name || a.application_key);
    var decs = db.decisionsForApp(a);

    main.innerHTML =
      '<p class="breadcrumb"><a href="#/cases">Cases</a> / ' + show(a.application_name || a.application_key) + '</p>' +
      '<div class="site-head">' +
      '<h1>' + show(a.application_name || a.application_key) + '</h1>' +
      '<p class="lead">' + esc(WCL.caseStatus(a)) + '.</p>' +
      '<dl class="facts">' +
      '<dt>Applicant (as recorded)</dt><dd>' + show(a.applicant_name) + '</dd>' +
      '<dt>Land area</dt><dd>' + (isMissing(a.acreage) ? show(null) : esc(a.acreage) + ' acres') + '</dd>' +
      '<dt>Case numbers</dt><dd>' + caseNumbersHtml(a) + '</dd>' +
      '<dt>Decisions</dt><dd><a href="' + WCL.hashFor('decisions', { 'case': a.application_key }) + '">' + esc(WCL.plural(decs.length, 'decision')) + '</a>' +
      (decs.length ? ', ' + esc(WCL.monthYear(a.first_date)) + (a.first_date !== a.last_date ? ' to ' + esc(WCL.monthYear(a.last_date)) : '') : '') + '</dd>' +
      '<dt>Application record</dt><dd>' + WCL.source(a, { label: 'Application document', noQuote: true }) + '</dd>' +
      '</dl>' +
      '<h2 class="h-small">Location</h2>' + locationHtml(db, a) +
      '</div>' +
      '<h2>Timeline</h2>' +
      (decs.length ? '<p class="muted small">Oldest first. Each step links to the page of the county document it comes from. ' +
        'Votes are totals on the motion as recorded. Members of the public are counted, never named; “not recorded” does not mean there was no support or opposition.</p>' +
        '<ol class="timeline">' + decs.map(decisionItem).join('') + '</ol>' :
        '<p class="missing">No decisions recorded for this case yet.</p>') +
      (isMissing(a.notes) || !a.located ? '' : '<h2>Notes</h2><p class="small">' + esc(a.notes) + '</p>') +
      '<p class="small"><a href="#/rules">County-wide rules</a> that apply to data center applications.</p>';
  };
})();
