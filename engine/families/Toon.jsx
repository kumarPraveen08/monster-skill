import React from 'react';
import { AbsoluteFill } from 'remotion';
import { CameraRig, Stage } from './three-common.jsx';

// Soft toon-shaded 3D. "what-if": a round character bouncing on a small
// planet-like hill under clouds. "life": a cutaway house seen from above at an
// angle, two characters moving between rooms, and need meters on screen.
const Character = ({ p, c, t, bounce = true }) => {
  const y = bounce ? Math.abs(Math.sin(t * 4)) * 0.5 : 0;
  const squash = bounce ? 1 - Math.max(0, 0.12 - Math.abs(Math.sin(t * 4)) * 0.12) : 1;
  return (
    <group position={[p[0], p[1] + y, p[2]]} scale={[1 / squash, squash, 1 / squash]}>
      <mesh position={[0, 0.7, 0]}>
        <capsuleGeometry args={[0.42, 0.6, 8, 16]} />
        <meshToonMaterial color={c} />
      </mesh>
      <mesh position={[0, 1.65, 0]}>
        <sphereGeometry args={[0.45, 24, 16]} />
        <meshToonMaterial color="#fcd9b6" />
      </mesh>
      {[-0.16, 0.16].map((x) => (
        <mesh key={x} position={[x, 1.72, 0.4]}>
          <sphereGeometry args={[0.07, 12, 8]} />
          <meshBasicMaterial color="#111827" />
        </mesh>
      ))}
    </group>
  );
};

const room = (x, z, w, d, floor) => (
  <mesh key={`f${x}${z}`} position={[x, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[w, d]} />
    <meshToonMaterial color={floor} />
  </mesh>
);
const block = (k, p, s, c) => (
  <mesh key={k} position={p}>
    <boxGeometry args={s} />
    <meshToonMaterial color={c} />
  </mesh>
);

const Life = ({ t, pal }) => {
  const path = (k) => {
    const pts = [[-2.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-2.5, 1.5]];
    const u = ((t * 0.35 + k) % 1) * 4;
    const i = Math.floor(u);
    const f = u - i;
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    return [a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f];
  };
  return (
    <>
      {room(-2, -1.5, 4, 3, '#fde68a')}
      {room(2, -1.5, 4, 3, '#bfdbfe')}
      {room(0, 1.5, 8, 3, '#d9f99d')}
      {block('wall1', [0, 1, -3], [8, 2, 0.15], '#f5f5f4')}
      {block('wall2', [-4, 1, 0], [0.15, 2, 6], '#e7e5e4')}
      {block('wall3', [0, 0.6, -1.5], [0.15, 1.2, 3], '#f5f5f4')}
      {block('bed', [-3, 0.25, -2.2], [1.4, 0.5, 1.2], '#60a5fa')}
      {block('pillow', [-3.4, 0.55, -2.2], [0.4, 0.15, 1], '#ffffff')}
      {block('sofa', [2.5, 0.35, -2.4], [2, 0.7, 0.7], '#f472b6')}
      {block('table', [0.5, 0.4, 1.8], [1.6, 0.1, 1], '#a16207')}
      {block('plant', [3.4, 0.5, 2.4], [0.4, 1, 0.4], '#16a34a')}
      <group scale={0.55}><Character p={[path(0)[0] / 0.55, 0, path(0)[2] / 0.55]} c={pal[0] ?? '#22c55e'} t={t} bounce={false} /></group>
      <group scale={0.55}><Character p={[path(0.5)[0] / 0.55, 0, path(0.5)[2] / 0.55]} c={pal[1] ?? '#f97316'} t={t + 1} bounce={false} /></group>
      <CameraRig position={[7, 8, 8]} target={[0, 0, 0]} />
    </>
  );
};

const WhatIf = ({ t, pal }) => (
  <>
    <mesh position={[0, -9, 0]}>
      <sphereGeometry args={[9, 48, 32]} />
      <meshToonMaterial color={pal[2] ?? '#4ade80'} />
    </mesh>
    {[[-3, 3.5, -3], [3.5, 4.2, -4], [0.5, 5, -6]].map((p, i) => (
      <group key={i} position={[p[0] + Math.sin(t * 0.3 + i) * 0.5, p[1], p[2]]}>
        {[-0.6, 0, 0.6].map((x) => (
          <mesh key={x} position={[x, x === 0 ? 0.25 : 0, 0]}>
            <sphereGeometry args={[0.6, 16, 12]} />
            <meshToonMaterial color="#ffffff" />
          </mesh>
        ))}
      </group>
    ))}
    <Character p={[0, 0, 0]} c={pal[0] ?? '#f97316'} t={t} />
    <CameraRig position={[Math.sin(t * 0.2) * 2, 2.2, 7]} target={[0, 1.2, 0]} />
  </>
);

const Backdrop = ({ style, layout, t }) => {
  const tk = style.tokens;
  const pal = tk.palette ?? [];
  return (
    <Stage layout={layout} background={`linear-gradient(${tk.background2 ?? '#7dd3fc'}, ${tk.background})`}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 8, 6]} intensity={1.3} />
      {style.options?.mode === 'life' ? <Life t={t} pal={pal} /> : <WhatIf t={t} pal={pal} />}
    </Stage>
  );
};

const NEEDS = [['Energy', '#22c55e', 0.8, 0.9], ['Mood', '#facc15', 0.6, 1.7], ['Hunger', '#f97316', 0.45, 2.3], ['Social', '#38bdf8', 0.7, 3.1]];

const Overlay = ({ style, layout, t }) => {
  if (style.options?.mode !== 'life') return null;
  const { safe, width: W, height: H } = layout;
  const s = Math.min(W, H);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', right: safe.right + s * 0.03, bottom: safe.bottom + s * 0.03, background: '#0f172acc', borderRadius: s * 0.02, padding: s * 0.025, fontFamily: 'Inter, sans-serif', fontWeight: 700, color: '#fff', fontSize: s * 0.03, width: s * 0.34 }}>
        {NEEDS.map(([name, c, base, ph]) => {
          const v = Math.max(0.05, Math.min(1, base + Math.sin(t * 0.6 + ph) * 0.15));
          return (
            <div key={name} style={{ marginBottom: s * 0.012 }}>
              <div>{name}</div>
              <div style={{ height: s * 0.018, background: '#334155', borderRadius: s * 0.01 }}>
                <div style={{ width: `${v * 100}%`, height: '100%', background: c, borderRadius: s * 0.01 }} />
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const toon3d = { Backdrop, Overlay, textStyle: () => ({ fontWeight: 900, textShadow: '0 0.05em 0.12em #00000066' }) };
