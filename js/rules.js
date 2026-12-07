/* Page: County rules (#/rules). Jurisdiction-wide policies as a timeline. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, isMissing = WCL.isMissing;

  var STATUS_PLAIN = {
    adopted: 'Adopted',
    proposed: 'Proposed (not adopted)',
    in_effect: 'In effect',
    repealed: 'Repealed',
    expired: 'Expired'
  };

  WCL.renderRules = function (main, db) {
    WCL.setTitle('County rules');
    var pols = WCL.sortedPolicies(db);
    var items = pols.map(function (p) {
      var pd = WCL.policyDate(p);
      return '<li id="' + esc(p.policy_id) + '">' +
        '<div class="tl-date">' + (pd.date ? esc(pd.kind + ' ' + WCL.longDate(pd.date)) : '<span class="missing">Date not recorded in source</span>') + '</div>' +
        '<h2 class="tl-title">' + show(p.title) + '</h2>' +
        '<p class="tl-meta">Status: ' + esc(isMissing(p.status) ? WCL.MISSING : (STATUS_PLAIN[p.status] || WCL.label(p.status))) +
        ' · Type: ' + WCL.labelHtml(p.policy_type) + '</p>' +
        (isMissing(p.summary_neutral) ? '<p class="missing">Summary not recorded.</p>' : '<p class="tl-summary">' + esc(p.summary_neutral) + '</p>') +
        '<dl class="facts small">' +
        '<dt>Introduced</dt><dd>' + (isMissing(p.date_introduced) ? show(null) : esc(WCL.longDate(p.date_introduced))) + '</dd>' +
        '<dt>Adopted</dt><dd>' + (isMissing(p.date_adopted) ? show(null) : esc(WCL.longDate(p.date_adopted))) + '</dd>' +
        '<dt>Effective</dt><dd>' + (isMissing(p.date_effective) ? show(null) : esc(WCL.longDate(p.date_effective))) + '</dd>' +
        '</dl>' +
        '<p class="small">' + WCL.source(p) + '</p>' +
        '<p class="tl-foot"><span class="unverified">' + (p.verification_status === 'unverified' && /^agent:/i.test(p.coded_by || '') ? 'Unverified – AI-coded' : esc(WCL.label(p.verification_status))) + '</span> · ' +
        WCL.codedAs([['status', p.status], ['policy_type', p.policy_type]]) + ' · Record ' + esc(p.policy_id) + '</p>' +
        '</li>';
    }).join('');

    main.innerHTML =
      '<h1>County rules</h1>' +
      '<p>Rules that apply to every data center application in the county, such as comprehensive plan amendments and zoning ordinance changes. ' +
      'They are separate from the case-by-case decisions on the <a href="#/cases">Cases</a> page.</p>' +
      '<p class="muted small">' + esc(WCL.plural(pols.length, 'rule')) + ', oldest first by the date adopted (or effective, or introduced, when that is the only date in the source). Rules with no date are listed last.</p>' +
      (pols.length ? '<ol class="timeline">' + items + '</ol>' : '<p class="missing">No county rules in this release.</p>');
  };
})();
