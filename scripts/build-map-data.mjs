// Builds engine/data/world.json and engine/data/places.json from Natural Earth
// (public domain, https://www.naturalearthdata.com). Pass the folder holding the
// downloaded GeoJSON files named in SOURCES; each file is checked against its hash.
//   node scripts/build-map-data.mjs /path/to/geojson
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/';
export const SOURCES = {
  countries: { file: 'ne_50m_admin_0_countries.geojson', sha256: '3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb' },
  places: { file: 'ne_10m_populated_places_simple.geojson', sha256: 'fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f' },
};
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'engine', 'data');
const ATTRIBUTION = 'Map data: Natural Earth';

function read(dir, { file, sha256 }) {
  const buf = fs.readFileSync(path.join(dir, file));
  const got = crypto.createHash('sha256').update(buf).digest('hex');
  if (got !== sha256) throw new Error(`${file}: hash ${got} does not match ${sha256}`);
  return JSON.parse(buf.toString('utf8'));
}

const q = (v) => Math.round(v * 100); // hundredths of a degree, about 1 km

function main(dir) {
  const countries = read(dir, SOURCES.countries).features.map((f) => {
    const g = f.geometry;
    const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
    const rings = [];
    for (const poly of polys) {
      for (const ring of poly) {
        const flat = [];
        for (const [lon, lat] of ring) {
          const x = q(lon);
          const y = q(lat);
          if (flat.length && flat[flat.length - 2] === x && flat[flat.length - 1] === y) continue;
          flat.push(x, y);
        }
        if (flat.length >= 6) rings.push(flat);
      }
    }
    const xs = rings.flatMap((r) => r.filter((_, i) => i % 2 === 0));
    const ys = rings.flatMap((r) => r.filter((_, i) => i % 2 === 1));
    return { name: f.properties.ADMIN, a3: f.properties.ADM0_A3, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], rings };
  });
  const places = read(dir, SOURCES.places)
    .features.map((f) => f.properties)
    .map((p) => [p.name, p.nameascii, p.adm0name, p.adm1name ?? '', Math.round(p.latitude * 1e4) / 1e4, Math.round(p.longitude * 1e4) / 1e4, p.pop_max ?? 0])
    .sort((a, b) => b[6] - a[6]);
  const meta = { attribution: ATTRIBUTION, license: 'Public domain (Natural Earth)', source: BASE };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify({ ...meta, scale: 100, countries }));
  fs.writeFileSync(path.join(OUT, 'places.json'), JSON.stringify({ ...meta, fields: ['name', 'ascii', 'country', 'region', 'lat', 'lon', 'population'], places }));
  console.log(`${countries.length} countries, ${places.length} places`);
}

main(process.argv[2] ?? '.');
