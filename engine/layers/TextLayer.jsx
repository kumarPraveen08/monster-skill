import React from 'react';
import { boxStyle, shortSide } from '../lib/layout.js';

// Split into user-perceived characters so Hindi conjuncts are never cut in half.
function graphemes(text, lang) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(lang || undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  return [...text];
}

export const TextLayer = ({ layer, state, frame, defaults, language, textStyle }) => {
  const chars = graphemes(layer.text, language);
  const shown = state.reveal >= 1 ? layer.text : chars.slice(0, Math.floor(chars.length * state.reveal)).join('');
  const style = {
    ...boxStyle(layer, state, frame, { defaultWidth: 0.9 }),
    fontFamily: `${layer.font ?? defaults.font ?? 'Inter'}, "Noto Sans Devanagari", "Inter", sans-serif`,
    fontSize: (layer.size ?? 0.06) * shortSide(frame),
    fontWeight: layer.weight ?? defaults.weight ?? 600,
    textTransform: defaults.uppercase ? 'uppercase' : undefined,
    color: layer.color ?? defaults.color ?? '#ffffff',
    textAlign: layer.align ?? 'center',
    lineHeight: layer.lineHeight ?? 1.2,
    background: layer.background,
    padding: layer.background ? '0.2em 0.4em' : undefined,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    ...(textStyle ?? {}),
  };
  // A family may add its own transform (a tilt); keep the layout transform first.
  if (textStyle?.transform) style.transform = `${boxStyle(layer, state, frame, { defaultWidth: 0.9 }).transform} ${textStyle.transform}`;
  return (
    <div style={style}>
      {/* Keep the full text's height while typing so the layout doesn't jump. */}
      <span>{shown}</span>
      <span style={{ visibility: 'hidden' }}>{layer.text.slice(shown.length)}</span>
    </div>
  );
};
