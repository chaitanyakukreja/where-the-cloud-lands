/* Loads the exported data files and builds lookups.
   Real data:   dashboard/data/          (written by the exporter in src/build/)
   Sample data: ?sample=1 loads ../tests/fixtures/dashboard_sample/ (development only; needs the
                server started from the repo root, see dashboard/README.md). */
(function () {
  'use strict';
  var WCL = window.WCL;

  var SAMPLE = new URLSearchParams(location.search).get('sample') === '1';
  WCL.SAMPLE = SAMPLE;
  WCL.DATA_BASE = SAMPLE ? '../tests/fixtures/dashboard_sample/' : 'data/';
  WCL.DOWNLOAD_BASE = SAMPLE ? '../tests/fixtures/dashboard_sample/downloads/' : 'downloads/';

  function getJson(name, optional) {
    return fetch(WCL.DATA_BASE + name, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) {
        if (optional) return null;
        throw new Error(name + ' (HTTP ' + r.status + ')');
      }
      return r.json();
    }, function (err) {
      if (optional) return null;
      throw new Error(name + ' (' + err.message + ')');
    });
  }

  WCL.load = function () {
    return getJson('meta.json', true).then(function (meta) {
      meta = meta || {};
      // The county outline is optional. Only ask for it when it is known to exist
      // (the sample has one; real data lists it in meta.json "files"), so no 404 is logged.
      var hasBoundary = SAMPLE || (Array.isArray(meta.files) && meta.files.indexOf('county_boundary.geojson') >= 0);
      return Promise.all([
        getJson('sites.geojson'),
        getJson('decisions.json'),
        getJson('policies.json', true),
        meta,
        getJson('footprints.geojson', true),
        hasBoundary ? getJson('county_boundary.geojson', true) : null,
        getJson('applications.json', true)
      ]);
    }).then(function (res) {
      var sitesFc = res[0] || { features: [] };
      var db = {
        sitesFc: sitesFc,
        sites: [],
        siteById: {},
        decisions: Array.isArray(res[1]) ? res[1] : [],
        decisionById: {},
        policies: Array.isArray(res[2]) ? res[2] : [],
        meta: res[3] || {},
        footprints: res[4],
        boundary: res[5],
        applications: Array.isArray(res[6]) ? res[6] : [],
        appByKey: {},
        appBySite: {}
      };

      (sitesFc.features || []).forEach(function (f) {
        var p = Object.assign({}, f.properties || {});
        if (f.geometry && f.geometry.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
          p._lon = f.geometry.coordinates[0];
          p._lat = f.geometry.coordinates[1];
        } else if (typeof p.lat === 'number' && typeof p.lon === 'number') {
          p._lat = p.lat; p._lon = p.lon;
        }
        p._decisionIds = {};
        (p.decision_ids || []).forEach(function (id) { p._decisionIds[id] = true; });
        db.sites.push(p);
        db.siteById[p.site_id] = p;
      });

      db.decisions.forEach(function (d) {
        db.decisionById[d.decision_id] = d;
        d._siteIds = {};
        (d.site_ids || []).forEach(function (id) { d._siteIds[id] = true; });
        d._year = WCL.year(d.decision_date);
        d.commitments = Array.isArray(d.commitments) ? d.commitments : [];
        d.public_voice = Array.isArray(d.public_voice) ? d.public_voice : [];
      });

      // Make the site <-> decision link symmetric, whichever side the exporter filled in.
      db.sites.forEach(function (s) {
        Object.keys(s._decisionIds).forEach(function (id) {
          if (db.decisionById[id]) db.decisionById[id]._siteIds[s.site_id] = true;
        });
      });
      db.decisions.forEach(function (d) {
        Object.keys(d._siteIds).forEach(function (sid) {
          if (db.siteById[sid]) db.siteById[sid]._decisionIds[d.decision_id] = true;
        });
      });

      db.decisionsForSite = function (siteId) {
        var s = db.siteById[siteId];
        if (!s) return [];
        return Object.keys(s._decisionIds).map(function (id) { return db.decisionById[id]; }).filter(Boolean);
      };

      // Cases (applications): link both ways to decisions and sites.
      db.applications.forEach(function (a) {
        a.decision_ids = Array.isArray(a.decision_ids) ? a.decision_ids.filter(function (id) { return db.decisionById[id]; }) : [];
        a.case_numbers = Array.isArray(a.case_numbers) ? a.case_numbers : [];
        db.appByKey[a.application_key] = a;
        a.decision_ids.forEach(function (id) { db.decisionById[id]._app = a; });
        if (a.site_id && db.siteById[a.site_id]) db.appBySite[a.site_id] = a;
      });
      db.applications.sort(function (x, y) {
        return String(y.last_date || '').localeCompare(String(x.last_date || '')) ||
          String(x.application_name || '').localeCompare(String(y.application_name || ''));
      });
      db.decisionsForApp = function (a) {
        return a.decision_ids.map(function (id) { return db.decisionById[id]; }).sort(function (x, y) {
          return String(x.decision_date || '9999').localeCompare(String(y.decision_date || '9999')) ||
            String(x.decision_id).localeCompare(String(y.decision_id));
        });
      };

      WCL.db = db;
      return db;
    });
  };

  /* Extra files for the Map explorer (docs/10_map_explorer_contract.md): site_profiles.json,
     lenses.json and context/*.geojson. All optional. They are only requested when meta.json says
     they exist (a non-empty "context_sources" list, or names in "files"), so a release without them
     logs no 404s and the map shows "Context data not available yet". Loaded once, then cached. */
  WCL.CONTEXT_LAYERS = ['county_boundary', 'power_lines', 'substations', 'waterways', 'water_bodies', 'zoning', 'schools', 'block_groups'];
  WCL.loadMapExtras = function (db) {
    if (db._extras) return db._extras;
    var meta = db.meta || {};
    var files = Array.isArray(meta.files) ? meta.files : [];
    var ctxOn = Array.isArray(meta.context_sources) && meta.context_sources.length > 0;
    function want(name) { return ctxOn || files.indexOf(name) >= 0; }
    var jobs = [
      want('site_profiles.json') ? getJson('site_profiles.json', true) : null,
      want('lenses.json') ? getJson('lenses.json', true) : null
    ].concat(WCL.CONTEXT_LAYERS.map(function (name) {
      return want('context/' + name + '.geojson') ? getJson('context/' + name + '.geojson', true) : null;
    }));
    db._extras = Promise.all(jobs).then(function (res) {
      var ctx = {};
      WCL.CONTEXT_LAYERS.forEach(function (name, i) {
        var fc = res[2 + i];
        if (fc && Array.isArray(fc.features) && fc.features.length) ctx[name] = fc;
      });
      var profiles = res[0] && typeof res[0] === 'object' ? res[0] : null;
      return { profiles: profiles, lenses: res[1] || null, context: ctx };
    }, function () { return { profiles: null, lenses: null, context: {} }; });
    return db._extras;
  };
})();
