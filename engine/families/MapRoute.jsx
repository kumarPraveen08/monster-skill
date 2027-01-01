import React from 'react';
import { AbsoluteFill } from 'remotion';

// The map itself is the map layer; the family gives scenes without a map a quiet
// sea-coloured backdrop with a faint grid, and keeps text readable over land.
const Backdrop = ({ style, layout }) => {
  const { width: W, height: H } = layout;
  const m = style.tokens.map ?? {};
  const step = Math.min(W, H) / 8;
  const lines = [];
  for (let x = step / 2; x < W; x += step) lines.push(`M${x} 0V${H}`);
  for (let y = step / 2; y < H; y += step) lines.push(`M0 ${y}H${W}`);
  return (
    <AbsoluteFill style={{ background: m.water ?? style.tokens.background }}>
      <svg width={W} height={H}>
        <path d={lines.join('')} stroke={m.grid ?? '#18243a'} strokeWidth={Math.min(W, H) * 0.0015} fill="none" />
      </svg>
    </AbsoluteFill>
  );
};

export const mapRoute = {
  Backdrop,
  textStyle: (style) => ({ fontWeight: style.tokens.weight ?? 800, textShadow: `0 0 0.35em ${style.tokens.map?.water ?? '#000'}, 0 0.05em 0.1em #000` }),
};
