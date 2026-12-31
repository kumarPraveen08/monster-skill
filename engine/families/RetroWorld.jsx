import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Box, CameraRig, Stage } from './three-common.jsx';
import { hash, rng } from './util.js';

// Early-2000s style 3D: a block city, a boxy car driving down the road and a
// chase camera, rendered small and scaled up. Options: hud (an original
// on-screen display), missionCard, pixel, terrain (low-poly hills).
const City = ({ seed, t, pal }) => {
  const r = rng(seed);
  const blocks = [];
  for (let i = -6; i <= 6; i++) {
    for (const side of [-1, 1]) {
      const h = 1 + r() * 5;
      blocks.push(<Box key={`${i}${side}`} p={[side * (3.2 + r() * 0.6), h / 2, i * 3.2]} s={[2.2, h, 2.4]} c={pal[Math.floor(r() * pal.length)]} />);
    }
  }
  const z = 12 - ((t * 6) % 30);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshLambertMaterial color="#3f6212" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[4, 80]} />
        <meshLambertMaterial color="#374151" />
      </mesh>
      {Array.from({ length: 20 }, (_, i) => <Box key={`m${i}`} p={[0, 0.02, -38 + i * 4]} s={[0.15, 0.02, 1.6]} c="#e5e7eb" />)}
      {blocks}
      <group position={[0.8, 0, z]}>
        <Box p={[0, 0.55, 0]} s={[1.4, 0.6, 2.8]} c="#dc2626" />
        <Box p={[0, 1.05, -0.2]} s={[1.2, 0.45, 1.4]} c="#1f2937" />
        {[[-0.7, 1], [0.7, 1], [-0.7, -1], [0.7, -1]].map(([x, zz], i) => <Box key={i} p={[x, 0.25, zz]} s={[0.2, 0.5, 0.5]} c="#111827" />)}
      </group>
      <CameraRig position={[5.5, 6.5, z + 13]} target={[0.8, 0.8, z - 3]} />
    </>
  );
};

const Hills = ({ seed, t, pal }) => {
  const r = rng(seed);
  const peaks = Array.from({ length: 14 }, () => [(r() - 0.5) * 40, -10 - r() * 30, 1 + r() * 4, pal[Math.floor(r() * pal.length)]]);
  const a = t * 0.25;
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[120, 120]} />
        <meshLambertMaterial color={pal[0]} />
      </mesh>
      {peaks.map(([x, z, h, c], i) => (
        <mesh key={i} position={[x, h / 2, z]}>
          <coneGeometry args={[h * 1.3, h, 5]} />
          <meshLambertMaterial color={c} flatShading />
        </mesh>
      ))}
      <mesh position={[0, 2.2 + Math.sin(t * 2) * 0.3, 0]} rotation={[0, t, 0]}>
        <octahedronGeometry args={[1, 0]} />
        <meshLambertMaterial color="#facc15" flatShading />
      </mesh>
      <CameraRig position={[Math.sin(a) * 9, 3.5, Math.cos(a) * 9]} target={[0, 1.5, 0]} />
    </>
  );
};

const Backdrop = ({ style, layout, t, sceneId }) => {
  const o = style.options ?? {};
  const tk = style.tokens;
  const pal = tk.palette?.length ? tk.palette : ['#94a3b8', '#64748b', '#a16207', '#0e7490'];
  return (
    <Stage layout={layout} pixel={o.pixel ?? 3} background={`linear-gradient(${tk.background2 ?? '#7dd3fc'}, ${tk.background})`}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 10, 6]} intensity={1.2} />
      <fog attach="fog" args={[tk.background, 18, 55]} />
      {o.terrain ? <Hills seed={hash(sceneId)} t={t} pal={pal} /> : <City seed={hash(sceneId)} t={t} pal={pal} />}
    </Stage>
  );
};

const Hud = ({ layout, t, sceneProgress, isLast, style }) => {
  const { width: W, height: H, safe } = layout;
  const s = Math.min(W, H);
  const money = Math.floor(1250 + t * 340);
  const card = style.options?.missionCard && isLast && sceneProgress > 0.55;
  const cardP = Math.min(1, (sceneProgress - 0.55) / 0.15);
  return (
    <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', fontWeight: 800, color: '#fff' }}>
      <div style={{ position: 'absolute', left: safe.left + s * 0.03, top: safe.top + s * 0.03 }}>
        {[['#22c55e', 0.82], ['#38bdf8', 0.55]].map(([c, v], i) => (
          <div key={i} style={{ width: s * 0.26, height: s * 0.022, marginBottom: s * 0.012, background: '#00000088', border: `${s * 0.003}px solid #fff` }}>
            <div style={{ width: `${v * 100}%`, height: '100%', background: c }} />
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', right: safe.right + s * 0.03, top: safe.top + s * 0.025, fontSize: s * 0.05, letterSpacing: '0.04em', textShadow: '0.06em 0.06em 0 #000' }}>{`¤ ${String(money).padStart(7, '0')}`}</div>
      <svg style={{ position: 'absolute', left: safe.left + s * 0.03, bottom: safe.bottom + s * 0.03 }} width={s * 0.2} height={s * 0.2}>
        <circle cx={s * 0.1} cy={s * 0.1} r={s * 0.095} fill="#0f172acc" stroke="#fff" strokeWidth={s * 0.004} />
        <rect x={s * 0.095} y={s * 0.02} width={s * 0.01} height={s * 0.16} fill="#475569" />
        <polygon points={`${s * 0.1},${s * 0.085} ${s * 0.092},${s * 0.11} ${s * 0.108},${s * 0.11}`} fill="#facc15" />
        <circle cx={s * 0.14} cy={s * 0.05} r={s * 0.008} fill="#f472b6" />
      </svg>
      {card ? (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', background: `rgba(0,0,0,${0.35 * cardP})` }}>
          <div style={{ transform: `scale(${0.6 + 0.4 * cardP})`, opacity: cardP, textAlign: 'center' }}>
            <div style={{ fontSize: s * 0.085, fontStyle: 'italic', letterSpacing: '0.03em', background: 'linear-gradient(#fde047, #f59e0b)', WebkitBackgroundClip: 'text', color: 'transparent', WebkitTextStroke: `${s * 0.002}px #000` }}>{style.options?.cardText ?? 'MISSION COMPLETE'}</div>
            <div style={{ fontSize: s * 0.045, marginTop: s * 0.01, textShadow: '0.06em 0.06em 0 #000' }}>+ ¤ 500</div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

const Overlay = (props) => (props.style.options?.hud ? <Hud {...props} isLast={props.sceneIndex === props.spec.scenes.length - 1} /> : null);

export const retro3d = { Backdrop, Overlay, textStyle: () => ({ fontWeight: 800, textShadow: '0.07em 0.07em 0 #000', letterSpacing: '0.02em' }) };
