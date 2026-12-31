import React from 'react';
import { AbsoluteFill } from 'remotion';
import { PerspectiveCamera, Vector3 } from 'three';
import { CameraRig, Stage } from './three-common.jsx';
import { ease } from './util.js';

// Any object coming apart along one axis, every part labelled. The parts are
// a generic gadget by default; options.parts renames them.
const PARTS = [
  { name: 'Cover', size: [3, 0.18, 2], color: '#cbd5e1' },
  { name: 'Panel', size: [2.8, 0.12, 1.8], color: '#1e293b' },
  { name: 'Board', size: [2.6, 0.1, 1.7], color: '#15803d' },
  { name: 'Battery', size: [2, 0.35, 1.2], color: '#f59e0b' },
  { name: 'Frame', size: [3, 0.4, 2], color: '#64748b' },
  { name: 'Base', size: [3.1, 0.15, 2.1], color: '#334155' },
];

function layoutParts(spread, names) {
  return PARTS.map((p, i) => ({ ...p, name: names?.[i] ?? p.name, y: (PARTS.length - 1 - i) * (0.32 + spread * 0.95) - 1.2 }));
}

function cameraAt(t) {
  const a = 0.7 + t * 0.15;
  return [Math.sin(a) * 12, 6, Math.cos(a) * 12];
}

const Backdrop = ({ style, layout, t, sceneProgress }) => {
  const tk = style.tokens;
  const parts = layoutParts(ease(sceneProgress * 1.4), style.options?.parts);
  return (
    <Stage layout={layout} background={`radial-gradient(circle, ${tk.background2 ?? '#1e293b'} 0%, ${tk.background} 75%)`}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 8, 5]} intensity={1.3} />
      {parts.map((p) => (
        <mesh key={p.name} position={[0, p.y + 1.2, 0]}>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={p.color} roughness={0.5} metalness={0.2} />
        </mesh>
      ))}
      <CameraRig position={cameraAt(t)} target={[0, 2.4, 0]} fov={45} />
    </Stage>
  );
};

// Labels are drawn in 2D: each part's right edge is projected with the same camera.
const Overlay = ({ style, layout, t, sceneProgress }) => {
  const spread = ease(sceneProgress * 1.4);
  if (spread < 0.35) return null;
  const { width: W, height: H } = layout;
  const cam = new PerspectiveCamera(45, W / H, 0.1, 1000);
  cam.position.set(...cameraAt(t));
  cam.lookAt(0, 2.4, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const s = Math.min(W, H);
  const parts = layoutParts(spread, style.options?.parts);
  const op = Math.min(1, (spread - 0.35) / 0.3);
  return (
    <AbsoluteFill style={{ opacity: op }}>
      <svg width={W} height={H}>
        {parts.map((p) => {
          const v = new Vector3(p.size[0] / 2, p.y + 1.2, 0).project(cam);
          const x = ((v.x + 1) / 2) * W;
          const y = ((1 - v.y) / 2) * H;
          const lx = W * 0.82;
          return (
            <g key={p.name}>
              <line x1={x} y1={y} x2={lx} y2={y} stroke={style.tokens.accent} strokeWidth={s * 0.003} />
              <circle cx={x} cy={y} r={s * 0.006} fill={style.tokens.accent} />
              <text x={lx + s * 0.01} y={y + s * 0.012} fill={style.tokens.text} fontFamily="Inter, sans-serif" fontWeight="700" fontSize={s * 0.034}>{p.name}</text>
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

export const exploded = { Backdrop, Overlay, textStyle: () => ({ fontWeight: 700 }) };
