/* Router: #/ (overview), #/cases, #/case/<application_key>, #/map, #/site/<site_id>,
   #/decisions, #/rules, #/download, #/methods (alias #/about) */
(function () {
  'use strict';
  var WCL = window.WCL;
  var main = document.getElementById('main');
  var lastPage = null;

  if (WCL.SAMPLE) {
    document.getElementById('sample-banner').hidden = false;
    // Keep ?sample=1 on every internal link (hash links keep the query string automatically).
  }

  function setNav(page) {
    Array.prototype.forEach.call(document.querySelectorAll('.main-nav a'), function (a) {
      if (a.getAttribute('data-route') === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function route(db) {
    var r = WCL.parseHash();
    var page = r.segs[0] || 'overview';
    if (page === 'about') page = 'methods';
    var known = { overview: 1, cases: 1, 'case': 1, map: 1, decisions: 1, site: 1, rules: 1, download: 1, methods: 1 };
    if (!known[page]) page = 'notfound';
    setNav({ site: 'map', 'case': 'cases' }[page] || page);

    // Free the map (WebGL) when leaving the Map page; the map page uses the full width.
    if (page !== 'map' && WCL.mapCleanup) WCL.mapCleanup();
    main.classList.toggle('page-map', page === 'map');

    try {
      if (page === 'overview') WCL.renderOverview(main, db);
      else if (page === 'cases') WCL.renderCases(main, db);
      else if (page === 'case') WCL.renderCase(main, db, r.segs[1] || '', r.params);
      else if (page === 'rules') WCL.renderRules(main, db, r.params);
      else if (page === 'map') WCL.renderMap(main, db, r.params);
      else if (page === 'decisions') WCL.renderDecisions(main, db, r.params);
      else if (page === 'site') WCL.renderSite(main, db, r.segs[1] || '');
      else if (page === 'download') WCL.renderDownload(main, db);
      else if (page === 'methods') WCL.renderMethods(main, db);
      else {
        WCL.setTitle('Page not found');
        main.innerHTML = '<h1>Page not found</h1><p><a href="#/">Go to the overview</a>.</p>';
      }
    } catch (e) {
      console.error(e);
      main.innerHTML = '<h1>Something went wrong</h1><p class="notice error">This page could not be shown: ' + WCL.esc(e.message) + '</p>';
    }

    // Move focus to the content when the page changes (helps keyboard and screen-reader users).
    var key = page + '/' + (r.segs[1] || '');
    // Deep links to one item on a page (?d=<decision_id> on a case page, ?p=<policy_id> on County rules).
    var target = r.params.get('d') || r.params.get('p');
    var el = target && document.getElementById(target);
    if (el) {
      el.classList.add('target');
      setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 0);
      lastPage = key;
      return;
    }
    if (lastPage !== null && lastPage !== key) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    lastPage = key;
  }

  function footer(db) {
    var m = db.meta || {};
    var el = document.getElementById('footer-meta');
    el.textContent = (WCL.SAMPLE ? 'Showing SAMPLE data. ' : '') + 'Data last updated: ' + (m.generated_at || WCL.MISSING) + '.';
  }

  WCL.load().then(function (db) {
    footer(db);
    window.addEventListener('hashchange', function () { route(db); });
    route(db);
  }, function (err) {
    // Still show every page (About & methods is useful on its own), with an explanation at the top.
    console.warn('Data could not be loaded:', err);
    var empty = { sites: [], siteById: {}, decisions: [], decisionById: {}, policies: [], meta: {},
      applications: [], appByKey: {}, appBySite: {},
      decisionsForSite: function () { return []; }, decisionsForApp: function () { return []; } };
    var notice = '<div class="notice error" role="alert"><p><strong>Data not available yet.</strong> The dashboard could not load its data files (' + WCL.esc(err.message) + ').</p>' +
      '<p>Possible reasons: the exporter has not yet written <code>dashboard/data/</code>, or the page was opened directly as a file. ' +
      'Serve the folder over HTTP instead, for example <code>python3 -m http.server 8000</code> from the <code>dashboard/</code> folder, then open <code>http://localhost:8000/</code>. ' +
      'See <code>dashboard/README.md</code>.</p></div>';
    footer(empty);
    function show() { route(empty); main.insertAdjacentHTML('afterbegin', notice); }
    window.addEventListener('hashchange', show);
    show();
  });
})();
