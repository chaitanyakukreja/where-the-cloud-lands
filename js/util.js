/* Small shared helpers. Everything goes on window.WCL so the plain <script> files can share it. */
(function () {
  'use strict';
  var WCL = (window.WCL = window.WCL || {});

  var MISSING = 'Not recorded in source';
  WCL.MISSING = MISSING;

  // Escape text before putting it into HTML.
  function esc(v) {
    return String(v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  WCL.esc = esc;

  function isMissing(v) {
    return v === null || v === undefined || v === '' ||
      (Array.isArray(v) && v.length === 0) || (typeof v === 'number' && isNaN(v));
  }
  WCL.isMissing = isMissing;

  // Show a value, or the standard "missing" text. Never blank, never 0.
  WCL.show = function (v, fmt) {
    if (isMissing(v)) return '<span class="missing">' + MISSING + '</span>';
    return esc(fmt ? fmt(v) : v);
  };

  // Only allow http(s) links from data files.
  WCL.safeUrl = function (u) {
    if (typeof u !== 'string') return null;
    var t = u.trim();
    return /^https?:\/\//i.test(t) ? t : null;
  };

  // Readable labels for allowed values (enums). Fallback: snake_case -> Sentence case.
  var LABELS = {
    approved_not_built: 'Approved, not built',
    under_construction: 'Under construction',
    approved_with_conditions: 'Approved with conditions',
    recommended_approval: 'Recommended approval',
    recommended_denial: 'Recommended denial',
    no_action: 'No action',
    final_decision: 'Final decision',
    public_hearing_only: 'Public hearing only',
    governing_body: 'Governing body',
    planning_commission: 'Planning commission',
    zoning_board: 'Zoning board',
    staff_administrative: 'Staff (administrative)',
    special_exception: 'Special exception',
    conditional_use: 'Conditional use',
    site_plan: 'Site plan',
    zoning_text_amendment: 'Zoning text amendment',
    comprehensive_plan_amendment: 'Comprehensive plan amendment',
    proffer_amendment: 'Proffer amendment',
    tax_incentive: 'Tax incentive',
    setback_buffer: 'Setbacks and buffers',
    screening_landscaping: 'Screening and landscaping',
    building_design: 'Building design',
    water_use: 'Water use',
    power_infrastructure: 'Power infrastructure',
    generators_emissions: 'Generators and emissions',
    traffic_roads: 'Traffic and roads',
    monetary_contribution: 'Monetary contribution',
    community_benefit: 'Community benefit',
    in_person_hearing: 'In-person hearing',
    written_comment: 'Written comment',
    online_portal: 'Online portal',
    speaker_list: 'Speaker list',
    summary_only: 'Summary only',
    count_only: 'Count only',
    video_only: 'Video only',
    none_recorded: 'None recorded',
    power_lines: 'Power lines',
    energy_supply: 'Energy supply',
    property_values: 'Property values',
    tax_revenue: 'Tax revenue',
    historic_rural_character: 'Historic / rural character',
    process_transparency: 'Process transparency',
    auto_checked: 'Automatically checked',
    human_verified: 'Verified by a person',
    staff_report: 'Staff report',
    action_summary: 'Action summary',
    dataset_record: 'Dataset record',
    in_effect: 'In effect',
    design_standards: 'Design standards',
    noise_ordinance: 'Noise ordinance',
    comprehensive_plan: 'Comprehensive plan'
  };
  WCL.label = function (v) {
    if (isMissing(v)) return MISSING;
    var s = String(v);
    if (LABELS[s]) return LABELS[s];
    s = s.replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  };
  WCL.labelHtml = function (v) {
    return isMissing(v) ? WCL.show(v) : esc(WCL.label(v));
  };

  // Dates: keep ISO (YYYY-MM-DD) as stored; unambiguous and sortable.
  WCL.date = function (v) { return WCL.show(v); };
  WCL.year = function (d) {
    if (isMissing(d)) return null;
    var y = parseInt(String(d).slice(0, 4), 10);
    return isNaN(y) ? null : y;
  };

  /* Outcomes: neutral grey shape + text label. No green/red (06_ethics §2.4, 08 spec §2).
     Every outcome gets the same grey and the same size; only the shape differs. */
  var SHAPES = {
    approved: '<circle cx="6" cy="6" r="5"/>',
    approved_with_conditions: '<circle cx="6" cy="6" r="4.2" fill="none" stroke-width="1.6"/><circle cx="6" cy="6" r="1.8"/>',
    denied: '<rect x="1.2" y="1.2" width="9.6" height="9.6"/>',
    withdrawn: '<path d="M6 0.8 L11.2 6 L6 11.2 L0.8 6 Z"/>',
    deferred: '<path d="M6 1 L11.2 10.5 L0.8 10.5 Z"/>',
    recommended_approval: '<path d="M6 1 L11 4.2 L11 9.8 L6 11 L1 9.8 L1 4.2 Z"/>',
    recommended_denial: '<path d="M1 1 L11 1 L6 11 Z"/>',
    no_action: '<rect x="1" y="4.5" width="10" height="3"/>',
    unknown: '<circle cx="6" cy="6" r="4.5" fill="none" stroke-width="1.4" stroke-dasharray="2 1.6"/>'
  };
  WCL.outcome = function (v, text) {
    if (isMissing(v)) return WCL.show(v);
    var shape = SHAPES[v] || SHAPES.unknown;
    return '<span class="outcome"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="#555" stroke="#555">' +
      shape + '</svg>' + esc(text || WCL.label(v)) + '</span>';
  };

  // Verification badge text, e.g. "Unverified – coded by AI agent".
  WCL.verification = function (status, codedBy) {
    var by = '';
    if (!isMissing(codedBy)) {
      by = /^agent:/i.test(codedBy) ? 'coded by AI agent' : (/^human:/i.test(codedBy) ? 'coded by a person' : 'coded by ' + codedBy);
    }
    var base;
    switch (status) {
      case 'unverified': base = 'Unverified'; break;
      case 'auto_checked': base = 'Automatically checked, not yet verified by a person'; break;
      case 'human_verified': base = 'Verified by a person'; break;
      case 'disputed': base = 'Disputed, under review'; break;
      default: base = 'Verification status ' + (isMissing(status) ? 'not recorded' : WCL.label(status));
    }
    var text = by ? base + ' – ' + by : base;
    return '<span class="badge" title="verification_status: ' + esc(status || 'null') + (codedBy ? '; coded_by: ' + esc(codedBy) : '') + '">' + esc(text) + '</span>';
  };

  // Source link with page number and the supporting quote (expandable).
  // Reads as: "Source: Staff report, p. 2" (the document type is the link text).
  WCL.source = function (rec, opts) {
    opts = opts || {};
    var url = WCL.safeUrl(rec && rec.source_url);
    var page = rec && rec.source_page;
    var html;
    if (url) {
      var dt = rec.source_doc_type;
      var label = opts.label || (dt === 'dataset_record' ? 'Open data record' :
        (isMissing(dt) || dt === 'other' ? 'Source document' : WCL.label(dt)));
      html = (opts.prefix === false ? '' : 'Source: ') + '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) +
        '<span class="visually-hidden"> (opens in a new tab)</span></a>';
      if (rec.source_doc_type !== 'dataset_record') html += isMissing(page) ? ', <span class="muted">page not recorded</span>' : ', p. ' + esc(page);
    } else {
      html = 'Source link: <span class="missing">' + MISSING + '</span>';
    }
    html = '<span class="source-line">' + html + '</span>';
    if (!opts.noQuote && rec && !isMissing(rec.source_quote)) {
      html += '<details class="quote"><summary>Show the quote from the source</summary><blockquote class="source-quote">' + esc(rec.source_quote) + '</blockquote></details>';
    }
    return html;
  };

  WCL.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };

  // Unique, sorted list of non-missing values.
  WCL.uniq = function (arr) {
    var s = {};
    arr.forEach(function (v) { if (!isMissing(v)) s[v] = true; });
    return Object.keys(s).sort();
  };

  /* Hash routes look like  #/decisions?outcome=denied&site=VA-LOU-S-0001  */
  WCL.parseHash = function () {
    var h = location.hash.replace(/^#\/?/, '');
    var q = h.indexOf('?');
    var path = q >= 0 ? h.slice(0, q) : h;
    var params = new URLSearchParams(q >= 0 ? h.slice(q + 1) : '');
    var segs = path.split('/').filter(Boolean).map(decodeURIComponent);
    return { segs: segs, params: params };
  };
  WCL.hashFor = function (path, params) {
    var qs = '';
    if (params) {
      var p = new URLSearchParams();
      Object.keys(params).forEach(function (k) {
        if (!isMissing(params[k])) p.set(k, params[k]);
      });
      qs = p.toString();
    }
    return '#/' + path + (qs ? '?' + qs : '');
  };

  // CSV text (RFC 4180 quoting). Lists joined with "; ". Missing -> empty cell.
  WCL.toCsv = function (rows, cols) {
    function cell(v) {
      if (isMissing(v)) return '';
      if (Array.isArray(v)) v = v.join('; ');
      else if (typeof v === 'object') v = JSON.stringify(v);
      var s = String(v);
      // Guard against spreadsheet formula injection.
      if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s;
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var lines = [cols.join(',')];
    rows.forEach(function (r) { lines.push(cols.map(function (c) { return cell(r[c]); }).join(',')); });
    return '﻿' + lines.join('\r\n') + '\r\n';
  };
  WCL.downloadText = function (text, filename, mime) {
    var blob = new Blob([text], { type: mime || 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  };

  /* ---------- Plain-language labels (the ONE mapping used everywhere) ----------
     Built only from coded values: body as recorded + outcome (+ action_type for hearings).
     The coded values themselves are always shown next to these labels in a "Coded as" line. */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
  // "2023-09-13" -> "Sept 2023" (no Date object, so no time-zone shifts).
  WCL.monthYear = function (iso) {
    if (isMissing(iso)) return MISSING;
    var m = /^(\d{4})-(\d{2})/.exec(String(iso));
    return m ? MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1] : String(iso);
  };
  // "2023-09-13" -> "13 Sept 2023"
  WCL.longDate = function (iso) {
    if (isMissing(iso)) return MISSING;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    return m ? parseInt(m[3], 10) + ' ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1] : String(iso);
  };

  function bodyName(body, bodyType) {
    if (!isMissing(body)) return String(body);
    if (!isMissing(bodyType)) return WCL.label(bodyType);
    return 'The public body (name not recorded)';
  }
  WCL.bodyName = bodyName;

  // Active voice: "Planning Commission recommended approval".
  WCL.plainAction = function (body, bodyType, actionType, outcome) {
    var b = bodyName(body, bodyType);
    switch (outcome) {
      case 'recommended_approval': return b + ' recommended approval';
      case 'recommended_denial': return b + ' recommended denial';
      case 'approved': return b + ' approved the application';
      case 'approved_with_conditions': return b + ' approved with conditions';
      case 'denied': return b + ' denied the application';
      case 'deferred': return b + ' postponed (deferred) the item';
      case 'withdrawn': return 'Application withdrawn (' + b + ')';
      case 'no_action':
        return actionType === 'public_hearing_only' ? b + ' held a public hearing; no vote taken' : b + ' took no action';
    }
    if (actionType === 'public_hearing_only') return b + ' held a public hearing';
    return b + ': outcome not recorded in source';
  };
  WCL.plainDecision = function (d) {
    return WCL.plainAction(d.decision_body, d.body_type, d.action_type, d.outcome);
  };

  // Short label without the body, for table cells and filters.
  var OUTCOME_PLAIN = {
    recommended_approval: 'Recommended approval',
    recommended_denial: 'Recommended denial',
    approved: 'Approved',
    approved_with_conditions: 'Approved with conditions',
    denied: 'Denied',
    deferred: 'Postponed (deferred)',
    withdrawn: 'Withdrawn',
    no_action: 'No action taken'
  };
  WCL.outcomePlain = function (o) {
    if (isMissing(o)) return MISSING;
    return OUTCOME_PLAIN[o] || WCL.label(o);
  };

  // Where a case stands, from its latest coded decision.
  WCL.caseStatus = function (a) {
    if (isMissing(a.latest_outcome) && isMissing(a.latest_action_type)) return 'No decisions recorded yet';
    var b = bodyName(a.latest_body, a.latest_body_type);
    var when = ', ' + WCL.monthYear(a.latest_date);
    if (a.latest_action_type === 'final_decision') {
      var verb = { approved: 'Approved', approved_with_conditions: 'Approved with conditions', denied: 'Denied',
        withdrawn: 'Withdrawn', no_action: 'No action taken' }[a.latest_outcome];
      if (verb) return verb + ' by the ' + b + when;
    }
    return 'Latest recorded step: ' + WCL.plainAction(a.latest_body, a.latest_body_type, a.latest_action_type, a.latest_outcome) + when;
  };

  // Small grey line that keeps the original coded values visible.
  WCL.codedAs = function (pairs) {
    return '<span class="coded">Coded as: ' + pairs.filter(function (p) { return p; }).map(function (p) {
      return esc(p[0]) + ' <code>' + esc(isMissing(p[1]) ? 'null' : p[1]) + '</code>';
    }).join(', ') + '</span>';
  };

  WCL.votesPlain = function (d) {
    var y = d.vote_yes, n = d.vote_no;
    if (isMissing(y) && isMissing(n) && isMissing(d.vote_abstain) && isMissing(d.vote_absent)) return null;
    var s = (isMissing(y) ? '? ' : y + ' ') + 'yes, ' + (isMissing(n) ? '? ' : n + ' ') + 'no';
    var extra = [];
    if (!isMissing(d.vote_abstain) && d.vote_abstain > 0) extra.push(d.vote_abstain + ' abstained');
    if (!isMissing(d.vote_absent) && d.vote_absent > 0) extra.push(d.vote_absent + ' absent');
    return s + (extra.length ? ' (' + extra.join(', ') + ')' : '');
  };

  // Public voice in plain words. Support and opposition always in the same order (06_ethics §2.4).
  var CHANNEL_NOUN = {
    in_person_hearing: ['speaker', 'speakers'],
    written_comment: ['written comment', 'written comments'],
    online_portal: ['online comment', 'online comments']
  };
  WCL.voicePlain = function (v) {
    if (!v || v.record_type === 'none_recorded') return 'Public comment not recorded in this document';
    var noun = CHANNEL_NOUN[v.channel] || ['comment', 'comments'];
    if (isMissing(v.n_total)) return 'Public comment mentioned; number not recorded in source';
    var head = v.n_total + ' ' + (v.n_total === 1 ? noun[0] : noun[1]) + ' recorded';
    var parts = [];
    if (!isMissing(v.n_support)) parts.push(v.n_support + ' in support');
    if (!isMissing(v.n_oppose)) parts.push(v.n_oppose + ' opposed');
    if (!isMissing(v.n_neutral_or_mixed) && v.n_neutral_or_mixed > 0) parts.push(v.n_neutral_or_mixed + ' neutral or mixed');
    if (!isMissing(v.n_unclear) && v.n_unclear > 0) parts.push(v.n_unclear + ' position unclear');
    if (v.n_total === 0) return head;
    return head + (parts.length ? ': ' + parts.join(', ') : '; positions not recorded');
  };

  WCL.confidencePlain = function (s) {
    var n = s.n_sources;
    var lvl = isMissing(s.site_confidence) ? 'not recorded' : WCL.label(s.site_confidence).toLowerCase();
    if (s.source_doc_type && s.source_doc_type !== 'dataset_record') {
      return 'Location taken from county application documents (' + WCL.label(s.source_doc_type).toLowerCase() + '). Site confidence: ' + lvl + '.';
    }
    if (isMissing(n)) return 'Site confidence: ' + lvl + '. Number of sources not recorded.';
    return 'Found by ' + n + ' of 3 open data sources (OpenStreetMap, Overture Maps, EPA ECHO). Site confidence: ' + lvl + '.';
  };

  WCL.GLOSSARY = [
    ['Board of Supervisors', 'The county’s elected governing body. It makes the final vote on land-use applications.'],
    ['Planning Commission recommendation', 'An appointed commission reviews an application first and recommends approval or denial. The recommendation is advice; the Board decides.'],
    ['Rezoning', 'A request to change the zoning district of land, which changes what may be built there.'],
    ['Special exception', 'Permission for a use that the zoning district allows only after a case-by-case review and vote.'],
    ['Proffer / commitment', 'A promise the applicant offers in writing (for example a buffer or road improvement). It becomes binding if the rezoning is approved.'],
    ['Condition', 'A requirement the public body attaches to its approval.'],
    ['Deferral', 'The body postponed its decision to a later meeting. It is not an approval or a denial.'],
    ['Site confidence', 'How sure we are that a point on the map is a data center site: high, medium or low, based on how many independent sources found it.'],
    ['Unverified (AI-coded)', 'An AI agent extracted this record from the source document; a person has not yet checked it.']
  ];
  WCL.glossaryHtml = function () {
    return '<dl class="glossary">' + WCL.GLOSSARY.map(function (g) {
      return '<dt>' + esc(g[0]) + '</dt><dd>' + esc(g[1]) + '</dd>';
    }).join('') + '</dl>';
  };

  WCL.setTitle = function (t) { document.title = t ? t + ' · Where the Cloud Lands' : 'Where the Cloud Lands'; };
})();
