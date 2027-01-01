import React from 'react';
import { AbsoluteFill } from 'remotion';
import { clamp01, hash } from './util.js';

// Black-and-white line art: one dot grows into a tree, branch by branch, as
// the scene plays. The tree's shape comes from the scene id, so it's the same
// every time.
function branches(x, y, len, angle, depth, seed, out, order = 0) {
  if (depth === 0) return;
  const x2 = x + Math.cos(angle) * len;
  const y2 = y - Math.sin(angle) * len;
  out.push({ x, y, x2, y2, depth, order });
  const spread = 0.42 + ((seed >> depth) % 5) * 0.04;
  branches(x2, y2, len * 0.72, angle + spread, depth - 1, seed * 7 + 1, out, order + 1);
  branches(x2, y2, len * 0.68, angle - spread * 0.9, depth - 1, seed * 3 + 5, out, order + 1);
}

const Backdrop = ({ style, layout, sceneProgress, sceneId }) => {
  const { width: W, height: H } = layout;
  const tk = style.tokens;
  const short = Math.min(W, H);
  const depth = style.options?.depth ?? 8;
  const list = [];
  branches(W * 0.5, H * 0.9, short * 0.16, Math.PI / 2, depth, hash(sceneId), list);
  const grow = clamp01(sceneProgress * 1.25) * depth;
  const lw = (tk.lineWeight ?? 0.004) * short;
  return (
    <AbsoluteFill style={{ background: tk.background }}>
      <svg width={W} height={H}>
        <line x1={W * 0.2} y1={H * 0.9} x2={W * 0.8} y2={H * 0.9} stroke={tk.text} strokeWidth={lw} />
        {grow < 0.3 ? <circle cx={W * 0.5} cy={H * 0.9} r={lw * 3} fill={tk.text} /> : null}
        {list.map((b, i) => {
          const p = clamp01(grow - b.order);
          if (p <= 0) return null;
          return <line key={i} x1={b.x} y1={b.y} x2={b.x + (b.x2 - b.x) * p} y2={b.y + (b.y2 - b.y) * p} stroke={tk.text} strokeWidth={lw * Math.max(0.35, b.depth / depth) * 1.4} strokeLinecap="round" />;
        })}
        {list.filter((b) => b.depth === 1 && grow >= depth - 0.2).map((b, i) => <circle key={`l${i}`} cx={b.x2} cy={b.y2} r={lw * 1.6} fill="none" stroke={tk.text} strokeWidth={lw * 0.6} />)}
      </svg>
    </AbsoluteFill>
  );
};

export const lineArt = { Backdrop, textStyle: () => ({ fontWeight: 400 }) };
