import React from 'react';
import { Composition, continueRender, delayRender } from 'remotion';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import { Video } from './Video.jsx';
import { Strip, stripLayout } from './Strip.jsx';
import { resolveTimeline } from './lib/timeline.js';
import { applyStyles } from './lib/style.js';

// Hold every frame until the bundled fonts are loaded, so no frame uses a fallback font.
const fontsReady = delayRender('Loading fonts');
Promise.all(
  ['400 16px Inter', '600 16px Inter', '700 16px Inter', '800 16px Inter', '400 16px "Noto Sans Devanagari"', '700 16px "Noto Sans Devanagari"'].map((f) => document.fonts.load(f, 'aक')),
).then(() => continueRender(fontsReady), () => continueRender(fontsReady));

const placeholder = {
  version: 1,
  canvas: { aspect: '9:16' },
  scenes: [{ id: 'empty', duration: 1, layers: [{ type: 'text', text: 'monster-skill' }] }],
};

export const Root = () => (
  <>
  <Composition
    id="MonsterVideo"
    component={Video}
    defaultProps={{ spec: placeholder, narrationTimings: {} }}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={30}
    calculateMetadata={({ props }) => {
      const tl = resolveTimeline(applyStyles(props.spec, props.styles), { narrationTimings: props.narrationTimings });
      return { fps: tl.fps, width: tl.width, height: tl.height, durationInFrames: tl.totalFrames };
    }}
  />
  <Composition
    id="MonsterStrip"
    component={Strip}
    defaultProps={{ spec: placeholder, frames: [0], narrationTimings: {} }}
    fps={30}
    width={300}
    height={500}
    durationInFrames={1}
    calculateMetadata={({ props }) => {
      const l = stripLayout(props.spec, props.frames, props.narrationTimings, props.styles);
      // Sequences inside are clipped to the composition's length, so give it the video's length.
      return { fps: l.tl.fps, width: l.width, height: l.height, durationInFrames: l.tl.totalFrames };
    }}
  />
  </>
);
