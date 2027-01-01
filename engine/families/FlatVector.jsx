import React from 'react';
import { AbsoluteFill } from 'remotion';
import { hash, rng } from './util.js';

// Flat-vector space: a deep gradient, twinkling stars and glowing planets that
// drift slowly. Text gets rounded label tags.
const Backdrop = ({ style, layout, t, sceneId }) => {
  const { width: W, height: H } = layout;
  const tk = style.tokens;
  const r = rng(hash(sceneId) + 11);
  const stars = Array.from({ length: style.options?.stars ?? 90 }, () => ({ x: r() * W, y: r() * H, s: 0.6 + r() * 1.8, p: r() * 6.28 }));
  const pal = tk.palette?.length ? tk.palette : ['#f97316', '#38bdf8', '#a78bfa'];
  // Planets keep to the top and bottom bands so they don't sit behind the words.
  const planets = Array.from({ length: 3 }, (_, i) => ({ x: (0.12 + r() * 0.76) * W, y: (i % 2 ? 0.72 + r() * 0.18 : 0.06 + r() * 0.12) * H, rad: (0.04 + r() * 0.09) * Math.min(W, H), c: pal[i % pal.length], d: r() < 0.5 ? -1 : 1 }));
  const short = Math.min(W, H);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(ellipse at 30% 20%, ${tk.background2 ?? '#1e1b4b'} 0%, ${tk.background} 70%)` }}>
      <svg width={W} height={H}>
        <defs>
          {planets.map((p, i) => (
            <radialGradient key={i} id={`glow-${i}`}>
              <stop offset="55%" stopColor={p.c} stopOpacity="0.55" />
              <stop offset="100%" stopColor={p.c} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s * (short / 1080)} fill="#ffffff" opacity={0.45 + 0.45 * Math.sin(t * 2 + s.p)} />
        ))}
        {planets.map((p, i) => {
          const x = p.x + p.d * t * short * 0.01;
          return (
            <g key={i}>
              <circle cx={x} cy={p.y} r={p.rad * 1.9} fill={`url(#glow-${i})`} />
              <circle cx={x} cy={p.y} r={p.rad} fill={p.c} />
              <circle cx={x - p.rad * 0.3} cy={p.y - p.rad * 0.3} r={p.rad * 0.35} fill="#ffffff" opacity="0.18" />
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

export const flatVector = {
  Backdrop,
  textStyle: (style) => ({ background: style.options?.labelTags === false ? undefined : 'rgba(255,255,255,0.08)', borderRadius: '0.6em', padding: '0.15em 0.5em', border: `0.06em solid ${style.tokens.accent}55` }),
};
