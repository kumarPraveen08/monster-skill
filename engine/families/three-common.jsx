import React from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill } from 'remotion';

// Places the camera on every render; the Canvas camera prop only applies once.
export const CameraRig = ({ position, target = [0, 0, 0], fov }) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(position[0], position[1], position[2]);
  if (fov) camera.fov = fov;
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateProjectionMatrix();
  return null;
};

/**
 * A full-frame 3D canvas. With pixel > 1 the scene renders at a fraction of
 * the size and is scaled up without smoothing, for chunky retro pixels.
 */
export const Stage = ({ layout, pixel = 1, background, children, camera }) => {
  const w = Math.max(2, Math.round(layout.width / pixel));
  const h = Math.max(2, Math.round(layout.height / pixel));
  return (
    <AbsoluteFill style={{ background }}>
      <div style={{ width: w, height: h, transform: `scale(${pixel})`, transformOrigin: '0 0', imageRendering: pixel > 1 ? 'pixelated' : 'auto' }}>
        <ThreeCanvas width={w} height={h} camera={{ fov: 45, position: camera?.position ?? [0, 4, 10] }} gl={{ preserveDrawingBuffer: true, antialias: pixel === 1 }} style={{ imageRendering: pixel > 1 ? 'pixelated' : 'auto' }}>
          {children}
        </ThreeCanvas>
      </div>
    </AbsoluteFill>
  );
};

export const Box = ({ p, s, c, flat = true, toon = false }) => (
  <mesh position={p}>
    <boxGeometry args={s} />
    {toon ? <meshToonMaterial color={c} /> : <meshLambertMaterial color={c} flatShading={flat} />}
  </mesh>
);
