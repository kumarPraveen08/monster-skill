import React from 'react';
import { AbsoluteFill } from 'remotion';
import { ease } from './util.js';

// Thin lines and one white dot. With options.graph, one line climbs across the
// frame and the dot rides its tip (the Big-Number Graph look).
const Backdrop = ({ style, layout, sceneProgress, sceneIndex }) => {
  const { width: W, height: H } = layout;
  const t = style.tokens;
  const lw = (t.lineWeight ?? 0.003) * Math.min(W, H);
  const o = style.options ?? {};
  if (o.graph) {
    const pts = Array.from({ length: 9 }, (_, i) => {
      const x = W * (0.08 + (0.84 * i) / 8);
      const wobble = Math.sin(i * 1.7 + sceneIndex) * 0.05;
      const y = H * (0.86 - (0.3 * i) / 8 - wobble * 0.5 * (i % 2 ? 1 : -0.4));
      return [x, y];
    });
    const p = ease(sceneProgress * 1.15);
    const n = Math.max(1, Math.floor(p * 8));
    const frac = p * 8 - n + 1;
    const shown = pts.slice(0, n);
    const [ax, ay] = pts[n - 1];
    const [bx, by] = pts[Math.min(8, n)];
    const tip = [ax + (bx - ax) * Math.min(1, frac), ay + (by - ay) * Math.min(1, frac)];
    shown.push(tip);
    return (
      <AbsoluteFill>
        <svg width={W} height={H}>
          <line x1={W * 0.08} y1={H * 0.88} x2={W * 0.92} y2={H * 0.88} stroke={t.muted ?? '#555'} strokeWidth={lw * 0.6} />
          <polyline points={shown.map((q) => q.join(',')).join(' ')} fill="none" stroke={t.accent} strokeWidth={lw * 1.6} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={tip[0]} cy={tip[1]} r={lw * 4} fill={t.accent} />
        </svg>
      </AbsoluteFill>
    );
  }
  const steps = o.steps ?? 5;
  const y = H * (o.lineY ?? 0.82);
  const x0 = W * 0.12;
  const x1 = W * 0.88;
  const pos = Math.min(steps - 1, sceneIndex) + ease(sceneProgress);
  const dotX = x0 + ((x1 - x0) * Math.min(pos, steps - 1)) / (steps - 1);
  return (
    <AbsoluteFill>
      <svg width={W} height={H}>
        <line x1={x0} y1={y} x2={x1} y2={y} stroke={t.muted ?? '#444'} strokeWidth={lw} />
        {Array.from({ length: steps }, (_, i) => {
          const x = x0 + ((x1 - x0) * i) / (steps - 1);
          return <line key={i} x1={x} y1={y - lw * 5} x2={x} y2={y + lw * 5} stroke={i <= pos ? t.accent : t.muted ?? '#444'} strokeWidth={lw} />;
        })}
        <circle cx={dotX} cy={y} r={lw * 4.5} fill={t.accent} />
      </svg>
    </AbsoluteFill>
  );
};

export const minimalLine = {
  Backdrop,
  textStyle: (style) => ({ letterSpacing: '0.02em', fontWeight: style.tokens.weight ?? 300 }),
};
