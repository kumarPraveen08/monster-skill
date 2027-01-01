import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPlaces, resolvePlaces } from '../src/spec/places.mjs';
import { validateSpec } from '../src/spec/validate.mjs';
import { angleBetween, greatCircle, mercator, partOfLine, toLonLat, toVector } from '../engine/lib/geo.js';

const mapSpec = (route) => ({ version: 1, canvas: { aspect: '9:16' }, scenes: [{ id: 'a', duration: 3, layers: [{ type: 'map', route }] }] });

test('city names resolve to real coordinates, largest match first', () => {
  const [agra] = findPlaces('Agra');
  assert.equal(agra.country, 'India');
  assert.ok(Math.abs(agra.lat - 27.17) < 0.05 && Math.abs(agra.lon - 78.01) < 0.05);
  assert.equal(findPlaces('sao paulo')[0].name, 'São Paulo');
  assert.equal(findPlaces('Hyderabad', 'Pakistan')[0].country, 'Pakistan');
});

test('map stops get coordinates, unknown names are errors, and same-name places are noted', () => {
  const { spec, errors, notes } = resolvePlaces(mapSpec([{ name: 'Hyderabad' }, { name: 'Chennai' }, { name: 'Lisbon', lat: 38.72, lon: -9.14 }]));
  const route = spec.scenes[0].layers[0].route;
  assert.deepEqual(errors, []);
  assert.ok(route.every((r) => typeof r.lat === 'number'));
  assert.equal(route[2].lat, 38.72);
  assert.match(notes[0], /Hyderabad.*India.*Pakistan|Hyderabad.*Pakistan.*India/);
  const bad = validateSpec(mapSpec([{ name: 'Nowhereville' }, { name: 'Delhi' }]));
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0].message, /no place called "Nowhereville"/);
  assert.equal(validateSpec(mapSpec([{ country: 'India' }, { name: 'Delhi' }])).ok, false);
});

test('globe and map maths agree with known points', () => {
  const [x, y] = mercator(0, 0);
  assert.equal(x, 0);
  assert.ok(Math.abs(y) < 1e-12);
  for (const [lon, lat] of [[78, 27], [-9, 38.7], [151, -33.9]]) {
    const [lo, la] = toLonLat(toVector(lon, lat));
    assert.ok(Math.abs(lo - lon) < 1e-9 && Math.abs(la - lat) < 1e-9);
  }
  // Mumbai to London is about 7,200 km.
  const km = angleBetween({ lat: 19.08, lon: 72.88 }, { lat: 51.5, lon: -0.13 }) * 6371;
  assert.ok(km > 7000 && km < 7400, String(km));
  const arc = greatCircle({ lat: 0, lon: 170 }, { lat: 0, lon: -170 }, 4);
  assert.ok(arc.every((p, i) => i === 0 || Math.abs(p[0] - arc[i - 1][0]) < 10), 'crosses the date line smoothly');
  const half = partOfLine([[0, 0], [10, 0], [10, 10]], 0.5);
  assert.deepEqual(half.points[half.points.length - 1], [10, 0]);
});
