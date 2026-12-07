/* Small geometry helpers for the map explorer (no library needed).
   - UTM zone 18N (EPSG:32618) from WGS 84 longitude/latitude, for the cursor readout.
   - Unit formatting for distances (m / ft) and areas (m², ft², acres).
   - Nearest point on a polygon outline, so connector lines start at the building edge. */
(function () {
  'use strict';
  var WCL = window.WCL;
  var G = (WCL.geo = {});

  /* WGS 84 -> UTM (transverse Mercator), standard series expansion (Snyder 1987, USGS PP 1395, pp. 61-64).
     Accurate to well under a metre inside a zone, which is plenty for a readout. */
  var A = 6378137, F = 1 / 298.257223563, K0 = 0.9996;
  var E2 = F * (2 - F), EP2 = E2 / (1 - E2);
  G.toUtm = function (lon, lat, zone) {
    zone = zone || 18;
    var lon0 = (zone - 1) * 6 - 180 + 3;
    var phi = lat * Math.PI / 180, lam = (lon - lon0) * Math.PI / 180;
    var s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi);
    var N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * c * c, Aa = c * lam;
    var e4 = E2 * E2, e6 = e4 * E2;
    var M = A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi -
      (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi) +
      (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) -
      (35 * e6 / 3072) * Math.sin(6 * phi));
    var x = K0 * N * (Aa + (1 - T + C) * Math.pow(Aa, 3) / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * Math.pow(Aa, 5) / 120) + 500000;
    var y = K0 * (M + N * t * (Aa * Aa / 2 + (5 - T + 9 * C + 4 * C * C) * Math.pow(Aa, 4) / 24 +
      (61 - 58 * T + T * T + 600 * C - 330 * EP2) * Math.pow(Aa, 6) / 720));
    if (lat < 0) y += 10000000;
    return { e: x, n: y, zone: zone };
  };

  var nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  G.n0 = function (v) { return nf0.format(v); };
  G.n1 = function (v) { return nf1.format(v); };
  G.n2 = function (v) { return nf2.format(v); };

  // 640 -> "640 m (2,100 ft)". Distances in the data are already rounded to 10 m.
  G.dist = function (m) {
    if (typeof m !== 'number' || isNaN(m)) return null;
    var ft = Math.round(m * 3.28084 / 10) * 10;
    return nf0.format(m) + ' m (' + nf0.format(ft) + ' ft)';
  };
  G.distShort = function (m) {
    var ft = Math.round(m * 3.28084 / 10) * 10;
    return nf0.format(m) + ' m · ' + nf0.format(ft) + ' ft';
  };
  G.SQFT_PER_M2 = 10.7639104;
  G.M2_PER_ACRE = 4046.8564224;
  G.area = function (m2) {
    return nf0.format(m2) + ' m² · ' + nf0.format(m2 * G.SQFT_PER_M2) + ' ft² · ' + nf2.format(m2 / G.M2_PER_ACRE) + ' acres';
  };

  G.lonLatText = function (lon, lat) {
    return Math.abs(lat).toFixed(5) + '° ' + (lat >= 0 ? 'N' : 'S') + ', ' + Math.abs(lon).toFixed(5) + '° ' + (lon >= 0 ? 'E' : 'W');
  };

  G.median = function (arr) {
    var a = arr.filter(function (v) { return typeof v === 'number' && v > 0; }).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    var m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };

  // Every outer/inner ring of a Polygon or MultiPolygon geometry.
  function rings(geom) {
    if (!geom) return [];
    if (geom.type === 'Polygon') return geom.coordinates;
    if (geom.type === 'MultiPolygon') return [].concat.apply([], geom.coordinates);
    return [];
  }
  G.bbox = function (geoms) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    geoms.forEach(function (g) {
      var pts = g.type === 'Point' ? [g.coordinates] : [].concat.apply([], rings(g));
      if (g.type === 'LineString') pts = g.coordinates;
      pts.forEach(function (p) {
        if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1];
        if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1];
      });
    });
    return isFinite(b[0]) ? b : null;
  };

  /* Nearest point on the outlines of some polygons to a target lon/lat, using a local flat
     approximation (fine over a few km; only used to draw where a connector starts). */
  G.nearestOnPolygons = function (geoms, target) {
    var lat0 = target[1] * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
    function xy(p) { return [(p[0] - target[0]) * kx, (p[1] - target[1]) * ky]; }
    var best = null, bestD = Infinity;
    geoms.forEach(function (g) {
      rings(g).forEach(function (ring) {
        for (var i = 0; i + 1 < ring.length; i++) {
          var a = xy(ring[i]), b = xy(ring[i + 1]);
          var dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
          var t = len ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len)) : 0;
          var px = a[0] + t * dx, py = a[1] + t * dy, d = px * px + py * py;
          if (d < bestD) { bestD = d; best = [target[0] + px / kx, target[1] + py / ky]; }
        }
      });
    });
    return best;
  };
})();
