// Real places for map routes: a stop can give a city name instead of coordinates.
// Names come from Natural Earth's populated places (public domain), bundled in engine/data.
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../lib/paths.mjs';

let cache = null;
function places() {
  cache ??= JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'engine', 'data', 'places.json'), 'utf8')).places;
  return cache;
}

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** All places with this name, largest first; country narrows the match. */
export function findPlaces(name, country) {
  const n = fold(name);
  const c = country ? fold(country) : null;
  return places()
    .filter(([nm, ascii, ctry]) => (fold(nm) === n || fold(ascii) === n) && (!c || fold(ctry) === c))
    .map(([nm, , ctry, region, lat, lon, population]) => ({ name: nm, country: ctry, region, lat, lon, population }));
}

/** Fill in lat and lon for every map stop that gives only a name. Returns { spec, errors, notes }. */
export function resolvePlaces(spec) {
  const errors = [];
  const notes = [];
  const scenes = spec.scenes.map((scene, si) => {
    if (!(scene.layers ?? []).some((l) => l.type === 'map')) return scene;
    const layers = scene.layers.map((layer, li) => {
      if (layer.type !== 'map') return layer;
      const route = layer.route.map((stop, ri) => {
        if (typeof stop.lat === 'number' && typeof stop.lon === 'number') return stop;
        const at = `/scenes/${si}/layers/${li}/route/${ri}`;
        const found = findPlaces(stop.name ?? '', stop.country);
        if (!found.length) {
          errors.push({ path: at, message: `${at}: no place called "${stop.name}"${stop.country ? ` in ${stop.country}` : ''} is in the bundled map data; give its lat and lon instead` });
          return stop;
        }
        const countries = new Set(found.map((p) => p.country));
        if (!stop.country && countries.size > 1) notes.push(`"${stop.name}" matches places in ${[...countries].join(', ')}; using the one in ${found[0].country}. Add "country" to choose.`);
        return { ...stop, lat: found[0].lat, lon: found[0].lon };
      });
      return { ...layer, route };
    });
    return { ...scene, layers };
  });
  return { spec: { ...spec, scenes }, errors, notes };
}
