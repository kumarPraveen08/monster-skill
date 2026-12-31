import React from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { boxStyle } from '../lib/layout.js';

const GEOMETRY = {
  box: () => <boxGeometry args={[1.4, 1.4, 1.4]} />,
  sphere: () => <sphereGeometry args={[1, 24, 16]} />,
  icosahedron: () => <icosahedronGeometry args={[1.2, 0]} />,
  torus: () => <torusGeometry args={[0.9, 0.35, 16, 48]} />,
  cone: () => <coneGeometry args={[1, 1.8, 24]} />,
  cylinder: () => <cylinderGeometry args={[0.9, 0.9, 1.6, 24]} />,
  plane: () => <planeGeometry args={[2, 2]} />,
};

// Everything below is set from the current state only: camera, rotation and
// lights are recomputed for every frame, so any frame renders on its own.
export const Model3DLayer = ({ layer, state, frame, sceneProgress }) => {
  const box = boxStyle(layer, { ...state, scale: 1 }, frame, { defaultWidth: 1, defaultHeight: 1 });
  const w = Math.round(box.width);
  const h = Math.round(box.height);
  const distance = layer.camera?.distance ?? 4.5;
  const orbit = (layer.camera?.orbit ?? 0) * Math.PI * 2 * sceneProgress;
  const position = [Math.sin(orbit) * distance, distance * 0.25, Math.cos(orbit) * distance];
  const make = GEOMETRY[layer.primitive ?? 'box'] ?? GEOMETRY.box;
  const rad = (d) => (d * Math.PI) / 180;
  return (
    <div style={{ ...box, transform: box.transform.replace(/scale\([^)]*\)/, '') }}>
      <ThreeCanvas width={w} height={h} camera={{ fov: 40, position }} gl={{ preserveDrawingBuffer: true, antialias: true }}>
        <CameraRig position={position} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 4, 5]} intensity={1.4} />
        <mesh rotation={[rad(state.rotate * 0.3), rad(state.spin + state.rotate), 0]} scale={state.scale}>
          {make()}
          <meshStandardMaterial color={layer.color ?? '#cccccc'} flatShading={layer.flatShading ?? false} roughness={0.6} metalness={0.05} />
        </mesh>
      </ThreeCanvas>
    </div>
  );
};

// The Canvas camera prop only applies once, so place the camera on every render.
const CameraRig = ({ position }) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(position[0], position[1], position[2]);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return null;
};
