import React from 'react';
import { CameraRig, Stage, Box } from './three-common.jsx';
import { hash, rng, clamp01 } from './util.js';

// Voxel scenes. "build": a small house and tree that build themselves block by
// block. "world": a blocky terrain where blocky avatars walk about.
function houseVoxels() {
  const v = [];
  for (let y = 0; y < 4; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    const wall = Math.abs(x) === 2 || Math.abs(z) === 2;
    if (!wall) continue;
    const door = z === 2 && x === 0 && y < 2;
    const window = Math.abs(x) === 2 && z === 0 && y === 2;
    if (!door && !window) v.push([x, y, z, y === 0 ? '#78716c' : '#d6a35c']);
  }
  for (let r = 0; r < 3; r++) for (let x = -3 + r; x <= 3 - r; x++) for (let z = -3 + r; z <= 3 - r; z++) if (Math.abs(x) === 3 - r || Math.abs(z) === 3 - r || r === 2) v.push([x, 4 + r, z, '#b91c1c']);
  for (let y = 0; y < 3; y++) v.push([5, y, 1, '#7c4a1e']);
  for (let x = 4; x <= 6; x++) for (let z = 0; z <= 2; z++) for (let y = 3; y <= 4; y++) v.push([x, y, z, '#16a34a']);
  return v;
}
const HOUSE = houseVoxels();

const Avatar = ({ p, t, c, phase }) => {
  const swing = Math.sin(t * 6 + phase) * 0.5;
  return (
    <group position={p} rotation={[0, phase, 0]}>
      <Box p={[0, 2.25, 0]} s={[0.8, 0.8, 0.8]} c="#f5c99b" />
      <Box p={[0.18, 2.3, 0.41]} s={[0.12, 0.12, 0.02]} c="#111" />
      <Box p={[-0.18, 2.3, 0.41]} s={[0.12, 0.12, 0.02]} c="#111" />
      <Box p={[0, 1.4, 0]} s={[0.8, 0.9, 0.45]} c={c} />
      <group position={[0.55, 1.8, 0]} rotation={[swing, 0, 0]}><Box p={[0, -0.4, 0]} s={[0.3, 0.85, 0.3]} c={c} /></group>
      <group position={[-0.55, 1.8, 0]} rotation={[-swing, 0, 0]}><Box p={[0, -0.4, 0]} s={[0.3, 0.85, 0.3]} c={c} /></group>
      <group position={[0.2, 0.95, 0]} rotation={[-swing, 0, 0]}><Box p={[0, -0.45, 0]} s={[0.35, 0.9, 0.35]} c="#1e3a8a" /></group>
      <group position={[-0.2, 0.95, 0]} rotation={[swing, 0, 0]}><Box p={[0, -0.45, 0]} s={[0.35, 0.9, 0.35]} c="#1e3a8a" /></group>
    </group>
  );
};

const Backdrop = ({ style, layout, t, sceneProgress, sceneId }) => {
  const o = style.options ?? {};
  const tk = style.tokens;
  const a = 0.6 + t * 0.2;
  if (o.mode === 'world') {
    const r = rng(hash(sceneId));
    const ground = [];
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
      const h = Math.floor(r() * 1.6);
      ground.push(<Box key={`${x},${z}`} p={[x, h - 0.5, z]} s={[1, 1, 1]} c={h ? '#4d7c0f' : '#65a30d'} />);
    }
    const walk = (t * 1.2) % 12;
    return (
      <Stage layout={layout} background={`linear-gradient(${tk.background2 ?? '#bae6fd'}, ${tk.background})`}>
        <ambientLight intensity={0.75} />
        <directionalLight position={[6, 10, 4]} intensity={1.1} />
        {ground}
        <Avatar p={[-6 + walk, 0.5, 1]} t={t} c={(tk.palette ?? [])[0] ?? '#ef4444'} phase={Math.PI / 2} />
        <Avatar p={[2, 0.5, -2 + Math.sin(t) * 0.5]} t={t} c={(tk.palette ?? [])[1] ?? '#3b82f6'} phase={0.4} />
        <CameraRig position={[Math.sin(a) * 17, 11, Math.cos(a) * 17]} target={[-1, 1, 0]} />
      </Stage>
    );
  }
  const built = clamp01(sceneProgress * 1.05) * HOUSE.length;
  return (
    <Stage layout={layout} background={`linear-gradient(${tk.background2 ?? '#e0f2fe'}, ${tk.background})`}>
      <ambientLight intensity={0.75} />
      <directionalLight position={[6, 10, 4]} intensity={1.1} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshLambertMaterial color="#84cc16" />
      </mesh>
      {HOUSE.map(([x, y, z, c], i) => {
        const p = clamp01(built - i);
        if (p <= 0) return null;
        return <Box key={i} p={[x, y + (1 - p) * 4, z]} s={[0.98, 0.98, 0.98]} c={c} />;
      })}
      <CameraRig position={[Math.sin(a) * 21, 13, Math.cos(a) * 21]} target={[1, 2.5, 0]} />
    </Stage>
  );
};

export const voxel = { Backdrop, textStyle: () => ({ fontWeight: 900, textShadow: '0.06em 0.06em 0 #000000aa' }) };
