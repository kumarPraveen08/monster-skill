import React from 'react';
import { AbsoluteFill, Freeze } from 'remotion';
import { Video } from './Video.jsx';
import { resolveTimeline } from './lib/timeline.js';
import { applyStyles } from './lib/style.js';

export const STRIP_SCALE = 0.25;
export const STRIP_GAP = 8;

export function stripLayout(spec, frames, narrationTimings, styles) {
  const tl = resolveTimeline(applyStyles(spec, styles), { narrationTimings });
  const cols = Math.min(frames.length, tl.width > tl.height ? 4 : 6);
  const rows = Math.ceil(frames.length / cols);
  const cw = Math.round(tl.width * STRIP_SCALE);
  const ch = Math.round(tl.height * STRIP_SCALE);
  const even = (n) => n + (n % 2);
  return { tl, cols, rows, cw, ch, width: even(cols * cw + (cols + 1) * STRIP_GAP), height: even(rows * ch + (rows + 1) * STRIP_GAP) };
}

// A contact sheet: the video frozen at each key frame, side by side, in one image.
export const Strip = ({ spec, styles, frames, narrationTimings, captions }) => {
  const { tl, cols, cw, ch } = stripLayout(spec, frames, narrationTimings, styles);
  return (
    <AbsoluteFill style={{ background: '#ffffff' }}>
      {frames.map((f, i) => (
        <div
          key={f}
          style={{
            position: 'absolute',
            left: STRIP_GAP + (i % cols) * (cw + STRIP_GAP),
            top: STRIP_GAP + Math.floor(i / cols) * (ch + STRIP_GAP),
            width: cw,
            height: ch,
            overflow: 'hidden',
          }}
        >
          <div style={{ width: tl.width, height: tl.height, transform: `scale(${STRIP_SCALE})`, transformOrigin: '0 0', position: 'relative' }}>
            <Freeze frame={f}>
              <Video spec={spec} styles={styles} narrationTimings={narrationTimings} captions={captions} silent />
            </Freeze>
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
