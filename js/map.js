/* Page: Map explorer (#/map). MapLibre GL JS on an OpenFreeMap "positron" vector basemap.
   Deep links: #/map?site=<site_id>&lens=energy,water&show=cases&conf=high,medium&base=plain
   Subject (violet #57068C): data center sites. Points/clusters at low zoom, building footprints
   from about z13. Confidence = outline style (solid high, dashed medium, dotted low).
   Context layers (muted, below the sites) are grouped in four lenses: Land, Water, Energy, Community.
   Basemap terms and the fallback are explained in dashboard/README.md. */
(function () {
  'use strict';
  var WCL = window.WCL, esc = WCL.esc, show = WCL.show, G = WCL.geo;

  var ACCENT = '#57068C', ACCENT_DARK = '#2e0349', CAND = '#8e62b3';
  var STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
  var GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
  var FONT_B = ['Noto Sans Bold'], FONT_R = ['Noto Sans Regular'], FONT_I = ['Noto Sans Italic'];
  // Fallback raster basemap (OSM standard tiles; light use is allowed by the OSMF tile policy).
  var STYLE_OSM = {
    version: 8, glyphs: GLYPHS,
    sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' } },
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f2f0' } },
      { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -1, 'raster-contrast': -0.15, 'raster-brightness-min': 0.15, 'raster-opacity': 0.9 } }]
  };
  var STYLE_NONE = { version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f2f0' } }] };
  var CUSTOM_ATTR = [
    'Sites: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors, <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a>, EPA ECHO',
    'Context: U.S. Census Bureau, Loudoun County GIS'
  ];
  var DEFAULT_CENTER = [-77.64, 39.08], DEFAULT_ZOOM = 9.6; // Loudoun County, VA

  /* Context layers, grouped by lens. Colours: muted, conventional, never red/green or violet. */
  var DENSITY_STOPS = [0, '#f3f5f7', 100, '#dfe6ec', 500, '#c4d0dc', 1500, '#a3b5c6', 4000, '#7f95ab'];
  var ZONE_COLORS = { residential: '#efdf96', commercial: '#efc9a4', industrial: '#c3c8d2', 'agricultural-rural': '#dedbbf', mixed: '#e5d2bc', other: '#e2e2e2' };
  var CTX = [
    { id: 'zoning', lens: 'land', label: 'Zoning districts (by group)' },
    { id: 'water_bodies', lens: 'water', label: 'Lakes and ponds' },
    { id: 'waterways', lens: 'water', label: 'Rivers and streams' },
    { id: 'power_lines', lens: 'energy', label: 'Power lines (width shows voltage)' },
    { id: 'substations', lens: 'energy', label: 'Substations' },
    { id: 'block_groups', lens: 'community', label: 'Population density (2020 block groups)' },
    { id: 'schools', lens: 'community', label: 'Schools' }
  ];
  var CTX_LAYERS = {
    zoning: ['ctx-zoning-fill', 'ctx-zoning-line'],
    water_bodies: ['ctx-water_bodies'],
    waterways: ['ctx-waterways', 'ctx-waterways-label'],
    power_lines: ['ctx-power_lines'],
    substations: ['ctx-substations'],
    block_groups: ['ctx-block_groups', 'ctx-block_groups-line'],
    schools: ['ctx-schools']
  };
  // Which profile.context entries get a connector line for each lens.
  var LENS_CONNECT = { land: ['nearest_residential_zone'], water: ['nearest_waterway'], energy: ['nearest_substation', 'nearest_power_line'], community: ['nearest_school'] };
  var CONNECT_LABEL = { nearest_residential_zone: 'Residential zone', nearest_waterway: 'Waterway', nearest_substation: 'Substation', nearest_power_line: 'Power line', nearest_school: 'School' };

  var map = null;
  WCL.mapCleanup = function () { if (map) { map.remove(); map = null; } };

  function reducedMotion() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function isNarrow() { return window.matchMedia && window.matchMedia('(max-width: 800px)').matches; }

  /* ---------- Marker images drawn on a canvas (so the legend can use the very same pictures) ---------- */
  var DASH = { high: [], medium: [3.2, 2.2], low: [1.1, 2] };
  function drawSite(kind, conf) {
    var isCase = kind === 'case', r = isCase ? 7.5 : 5, pr = 2, pad = 3;
    var size = Math.ceil((r + pad) * 2), cv = document.createElement('canvas');
    cv.width = size * pr; cv.height = size * pr;
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(pr, pr);
    var c = size / 2;
    g.beginPath(); g.arc(c, c, r + 1.6, 0, 2 * Math.PI); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
    g.beginPath(); g.arc(c, c, r, 0, 2 * Math.PI);
    g.fillStyle = isCase ? ACCENT : CAND; g.globalAlpha = conf === 'low' ? 0.55 : 1; g.fill(); g.globalAlpha = 1;
    g.setLineDash(DASH[conf] || DASH.low);
    g.lineWidth = conf === 'low' ? 1.2 : (isCase ? 2 : 1.6);
    g.strokeStyle = ACCENT_DARK; g.stroke();
    return cv;
  }
  function drawSquare() {
    var pr = 2, s = 11, cv = document.createElement('canvas'); cv.width = cv.height = s * pr;
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(pr, pr);
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = '#5a5a5a'; g.fillRect(1.5, 1.5, s - 3, s - 3);
    g.fillStyle = '#fff'; g.fillRect(4.5, 4.5, 2, 2);
    return cv;
  }
  function drawSchool() {
    var pr = 2, s = 13, cv = document.createElement('canvas'); cv.width = cv.height = s * pr;
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(pr, pr);
    function house(inset, col) {
      g.beginPath(); g.moveTo(6.5, 0.8 + inset); g.lineTo(12.2 - inset, 5.4); g.lineTo(12.2 - inset, 12.2 - inset);
      g.lineTo(0.8 + inset, 12.2 - inset); g.lineTo(0.8 + inset, 5.4); g.closePath(); g.fillStyle = col; g.fill();
    }
    house(0, '#fff'); house(1.4, '#666'); g.fillStyle = '#fff'; g.fillRect(5.4, 7.6, 2.2, 3.2);
    return cv;
  }
  function drawTarget(color) {
    // Hollow ring, so the feature underneath (school, substation) stays visible.
    var pr = 2, s = 22, cv = document.createElement('canvas'); cv.width = cv.height = s * pr;
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(pr, pr);
    g.beginPath(); g.arc(11, 11, 9, 0, 2 * Math.PI); g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.stroke();
    g.lineWidth = 2; g.strokeStyle = color; g.stroke();
    return cv;
  }
  var ICONS = null;
  function icons() {
    if (ICONS) return ICONS;
    ICONS = {};
    ['case', 'cand'].forEach(function (k) { ['high', 'medium', 'low'].forEach(function (c) { ICONS['wcl-' + k + '-' + c] = drawSite(k, c); }); });
    ICONS['wcl-substation'] = drawSquare();
    ICONS['wcl-school'] = drawSchool();
    WCL.LENS_ORDER.forEach(function (k) { ICONS['wcl-target-' + k] = drawTarget(WCL.LENS_COLORS[k]); });
    return ICONS;
  }
  function iconImg(id, alt) {
    var cv = icons()[id];
    return '<img src="' + cv.toDataURL() + '" width="' + cv.width / 2 + '" height="' + cv.height / 2 + '" alt="' + esc(alt || '') + '">';
  }

  /* ---------- Page ---------- */
  WCL.renderMap = function (main, db, params) {
    WCL.setTitle('Map');
    WCL.mapCleanup();

    var st = {
      site: params.get('site') || '',
      lenses: (params.get('lens') || '').split(',').filter(function (k) { return WCL.LENS_ORDER.indexOf(k) >= 0; }),
      show: params.get('show') === 'cases' || params.get('others') === '0' ? 'cases' : 'all',
      conf: (params.get('conf') || 'high,medium,low').split(',').filter(function (c) { return ['high', 'medium', 'low'].indexOf(c) >= 0; }),
      base: params.get('base') === 'plain' ? 'plain' : 'light'
    };
    if (!st.conf.length) st.conf = ['high', 'medium', 'low'];

    var caseSites = db.sites.filter(function (s) { return db.decisionsForSite(s.site_id).length > 0; });
    var unlocated = db.applications.filter(function (a) { return !a.located; });

    main.innerHTML =
      '<div class="mx" id="mx">' +
      '<h1 class="visually-hidden">Map explorer</h1>' +
      '<div class="mx-toolbar" role="toolbar" aria-label="Map tools">' +
      '<div class="mx-search"><label for="mx-q" class="visually-hidden">Search sites, operators and cases</label>' +
      '<input id="mx-q" type="search" placeholder="Search site, operator or case…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="mx-q-list">' +
      '<ul id="mx-q-list" class="mx-q-list" role="listbox" aria-label="Search results" hidden></ul></div>' +
      '<div class="mx-group" role="group" aria-label="Lenses"><span class="mx-group-label">Lenses</span>' +
      WCL.LENS_ORDER.map(function (k) {
        return '<button type="button" class="mx-chip mx-lens" data-lens="' + k + '" aria-pressed="false" title="' + esc(WCL.DEFAULT_LENSES.lenses[k].question) + '">' +
          WCL.lensDot(k) + esc(WCL.DEFAULT_LENSES.lenses[k].label) + '</button>';
      }).join('') + '</div>' +
      '<div class="mx-group" role="group" aria-label="Which sites"><span class="mx-group-label">Show</span>' +
      '<button type="button" class="mx-chip" data-show="cases" aria-pressed="false">Sites with decisions</button>' +
      '<button type="button" class="mx-chip" data-show="all" aria-pressed="false">All candidates</button></div>' +
      '<div class="mx-group" role="group" aria-label="Site confidence"><span class="mx-group-label">Confidence</span>' +
      ['high', 'medium', 'low'].map(function (c) {
        return '<button type="button" class="mx-chip mx-conf" data-conf="' + c + '" aria-pressed="false"><span class="conf-line conf-' + c + '" aria-hidden="true"></span>' + WCL.label(c) + '</button>';
      }).join('') + '</div>' +
      '</div>' +
      '<p class="mx-status" id="mx-status" role="status" aria-live="polite"></p>' +
      '<div class="mx-body">' +
      '<div class="mx-mapwrap"><div id="map" class="mx-map" role="region" aria-label="Interactive map of data center sites. Use the search box or the site list below the map to select a site with the keyboard."></div>' +
      '<div class="mx-loading" id="mx-loading">Loading map…</div></div>' +
      '<aside class="mx-drawer" id="mx-drawer" aria-labelledby="mx-drawer-label" tabindex="-1">' +
      '<div class="mx-drawer-bar"><button type="button" class="mx-handle" id="mx-handle" aria-label="Expand panel" aria-expanded="false"><span aria-hidden="true"></span></button>' +
      '<span id="mx-drawer-label" class="visually-hidden">Site details</span>' +
      '<button type="button" class="mx-close" id="mx-close" aria-label="Close site details">Close <span aria-hidden="true">×</span></button></div>' +
      '<div class="mx-drawer-body" id="mx-panel"></div></aside>' +
      '</div>' +
      '<div class="mx-below">' +
      (unlocated.length ? '<div class="mx-offmap" role="note"><h2 class="h-small">Not on the map</h2><p class="small">' + esc(WCL.plural(unlocated.length, 'case')) +
        ' could not be placed from the documents used. Their decisions are still recorded:</p><ul>' +
        unlocated.map(function (a) { return '<li><a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a> <span class="muted small">(' + esc(WCL.plural(a.decision_ids.length, 'decision')) + ')</span></li>'; }).join('') +
        '</ul></div>' : '') +
      '<p class="map-note" id="tile-note"></p>' +
      '<details class="mx-list"><summary>List of all ' + esc(db.sites.length) + ' sites (table)</summary>' + siteTable(db, db.sites) + '</details>' +
      '</div></div>';

    var root = main.querySelector('#mx');
    // Fit the map to the window: its height is whatever space is left below the header and toolbar.
    function fitHeight() {
      var body = root.querySelector('.mx-body');
      if (!body || isNarrow()) return;
      var top = body.getBoundingClientRect().top + window.scrollY;
      root.style.setProperty('--mx-top', Math.round(top + 12) + 'px');
    }
    fitHeight();
    if (WCL._mxFit) window.removeEventListener('resize', WCL._mxFit);
    WCL._mxFit = fitHeight;
    window.addEventListener('resize', fitHeight);
    var panel = root.querySelector('#mx-panel'), drawer = root.querySelector('#mx-drawer');
    var statusEl = root.querySelector('#mx-status');
    var env = { lenses: WCL.DEFAULT_LENSES, profiles: null, context: {}, fpBySite: {}, medianArea: null, nWithArea: 0 };
    var returnFocus = null;

    // Footprints grouped by site.
    ((db.footprints && db.footprints.features) || []).forEach(function (f) {
      var id = f.properties && f.properties.site_id;
      if (id) (env.fpBySite[id] = env.fpBySite[id] || []).push(f);
    });

    function syncHash() {
      var h = WCL.hashFor('map', {
        site: st.site,
        lens: st.lenses.join(','),
        show: st.show === 'cases' ? 'cases' : '',
        conf: st.conf.length < 3 ? st.conf.join(',') : '',
        base: st.base === 'plain' ? 'plain' : ''
      });
      history.replaceState(null, '', location.pathname + location.search + h);
    }
    function say(msg) { statusEl.textContent = ''; setTimeout(function () { statusEl.textContent = msg; }, 30); }

    /* ----- Toolbar state ----- */
    function syncChips() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-lens]'), function (b) { b.setAttribute('aria-pressed', String(st.lenses.indexOf(b.getAttribute('data-lens')) >= 0)); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-show]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-show') === st.show)); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-conf]'), function (b) { b.setAttribute('aria-pressed', String(st.conf.indexOf(b.getAttribute('data-conf')) >= 0)); });
    }
    syncChips();

    /* ----- Panel ----- */
    function introHtml() {
      return '<div class="mx-head"><p class="mx-kicker">Map explorer</p><h2 id="mx-title" tabindex="-1">Select a site</h2>' +
        '<p class="small">Click a violet point or building, or use the search box. The panel then shows the site’s size, how we know it is a data center, the local decisions behind it, and what is nearby.</p>' +
        '<p class="small muted">' + esc(WCL.plural(caseSites.length, 'site')) + ' with recorded decisions · ' + esc(db.sites.length) + ' candidate sites in total.</p>' +
        (env.profiles ? '' : '<p class="small muted">Context data (zoning, water, power, population) not available yet.</p>') + '</div>';
    }
    function renderPanel() {
      var s = db.siteById[st.site];
      panel.innerHTML = s ? WCL.mapPanelHtml(db, s, env) : introHtml();
      root.classList.toggle('has-site', !!s);
      Array.prototype.forEach.call(panel.querySelectorAll('button[data-ctx]'), function (b) {
        b.addEventListener('click', function () { showContext(b.getAttribute('data-ctx')); });
      });
    }

    function openDrawerFocus() {
      var h = panel.querySelector('#mx-title');
      if (h) h.focus({ preventScroll: true });
      panel.scrollTop = 0;
    }

    function select(id, opts) {
      opts = opts || {};
      var s = db.siteById[id];
      if (!s) { st.site = ''; renderPanel(); updateSelectionLayers(); syncHash(); return; }
      if (!opts.keepFocus) returnFocus = document.activeElement;
      st.site = id;
      // Make sure the selected site is visible under the current filters.
      var isCase = db.decisionsForSite(id).length > 0;
      if (!isCase && st.show === 'cases') { st.show = 'all'; syncChips(); applyFilters(); }
      if (s.site_confidence && st.conf.indexOf(s.site_confidence) < 0) { st.conf.push(s.site_confidence); syncChips(); applyFilters(); }
      renderPanel();
      updateSelectionLayers();
      syncHash();
      // Phones: the map (55vh) sits right above the bottom sheet (45vh), so nothing on the map is covered.
      if (isNarrow()) root.querySelector('.mx-body').scrollIntoView({ block: 'start', behavior: 'auto' });
      if (opts.fly !== false) flyToSite(s);
      if (!opts.noFocus) openDrawerFocus();
      say('Selected ' + WCL.siteTitle(db, s) + '. Details are in the site panel.');
    }
    function closePanel() {
      st.site = '';
      renderPanel(); updateSelectionLayers(); syncHash();
      say('Site panel closed.');
      var back = returnFocus && document.body.contains(returnFocus) ? returnFocus : root.querySelector('#mx-q');
      if (back) back.focus({ preventScroll: true });
    }
    root.querySelector('#mx-close').addEventListener('click', closePanel);
    drawer.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.site) { e.preventDefault(); closePanel(); } });
    root.querySelector('#mx-handle').addEventListener('click', function () {
      var on = !root.classList.contains('sheet-full');
      root.classList.toggle('sheet-full', on);
      this.setAttribute('aria-expanded', String(on));
      this.setAttribute('aria-label', on ? 'Shrink panel' : 'Expand panel');
    });

    /* ----- Search (combobox with keyboard navigation) ----- */
    var q = root.querySelector('#mx-q'), qList = root.querySelector('#mx-q-list');
    var index = db.sites.map(function (s) {
      var a = db.appBySite[s.site_id];
      return { site: s, app: a, title: WCL.siteTitle(db, s),
        sub: [a && s.site_name !== a.application_name ? s.site_name : null, s.operator_name, a && a.case_numbers.join(', ')].filter(function (x) { return !WCL.isMissing(x); }).join(' · '),
        hay: [s.site_name, s.operator_name, s.site_id, a && a.application_name, a && a.applicant_name, a && a.case_numbers.join(' ')].join(' ').toLowerCase(), isCase: !!a };
    }).concat(unlocated.map(function (a) {
      return { app: a, title: a.application_name || a.application_key, sub: 'Not on the map · open case page', hay: [a.application_name, a.applicant_name, a.case_numbers.join(' '), a.application_key].join(' ').toLowerCase(), isCase: true, offmap: true };
    }));
    var results = [], active = -1;
    function renderResults() {
      if (!results.length) {
        qList.innerHTML = q.value.trim() ? '<li class="mx-q-empty" role="option" aria-disabled="true">No matching site or case</li>' : '';
      } else {
        qList.innerHTML = results.map(function (r, i) {
          return '<li id="mx-q-' + i + '" role="option" aria-selected="' + (i === active) + '" data-i="' + i + '">' +
            '<span class="mx-q-title">' + (r.isCase ? '<span class="mx-q-dot" aria-hidden="true"></span>' : '') + esc(r.title) + '</span>' +
            (r.sub ? '<span class="mx-q-sub">' + esc(r.sub) + '</span>' : '') + '</li>';
        }).join('');
      }
      var open = !!q.value.trim();
      qList.hidden = !open; q.setAttribute('aria-expanded', String(open));
      if (active >= 0) q.setAttribute('aria-activedescendant', 'mx-q-' + active); else q.removeAttribute('aria-activedescendant');
    }
    function search() {
      var t = q.value.trim().toLowerCase();
      active = -1;
      results = !t ? [] : index.filter(function (r) { return t.split(/\s+/).every(function (w) { return r.hay.indexOf(w) >= 0; }); })
        .sort(function (a, b) { return (b.isCase - a.isCase) || a.title.localeCompare(b.title); }).slice(0, 8);
      renderResults();
    }
    function choose(i) {
      var r = results[i];
      if (!r) return;
      q.value = ''; results = []; active = -1; renderResults();
      if (r.offmap) { location.hash = '#/case/' + encodeURIComponent(r.app.application_key); return; }
      returnFocus = q;
      select(r.site.site_id, { keepFocus: true });
    }
    q.addEventListener('input', search);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (results.length) { active = (active + 1) % results.length; renderResults(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (results.length) { active = (active - 1 + results.length) % results.length; renderResults(); } }
      else if (e.key === 'Enter') { e.preventDefault(); choose(active >= 0 ? active : 0); }
      else if (e.key === 'Escape') { q.value = ''; search(); }
    });
    qList.addEventListener('mousedown', function (e) { e.preventDefault(); });
    qList.addEventListener('click', function (e) { var li = e.target.closest('li[data-i]'); if (li) choose(+li.getAttribute('data-i')); });
    q.addEventListener('blur', function () { setTimeout(function () { qList.hidden = true; q.setAttribute('aria-expanded', 'false'); }, 150); });

    /* ----- Chips ----- */
    Array.prototype.forEach.call(root.querySelectorAll('[data-lens]'), function (b) {
      b.addEventListener('click', function () { toggleLens(b.getAttribute('data-lens')); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-show]'), function (b) {
      b.addEventListener('click', function () {
        st.show = b.getAttribute('data-show'); syncChips(); applyFilters(); syncHash();
        if (st.show === 'cases' && st.site && !db.decisionsForSite(st.site).length) closePanel();
        say(st.show === 'cases' ? 'Showing only sites with recorded decisions.' : 'Showing all candidate sites.');
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-conf]'), function (b) {
      b.addEventListener('click', function () {
        var c = b.getAttribute('data-conf'), i = st.conf.indexOf(c);
        if (i >= 0 && st.conf.length === 1) { say('At least one confidence level must stay on.'); return; }
        if (i >= 0) st.conf.splice(i, 1); else st.conf.push(c);
        syncChips(); applyFilters(); syncHash();
        say('Confidence shown: ' + st.conf.map(WCL.label).join(', ') + '.');
      });
    });

    // Site table buttons (keyboard-friendly way to reach any site).
    Array.prototype.forEach.call(root.querySelectorAll('button[data-show-site]'), function (btn) {
      btn.addEventListener('click', function () {
        returnFocus = btn;
        select(btn.getAttribute('data-show-site'), { keepFocus: true });
        root.querySelector('.mx-body').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      });
    });

    renderPanel();

    // These are replaced once the map exists.
    var applyFilters = function () {}, updateSelectionLayers = function () {}, flyToSite = function () {}, refreshLenses = function () {};

    function toggleLens(k, on) {
      var i = st.lenses.indexOf(k);
      if (on === undefined) on = i < 0;
      if (on && i < 0) st.lenses.push(k);
      if (!on && i >= 0) st.lenses.splice(i, 1);
      st.lenses.sort(function (a, b) { return WCL.LENS_ORDER.indexOf(a) - WCL.LENS_ORDER.indexOf(b); });
      CTX.forEach(function (c) { if (c.lens === k) layerOn[c.id] = on; });
      syncChips(); refreshLenses(); syncHash();
      var label = WCL.DEFAULT_LENSES.lenses[k].label;
      var have = CTX.some(function (c) { return c.lens === k && env.context[c.id]; });
      say(label + ' lens ' + (on ? 'on' : 'off') + '.' + (on && !have ? ' Context data for this lens is not available yet.' : ''));
    }
    var layerOn = {};
    CTX.forEach(function (c) { layerOn[c.id] = st.lenses.indexOf(c.lens) >= 0; });
    var countyOn = true;

    function showContext(key) {
      var lens = null;
      Object.keys(LENS_CONNECT).forEach(function (k) { if (LENS_CONNECT[k].indexOf(key) >= 0) lens = k; });
      if (lens && st.lenses.indexOf(lens) < 0) toggleLens(lens, true);
      var s = db.siteById[st.site];
      var prof = env.profiles && env.profiles[st.site];
      var v = prof && prof.context && prof.context[key];
      if (!map || !s || !v || !Array.isArray(v.lonlat)) return;
      var geoms = siteGeoms(s);
      var b = G.bbox(geoms.concat([{ type: 'Point', coordinates: v.lonlat }]));
      if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: mapPadding(60), maxZoom: 16, animate: !reducedMotion(), duration: 800 });
      say((CONNECT_LABEL[key] || 'Feature') + ': ' + G.dist(v.distance_m) + ' straight-line. Drawn on the map as a dashed line.');
    }

    function siteGeoms(s) {
      var fps = env.fpBySite[s.site_id];
      if (fps && fps.length) return fps.map(function (f) { return f.geometry; });
      return typeof s._lon === 'number' ? [{ type: 'Point', coordinates: [s._lon, s._lat] }] : [];
    }
    function mapPadding(base) {
      var p = { top: base, bottom: base + 40, left: base, right: base }; // bottom: room for scale bars and attribution
      if (!isNarrow()) {
        // Keep features clear of the open Layers/Legend panels on the left.
        var tl = root.querySelector('.maplibregl-ctrl-top-left');
        var mw = root.querySelector('#map').clientWidth;
        if (tl && tl.offsetWidth && mw > 600) p.left = Math.min(Math.round(mw * 0.4), tl.offsetWidth + 20);
      }
      return p;
    }

    if (typeof maplibregl === 'undefined') {
      root.querySelector('#mx-loading').textContent = 'The map library could not load. Use the search box or the site list below; the site panel still works.';
      select(st.site, { fly: false, noFocus: true });
      return;
    }

    WCL.loadMapExtras(db).then(function (ex) {
      if (!document.body.contains(root)) return; // user left the page
      env.profiles = ex.profiles;
      env.context = ex.context;
      if (ex.lenses && ex.lenses.commitment_category) env.lenses = ex.lenses;
      var areas = db.sites.map(function (s) { return WCL.footprintArea(s, env.profiles && env.profiles[s.site_id], env.fpBySite); });
      env.medianArea = G.median(areas);
      env.nWithArea = areas.filter(function (a) { return a > 0; }).length;
      if (st.site && db.siteById[st.site]) select(st.site, { fly: false, noFocus: true });
      else if (st.site) { say('Site ' + st.site + ' was not found in this dataset.'); st.site = ''; syncHash(); renderPanel(); }
      else renderPanel();
      initMap();
    });

    /* ---------- The map ---------- */
    function initMap() {
      var boundary = env.context.county_boundary || db.boundary || null;
      var bounds = boundary && G.bbox(boundary.features.map(function (f) { return f.geometry; }));
      var pts = db.sites.filter(function (s) { return typeof s._lon === 'number'; });
      if (!bounds && pts.length) bounds = G.bbox(pts.map(function (s) { return { type: 'Point', coordinates: [s._lon, s._lat] }; }));

      var opts = { container: 'map', style: STYLE_LIGHT, attributionControl: false, maxPitch: 0, dragRotate: true, pitchWithRotate: false,
        center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, fadeDuration: reducedMotion() ? 0 : 300 };
      if (bounds) { opts.bounds = [[bounds[0], bounds[1]], [bounds[2], bounds[3]]]; opts.fitBoundsOptions = { padding: 30 }; delete opts.center; delete opts.zoom; }
      try {
        map = new maplibregl.Map(opts);
      } catch (e) {
        root.querySelector('#mx-loading').textContent = 'The map could not start in this browser (WebGL may be turned off). Use the search box or the site list below.';
        select(st.site, { fly: false, noFocus: true });
        return;
      }
      var thisMap = map;
      WCL._map = map; // for debugging in the browser console only
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: false, showCompass: true }), 'top-right');
      map.addControl(new FitControl(function () { fitCounty(); }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left');
      map.addControl(new maplibregl.ScaleControl({ unit: 'imperial', maxWidth: 110 }), 'bottom-left');
      map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: CUSTOM_ATTR }), 'bottom-right');
      var layersCtl = new PanelControl('Layers', 'mx-layers', layerPanelHtml);
      map.addControl(layersCtl, 'top-left');
      var legendCtl = new PanelControl('Legend', 'mx-legend', legendHtml, false); // closed by default so the map stays clear
      map.addControl(legendCtl, 'top-left');
      var coordsCtl = new CoordsControl();
      map.addControl(coordsCtl, isNarrow() ? 'top-left' : 'bottom-left'); // phones: keep the bottom free for scale and attribution

      function fitCounty() {
        if (!bounds) return;
        map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: 30, animate: !reducedMotion() });
      }

      /* Basemap with fallback: OpenFreeMap vector -> OSM raster -> plain background. */
      var styleStage = 0, styleReady = false, tileNoteShown = false, baseLayerIds = [];
      function fallback(reason) {
        if (map !== thisMap) return;
        styleStage++;
        var note = root.querySelector('#tile-note');
        if (styleStage === 1) {
          note.textContent = 'The OpenFreeMap basemap could not be loaded (' + reason + '); showing OpenStreetMap raster tiles instead.';
          map.setStyle(STYLE_OSM, { diff: false });
        } else if (styleStage === 2) {
          note.textContent = 'No basemap could be loaded (offline or the tile servers are unavailable). Sites and context layers are still shown on a plain background.';
          map.setStyle(STYLE_NONE, { diff: false });
        }
        armTimeout();
      }
      var styleTimer = null;
      function armTimeout() {
        clearTimeout(styleTimer);
        if (styleStage < 2) styleTimer = setTimeout(function () { if (!styleReady) fallback('timed out'); }, 9000);
      }
      armTimeout();
      map.on('error', function (e) {
        var msg = (e && e.error && e.error.message) || 'error';
        if (!styleReady) { fallback(msg); return; }
        if (!tileNoteShown && styleStage < 2 && /tile|fetch|load|network|Failed/i.test(msg)) {
          tileNoteShown = true;
          root.querySelector('#tile-note').textContent = 'Some basemap tiles could not be loaded. Sites and context layers are still shown.';
        }
      });
      map.on('style.load', function () {
        styleReady = true; clearTimeout(styleTimer);
        baseLayerIds = map.getStyle().layers.map(function (l) { return l.id; });
        addOverlay();
        applyBase();
        var ld = root.querySelector('#mx-loading'); if (ld) ld.hidden = true;
      });
      // A later setStyle (fallback) clears styleReady until it loads.
      var origSetStyle = map.setStyle.bind(map);
      map.setStyle = function (s, o) { styleReady = false; return origSetStyle(s, o); };

      function applyBase() {
        var keep = { background: 1, water: 1, osm: 1, boundary_2: 1, boundary_3: 1 };
        baseLayerIds.forEach(function (id) {
          if (!map.getLayer(id)) return;
          map.setLayoutProperty(id, 'visibility', st.base === 'plain' && !keep[id] ? 'none' : 'visible');
        });
      }

      /* ----- Data prepared for the map ----- */
      function siteProps(s) {
        var isCase = db.decisionsForSite(s.site_id).length > 0;
        return { site_id: s.site_id, kind: isCase ? 'case' : 'cand', conf: s.site_confidence || 'low', label: WCL.siteTitle(db, s),
          has_fp: !!(env.fpBySite[s.site_id] || []).length };
      }
      var sitePts = db.sites.filter(function (s) { return typeof s._lon === 'number'; }).map(function (s) {
        return { type: 'Feature', geometry: { type: 'Point', coordinates: [s._lon, s._lat] }, properties: siteProps(s) };
      });
      var fpFeatures = ((db.footprints && db.footprints.features) || []).filter(function (f) { return f.geometry && db.siteById[f.properties.site_id]; }).map(function (f) {
        var p = siteProps(db.siteById[f.properties.site_id]);
        p.area_m2 = f.properties.area_m2;
        return { type: 'Feature', geometry: f.geometry, properties: p };
      });
      function fc(list) { return { type: 'FeatureCollection', features: list }; }
      function candData() {
        return fc(st.show === 'all' ? sitePts.filter(function (f) { return f.properties.kind === 'cand' && st.conf.indexOf(f.properties.conf) >= 0; }) : []);
      }
      function confFilter() { return ['in', ['get', 'conf'], ['literal', st.conf.slice()]]; } // copy: MapLibre skips setFilter if the (mutated) array looks unchanged
      function fpFilter() { return ['all', confFilter(), st.show === 'all' ? true : ['==', ['get', 'kind'], 'case']]; }

      function addOverlay() {
        var I = icons();
        Object.keys(I).forEach(function (id) {
          if (!map.hasImage(id)) {
            var cv = I[id];
            map.addImage(id, { width: cv.width, height: cv.height, data: cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data }, { pixelRatio: 2 });
          }
        });
        var firstSymbol = (map.getStyle().layers.filter(function (l) { return l.type === 'symbol'; })[0] || {}).id;
        function add(layer, below) { if (!map.getLayer(layer.id)) map.addLayer(layer, below ? firstSymbol : undefined); }
        function src(id, data, extra) { if (!map.getSource(id)) map.addSource(id, Object.assign({ type: 'geojson', data: data }, extra || {})); }

        // Context (below basemap labels).
        var C = env.context;
        if (C.block_groups) {
          src('ctx-block_groups', C.block_groups);
          add({ id: 'ctx-block_groups', type: 'fill', source: 'ctx-block_groups', paint: {
            'fill-color': ['interpolate', ['linear'], ['to-number', ['get', 'density_per_km2'], 0]].concat(DENSITY_STOPS), 'fill-opacity': 0.6 } }, true);
          add({ id: 'ctx-block_groups-line', type: 'line', source: 'ctx-block_groups', minzoom: 10, paint: { 'line-color': '#ffffff', 'line-width': 0.6 } }, true);
        }
        if (C.zoning) {
          src('ctx-zoning', C.zoning);
          var zc = ['match', ['get', 'group']];
          Object.keys(ZONE_COLORS).forEach(function (k) { zc.push(k, ZONE_COLORS[k]); });
          zc.push(ZONE_COLORS.other);
          add({ id: 'ctx-zoning-fill', type: 'fill', source: 'ctx-zoning', paint: { 'fill-color': zc, 'fill-opacity': 0.5 } }, true);
          add({ id: 'ctx-zoning-line', type: 'line', source: 'ctx-zoning', minzoom: 12, paint: { 'line-color': '#9a9a9a', 'line-width': 0.5 } }, true);
        }
        if (C.water_bodies) {
          src('ctx-water_bodies', C.water_bodies);
          add({ id: 'ctx-water_bodies', type: 'fill', source: 'ctx-water_bodies', paint: { 'fill-color': '#a9c5dc', 'fill-outline-color': '#7fa7c6' } }, true);
        }
        if (C.waterways) {
          src('ctx-waterways', C.waterways);
          add({ id: 'ctx-waterways', type: 'line', source: 'ctx-waterways', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#6f9cc2',
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'kind'], 'river', 1.6, 0.7], 15, ['match', ['get', 'kind'], 'river', 4, 2]] } }, true);
        }
        if (C.power_lines) {
          src('ctx-power_lines', C.power_lines);
          add({ id: 'ctx-power_lines', type: 'line', source: 'ctx-power_lines', paint: { 'line-color': '#3d3d3d', 'line-opacity': 0.85,
            'line-width': ['interpolate', ['linear'], ['to-number', ['get', 'voltage_kv'], 0], 0, 0.8, 69, 1, 115, 1.5, 230, 2.3, 500, 3.4] } });
        }
        if (boundary) {
          src('wcl-county', boundary);
          add({ id: 'wcl-county-halo', type: 'line', source: 'wcl-county', paint: { 'line-color': '#ffffff', 'line-width': 4, 'line-opacity': 0.8 } });
          add({ id: 'wcl-county', type: 'line', source: 'wcl-county', paint: { 'line-color': '#4d4d4d', 'line-width': 1.4, 'line-dasharray': [4, 2] } });
        }
        if (C.substations) {
          src('ctx-substations', C.substations);
          add({ id: 'ctx-substations', type: 'symbol', source: 'ctx-substations', layout: { 'icon-image': 'wcl-substation', 'icon-allow-overlap': true,
            'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.75, 14, 1.1] } });
        }
        if (C.schools) {
          src('ctx-schools', C.schools);
          add({ id: 'ctx-schools', type: 'symbol', source: 'ctx-schools', layout: { 'icon-image': 'wcl-school', 'icon-allow-overlap': true,
            'text-field': ['step', ['zoom'], '', 13, ['to-string', ['get', 'name']]], 'text-font': FONT_R, 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true },
            paint: { 'text-color': '#444', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
        }
        if (C.waterways) {
          add({ id: 'ctx-waterways-label', type: 'symbol', source: 'ctx-waterways', minzoom: 12, layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'name']],
            'text-font': FONT_I, 'text-size': 11 }, paint: { 'text-color': '#3f6f96', 'text-halo-color': '#fff', 'text-halo-width': 1.2 } });
        }

        // Subject: footprints, clusters, points, labels.
        src('wcl-fp', fc(fpFeatures));
        add({ id: 'wcl-fp-fill', type: 'fill', source: 'wcl-fp', minzoom: 11.5, filter: fpFilter(), paint: { 'fill-color': ACCENT,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 13, ['case', ['==', ['get', 'kind'], 'case'], 0.5, 0.3]] } });
        [['high', [], 1.6], ['medium', [3, 2], 1.4], ['low', [0.6, 1.8], 1.4]].forEach(function (o) {
          var paint = { 'line-color': ACCENT_DARK, 'line-width': o[2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 13, 1] };
          if (o[1].length) paint['line-dasharray'] = o[1];
          add({ id: 'wcl-fp-line-' + o[0], type: 'line', source: 'wcl-fp', minzoom: 11.5, filter: ['all', fpFilter(), ['==', ['get', 'conf'], o[0]]], paint: paint });
        });
        src('wcl-sel', fc([]));
        add({ id: 'wcl-sel-halo', type: 'line', source: 'wcl-sel', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'line-color': '#fff', 'line-width': 6 } });
        add({ id: 'wcl-sel-line', type: 'line', source: 'wcl-sel', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'line-color': '#111', 'line-width': 2.5 } });

        src('wcl-conn', fc([]));
        add({ id: 'wcl-conn-line', type: 'line', source: 'wcl-conn', filter: ['==', ['geometry-type'], 'LineString'],
          layout: { 'line-cap': 'butt' }, paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2.5, 1.5] } });
        add({ id: 'wcl-conn-target', type: 'symbol', source: 'wcl-conn', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'role'], 'target']],
          layout: { 'icon-image': ['concat', 'wcl-target-', ['get', 'lens']], 'icon-allow-overlap': true } });

        src('wcl-cand', candData(), { cluster: true, clusterMaxZoom: 11, clusterRadius: 38 });
        add({ id: 'wcl-cluster', type: 'circle', source: 'wcl-cand', filter: ['has', 'point_count'], paint: {
          'circle-color': CAND, 'circle-opacity': 0.85, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
          'circle-radius': ['step', ['get', 'point_count'], 11, 10, 14, 30, 18, 80, 22] } });
        add({ id: 'wcl-cluster-count', type: 'symbol', source: 'wcl-cand', filter: ['has', 'point_count'], layout: {
          'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT_B, 'text-size': 11, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
        add({ id: 'wcl-cand-pt', type: 'symbol', source: 'wcl-cand', filter: ['!', ['has', 'point_count']], layout: {
          'icon-image': ['concat', 'wcl-cand-', ['get', 'conf']], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 15, 1.15] } });

        src('wcl-cases', fc(sitePts.filter(function (f) { return f.properties.kind === 'case'; })), { promoteId: 'site_id' });
        add({ id: 'wcl-sel-pt', type: 'circle', source: 'wcl-sel', filter: ['==', ['geometry-type'], 'Point'], paint: {
          'circle-radius': 15, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#111', 'circle-stroke-width': 2.5 } });
        add({ id: 'wcl-case-pt', type: 'symbol', source: 'wcl-cases', filter: confFilter(), layout: {
          'icon-image': ['concat', 'wcl-case-', ['get', 'conf']], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 1, 15, 1.25] } });
        add({ id: 'wcl-case-label', type: 'symbol', source: 'wcl-cases', filter: confFilter(), layout: {
          'text-field': ['get', 'label'], 'text-font': FONT_B, 'text-size': 12.5, 'text-max-width': 12,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.1, 'text-justify': 'auto' },
          paint: { 'text-color': ACCENT, 'text-halo-color': '#fff', 'text-halo-width': 2 } });
        add({ id: 'wcl-conn-label', type: 'symbol', source: 'wcl-conn', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'role'], 'label']], layout: {
          'text-field': ['get', 'text'], 'text-font': FONT_B, 'text-size': 11.5, 'text-allow-overlap': true, 'text-max-width': 14 },
          paint: { 'text-color': '#222', 'text-halo-color': '#fff', 'text-halo-width': 2 } });

        refreshLenses(); updateSelectionLayers();
      }

      applyFilters = function () {
        if (!map.getSource('wcl-cand')) return;
        map.getSource('wcl-cand').setData(candData());
        ['wcl-case-pt', 'wcl-case-label'].forEach(function (id) { map.setFilter(id, confFilter()); });
        map.setFilter('wcl-fp-fill', fpFilter());
        ['high', 'medium', 'low'].forEach(function (c) { map.setFilter('wcl-fp-line-' + c, ['all', fpFilter(), ['==', ['get', 'conf'], c]]); });
        legendCtl.refresh();
      };

      refreshLenses = function () {
        CTX.forEach(function (c) {
          (CTX_LAYERS[c.id] || []).forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', layerOn[c.id] ? 'visible' : 'none'); });
        });
        ['wcl-county', 'wcl-county-halo'].forEach(function (id) { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', countyOn ? 'visible' : 'none'); });
        drawConnectors();
        layersCtl.refresh(); legendCtl.refresh();
      };

      function drawConnectors() {
        var srcC = map.getSource('wcl-conn');
        if (!srcC) return;
        var feats = [];
        var s = db.siteById[st.site];
        var prof = s && env.profiles && env.profiles[s.site_id];
        if (s && prof && prof.context) {
          var geoms = siteGeoms(s);
          var polys = geoms.filter(function (g) { return g.type !== 'Point'; });
          st.lenses.forEach(function (k) {
            LENS_CONNECT[k].forEach(function (key) {
              var v = prof.context[key];
              if (!v || !Array.isArray(v.lonlat) || typeof v.distance_m !== 'number') return;
              var from = polys.length ? G.nearestOnPolygons(polys, v.lonlat) : (geoms[0] && geoms[0].coordinates);
              if (!from) return;
              var color = WCL.LENS_COLORS[k];
              feats.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [from, v.lonlat] }, properties: { color: color, lens: k } });
              feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: v.lonlat }, properties: { role: 'target', lens: k } });
              feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [(from[0] + v.lonlat[0]) / 2, (from[1] + v.lonlat[1]) / 2] },
                properties: { role: 'label', text: CONNECT_LABEL[key] + '\n' + G.distShort(v.distance_m) } });
            });
          });
        }
        srcC.setData(fc(feats));
        hasConnectors = feats.length > 0;
      }
      var hasConnectors = false;

      updateSelectionLayers = function () {
        var srcS = map.getSource('wcl-sel');
        if (!srcS) return;
        var s = db.siteById[st.site];
        var feats = [];
        if (s) {
          (env.fpBySite[s.site_id] || []).forEach(function (f) { feats.push({ type: 'Feature', geometry: f.geometry, properties: {} }); });
          if (typeof s._lon === 'number') feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [s._lon, s._lat] }, properties: {} });
        }
        srcS.setData(fc(feats));
        drawConnectors();
        legendCtl.refresh();
      };

      flyToSite = function (s) {
        var geoms = siteGeoms(s);
        // Include the connector targets of the active lenses, so the lines are in view.
        var prof = env.profiles && env.profiles[s.site_id];
        if (prof && prof.context) {
          st.lenses.forEach(function (k) {
            LENS_CONNECT[k].forEach(function (key) {
              var v = prof.context[key];
              if (v && Array.isArray(v.lonlat) && typeof v.distance_m === 'number' && v.distance_m <= 5000) geoms = geoms.concat([{ type: 'Point', coordinates: v.lonlat }]);
            });
          });
        }
        var b = G.bbox(geoms);
        if (!b) return;
        var anim = !reducedMotion();
        var pad = mapPadding(70);
        if (b[0] === b[2] && b[1] === b[3]) {
          var o = { center: [b[0], b[1]], zoom: Math.max(map.getZoom(), 14.5), padding: pad };
          if (anim) map.flyTo(Object.assign(o, { duration: 1200, essential: false })); else map.jumpTo(o);
        } else {
          map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad, maxZoom: 15, animate: anim, duration: 1200 });
        }
      };

      /* ----- Hover tooltips and clicks ----- */
      var tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'mx-tip', maxWidth: '260px', offset: 10 });
      var HOVER = ['wcl-case-pt', 'wcl-cand-pt', 'wcl-cluster', 'wcl-fp-fill', 'ctx-substations', 'ctx-schools', 'ctx-power_lines', 'ctx-waterways', 'ctx-water_bodies', 'ctx-zoning-fill', 'ctx-block_groups'];
      function hoverLayers() { return HOVER.filter(function (id) { return map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'; }); }
      function tipHtml(f) {
        var p = f.properties, L = f.layer.id;
        if (L === 'wcl-cluster') return '<strong>' + esc(p.point_count) + ' candidate sites</strong><br>Click to zoom in';
        if (L === 'wcl-case-pt' || L === 'wcl-cand-pt' || L === 'wcl-fp-fill') {
          var s = db.siteById[p.site_id];
          var n = db.decisionsForSite(p.site_id).length;
          return '<strong>' + esc(WCL.siteTitle(db, s)) + '</strong><br>' + (n ? esc(WCL.plural(n, 'decision')) + ' recorded' : 'Candidate site, no decisions coded') +
            '<br>' + esc(WCL.label(s.site_confidence || 'not recorded')) + ' confidence' + (L === 'wcl-fp-fill' && p.area_m2 ? '<br>This building: ' + esc(G.n0(p.area_m2)) + ' m²' : '') + '<br><span class="muted">Click for details</span>';
        }
        if (L === 'ctx-substations') return '<strong>Substation</strong><br>' + esc(p.name || 'Name not recorded') + '<br>' + (p.voltage_kv ? esc(p.voltage_kv) + ' kV' : 'Voltage not recorded');
        if (L === 'ctx-schools') return '<strong>School</strong><br>' + esc(p.name || 'Name not recorded');
        if (L === 'ctx-power_lines') return '<strong>Power line</strong><br>' + (p.voltage_kv ? esc(p.voltage_kv) + ' kV' : 'Voltage not recorded') + (p.operator ? '<br>' + esc(p.operator) : '');
        if (L === 'ctx-waterways' || L === 'ctx-water_bodies') return '<strong>' + esc(p.name || 'Unnamed') + '</strong><br>' + esc(WCL.label(p.kind || 'water'));
        if (L === 'ctx-zoning-fill') return '<strong>Zoning: ' + esc(p.district || '?') + '</strong><br>' + esc(p.description || '') + '<br>Group: ' + esc(p.group || 'not recorded');
        if (L === 'ctx-block_groups') return '<strong>2020 block group</strong><br>' + esc(G.n0(p.population || 0)) + ' people · ' + esc(G.n0(p.density_per_km2 || 0)) + ' per km²';
        return '';
      }
      var lastTipKey = null;
      map.on('mousemove', function (e) {
        coordsCtl.update(e.lngLat);
        var hl = hoverLayers();
        var fs = hl.length ? map.queryRenderedFeatures(e.point, { layers: hl }) : [];
        // Sites first, then context.
        fs.sort(function (a, b) { return HOVER.indexOf(a.layer.id) - HOVER.indexOf(b.layer.id); });
        var f = fs[0];
        map.getCanvas().style.cursor = f && /^wcl-/.test(f.layer.id) ? 'pointer' : '';
        if (!f) { tip.remove(); lastTipKey = null; return; }
        var key = f.layer.id + ':' + (f.properties.site_id || f.properties.osm_id || f.properties.geoid || f.properties.district || f.id || '');
        if (key !== lastTipKey) { tip.setHTML(tipHtml(f)); lastTipKey = key; }
        tip.setLngLat(e.lngLat);
        if (!tip.isOpen()) tip.addTo(map);
      });
      map.getCanvas().addEventListener('mouseleave', function () { tip.remove(); lastTipKey = null; coordsCtl.update(map.getCenter(), true); });
      map.on('moveend', function () { if (!lastTipKey) coordsCtl.update(map.getCenter(), true); });
      map.on('click', function (e) {
        var layers = ['wcl-case-pt', 'wcl-cand-pt', 'wcl-fp-fill', 'wcl-cluster'].filter(function (id) { return map.getLayer(id); });
        var pad = 4;
        var fs = map.queryRenderedFeatures([[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]], { layers: layers });
        fs.sort(function (a, b) { return layers.indexOf(a.layer.id) - layers.indexOf(b.layer.id); });
        var f = fs[0];
        if (!f) return;
        tip.remove(); lastTipKey = null;
        if (f.layer.id === 'wcl-cluster') {
          map.getSource('wcl-cand').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) {
            map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2, duration: reducedMotion() ? 0 : 500 });
          });
          return;
        }
        returnFocus = map.getCanvas();
        select(f.properties.site_id, { keepFocus: true, fly: f.layer.id !== 'wcl-fp-fill' || map.getZoom() < 14 });
      });

      /* ----- Layer control and legend content ----- */
      function layerPanelHtml() {
        var h = '<fieldset><legend>Data centers</legend><p class="small muted">Always shown. Use the chips above the map to filter.</p>' +
          '<label class="check"><input type="checkbox" data-county' + (countyOn ? ' checked' : '') + (boundary ? '' : ' disabled') + '> County boundary' + (boundary ? '' : ' (not available)') + '</label></fieldset>';
        WCL.LENS_ORDER.forEach(function (k) {
          h += '<fieldset><legend>' + WCL.lensDot(k) + esc(env.lenses.lenses ? env.lenses.lenses[k].label : k) + ' lens</legend>';
          CTX.filter(function (c) { return c.lens === k; }).forEach(function (c) {
            var have = !!env.context[c.id];
            h += '<label class="check' + (have ? '' : ' is-off') + '"><input type="checkbox" data-layer="' + c.id + '"' + (layerOn[c.id] && have ? ' checked' : '') + (have ? '' : ' disabled') + '> ' +
              esc(c.label) + (have ? '' : ' <span class="muted">(not available yet)</span>') + '</label>';
          });
          if (k === 'land') h += '<p class="small muted">Building footprints are always shown when zoomed in.</p>';
          h += '</fieldset>';
        });
        h += '<fieldset><legend>Basemap</legend>' +
          '<label class="check"><input type="radio" name="mx-base" value="light"' + (st.base === 'light' ? ' checked' : '') + '> Light (streets and labels)</label>' +
          '<label class="check"><input type="radio" name="mx-base" value="plain"' + (st.base === 'plain' ? ' checked' : '') + '> Plain (no streets or labels)</label></fieldset>';
        return h;
      }
      layersCtl.onBind = function (body) {
        Array.prototype.forEach.call(body.querySelectorAll('input[data-layer]'), function (inp) {
          inp.addEventListener('change', function () {
            var id = inp.getAttribute('data-layer'), c = CTX.filter(function (x) { return x.id === id; })[0];
            layerOn[id] = inp.checked;
            var anyOn = CTX.some(function (x) { return x.lens === c.lens && layerOn[x.id] && env.context[x.id]; });
            var i = st.lenses.indexOf(c.lens);
            if (anyOn && i < 0) st.lenses.push(c.lens);
            if (!anyOn && i >= 0) st.lenses.splice(i, 1);
            syncChips(); refreshLenses(); syncHash();
          });
        });
        var cb = body.querySelector('input[data-county]');
        if (cb) cb.addEventListener('change', function () { countyOn = cb.checked; refreshLenses(); });
        Array.prototype.forEach.call(body.querySelectorAll('input[name="mx-base"]'), function (r) {
          r.addEventListener('change', function () { st.base = r.value; applyBase(); syncHash(); });
        });
      };

      function legendHtml() {
        var rows = [];
        function row(sym, text) { rows.push('<li><span class="lg-sym">' + sym + '</span><span>' + text + '</span></li>'); }
        rows.push('<li class="lg-h">Data center sites</li>');
        row(iconImg('wcl-case-high', ''), 'Site with recorded decisions (labelled)');
        if (st.show === 'all') {
          row(iconImg('wcl-cand-high', ''), 'Other candidate site from open data');
          row('<span class="lg-cluster" aria-hidden="true">12</span>', 'Group of candidate sites (click to zoom)');
        }
        row('<span class="lg-fp" aria-hidden="true"></span>', 'Building footprint (zoom in)');
        rows.push('<li class="lg-h">Confidence (outline)</li>');
        ['high', 'medium', 'low'].filter(function (c) { return st.conf.indexOf(c) >= 0; }).forEach(function (c) {
          row(iconImg('wcl-case-' + c, '') + '<span class="lg-line conf-' + c + '" aria-hidden="true"></span>',
            { high: 'High: solid outline', medium: 'Medium: dashed outline', low: 'Low: dotted outline, lighter fill' }[c]);
        });
        if (st.site) row('<span class="lg-sel" aria-hidden="true"></span>', 'Selected site');
        if (boundary && countyOn) row('<span class="lg-county" aria-hidden="true"></span>', 'County boundary');
        var C = env.context;
        if (layerOn.zoning && C.zoning) {
          rows.push('<li class="lg-h">' + WCL.lensDot('land') + 'Zoning (group)</li>');
          Object.keys(ZONE_COLORS).forEach(function (k) { row('<span class="lg-box" style="background:' + ZONE_COLORS[k] + '"></span>', esc(WCL.label(k))); });
        }
        if ((layerOn.waterways && C.waterways) || (layerOn.water_bodies && C.water_bodies)) {
          rows.push('<li class="lg-h">' + WCL.lensDot('water') + 'Water</li>');
          if (layerOn.waterways && C.waterways) row('<span class="lg-line" style="border-top:2.5px solid #6f9cc2"></span>', 'River or stream (wider = river)');
          if (layerOn.water_bodies && C.water_bodies) row('<span class="lg-box" style="background:#a9c5dc;border-color:#7fa7c6"></span>', 'Lake or pond');
        }
        if ((layerOn.power_lines && C.power_lines) || (layerOn.substations && C.substations)) {
          rows.push('<li class="lg-h">' + WCL.lensDot('energy') + 'Energy</li>');
          if (layerOn.power_lines && C.power_lines) {
            row('<span class="lg-line" style="border-top:1px solid #3d3d3d"></span>', 'Power line, up to 115 kV or not recorded');
            row('<span class="lg-line" style="border-top:2.3px solid #3d3d3d"></span>', 'Power line, 230 kV');
            row('<span class="lg-line" style="border-top:3.4px solid #3d3d3d"></span>', 'Power line, 500 kV');
          }
          if (layerOn.substations && C.substations) row(iconImg('wcl-substation', ''), 'Substation');
        }
        if ((layerOn.block_groups && C.block_groups) || (layerOn.schools && C.schools)) {
          rows.push('<li class="lg-h">' + WCL.lensDot('community') + 'Community</li>');
          if (layerOn.block_groups && C.block_groups) {
            row('<span class="lg-ramp" aria-hidden="true">' + [0, 2, 4, 6, 8].map(function (i) { return '<span style="background:' + DENSITY_STOPS[i + 1] + '"></span>'; }).join('') + '</span>',
              'People per km² (2020): 0 · 100 · 500 · 1,500 · 4,000+');
          }
          if (layerOn.schools && C.schools) row(iconImg('wcl-school', ''), 'School');
        }
        if (hasConnectors) row('<span class="lg-line" style="border-top:2px dashed #4a4a4a"></span>', 'Straight-line distance to the nearest feature (colour = lens)');
        if (st.lenses.length && !Object.keys(C).filter(function (k) { return k !== 'county_boundary'; }).length) rows.push('<li class="small muted">Context data not available yet.</li>');
        return '<ul class="lg">' + rows.join('') + '</ul>';
      }

      // Initial selection from the URL: the panel is already filled; move the map once a style is ready.
      var firstStyle = true;
      map.on('style.load', function () {
        if (!firstStyle) return;
        firstStyle = false;
        var s = db.siteById[st.site];
        if (s) flyToSite(s);
      });
    }
  };

  /* ---------- Small custom controls ---------- */
  function FitControl(onClick) { this.onClick = onClick; }
  FitControl.prototype.onAdd = function () {
    var d = document.createElement('div');
    d.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    d.innerHTML = '<button type="button" class="mx-fit" title="Fit map to the county" aria-label="Fit map to the county">' +
      '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" fill="none" stroke="#333" stroke-width="1.6"/></svg></button>';
    d.firstChild.addEventListener('click', this.onClick);
    this.el = d; return d;
  };
  FitControl.prototype.onRemove = function () { this.el.remove(); };

  function CoordsControl() {}
  CoordsControl.prototype.onAdd = function (m) {
    var d = document.createElement('div');
    d.className = 'maplibregl-ctrl mx-coords';
    d.setAttribute('aria-hidden', 'true'); // visual readout only; it changes on every mouse move
    this.el = d; this.map = m;
    var self = this;
    setTimeout(function () { self.update(m.getCenter(), true); }, 0);
    return d;
  };
  CoordsControl.prototype.update = function (ll, isCenter) {
    if (!this.el) return;
    var u = G.toUtm(ll.lng, ll.lat, 18);
    this.el.innerHTML = '<span class="mx-coords-k">' + (isCenter ? 'Map centre' : 'Cursor') + '</span> ' + esc(G.lonLatText(ll.lng, ll.lat)) +
      '<br><span class="mx-coords-k">UTM 18N</span> E ' + esc(G.n0(u.e)) + ' m · N ' + esc(G.n0(u.n)) + ' m';
  };
  CoordsControl.prototype.onRemove = function () { this.el.remove(); };

  // A small collapsible panel inside the map (used for "Layers" and "Legend").
  var panelSeq = 0;
  function PanelControl(title, cls, render, open) { this.title = title; this.cls = cls; this.render = render; this.open = !!open; this.onBind = null; }
  PanelControl.prototype.onAdd = function () {
    var id = 'mx-pc-' + (++panelSeq), self = this;
    var d = document.createElement('div');
    d.className = 'maplibregl-ctrl mx-pc ' + this.cls;
    d.innerHTML = '<button type="button" class="mx-pc-btn" aria-expanded="' + this.open + '" aria-controls="' + id + '">' + esc(this.title) + '</button>' +
      '<div class="mx-pc-body" id="' + id + '"' + (this.open ? '' : ' hidden') + '></div>';
    this.el = d; this.body = d.querySelector('.mx-pc-body');
    var btn = d.querySelector('button');
    btn.addEventListener('click', function () {
      self.open = !self.open; btn.setAttribute('aria-expanded', String(self.open)); self.body.hidden = !self.open; if (self.open) self.refresh();
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && self.open) { e.stopPropagation(); btn.click(); btn.focus(); } });
    return d;
  };
  PanelControl.prototype.refresh = function () {
    if (!this.body || !this.open) return;
    var focusedKey = document.activeElement && this.body.contains(document.activeElement) ?
      (document.activeElement.getAttribute('data-layer') || document.activeElement.value || (document.activeElement.hasAttribute('data-county') ? 'county' : null)) : null;
    this.body.innerHTML = this.render();
    if (this.onBind) this.onBind(this.body);
    if (focusedKey) {
      var el = this.body.querySelector('[data-layer="' + focusedKey + '"]') || this.body.querySelector('input[value="' + focusedKey + '"]') || (focusedKey === 'county' && this.body.querySelector('[data-county]'));
      if (el) el.focus();
    }
  };
  PanelControl.prototype.onRemove = function () { this.el.remove(); };

  function siteTable(db, sites) {
    if (!sites.length) return '<p class="muted">No sites to show.</p>';
    var rows = sites.slice().sort(function (a, b) {
      var an = db.decisionsForSite(a.site_id).length ? 0 : 1, bn = db.decisionsForSite(b.site_id).length ? 0 : 1;
      return an - bn || String(WCL.siteTitle(db, a)).localeCompare(String(WCL.siteTitle(db, b)));
    }).map(function (s) {
      var n = db.decisionsForSite(s.site_id).length;
      var a = db.appBySite[s.site_id];
      return '<tr>' +
        '<td><a href="#/site/' + encodeURIComponent(s.site_id) + '">' + show(s.site_name || s.site_id) + '</a></td>' +
        '<td>' + (a ? '<a href="#/case/' + encodeURIComponent(a.application_key) + '">' + show(a.application_name) + '</a>' : '<span class="muted">None coded yet</span>') + '</td>' +
        '<td class="num">' + n + '</td>' +
        '<td>' + WCL.labelHtml(s.site_confidence) + '</td>' +
        '<td>' + (typeof s._lat === 'number' ? '<button type="button" class="link-like" data-show-site="' + esc(s.site_id) + '" aria-label="Show ' + esc(s.site_name || s.site_id) + ' on the map">Show on map</button>' : '<span class="missing">No coordinates</span>') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="table-wrap"><table class="data"><caption class="visually-hidden">All candidate sites</caption><thead><tr>' +
      '<th scope="col">Site</th><th scope="col">Case</th><th scope="col" class="num">Decisions</th><th scope="col">Confidence</th><th scope="col"><span class="visually-hidden">Map</span></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
})();
