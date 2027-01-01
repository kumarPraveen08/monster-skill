import React from 'react';
import { boxStyle, shortSide } from '../lib/layout.js';

const fmt = (n) => new Intl.NumberFormat('en-US').format(Math.round(n));

export const ChartLayer = ({ layer, state, frame, defaults }) => {
  const data = layer.data ?? [];
  // Numbers take the text colour; bars and lines take the style's accent.
  const color = layer.color ?? (layer.chart === 'big-number' ? defaults.color : defaults.accent ?? defaults.color) ?? '#ffffff';
  if (layer.chart === 'big-number') {
    const value = (data[0]?.value ?? 0) * state.progress;
    const style = {
      ...boxStyle(layer, state, frame, { defaultWidth: 0.9 }),
      fontFamily: `${defaults.font ?? 'Inter'}, "Noto Sans Devanagari", sans-serif`,
      fontSize: 0.16 * shortSide(frame),
      fontWeight: 800,
      color,
      textAlign: 'center',
      fontVariantNumeric: 'tabular-nums',
    };
    return <div style={style}>{`${layer.prefix ?? ''}${fmt(value)}${layer.suffix ?? ''}`}</div>;
  }
  const box = boxStyle(layer, { ...state, opacity: state.opacity }, frame, { defaultWidth: 0.8, defaultHeight: 0.5 });
  const w = box.width;
  const h = box.height;
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const labelSize = 0.03 * shortSide(frame);
  const plotH = h - labelSize * 1.8;
  if (layer.chart === 'bar') {
    const gap = w / data.length;
    const barW = gap * 0.62;
    return (
      <svg style={box} width={w} height={h}>
        {data.map((d, i) => {
          const bh = (d.value / max) * plotH * state.progress;
          return (
            <g key={i}>
              <rect x={i * gap + (gap - barW) / 2} y={plotH - bh} width={barW} height={bh} fill={color} rx={barW * 0.08} />
              {d.label ? <text x={i * gap + gap / 2} y={h - labelSize * 0.4} fontSize={labelSize} textAnchor="middle" fill={defaults.color ?? color} fontFamily="Inter, sans-serif">{d.label}</text> : null}
            </g>
          );
        })}
      </svg>
    );
  }
  // line
  const step = data.length > 1 ? w / (data.length - 1) : 0;
  const pts = data.map((d, i) => `${i * step},${plotH - (d.value / max) * plotH * 0.95}`).join(' ');
  const draw = Math.min(state.draw, state.progress);
  return (
    <svg style={{ ...box, overflow: 'visible' }} width={w} height={h}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={0.008 * shortSide(frame)} strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray={draw < 1 ? 1 : undefined} strokeDashoffset={draw < 1 ? 1 - draw : undefined} />
    </svg>
  );
};
