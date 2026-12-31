import React from 'react';
import { AbsoluteFill } from 'remotion';
import { hash } from './util.js';

// A calm launch film: the horizon line stays at the same height in every
// scene while the world around it changes. Letterbox bars, soft grain and a
// vignette sit on top.
const Backdrop = ({ style, layout, t, sceneIndex }) => {
  const { width: W, height: H } = layout;
  const tk = style.tokens;
  const pal = tk.palette?.length ? tk.palette : ['#1f2937', '#78350f', '#134e4a', '#3b0764'];
  const ground = pal[sceneIndex % pal.length];
  const horizon = H * (style.options?.horizon ?? 0.62);
  const drift = 1 + t * 0.006;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${tk.background} 0%, ${tk.background2 ?? '#fde68a'} ${(horizon / H) * 100}%, ${ground} ${(horizon / H) * 100}%, ${ground} 100%)`, transform: `scale(${drift})` }}>
      <svg width={W} height={H}>
        <line x1={0} y1={horizon} x2={W} y2={horizon} stroke={tk.accent} strokeWidth={Math.max(1, H * 0.0015)} opacity="0.8" />
        <circle cx={W * 0.68} cy={horizon - H * 0.09} r={Math.min(W, H) * 0.05} fill={tk.accent} opacity="0.55" />
      </svg>
    </AbsoluteFill>
  );
};

const Overlay = ({ style, layout, frame, sceneId }) => {
  const { width: W, height: H } = layout;
  const bar = W >= H ? (H - W / 2.39) / 2 : H * 0.06;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={W} height={H}>
        <defs>
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="1" seed={(frame + hash(sceneId)) % 997} />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.06 0" />
          </filter>
          <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
            <stop offset="60%" stopColor="#000" stopOpacity="0" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.45" />
          </radialGradient>
        </defs>
        {style.options?.grain === false ? null : <rect width={W} height={H} filter="url(#grain)" />}
        <rect width={W} height={H} fill="url(#vignette)" />
        <rect width={W} height={bar} fill="#000" />
        <rect y={H - bar} width={W} height={bar} fill="#000" />
      </svg>
    </AbsoluteFill>
  );
};

export const horizonFilm = { Backdrop, Overlay, textStyle: () => ({ letterSpacing: '0.18em', fontWeight: 300, textTransform: 'uppercase' }) };
