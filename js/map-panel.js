/* Map explorer: the site panel (right drawer on desktop, bottom sheet on phones).
   Pure HTML builders; map.js wires the buttons. Sections:
   1 header, 2 size, 3 how we know, 4 decisions, 5 context by lens. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, isMissing = WCL.isMissing;
  var G = WCL.geo;

  /* Lens colours: muted, never red/green, never violet (violet = data centers).
     Always shown next to the lens name, so colour is never the only cue. */
  WCL.LENS_ORDER = ['land', 'water', 'energy', 'community'];
  WCL.LENS_COLORS = { land: '#7d6b45', water: '#3f78a8', energy: '#4a4a4a', community: '#b0761f' };
  // Fallback copy of config/lenses.json (used until dashboard/data/lenses.json is exported).
  WCL.DEFAULT_LENSES = {
    lenses: {
      land: { label: 'Land', question: 'How the site uses and changes the land around it: zoning, size, buffers, design, views.' },
      water: { label: 'Water', question: 'Streams, rivers and stormwater near the site, and any water-use conditions.' },
      energy: { label: 'Energy', question: 'Power lines, substations and backup generators serving or near the site.' },
      community: { label: 'Community', question: 'People living nearby, schools, noise, traffic, and community benefits or contributions.' }
    },
    commitment_category: {
      noise: 'community', setback_buffer: 'land', screening_landscaping: 'land', building_design: 'land', height: 'land',
      water_use: 'water', power_infrastructure: 'energy', generators_emissions: 'energy', traffic_roads: 'community',
      stormwater: 'water', lighting: 'community', monetary_contribution: 'community', community_benefit: 'community',
      phasing: 'land', other: null
    },
    voice_theme: {
      noise: 'community', water: 'water', power_lines: 'energy', energy_supply: 'energy', traffic: 'community',
      viewshed: 'land', property_values: 'community', tax_revenue: 'community', jobs: 'community', environment: 'water',
      historic_rural_character: 'land', process_transparency: 'community', other: null
    }
  };

  function lensLabel(L, k) { return (L.lenses && L.lenses[k] && L.lenses[k].label) || WCL.label(k); }
  WCL.lensDot = function (k) {
    if (!k) return '<span class="lens-dot lens-none" aria-hidden="true"></span>';
    return '<span class="lens-dot" style="background:' + WCL.LENS_COLORS[k] + '" aria-hidden="true"></span>';
  };
  WCL.lensChip = function (L, k, text) {
    return '<span class="lens-chip">' + WCL.lensDot(k) + esc(text) + (k ? '<span class="visually-hidden"> (' + esc(lensLabel(L, k)) + ' lens)</span>' : '') + '</span>';
  };

  var SOURCE_NAMES = { osm: 'OpenStreetMap', overture: 'Overture Maps', overture_buildings: 'Overture Maps buildings', overture_places: 'Overture Maps places', epa_echo: 'EPA ECHO', echo: 'EPA ECHO' };
  var RECORD_TYPE_EXPLAINED = {
    speaker_list: 'Speaker list: counts come from the list of people who spoke.',
    count_only: 'Count only: the document gives a total but not who was for or against.',
    summary_only: 'Summary only: the document summarises the comments without full counts.',
    video_only: 'Video only: comments are in the meeting video, not in the written record.',
    none_recorded: 'No public comment is recorded in this document. This does not mean nobody commented.'
  };

  function siteTitle(db, s) {
    var a = db.appBySite[s.site_id];
    return (a && a.application_name) || s.site_name || s.site_id;
  }
  WCL.siteTitle = siteTitle;

  function verificationChip(rec) {
    var st = rec.verification_status, agent = /^agent:/i.test(rec.coded_by || '');
    var t = st === 'unverified' ? (agent ? 'Unverified – AI-coded' : 'Unverified') :
      st === 'auto_checked' ? 'Automatically checked' + (agent ? ' (AI-coded)' : '') :
      st === 'human_verified' ? 'Verified by a person' : st === 'disputed' ? 'Disputed' : 'Verification not recorded';
    return '<span class="chip chip-verif" title="verification_status: ' + esc(st || 'null') + '">' + esc(t) + '</span>';
  }
  function confChip(s) {
    var c = s.site_confidence;
    if (isMissing(c)) return '<span class="chip">Confidence not recorded</span>';
    return '<span class="chip chip-conf conf-' + esc(c) + '"><span class="conf-swatch" aria-hidden="true"></span>' + esc(WCL.label(c)) + ' confidence</span>';
  }

  function footprintArea(s, prof, fpBySite) {
    if (prof && typeof prof.footprint_area_m2 === 'number') return prof.footprint_area_m2;
    var list = fpBySite[s.site_id];
    if (list && list.length) {
      var sum = 0, ok = false;
      list.forEach(function (f) { if (typeof f.properties.area_m2 === 'number') { sum += f.properties.area_m2; ok = true; } });
      if (ok) return sum;
    }
    return typeof s.footprint_area_m2 === 'number' ? s.footprint_area_m2 : null;
  }
  WCL.footprintArea = footprintArea;

  function latestValue(decs, key) {
    var best = null;
    decs.forEach(function (d) { if (!isMissing(d[key]) && (!best || String(d.decision_date) > String(best.decision_date))) best = d; });
    return best;
  }

  function sizeSection(db, s, prof, env) {
    var area = footprintArea(s, prof, env.fpBySite);
    var nB = prof && typeof prof.n_buildings === 'number' ? prof.n_buildings : (env.fpBySite[s.site_id] || []).length;
    var h = '<section class="mx-sec" aria-labelledby="mx-h-size"><h3 id="mx-h-size">Size</h3><dl class="mx-dl">';
    if (area) {
      h += '<dt>Building footprint</dt><dd>' + esc(G.area(area)) + '</dd>' +
        '<dt>Buildings</dt><dd>' + esc(nB) + ' <span class="muted small">(outlines from open data; area measured in UTM 18N)</span></dd>';
    } else {
      h += '<dt>Building footprint</dt><dd><span class="missing">No building outline found in open data</span>' +
        (prof && prof.measured_from === 'parcel' ? ' <span class="muted small">(distances below are measured from the parcel)</span>' : '') + '</dd>';
    }
    var a = db.appBySite[s.site_id];
    var decs = db.decisionsForSite(s.site_id);
    if (a || decs.length) {
      var acre = a && !isMissing(a.acreage) ? a.acreage : null;
      var dAc = acre === null ? latestValue(decs, 'acreage') : null;
      h += '<dt>Application area</dt><dd>' + (acre !== null ? esc(G.n2(acre)) + ' acres <span class="muted small">(as recorded for the case)</span>' :
        dAc ? esc(G.n2(dAc.acreage)) + ' acres <span class="muted small">(decision of ' + esc(WCL.longDate(dAc.decision_date)) + ')</span>' : show(null)) + '</dd>';
      var dSq = latestValue(decs, 'proposed_building_sqft');
      h += '<dt>Proposed building floor area</dt><dd>' + (dSq ? esc(G.n0(dSq.proposed_building_sqft)) + ' sq ft <span class="muted small">(decision of ' + esc(WCL.longDate(dSq.decision_date)) + ')</span>' : show(null)) + '</dd>';
      var dMw = latestValue(decs, 'proposed_power_mw');
      h += '<dt>Proposed power</dt><dd>' + (dMw ? esc(G.n1(dMw.proposed_power_mw)) + ' MW <span class="muted small">(decision of ' + esc(WCL.longDate(dMw.decision_date)) + ')</span>' : show(null)) + '</dd>';
    }
    h += '</dl>';
    if (area && env.medianArea) {
      var max = Math.max(area, env.medianArea);
      h += '<figure class="mx-compare" aria-label="Footprint compared with the median site">' +
        '<div class="mx-bar-row"><span class="mx-bar-label">This site</span><span class="mx-bar-track"><span class="mx-bar mx-bar-site" style="width:' + (100 * area / max).toFixed(1) + '%"></span></span><span class="mx-bar-val">' + esc(G.n0(area)) + ' m²</span></div>' +
        '<div class="mx-bar-row"><span class="mx-bar-label">Median site</span><span class="mx-bar-track"><span class="mx-bar mx-bar-median" style="width:' + (100 * env.medianArea / max).toFixed(1) + '%"></span></span><span class="mx-bar-val">' + esc(G.n0(env.medianArea)) + ' m²</span></div>' +
        '<figcaption class="muted small">Median of the ' + esc(env.nWithArea) + ' sites on the map that have a building outline. This site is ' +
        esc(G.n1(area / env.medianArea)) + '× the median.</figcaption></figure>';
    }
    return h + '</section>';
  }

  function evidenceItems(s, prof) {
    if (prof && Array.isArray(prof.evidence) && prof.evidence.length) {
      return prof.evidence.map(function (e) {
        var url = WCL.safeUrl(e.source_url);
        var name = SOURCE_NAMES[e.source] || WCL.label(e.source);
        var txt = esc(name) + (isMissing(e.label) ? '' : ': ' + esc(e.label)) + (isMissing(e.id) ? '' : ' <span class="muted">(' + esc(e.id) + ')</span>');
        var extra = [];
        if (typeof e.distance_m === 'number' && e.distance_m > 0) extra.push('record point ' + G.n0(e.distance_m) + ' m from the building');
        if (!isMissing(e.retrieved_at)) extra.push('retrieved ' + String(e.retrieved_at).slice(0, 10));
        return '<li>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + txt + '<span class="visually-hidden"> (opens in a new tab)</span></a>' : txt) +
          (extra.length ? ' <span class="muted small">· ' + esc(extra.join(' · ')) + '</span>' : '') + '</li>';
      });
    }
    // Fallback: IDs stored on the site record.
    var out = [];
    (s.osm_ids || []).forEach(function (id) {
      var m = /^(node|way|relation)\/(\d+)$/.exec(id);
      out.push('<li>' + (m ? '<a href="https://www.openstreetmap.org/' + m[1] + '/' + m[2] + '" target="_blank" rel="noopener noreferrer">OpenStreetMap ' + esc(id) + '<span class="visually-hidden"> (opens in a new tab)</span></a>' : 'OpenStreetMap ' + esc(id)) + '</li>');
    });
    (s.overture_ids || []).forEach(function (id) { out.push('<li>Overture Maps record <span class="muted">' + esc(id) + '</span></li>'); });
    if (!isMissing(s.echo_registry_id)) {
      var fid = String(s.echo_registry_id).replace(/\.0$/, '');
      out.push('<li><a href="https://echo.epa.gov/detailed-facility-report?fid=' + encodeURIComponent(fid) + '" target="_blank" rel="noopener noreferrer">EPA ECHO facility ' + esc(fid) + '<span class="visually-hidden"> (opens in a new tab)</span></a></li>');
    }
    return out;
  }

  function knowSection(db, s, prof) {
    var fromDocs = s.source_doc_type && s.source_doc_type !== 'dataset_record';
    var lead = fromDocs ? 'Placed on the map from county application documents (' + WCL.label(s.source_doc_type).toLowerCase() + '), not from building data.' :
      isMissing(s.n_sources) ? 'Number of open data sources not recorded.' :
        'Found by ' + s.n_sources + ' of 3 open data sources (OpenStreetMap, Overture Maps, EPA ECHO).';
    var a = db.appBySite[s.site_id];
    var h = '<section class="mx-sec" aria-labelledby="mx-h-know"><h3 id="mx-h-know">How we know</h3>' +
      '<p>' + esc(lead) + ' ' + confChip(s) + '</p>';
    if (a && a.site_link_method === 'name_match') {
      h += '<p class="small">The case is linked to this site by company name only; the exact parcels are not confirmed.</p>';
    }
    var ev = evidenceItems(s, prof);
    h += ev.length ? '<ul class="mx-evidence">' + ev.join('') + '</ul>' : '';
    h += '<p class="small">' + WCL.source(s, { noQuote: true }) + ' · ' + WCL.verification(s.verification_status, s.coded_by) + '</p>';
    var decs = db.decisionsForSite(s.site_id);
    if (decs.length) {
      var counts = {};
      decs.forEach(function (d) { var k = d.verification_status || 'not recorded'; counts[k] = (counts[k] || 0) + 1; });
      h += '<p class="small">Decision records: ' + Object.keys(counts).map(function (k) {
        return esc(counts[k] + ' ' + (k === 'unverified' ? 'unverified (coded by AI, not yet checked by a person)' : WCL.label(k).toLowerCase()));
      }).join(', ') + '. <a href="#/methods">How records are coded and checked</a></p>';
    }
    return h + '</section>';
  }

  function voiceHtml(L, v) {
    var h = '<div class="mx-voice"><p class="small"><strong>' + esc(WCL.voicePlain(v)) + '</strong></p>';
    var parts = [['In support', v.n_support, 'v-sup'], ['Opposed', v.n_oppose, 'v-opp'], ['Neutral or mixed', v.n_neutral_or_mixed, 'v-mix'], ['Unclear', v.n_unclear, 'v-unc']];
    var total = 0;
    parts.forEach(function (p) { if (typeof p[1] === 'number') total += p[1]; });
    if (total > 0) {
      h += '<div class="mx-stack" role="img" aria-label="' + esc(parts.map(function (p) { return p[0] + ': ' + (isMissing(p[1]) ? 'not recorded' : p[1]); }).join(', ')) + '">' +
        parts.map(function (p) { return typeof p[1] === 'number' && p[1] > 0 ? '<span class="' + p[2] + '" style="flex-grow:' + p[1] + '"></span>' : ''; }).join('') + '</div>' +
        '<ul class="mx-stack-key">' + parts.map(function (p) {
          return '<li><span class="key ' + p[2] + '" aria-hidden="true"></span>' + esc(p[0]) + ' <strong>' + (isMissing(p[1]) ? '<span class="missing">not recorded</span>' : esc(p[1])) + '</strong></li>';
        }).join('') + '</ul>';
    }
    var rt = RECORD_TYPE_EXPLAINED[v.record_type];
    h += '<p class="muted small">' + esc(WCL.label(v.channel || 'other')) + '. ' + esc(rt || ('Record type: ' + WCL.label(v.record_type))) + '</p>';
    if (Array.isArray(v.themes) && v.themes.length) {
      h += '<p class="small">Themes raised: ' + v.themes.map(function (t) { return WCL.lensChip(L, L.voice_theme[t] || null, WCL.label(t)); }).join(' ') + '</p>';
    }
    return h + '</div>';
  }

  function decisionItem(db, L, d, i) {
    var votes = WCL.votesPlain(d);
    var h = '<li><p class="mx-tl-date">' + esc(WCL.longDate(d.decision_date)) + ' · ' + esc(WCL.bodyName(d.decision_body, d.body_type)) + '</p>' +
      '<p class="mx-tl-what">' + WCL.outcome(d.outcome, WCL.plainDecision(d)) + '</p>' +
      '<p class="small muted">' + (votes ? 'Vote: ' + esc(votes) : 'Vote not recorded in source') + ' · ' + esc(WCL.label(d.decision_type)) +
      (isMissing(d.case_number) ? '' : ' · ' + esc(d.case_number)) + '</p>';
    var inner = '';
    if (!isMissing(d.summary_neutral)) inner += '<p class="small">' + esc(d.summary_neutral) + '</p>';
    if (d.commitments.length) {
      var groups = {};
      d.commitments.forEach(function (c) { var k = L.commitment_category[c.category] || 'none'; (groups[k] = groups[k] || []).push(c); });
      inner += '<h4 class="mx-h4">Conditions and commitments (' + d.commitments.length + ')</h4>' +
        WCL.LENS_ORDER.concat(['none']).filter(function (k) { return groups[k]; }).map(function (k) {
          return '<div class="mx-cgroup"><p class="mx-cgroup-h">' + WCL.lensDot(k === 'none' ? null : k) + esc(k === 'none' ? 'Other' : lensLabel(L, k)) + ' (' + groups[k].length + ')</p><ul>' +
            groups[k].map(function (c) {
              var txt = !isMissing(c.text_summary) ? c.text_summary : (c.text_verbatim || '');
              if (txt.length > 260) txt = txt.slice(0, 257) + '…';
              return '<li><span class="muted">' + esc(WCL.label(c.kind)) + ', ' + esc(WCL.label(c.category).toLowerCase()) + ':</span> ' + esc(txt) + '</li>';
            }).join('') + '</ul></div>';
        }).join('');
    } else {
      inner += '<p class="small muted">No conditions or commitments recorded for this step.</p>';
    }
    inner += '<h4 class="mx-h4">Public comment</h4>' + (d.public_voice.length ? d.public_voice.map(function (v) { return voiceHtml(L, v); }).join('') :
      '<p class="small muted">' + esc(WCL.voicePlain(null)) + '. This does not mean nobody commented.</p>');
    inner += '<p class="small">' + WCL.source(d) + '</p><p class="small">' + WCL.verification(d.verification_status, d.coded_by) + ' <a href="#/methods">Method</a></p>';
    h += '<details class="mx-step"' + (i === -1 ? ' open' : '') + '><summary>Conditions, public comment and source</summary><div class="inner">' + inner + '</div></details></li>';
    return h;
  }

  function decisionsSection(db, L, s) {
    var decs = db.decisionsForSite(s.site_id).slice().sort(function (x, y) {
      return String(x.decision_date || '9999').localeCompare(String(y.decision_date || '9999'));
    });
    if (!decs.length) {
      return '<section class="mx-sec" aria-labelledby="mx-h-dec"><h3 id="mx-h-dec">Decisions</h3><p class="small muted">No local decisions coded for this site yet. County-wide rules still apply: <a href="#/rules">County rules</a>.</p></section>';
    }
    var a = db.appBySite[s.site_id];
    return '<section class="mx-sec" aria-labelledby="mx-h-dec"><h3 id="mx-h-dec">Decisions (' + decs.length + ')</h3>' +
      (a ? '<p class="small">' + esc(WCL.caseStatus(a)) + '.</p>' : '') +
      '<ol class="mx-tl">' + decs.map(function (d, i) { return decisionItem(db, L, d, i); }).join('') + '</ol>' +
      (a ? '<p><a class="button" href="#/case/' + encodeURIComponent(a.application_key) + '">Open full case page</a></p>' : '') + '</section>';
  }

  /* Context rows. `key` names the profile.context entry; map.js draws a connector for it. */
  WCL.CONTEXT_ROWS = {
    land: [{ key: 'zoning' }, { key: 'nearest_residential_zone', label: 'Nearest residential zone' }],
    water: [{ key: 'nearest_waterway', label: 'Nearest river or stream' }],
    energy: [{ key: 'nearest_substation', label: 'Nearest substation' }, { key: 'nearest_power_line', label: 'Nearest power line' }],
    community: [{ key: 'population_1km' }, { key: 'nearest_school', label: 'Nearest school' }]
  };

  function kv(v) { return isMissing(v) ? null : v; }
  function contextRow(row, c) {
    var v = c[row.key];
    var btn = function () {
      return v && Array.isArray(v.lonlat) ? ' <button type="button" class="link-like mx-show" data-ctx="' + esc(row.key) + '">Show on map</button>' : '';
    };
    if (row.key === 'zoning') {
      return '<dt>Zoning district</dt><dd>' + (v ? esc(v.district || WCL.MISSING) + (isMissing(v.description) ? '' : ': ' + esc(v.description)) +
        (isMissing(v.group) ? '' : ' <span class="muted small">(group: ' + esc(v.group) + ')</span>') : show(null)) + '</dd>';
    }
    if (row.key === 'population_1km') {
      return '<dt>People within 1 km (estimate)</dt><dd>' + (v && typeof v.value === 'number' ? 'About ' + esc(G.n0(v.value >= 100 ? Math.round(v.value / 10) * 10 : v.value)) +
        (isMissing(v.method) ? '' : '<details class="mx-method"><summary>How this is estimated</summary><p class="small">' + esc(v.method) + '</p></details>') : show(null)) + '</dd>';
    }
    if (!v || typeof v.distance_m !== 'number') return '<dt>' + esc(row.label) + '</dt><dd>' + show(null) + '</dd>';
    var name = kv(v.name) || kv(v.district) || '';
    var extra = [];
    if (row.key === 'nearest_waterway' && kv(v.kind)) extra.push(WCL.label(v.kind).toLowerCase());
    if (row.key.indexOf('power') >= 0 || row.key.indexOf('substation') >= 0) extra.push(typeof v.voltage_kv === 'number' ? G.n0(v.voltage_kv) + ' kV' : 'voltage not recorded');
    return '<dt>' + esc(row.label) + '</dt><dd>' + esc(G.dist(v.distance_m)) + (name ? ' · ' + esc(name) : '') +
      (extra.length ? ' <span class="muted small">(' + esc(extra.join(', ')) + ')</span>' : '') + btn() + '</dd>';
  }

  function contextSection(L, prof) {
    var c = prof && prof.context;
    var h = '<section class="mx-sec" aria-labelledby="mx-h-ctx"><h3 id="mx-h-ctx">Context by lens</h3>';
    if (!c) return h + '<p class="small muted">Context data not available yet.</p></section>';
    h += WCL.LENS_ORDER.map(function (k) {
      return '<div class="mx-lens-block"><h4 class="mx-h4">' + WCL.lensDot(k) + esc(lensLabel(L, k)) + '</h4><dl class="mx-dl">' +
        WCL.CONTEXT_ROWS[k].map(function (r) { return contextRow(r, c); }).join('') + '</dl></div>';
    }).join('');
    var from = prof.measured_from === 'parcel' ? 'the parcel' : prof.measured_from === 'point' ? 'the site point' : 'the building footprint';
    return h + '<p class="mx-foot">Distances are straight-line, from ' + esc(from) + ' to the nearest feature, measured in UTM zone 18N and rounded to 10 m. ' +
      'Being near a feature does not mean the site is connected to it or affects it.</p></section>';
  }

  WCL.mapPanelHtml = function (db, s, env) {
    var L = env.lenses;
    var prof = env.profiles ? env.profiles[s.site_id] || null : null;
    var a = db.appBySite[s.site_id];
    var title = siteTitle(db, s);
    var h = '<div class="mx-head">' +
      '<p class="mx-kicker">' + (a ? 'Case site' : db.decisionsForSite(s.site_id).length ? 'Site with decisions' : 'Candidate data center site') + '</p>' +
      '<h2 id="mx-title" tabindex="-1">' + show(title) + '</h2>' +
      (a && s.site_name && s.site_name !== title ? '<p class="small muted">Site record: ' + esc(s.site_name) + '</p>' : '') +
      '<p class="small">Operator (as recorded): ' + show(s.operator_name) + '<br>Status: ' + WCL.labelHtml(s.status) +
      (isMissing(s.status_as_of) ? '' : ' <span class="muted">as of ' + esc(s.status_as_of) + '</span>') + '</p>' +
      '<p class="mx-chips">' + verificationChip(s) + ' ' + confChip(s) + '</p>' +
      '<p class="small"><a href="#/site/' + encodeURIComponent(s.site_id) + '">Site page</a>' +
      (a ? ' · <a href="#/case/' + encodeURIComponent(a.application_key) + '">Case page</a>' : '') + ' · <span class="muted">ID ' + esc(s.site_id) + '</span></p></div>';
    h += sizeSection(db, s, prof, env);
    h += knowSection(db, s, prof);
    h += decisionsSection(db, L, s);
    h += contextSection(L, env.profiles ? prof : null);
    return h;
  };
})();
