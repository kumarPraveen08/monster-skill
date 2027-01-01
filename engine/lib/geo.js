// Map helpers shared by the 2D map and the globe. Pure functions, no browser needed.
const RAD = Math.PI / 180;
export const MAX_LAT = 85;

/** Web Mercator in radians: x is longitude, y grows northwards. */
export function mercator(lon, lat) {
  const la = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD;
  return [lon * RAD, Math.log(Math.tan(Math.PI / 4 + la / 2))];
}

/**
 * Point on the globe for a longitude and latitude, matching three.js sphere texture
 * coordinates: y up, longitude 0 along +x, longitude 90 east along -z.
 */
export function toVector(lon, lat, r = 1) {
  const la = lat * RAD;
  const lo = lon * RAD;
  return [r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo)];
}

export function toLonLat([x, y, z]) {
  const r = Math.hypot(x, y, z) || 1;
  return [Math.atan2(-z, x) / RAD, Math.asin(y / r) / RAD];
}

/** Angle in radians between two stops. */
export function angleBetween(a, b) {
  const [ax, ay, az] = toVector(a.lon, a.lat);
  const [bx, by, bz] = toVector(b.lon, b.lat);
  return Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz)));
}

/** Points along the great circle from a to b (n + 1 points, as [lon, lat]). */
export function greatCircle(a, b, n = 48) {
  const va = toVector(a.lon, a.lat);
  const vb = toVector(b.lon, b.lat);
  const w = angleBetween(a, b);
  if (w < 1e-6) return [[a.lon, a.lat], [b.lon, b.lat]];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s1 = Math.sin((1 - u) * w) / Math.sin(w);
    const s2 = Math.sin(u * w) / Math.sin(w);
    out.push(toLonLat([s1 * va[0] + s2 * vb[0], s1 * va[1] + s2 * vb[1], s1 * va[2] + s2 * vb[2]]));
  }
  // Keep longitudes continuous across the date line.
  for (let i = 1; i < out.length; i++) {
    while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360;
    while (out[i][0] - out[i - 1][0] < -180) out[i][0] += 360;
  }
  return out;
}

/** The part of a polyline up to share p of its length, plus its total length. */
export function partOfLine(points, p) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    seg.push(d);
    total += d;
  }
  const want = Math.max(0, Math.min(1, p)) * total;
  const out = [points[0]];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    if (acc + seg[i - 1] >= want) {
      const f = seg[i - 1] ? (want - acc) / seg[i - 1] : 0;
      out.push([points[i - 1][0] + (points[i][0] - points[i - 1][0]) * f, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * f]);
      return { points: out, total, reached: i - 1 + f };
    }
    acc += seg[i - 1];
    out.push(points[i]);
  }
  return { points: out, total, reached: points.length - 1 };
}

/** Rings of a country as [lon, lat] arrays (world.json stores hundredths of a degree). */
export function rings(country, scale = 100) {
  return country.rings.map((flat) => {
    const r = [];
    for (let i = 0; i < flat.length; i += 2) r.push([flat[i] / scale, flat[i + 1] / scale]);
    return r;
  });
}
