// Checks a video spec before any render and explains problems in plain words,
// naming the scene and the field, so Claude (or a person) can fix them.
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { resolvePlaces } from './places.mjs';
import { REPO_ROOT } from '../lib/paths.mjs';
import { readCatalog } from '../styles/catalog.mjs';

export const SCHEMA_PATH = path.join(REPO_ROOT, 'spec', 'video-spec.schema.json');
export const V1_MAX_SECONDS = 60;

const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false, useDefaults: false });
ajv.addSchema(schema, 'spec');
const validateWhole = ajv.getSchema('spec');
const LAYER_TYPES = ['text', 'shape', 'image', 'video', 'chart', 'map', 'character', 'model3d'];
const layerValidators = Object.fromEntries(
  LAYER_TYPES.map((t) => [t, ajv.compile({ allOf: [{ $ref: 'spec#/$defs/layerBase' }, { $ref: `spec#/$defs/${t === 'model3d' ? 'model3d' : t}Layer` }] })]),
);

function describeWhere(spec, pointer) {
  const parts = pointer.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  const out = [];
  let i = 0;
  if (parts[0] === 'scenes' && parts.length > 1) {
    const n = Number(parts[1]);
    const scene = spec?.scenes?.[n];
    out.push(`Scene ${n + 1}${scene?.id ? ` ("${scene.id}")` : ''}`);
    i = 2;
    if (parts[2] === 'layers' && parts.length > 3) {
      const m = Number(parts[3]);
      const layer = scene?.layers?.[m];
      out.push(`layer ${m + 1}${layer?.id ? ` ("${layer.id}")` : layer?.type ? ` (${layer.type})` : ''}`);
      i = 4;
      if (parts[4] === 'animations' && parts.length > 5) {
        out.push(`animation ${Number(parts[5]) + 1}`);
        i = 6;
      }
    }
  } else if (parts[0] === 'canvas') {
    out.push('The canvas');
    i = 1;
  } else if (parts[0] === 'audio' && parts[1] === 'tracks' && parts.length > 2) {
    const t = spec?.audio?.tracks?.[Number(parts[2])];
    out.push(`Audio track ${Number(parts[2]) + 1}${t?.id ? ` ("${t.id}")` : ''}`);
    i = 3;
  }
  const field = parts.slice(i).join('.');
  return { where: out.join(', ') || 'The spec', field };
}

function phrase(err) {
  const p = err.params;
  switch (err.keyword) {
    case 'required': return `needs "${p.missingProperty}"`;
    case 'additionalProperties': return `has an unknown field "${p.additionalProperty}"`;
    case 'enum': return `must be one of: ${p.allowedValues.map((v) => JSON.stringify(v)).join(', ')}`;
    case 'const': return `must be ${JSON.stringify(p.allowedValue)}`;
    case 'type': return `must be a ${p.type}`;
    case 'minimum': case 'exclusiveMinimum': return `must be ${err.keyword === 'minimum' ? 'at least' : 'more than'} ${p.limit}`;
    case 'maximum': case 'exclusiveMaximum': return `must be ${err.keyword === 'maximum' ? 'at most' : 'less than'} ${p.limit}`;
    case 'minItems': return `needs at least ${p.limit} item${p.limit === 1 ? '' : 's'}`;
    case 'maxItems': return `can have at most ${p.limit} items`;
    case 'pattern': return 'is not in the right format';
    case 'multipleOf': return `must be a multiple of ${p.multipleOf}`;
    case 'not': return 'is not allowed here';
    default: return err.message;
  }
}

function format(spec, pointer, message) {
  const { where, field } = describeWhere(spec, pointer);
  return { path: pointer || '/', message: `${where}: ${field ? `"${field}" ` : ''}${message}` };
}

function schemaErrors(spec) {
  if (validateWhole(spec)) return [];
  const errors = [];
  const layerPaths = new Set();
  for (const err of validateWhole.errors) {
    const m = err.instancePath.match(/^\/scenes\/\d+\/layers\/\d+/);
    if (m) {
      layerPaths.add(m[0]);
      continue;
    }
    if (['oneOf', 'anyOf', 'if', 'allOf'].includes(err.keyword)) continue;
    errors.push(format(spec, err.instancePath, phrase(err)));
  }
  // Layers: re-check each against the schema for its own type, for focused messages.
  for (const lp of layerPaths) {
    const [, , s, , l] = lp.split('/');
    const layer = spec.scenes[s].layers[l];
    if (!layer || typeof layer !== 'object' || !LAYER_TYPES.includes(layer.type)) {
      errors.push(format(spec, `${lp}/type`, `must be one of: ${LAYER_TYPES.join(', ')}`));
      continue;
    }
    const v = layerValidators[layer.type];
    if (v(layer)) continue;
    const animationShape = new Set(
      v.errors.filter((e) => /\/animations\/\d+$/.test(e.instancePath) && ['oneOf', 'not', 'required'].includes(e.keyword)).map((e) => e.instancePath),
    );
    for (const p of animationShape) errors.push(format(spec, `${lp}${p}`, 'needs either a "preset", or "property" with "from" and "to" (not both)'));
    for (const err of v.errors) {
      if (animationShape.has(err.instancePath)) continue;
      if (['oneOf', 'anyOf', 'if', 'allOf'].includes(err.keyword) && v.errors.length > 1) continue;
      const msg = err.keyword === 'anyOf' ? `needs one of: ${err.schemaPath.includes('chart') ? '"data" or "csv"' : '"primitive" or "src"'}` : phrase(err);
      errors.push(format(spec, `${lp}${err.instancePath}`, msg));
    }
  }
  // Drop exact duplicates that allErrors can produce.
  return [...new Map(errors.map((e) => [e.message, e])).values()];
}

function logicErrors(spec, { baseDir } = {}) {
  const errors = [];
  const warnings = [];
  const sceneIds = new Set();
  spec.scenes.forEach((scene, si) => {
    const at = `/scenes/${si}`;
    if (sceneIds.has(scene.id)) errors.push(format(spec, `${at}/id`, `is used by an earlier scene; scene ids must be unique`));
    sceneIds.add(scene.id);
    const dur = typeof scene.duration === 'number' ? scene.duration : null;
    const layerIds = new Set();
    (scene.layers ?? []).forEach((layer, li) => {
      const lp = `${at}/layers/${li}`;
      if (layer.id) {
        if (layerIds.has(layer.id)) errors.push(format(spec, `${lp}/id`, 'is used by another layer in this scene'));
        layerIds.add(layer.id);
      }
      if (layer.start != null && layer.end != null && layer.end <= layer.start) errors.push(format(spec, `${lp}/end`, `must be after "start" (${layer.start}s)`));
      if (dur != null && layer.start != null && layer.start >= dur) errors.push(format(spec, `${lp}/start`, `is at or after the end of the scene (${dur}s), so the layer never shows`));
      if (baseDir) {
        for (const key of ['src', 'csv']) {
          const v = layer[key];
          if (v && !/^https:\/\//.test(v) && !fs.existsSync(path.resolve(baseDir, v))) errors.push(format(spec, `${lp}/${key}`, `points to a file that doesn't exist: ${path.resolve(baseDir, v)}`));
        }
      }
    });
    const tr = scene.transition;
    if (tr && tr.type !== 'cut' && (tr.duration ?? 0.5) > 0) {
      const td = tr.duration ?? 0.5;
      const next = spec.scenes[si + 1];
      if (!next) warnings.push(format(spec, `${at}/transition`, 'is on the last scene, so it has nothing to hand over to and is ignored').message);
      if (dur != null && td >= dur) errors.push(format(spec, `${at}/transition.duration`, `(${td}s) must be shorter than the scene (${dur}s)`));
      if (next && typeof next.duration === 'number' && td >= next.duration) errors.push(format(spec, `${at}/transition.duration`, `(${td}s) must be shorter than the next scene (${next.duration}s)`));
    }
  });
  for (const [ti, t] of (spec.audio?.tracks ?? []).entries()) {
    if (t.scene && !sceneIds.has(t.scene)) errors.push(format(spec, `/audio/tracks/${ti}/scene`, `names a scene that doesn't exist: "${t.scene}"`));
    if (baseDir && t.src && !/^https:\/\//.test(t.src) && !fs.existsSync(path.resolve(baseDir, t.src))) errors.push(format(spec, `/audio/tracks/${ti}/src`, `points to a file that doesn't exist: ${path.resolve(baseDir, t.src)}`));
  }
  const ids = (spec.audio?.tracks ?? []).map((t) => t.id);
  if (new Set(ids).size !== ids.length) errors.push(format(spec, '/audio/tracks', 'have repeated ids; each track id must be unique'));
  let catalog = null;
  const styleIds = (ref) => ref?.split('@')[0];
  for (const [si, scene] of spec.scenes.entries()) {
    const ref = scene.style;
    if (!ref) continue;
    catalog ??= readCatalog();
    if (!catalog.styles.some((s) => s.id === styleIds(ref))) errors.push(format(spec, `/scenes/${si}/style`, `names a style that doesn't exist: "${ref}". See the list with: monster styles`));
  }
  if (spec.defaults?.style) {
    catalog ??= readCatalog();
    if (!catalog.styles.some((s) => s.id === styleIds(spec.defaults.style))) errors.push(format(spec, '/defaults/style', `names a style that doesn't exist: "${spec.defaults.style}". See the list with: monster styles`));
  }
  if (spec.youtube?.thumbnailScene && !sceneIds.has(spec.youtube.thumbnailScene)) errors.push(format(spec, '/youtube/thumbnailScene', `names a scene that doesn't exist: "${spec.youtube.thumbnailScene}"`));
  const brand = spec.brand;
  if (brand?.logo && baseDir && !/^https:\/\//.test(brand.logo)) {
    if (!fs.existsSync(path.resolve(baseDir, brand.logo))) errors.push(format(spec, '/brand/logo', `points to a file that doesn't exist: ${path.resolve(baseDir, brand.logo)}`));
    else if (!/\.(png|jpe?g|svg|webp)$/i.test(brand.logo)) errors.push(format(spec, '/brand/logo', 'must be a PNG, JPG, SVG or WebP file'));
  }
  if (brand?.font?.src && baseDir) {
    if (/^https:\/\//.test(brand.font.src)) errors.push(format(spec, '/brand/font/src', 'must be a font file next to the spec, so the video looks the same every time'));
    else if (!fs.existsSync(path.resolve(baseDir, brand.font.src))) errors.push(format(spec, '/brand/font/src', `points to a file that doesn't exist: ${path.resolve(baseDir, brand.font.src)}`));
    else if (!/\.(ttf|otf|woff2?)$/i.test(brand.font.src)) errors.push(format(spec, '/brand/font/src', 'must be a .ttf, .otf, .woff or .woff2 file'));
  }
  const placeCheck = resolvePlaces(spec);
  errors.push(...placeCheck.errors);
  warnings.push(...placeCheck.notes);
  const fixed = spec.scenes.reduce((s, sc) => s + (typeof sc.duration === 'number' ? sc.duration : 0), 0);
  if (fixed > V1_MAX_SECONDS) warnings.push(`The video is ${fixed.toFixed(1)}s long; v1 is tested for videos up to ${V1_MAX_SECONDS}s.`);
  return { errors, warnings };
}

/** Returns { ok, errors: [{path, message}], warnings: [string] }. */
export function validateSpec(spec, options = {}) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { ok: false, errors: [{ path: '/', message: 'The spec must be a JSON object' }], warnings: [] };
  const errors = schemaErrors(spec);
  if (errors.length) return { ok: false, errors, warnings: [] };
  const logic = logicErrors(spec, options);
  return { ok: logic.errors.length === 0, errors: logic.errors, warnings: logic.warnings };
}

export function loadSpecFile(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new Error(`Can't read the spec ${file}: ${err.code === 'ENOENT' ? 'no such file' : err.message}`, { cause: err });
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`The spec ${file} is not valid JSON: ${err.message}`, { cause: err });
  }
}
