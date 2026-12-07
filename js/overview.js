/* Page: Overview (default route). What this is, key counts, the cases to follow,
   the county-rules timeline and a short glossary. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc;

  // One line per case, shared with the Cases page.
  WCL.caseListHtml = function (db, opts) {
    opts = opts || {};
    if (!db.applications.length) return '<p class="missing">No cases in this release.</p>';
    return '<ul class="case-list">' + db.applications.map(function (a) {
      var n = a.decision_ids.length;
      var span = a.first_date === a.last_date ? WCL.monthYear(a.first_date) :
        WCL.monthYear(a.first_date) + ' to ' + WCL.monthYear(a.last_date);
      var where = a.located && a.site_id ? '<a class="tag tag-link" href="' + WCL.hashFor('map', { site: a.site_id }) + '" aria-label="Show ' + WCL.esc(a.application_name || a.application_key) + ' on the map">Show on map</a>' :
        '<span class="tag tag-muted">Location not found</span>';
      return '<li><a class="case-name" href="#/case/' + encodeURIComponent(a.application_key) + '">' + WCL.show(a.application_name || a.application_key) + '</a>' +
        '<p class="case-status">' + esc(WCL.caseStatus(a)) + '</p>' +
        '<p class="case-meta">' + esc(WCL.plural(n, 'decision')) + ' · ' + esc(span) + ' · ' + where +
        (opts.detail ? ' · ' + (WCL.isMissing(a.acreage) ? 'Acreage not recorded in source' : esc(a.acreage) + ' acres') : '') + '</p></li>';
    }).join('') + '</ul>';
  };

  // Date used to place a policy on a timeline: adopted, else effective, else introduced.
  WCL.policyDate = function (p) {
    if (!WCL.isMissing(p.date_adopted)) return { date: p.date_adopted, kind: 'Adopted' };
    if (!WCL.isMissing(p.date_effective)) return { date: p.date_effective, kind: 'Effective' };
    if (!WCL.isMissing(p.date_introduced)) return { date: p.date_introduced, kind: 'Introduced' };
    return { date: null, kind: null };
  };
  WCL.sortedPolicies = function (db) {
    return db.policies.slice().sort(function (a, b) {
      var ad = WCL.policyDate(a).date || '9999', bd = WCL.policyDate(b).date || '9999';
      return ad.localeCompare(bd) || String(a.policy_id).localeCompare(String(b.policy_id));
    });
  };

  WCL.renderOverview = function (main, db) {
    WCL.setTitle('');
    var nSites = db.sites.length;
    var nCases = db.applications.length;
    var nDec = db.decisions.length;
    var nRules = db.policies.length;
    var nLocated = db.applications.filter(function (a) { return a.located; }).length;
    var s0 = db.sites[0] || {};
    var county = s0.county_name ? s0.county_name + (s0.state ? ', ' + ({ VA: 'Virginia' }[s0.state] || s0.state) : '') : 'one county';

    function stat(n, label, href) {
      return '<li><a href="' + href + '"><span class="stat-n">' + esc(n) + '</span><span class="stat-l">' + esc(label) + '</span></a></li>';
    }

    var rules = WCL.sortedPolicies(db).map(function (p) {
      var pd = WCL.policyDate(p);
      return '<li><span class="rt-date">' + (pd.date ? esc(pd.kind + ' ' + WCL.monthYear(pd.date)) : '<span class="missing">Date not recorded in source</span>') + '</span>' +
        '<a href="' + WCL.hashFor('rules', { p: p.policy_id }) + '">' + WCL.show(p.title) + '</a>' +
        ' <span class="muted small">(' + esc(WCL.label(p.status)) + ')</span></li>';
    }).join('');

    main.innerHTML =
      '<h1>What this site shows</h1>' +
      '<div class="intro">' +
      '<p>This site tracks where data centers are proposed or built and what local governments decided about them. The pilot covers ' + esc(county) + '.</p>' +
      '<p>We follow land-use applications (“cases”) through the county’s public meetings: each Planning Commission recommendation and each Board of Supervisors vote is one decision, linked to the page of the county document it comes from.</p>' +
      '<p>The site describes what happened; it does not judge it. Start with a case below, or open the map.</p>' +
      '</div>' +
      '<ul class="stats" aria-label="Key counts">' +
      stat(nCases, nCases === 1 ? 'case followed' : 'cases followed', '#/cases') +
      stat(nDec, nDec === 1 ? 'decision' : 'decisions', '#/decisions') +
      stat(nRules, nRules === 1 ? 'county rule' : 'county rules', '#/rules') +
      stat(nSites, 'candidate sites on the map', WCL.hashFor('map', { show: '' })) +
      '</ul>' +

      '<div class="overview-grid">' +
      '<section aria-labelledby="h-follow"><h2 id="h-follow">Follow a case</h2>' +
      '<p class="muted small">Newest activity first. ' + esc(nLocated) + ' of ' + esc(nCases) + ' cases could be placed on the map.</p>' +
      WCL.caseListHtml(db) +
      '</section>' +

      '<section aria-labelledby="h-rules"><h2 id="h-rules">County-wide rules</h2>' +
      '<p class="muted small">Rules that apply to all data center applications in the county, oldest first.</p>' +
      (rules ? '<ol class="rule-timeline">' + rules + '</ol>' : '<p class="missing">No county rules in this release.</p>') +
      '<p><a href="#/rules">All county rules with sources</a></p>' +
      '</section>' +
      '</div>' +

      '<section class="howto" aria-labelledby="h-howto"><h2 id="h-howto">How to read this</h2>' +
      WCL.glossaryHtml() +
      '<p class="small muted">“Not recorded in source” means the document we used does not state the value. It does not mean zero or none.</p>' +
      '</section>';
  };
})();
