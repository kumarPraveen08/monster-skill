// A starter spec from plain text: one narrated, captioned scene per short phrase,
// in the best-matching style. The skill then rewrites the scenes with real visuals;
// on its own it already renders a complete video.
import { builtInCatalog, readCatalog, searchStyles } from '../styles/catalog.mjs';

const ASPECTS = new Set(['9:16', '16:9', '1:1', '4:5']);
const MAX_WORDS = 14;

/** Split text into phrases of at most MAX_WORDS words, at sentence ends first, then commas. */
export function phrases(text) {
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?।])\s+/)
    .filter(Boolean);
  const out = [];
  for (const s of sentences) {
    const words = s.split(' ');
    if (words.length <= MAX_WORDS) {
      out.push(s);
      continue;
    }
    let cur = [];
    for (const w of words) {
      cur.push(w);
      if ((cur.length >= 6 && /[,;:]$/.test(w)) || cur.length >= MAX_WORDS) {
        out.push(cur.join(' '));
        cur = [];
      }
    }
    if (cur.length) out.push(cur.join(' '));
  }
  return out;
}

/** The headline for a phrase: short enough to read at a glance. */
function headline(phrase) {
  const words = phrase.replace(/[.!?।,;:]+$/u, '').split(' ');
  if (words.length <= 9) return words.join(' ');
  // Cut at a comma inside the first nine words when there is one, else after seven words.
  const comma = words.slice(3, 9).findIndex((w) => /[,;:]$/.test(w));
  return comma >= 0 ? words.slice(0, comma + 4).join(' ').replace(/[,;:]$/, '') : `${words.slice(0, 7).join(' ')}…`;
}

export function starterSpec(text, { style, language, aspect = '9:16', title, env = process.env } = {}) {
  if (!text?.trim()) throw new Error('Give the text of the video: a sentence, a script or a topic.');
  if (!ASPECTS.has(aspect)) throw new Error(`Aspect must be one of ${[...ASPECTS].join(', ')}`);
  const lang = language ?? (/[\u0900-\u097F]/.test(text) ? 'hi' : 'en');
  const catalog = readCatalog(env);
  let styleId = style;
  if (styleId && !catalog.styles.some((s) => s.id === styleId)) throw new Error(`There is no style "${styleId}". See the list with: monster styles`);
  if (!styleId) {
    // The best match for the words, among 2D styles (they render fastest); a calm default otherwise.
    const twoD = searchStyles(text, builtInCatalog()).filter((s) => s.kind === '2d');
    styleId = twoD[0]?.id ?? 'minimal-line-motion';
  }
  const parts = phrases(text).slice(0, 12);
  const scenes = parts.map((p, i) => ({
    id: `s${i + 1}`,
    duration: 'fit-to-narration',
    narration: p,
    layers: [{ id: 'headline', type: 'text', text: headline(p), y: i === 0 ? 0.32 : 0.3, size: i === 0 ? 0.085 : 0.07, width: 0.86 }],
  }));
  return {
    version: 1,
    title: title ?? headline(parts[0]),
    language: lang,
    canvas: { aspect, fps: 30, safeArea: aspect === '9:16' ? 'shorts' : 'generic' },
    defaults: { style: styleId },
    audio: { captions: { mode: 'word', position: 'bottom' } },
    scenes,
  };
}
