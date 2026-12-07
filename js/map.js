/* Page: Map. Sites linked to a case are drawn large in the accent colour and labelled;
   all other candidate sites from open data are small grey dots (can be hidden). */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show;

  var ACCENT = '#57068C';
  var GREY = '#767676';
  var DEFAULT_VIEW = { center: [39.08, -77.64], zoom: 10 }; // Loudoun County, VA (used only when there are no points)
  var map = null;

  // Basemap: OpenStreetMap standard tiles. Reasoning and terms in dashboard/README.md.
  var TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  var TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  function hasDecisions(db, s) { return db.decisionsForSite(s.site_id).length > 0; }
  function siteLabel(db, s) {
    var a = db.appBySite[s.site_id];
    return (a && a.application_name) || s.site_name || s.site_id;
  }

  function panelHtml(db, s) {
    if (!s) {
      return '<h2>Select a site</h2><p>Violet points are sites with recorded local decisions. Click one (or press Tab to reach it and Enter to open it) to see its case here.</p>' +
        '<p class="muted small">Grey dots are other candidate data center sites found in open data. No local decisions have been coded for them yet.</p>';
    }
    var a = db.appBySite[s.site_id];
    var n = db.decisionsForSite(s.site_id).length;
    var head = '<h2>' + show(siteLabel(db, s)) + '</h2>';
    if (a || n) {
      return head +
        (a ? '<p>' + esc(WCL.caseStatus(a)) + '.</p>' : '') +
        '<p><a href="' + WCL.hashFor('decisions', a ? { 'case': a.application_key } : { site: s.site_id }) + '">' + esc(WCL.plural(n, 'decision')) + '</a> recorded for this site.</p>' +
        (a ? '<p><a class="button" href="#/case/' + encodeURIComponent(a.application_key) + '">Open the case timeline</a></p>' : '') +
        '<p class="small">' + esc(WCL.confidencePlain(s)) + '</p>' +
        (a && a.site_link_method === 'name_match' ? '<p class="small">This case is linked to the point by company name only; the exact parcels are not confirmed.</p>' : '') +
        '<p class="small"><a href="#/site/' + encodeURIComponent(s.site_id) + '">Site details</a></p>';
    }
    return head +
      '<p><strong>No local decisions coded for this site yet.</strong></p>' +
      '<p class="small">' + esc(WCL.confidencePlain(s)) + '</p>' +
      '<p class="small">Operator (as recorded): ' + show(s.operator_name) + '</p>' +
      '<p class="small"><a href="#/site/' + encodeURIComponent(s.site_id) + '">Site details</a></p>';
  }

  WCL.renderMap = function (main, db, params) {
    WCL.setTitle('Map');
    var selectedId = params.get('site') || '';
    var showOthers = params.get('others') !== '0';
    var listAll = params.get('list') === 'all' || params.get('others') === '1';

    if (map) { map.remove(); map = null; }

    var caseSites = db.sites.filter(function (s) { return hasDecisions(db, s); });
    var otherSites = db.sites.filter(function (s) { return !hasDecisions(db, s); });
    var unlocated = db.applications.filter(function (a) { return !a.located; });

    function state() {
      return { site: selectedId, others: showOthers ? '' : '0', list: listAll ? 'all' : '' };
    }
    function syncHash() {
      history.replaceState(null, '', location.pathname + location.search + WCL.hashFor('map', state()));
    }

    main.innerHTML =
      '<h1>Map</h1>' +
      '<p>Violet points are the ' + esc(WCL.plural(caseSites.length, 'site')) + ' with recorded local decisions, labelled with the case name. ' +
      'Grey dots are other candidate data center sites found in open data; no local decisions have been coded for them yet.</p>' +
      (unlocated.length ? '<p class="small muted">' + esc(WCL.plural(unlocated.length, 'case')) + ' could not be placed on the map: ' +
        unlocated.map(function (a) { return '<a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a>'; }).join(', ') + '.</p>' : '') +
      '<div class="map-controls">' +
      '<label class="check"><input type="checkbox" id="toggle-others"' + (showOthers ? ' checked' : '') + '> Show other candidate sites from open data (' + otherSites.length + ')</label>' +
      '</div>' +
      '<div class="map-layout">' +
      '<div id="map" role="region" aria-label="Map of data center sites. Sites with decisions can be reached with the Tab key; press Enter to open details."></div>' +
      '<aside class="side-panel" id="side-panel" aria-live="polite"></aside>' +
      '</div>' +
      '<div class="map-legend" aria-label="Legend">' +
      '<span><span class="legend-dot" aria-hidden="true"></span>Site with recorded decisions (labelled)</span>' +
      '<span><span class="legend-dot legend-grey" aria-hidden="true"></span>Other candidate site from open data</span>' +
      (db.footprints ? '<span><span class="legend-box" aria-hidden="true"></span>Building outline</span>' : '') +
      (db.boundary ? '<span><span class="legend-line" aria-hidden="true"></span>County boundary</span>' : '') +
      '<span>Point size does not show capacity.</span>' +
      '</div>' +
      '<p class="map-note" id="tile-note"></p>' +
      '<h2 id="site-list">Sites list</h2>' +
      '<div class="result-line"><span>' + (listAll ? 'Showing all ' + db.sites.length + ' sites.' : 'Showing the ' + esc(WCL.plural(caseSites.length, 'site')) + ' with recorded decisions.') + '</span>' +
      '<button type="button" class="link-like" id="toggle-list">' + (listAll ? 'Show only sites with decisions' : 'Show all ' + db.sites.length + ' sites') + '</button></div>' +
      siteTable(db, listAll ? db.sites : caseSites);

    var panel = main.querySelector('#side-panel');
    var markers = {}, otherLayer = null;

    main.querySelector('#toggle-list').addEventListener('click', function () {
      listAll = !listAll; syncHash(); WCL.renderMap(main, db, new URLSearchParams(WCL.hashFor('map', state()).split('?')[1] || ''));
      var b = main.querySelector('#toggle-list'); if (b) b.focus();
    });

    function styleFor(id) {
      var isCase = hasDecisions(db, db.siteById[id]);
      var sel = id === selectedId;
      if (isCase) return { radius: sel ? 11 : 9, color: sel ? '#111' : '#fff', weight: sel ? 3 : 2, fillColor: ACCENT, fillOpacity: 1 };
      return { radius: sel ? 7 : 4, color: sel ? '#111' : '#fff', weight: sel ? 2.5 : 0.8, fillColor: GREY, fillOpacity: sel ? 1 : 0.75 };
    }

    function select(id, pan) {
      var s = db.siteById[id];
      var prev = selectedId;
      selectedId = s ? id : '';
      panel.innerHTML = panelHtml(db, s);
      [prev, selectedId].forEach(function (k) { if (k && markers[k]) markers[k].setStyle(styleFor(k)); });
      if (s && markers[id]) {
        markers[id].bringToFront();
        if (pan) map.panTo(markers[id].getLatLng());
      }
      syncHash();
    }

    var toggle = main.querySelector('#toggle-others');
    toggle.addEventListener('change', function () {
      showOthers = toggle.checked;
      if (map && otherLayer) { if (showOthers) otherLayer.addTo(map); else map.removeLayer(otherLayer); }
      if (showOthers) Object.keys(markers).forEach(function (k) { if (hasDecisions(db, db.siteById[k])) markers[k].bringToFront(); });
      syncHash();
    });

    if (typeof L === 'undefined') {
      main.querySelector('#map').innerHTML = '<p class="notice error">The map library could not load. The site list below still works.</p>';
      panel.innerHTML = panelHtml(db, db.siteById[selectedId]);
      bindListButtons();
      return;
    }

    map = L.map('map', { zoomControl: true, scrollWheelZoom: true, keyboard: true });
    map.setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
    var tiles = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTR, crossOrigin: false });
    var tileErrors = 0;
    tiles.on('tileerror', function () {
      tileErrors++;
      if (tileErrors === 1) {
        main.querySelector('#tile-note').textContent = 'Basemap tiles could not be loaded (no internet connection or the tile server is unavailable). Site points are still shown.';
      }
    });
    tiles.addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');
    map.attributionControl.addAttribution('Sites: OpenStreetMap, <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a>, EPA ECHO');

    var allBounds = L.latLngBounds([]);
    if (db.boundary) {
      var b = L.geoJSON(db.boundary, { interactive: false, style: { color: '#555', weight: 2, dashArray: '6 4', fill: false } }).addTo(map);
      if (b.getBounds().isValid()) allBounds.extend(b.getBounds());
    }
    if (db.footprints) {
      L.geoJSON(db.footprints, { interactive: false, style: { color: GREY, weight: 1, fillColor: GREY, fillOpacity: 0.15 } }).addTo(map);
    }

    function hasXY(s) { return typeof s._lat === 'number' && typeof s._lon === 'number'; }

    // Other candidates: one layer so the checkbox can hide them. Mouse/touch only (reachable by keyboard via the list).
    otherLayer = L.layerGroup();
    otherSites.forEach(function (s) {
      if (!hasXY(s)) return;
      var m = L.circleMarker([s._lat, s._lon], styleFor(s.site_id));
      m.bindTooltip(esc(s.site_name || s.site_id), { direction: 'top', offset: [0, -4] });
      m.on('click', function () { select(s.site_id, false); });
      m.addTo(otherLayer);
      markers[s.site_id] = m;
      allBounds.extend(m.getLatLng());
    });
    if (showOthers) otherLayer.addTo(map);

    var caseBounds = L.latLngBounds([]);
    caseSites.forEach(function (s) {
      if (!hasXY(s)) return;
      var m = L.circleMarker([s._lat, s._lon], styleFor(s.site_id));
      m.on('click', function () { select(s.site_id, false); });
      m.addTo(map);
      var el = m.getElement && m.getElement();
      if (el) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', siteLabel(db, s) + ': open details');
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s.site_id, true); }
        });
      }
      markers[s.site_id] = m;
      caseBounds.extend(m.getLatLng());
      allBounds.extend(m.getLatLng());
    });

    if (allBounds.isValid()) map.fitBounds(allBounds, { padding: [30, 30], maxZoom: 14 });
    else if (caseBounds.isValid()) map.fitBounds(caseBounds, { padding: [60, 60], maxZoom: 13 });

    // Permanent case-name labels, placed on the side of the point facing the map centre so they stay visible.
    var half = map.getSize().x / 2;
    caseSites.forEach(function (s) {
      var m = markers[s.site_id];
      if (!m) return;
      var left = map.latLngToContainerPoint(m.getLatLng()).x > half;
      m.bindTooltip(esc(siteLabel(db, s)), { permanent: true, direction: left ? 'left' : 'right', offset: [left ? -10 : 10, 0], className: 'case-label' });
    });

    if (selectedId && markers[selectedId] && !hasDecisions(db, db.siteById[selectedId]) && !showOthers) {
      showOthers = true; toggle.checked = true; otherLayer.addTo(map);
    }
    select(selectedId, !!selectedId);
    bindListButtons();

    function bindListButtons() {
      Array.prototype.forEach.call(main.querySelectorAll('button[data-show-site]'), function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-show-site');
          if (map && !showOthers && !hasDecisions(db, db.siteById[id])) { toggle.checked = true; toggle.dispatchEvent(new Event('change')); }
          if (map) select(id, true); else panel.innerHTML = panelHtml(db, db.siteById[id]);
          main.querySelector('#map').scrollIntoView({ behavior: 'smooth', block: 'start' });
          panel.setAttribute('tabindex', '-1');
          panel.focus({ preventScroll: true });
        });
      });
    }
  };

  function siteTable(db, sites) {
    if (!sites.length) return '<p class="muted">No sites to show.</p>';
    var rows = sites.slice().sort(function (a, b) {
      var an = hasDecisions(db, a) ? 0 : 1, bn = hasDecisions(db, b) ? 0 : 1;
      return an - bn || String(siteLabel(db, a)).localeCompare(String(siteLabel(db, b)));
    }).map(function (s) {
      var n = db.decisionsForSite(s.site_id).length;
      var a = db.appBySite[s.site_id];
      return '<tr>' +
        '<td><a href="#/site/' + encodeURIComponent(s.site_id) + '">' + show(s.site_name || s.site_id) + '</a></td>' +
        '<td>' + (a ? '<a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a>' : '<span class="muted">None coded yet</span>') + '</td>' +
        '<td class="num">' + (n ? '<a href="' + WCL.hashFor('decisions', a ? { 'case': a.application_key } : { site: s.site_id }) + '" aria-label="' + esc(WCL.plural(n, 'decision') + ' for ' + siteLabel(db, s)) + '">' + n + '</a>' : '0') + '</td>' +
        '<td>' + WCL.labelHtml(s.site_confidence) + ' <span class="muted small">(' + (s.source_doc_type && s.source_doc_type !== 'dataset_record' ? 'from county documents' : (WCL.isMissing(s.n_sources) ? 'sources not recorded' : esc(s.n_sources) + ' of 3 sources')) + ')</span></td>' +
        '<td>' + (typeof s._lat === 'number' ? '<button type="button" class="link-like" data-show-site="' + esc(s.site_id) + '">Show on map</button>' : '<span class="missing">No coordinates</span>') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="data"><caption class="visually-hidden">Sites</caption><thead><tr>' +
      '<th scope="col">Site</th><th scope="col">Case</th><th scope="col" class="num">Decisions</th><th scope="col">Confidence</th><th scope="col"><span class="visually-hidden">Map</span></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
})();
