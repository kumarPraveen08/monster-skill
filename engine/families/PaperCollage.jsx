import React from 'react';
import { AbsoluteFill } from 'remotion';
import { ease, hash, rng } from './util.js';

// Paper collage: a textured paper sheet, a strand of yarn that pins itself
// across the scene, tape on the corners and a highlighter swipe. Text sits on
// torn paper strips.
const Backdrop = ({ style, layout, sceneProgress, sceneId }) => {
  const { width: W, height: H } = layout;
  const tk = style.tokens;
  const r = rng(hash(sceneId) + 3);
  const short = Math.min(W, H);
  const yarn = Array.from({ length: 5 }, (_, i) => [W * (0.08 + 0.21 * i), H * (0.15 + r() * 0.7)]);
  const d = yarn.map((p, i) => (i === 0 ? `M ${p[0]} ${p[1]}` : `Q ${(yarn[i - 1][0] + p[0]) / 2} ${Math.min(yarn[i - 1][1], p[1]) - H * 0.08} ${p[0]} ${p[1]}`)).join(' ');
  const draw = ease(sceneProgress * 1.4);
  return (
    <AbsoluteFill style={{ background: tk.background }}>
      <svg width={W} height={H}>
        <defs>
          <filter id="paper" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={hash(sceneId) % 100} />
            <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.09 0" />
          </filter>
        </defs>
        <rect width={W} height={H} filter="url(#paper)" />
        <path d={d} fill="none" stroke={tk.accent} strokeWidth={short * 0.006} strokeDasharray={`${short * 0.02} ${short * 0.008}`} pathLength={1} opacity="0.9" style={{ strokeDasharray: 1, strokeDashoffset: 1 - draw }} />
        {yarn.map((p, i) => (draw > i / 5 ? <circle key={i} cx={p[0]} cy={p[1]} r={short * 0.012} fill={tk.palette?.[i % (tk.palette?.length || 1)] ?? '#dc2626'} stroke="#00000033" /> : null))}
        {[[0.04, 0.05, -12], [0.82, 0.06, 9], [0.06, 0.9, 7], [0.84, 0.88, -8]].map(([x, y, a], i) => (
          <rect key={i} x={W * x} y={H * y} width={short * 0.16} height={short * 0.045} fill="#f5e6a8" opacity="0.75" transform={`rotate(${a} ${W * x} ${H * y})`} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const paperCollage = {
  Backdrop,
  textStyle: (style, layer) => ({
    background: style.tokens.background2 ?? '#fffdf6',
    padding: '0.25em 0.6em',
    boxShadow: '0.08em 0.12em 0 rgba(0,0,0,0.18)',
    clipPath: 'polygon(0% 6%, 4% 0%, 12% 5%, 22% 1%, 35% 6%, 50% 0%, 63% 5%, 77% 1%, 90% 6%, 100% 2%, 99% 94%, 92% 100%, 80% 95%, 66% 100%, 52% 94%, 38% 100%, 25% 95%, 11% 100%, 2% 95%)',
    transform: `rotate(${((hash(layer.id ?? layer.text) % 5) - 2) * 0.8}deg)`,
    backgroundImage: `linear-gradient(transparent 62%, ${style.tokens.accent}66 62%, ${style.tokens.accent}66 88%, transparent 88%)`,
  }),
};
