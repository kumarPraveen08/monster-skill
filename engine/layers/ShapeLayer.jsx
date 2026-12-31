import React from 'react';
import { boxStyle, shortSide } from '../lib/layout.js';

export const ShapeLayer = ({ layer, state, frame, defaults }) => {
  const box = boxStyle(layer, state, frame, { defaultWidth: 0.2, defaultHeight: 0.2, square: layer.shape === 'circle' && !(layer.width && layer.height && layer.width !== layer.height) });
  const sw = (layer.strokeWidth ?? 0.004) * shortSide(frame);
  const stroke = layer.stroke ?? (layer.shape === 'line' || layer.shape === 'arrow' ? defaults.color ?? '#ffffff' : 'none');
  const fill = layer.fill ?? (layer.shape === 'line' || layer.shape === 'arrow' || layer.shape === 'path' ? 'none' : defaults.color ?? '#ffffff');
  const w = box.width ?? 0;
  const h = box.height ?? 0;
  // pathLength=1 lets "draw" reveal any stroke by the same fraction.
  const dash = state.draw < 1 ? { strokeDasharray: 1, strokeDashoffset: 1 - state.draw } : {};
  let el;
  switch (layer.shape) {
    case 'circle':
      el = <ellipse cx={w / 2} cy={h / 2} rx={Math.max(0, w / 2 - sw / 2)} ry={Math.max(0, h / 2 - sw / 2)} fill={fill} stroke={stroke} strokeWidth={sw} pathLength={1} {...dash} />;
      break;
    case 'line':
    case 'arrow': {
      const y = h / 2;
      el = (
        <>
          <line x1={0} y1={y} x2={w} y2={y} stroke={stroke} strokeWidth={sw} strokeLinecap="round" pathLength={1} {...dash} />
          {layer.shape === 'arrow' && state.draw >= 1 ? <polyline points={`${w - sw * 4},${y - sw * 3} ${w},${y} ${w - sw * 4},${y + sw * 3}`} fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" /> : null}
        </>
      );
      break;
    }
    case 'path':
      el = (
        <g transform={`scale(${w / 100}, ${h / 100})`}>
          <path d={layer.path ?? ''} fill={fill} stroke={stroke} strokeWidth={(sw * 100) / Math.max(1, Math.min(w, h))} pathLength={1} {...dash} />
        </g>
      );
      break;
    default: {
      const r = (layer.radius ?? 0) * Math.min(w, h);
      el = <rect x={sw / 2} y={sw / 2} width={Math.max(0, w - sw)} height={Math.max(0, h - sw)} rx={r} fill={fill} stroke={stroke} strokeWidth={sw} pathLength={1} {...dash} />;
    }
  }
  return (
    <svg style={{ ...box, overflow: 'visible', height: Math.max(h, 1) }} width={w} height={Math.max(h, 1)}>
      {el}
    </svg>
  );
};
