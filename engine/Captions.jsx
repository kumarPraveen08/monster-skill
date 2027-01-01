import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { captionCues } from './lib/audio.js';
import { resolveTimeline } from './lib/timeline.js';

// Word-by-word captions inside the safe area. The cue on screen and the word
// that is lit both follow from the current time alone.
export const Captions = ({ spec, words, narrationTimings, styles }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const styleCaptions = Object.values(styles ?? {}).find((s) => s.options?.captionMode)?.options?.captionMode;
  const cfg = { mode: styleCaptions, ...(spec.audio?.captions ?? {}) };
  if (!words?.length || cfg.enabled === false) return null;
  const t = frame / fps;
  const cues = cfg.mode === 'one-word' ? words.map((w) => ({ start: w.start, end: w.end, words: [w] })) : captionCues(words, cfg.mode === 'line' ? { maxWords: 12, maxChars: 64 } : {});
  const cue = cues.find((c) => t >= c.start && t < c.end + 0.15);
  if (!cue) return null;
  const tl = resolveTimeline(spec, { narrationTimings });
  const short = Math.min(tl.width, tl.height);
  const pos = cfg.position ?? 'bottom';
  const area = { top: tl.safe.top, bottom: tl.safe.bottom, left: tl.safe.left, right: tl.safe.right };
  const justify = pos === 'top' ? 'flex-start' : pos === 'middle' ? 'center' : 'flex-end';
  return (
    <AbsoluteFill style={{ paddingTop: area.top + short * 0.02, paddingBottom: area.bottom + short * 0.04, paddingLeft: area.left, paddingRight: area.right, justifyContent: justify, alignItems: 'center' }}>
      <div
        style={{
          maxWidth: '92%',
          textAlign: 'center',
          fontFamily: 'Inter, "Noto Sans Devanagari", sans-serif',
          fontWeight: 800,
          fontSize: short * (cfg.mode === 'one-word' ? 0.11 : 0.058),
          lineHeight: 1.25,
          color: '#ffffff',
          textShadow: `0 0 ${short * 0.012}px rgba(0,0,0,0.85), 0 ${short * 0.004}px ${short * 0.006}px rgba(0,0,0,0.9)`,
        }}
      >
        {cue.words.map((w, i) => {
          const lit = cfg.mode !== 'phrase' && cfg.mode !== 'line' ? t >= w.start && t < (cue.words[i + 1]?.start ?? cue.end + 0.15) : false;
          return (
            <span key={i} style={{ color: lit ? '#facc15' : '#ffffff' }}>
              {w.text}
              {i < cue.words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
