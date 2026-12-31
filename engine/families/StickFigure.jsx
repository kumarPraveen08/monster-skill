import React from 'react';
import { AbsoluteFill } from 'remotion';
import { boxStyle } from '../lib/layout.js';
import { hash } from './util.js';

// A hand-drawn stick figure rig with poses and a speech bubble. Joints wobble
// a little, as if drawn by hand, from the time alone.
const POSES = {
  stand: { armL: [-0.35, 1.9], armR: [0.35, 1.25], legL: [-0.25], legR: [0.25] },
  wave: { armL: [-0.35, 1.9], armR: [2.4, 2.9], legL: [-0.25], legR: [0.25] },
  point: { armL: [-0.35, 1.9], armR: [1.45, 1.45], legL: [-0.25], legR: [0.25] },
  think: { armL: [-0.35, 1.9], armR: [0.9, 2.6], legL: [-0.2], legR: [0.2] },
  cheer: { armL: [-2.4, -2.6], armR: [2.4, 2.6], legL: [-0.35], legR: [0.35] },
  walk: { armL: [-0.5, 1.6], armR: [0.5, 1.4], legL: [-0.4], legR: [0.4] },
};

export const StickFigureLayer = ({ layer, state, frame, defaults, t }) => {
  const box = boxStyle(layer, state, frame, { defaultWidth: 0.3, defaultHeight: 0.4 });
  const w = box.width;
  const h = box.height;
  const ink = layer.color ?? defaults.color ?? '#111111';
  const lw = Math.max(2, h * 0.025);
  const pose = POSES[layer.pose ?? 'stand'] ?? POSES.stand;
  const seed = hash(layer.id ?? 'fig');
  const wob = (k) => Math.sin(t * 9 + seed + k) * h * 0.004;
  const swing = layer.pose === 'walk' ? Math.sin(t * 7) * 0.5 : layer.pose === 'wave' ? Math.sin(t * 8) * 0.35 : 0;
  const cx = w / 2;
  const headR = h * 0.1;
  const neck = [cx, h * 0.26];
  const hip = [cx + wob(1), h * 0.62];
  const limb = (from, len, a) => [from[0] + Math.sin(a) * len, from[1] + Math.cos(a) * len];
  const shoulder = [cx + wob(2), h * 0.32];
  const elbowL = limb(shoulder, h * 0.14, -pose.armL[0] - swing);
  const handL = limb(elbowL, h * 0.13, -pose.armL[1] - swing);
  const elbowR = limb(shoulder, h * 0.14, -pose.armR[0] + (layer.pose === 'wave' ? 0 : swing));
  const handR = limb(elbowR, h * 0.13, -pose.armR[1] + swing);
  const footL = limb(hip, h * 0.34, pose.legL[0] + swing);
  const footR = limb(hip, h * 0.34, pose.legR[0] - swing);
  const line = (a, b, k) => <line x1={a[0] + wob(k)} y1={a[1] + wob(k + 1)} x2={b[0] + wob(k + 2)} y2={b[1] + wob(k + 3)} stroke={ink} strokeWidth={lw} strokeLinecap="round" />;
  return (
    <div style={box}>
      <svg width={w} height={h} style={{ overflow: 'visible' }}>
        <circle cx={cx + wob(5)} cy={h * 0.15} r={headR} fill="none" stroke={ink} strokeWidth={lw} />
        <circle cx={cx - headR * 0.35} cy={h * 0.14} r={lw * 0.55} fill={ink} />
        <circle cx={cx + headR * 0.35} cy={h * 0.14} r={lw * 0.55} fill={ink} />
        <path d={`M ${cx - headR * 0.4} ${h * 0.185} Q ${cx} ${h * (layer.pose === 'think' ? 0.19 : 0.215)} ${cx + headR * 0.4} ${h * 0.185}`} fill="none" stroke={ink} strokeWidth={lw * 0.6} strokeLinecap="round" />
        {line(neck, hip, 10)}
        {line(shoulder, elbowL, 20)}
        {line(elbowL, handL, 30)}
        {line(shoulder, elbowR, 40)}
        {line(elbowR, handR, 50)}
        {line(hip, footL, 60)}
        {line(hip, footR, 70)}
      </svg>
      {layer.say ? (
        <div style={{ position: 'absolute', left: w * 0.62, top: -h * 0.12, maxWidth: w * 1.4, background: '#ffffff', border: `${lw * 0.7}px solid #111111`, borderRadius: h * 0.05, padding: `${h * 0.02}px ${h * 0.035}px`, fontFamily: 'Inter, "Noto Sans Devanagari", sans-serif', fontWeight: 700, fontSize: h * 0.065, color: '#111111', whiteSpace: 'nowrap' }}>
          {layer.say}
        </div>
      ) : null}
    </div>
  );
};

const Backdrop = ({ style, layout }) => {
  const { width: W, height: H } = layout;
  const tk = style.tokens;
  const short = Math.min(W, H);
  return (
    <AbsoluteFill style={{ background: tk.background }}>
      <svg width={W} height={H}>
        {Array.from({ length: Math.ceil(H / (short * 0.06)) }, (_, i) => (
          <line key={i} x1={0} y1={i * short * 0.06} x2={W} y2={i * short * 0.06} stroke={tk.muted ?? '#cbd5e1'} strokeWidth={1} opacity="0.35" />
        ))}
        <line x1={W * 0.08} y1={H * 0.86} x2={W * 0.92} y2={H * 0.86} stroke={tk.text} strokeWidth={short * 0.004} strokeLinecap="round" />
      </svg>
    </AbsoluteFill>
  );
};

export const stickFigure = { Backdrop, Character: StickFigureLayer, textStyle: () => ({ fontWeight: 800 }) };
