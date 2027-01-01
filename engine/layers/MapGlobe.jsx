import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import world from '../data/world.json';
import { CameraRig } from '../families/three-common.jsx';
import { angleBetween, greatCircle, rings, toVector } from '../lib/geo.js';

const smooth = (x) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};
const ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
const FOV = 40;

// The world painted once onto an equirectangular texture: water, a light grid, land and borders.
// Painted once per page and colour set; every frame after that reuses it.
const textures = new Map();
function worldTexture(colors) {
  const key = JSON.stringify(colors);
  if (!textures.has(key)) textures.set(key, paintWorld(colors));
  return textures.get(key);
}

function paintWorld(colors) {
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = colors.water;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = colors.grid;
  g.lineWidth = 1.5;
  for (let lon = -180; lon <= 180; lon += 15) {
    g.beginPath();
    g.moveTo(((lon + 180) / 360) * W, 0);
    g.lineTo(((lon + 180) / 360) * W, H);
    g.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    g.beginPath();
    g.moveTo(0, ((90 - lat) / 180) * H);
    g.lineTo(W, ((90 - lat) / 180) * H);
    g.stroke();
  }
  g.fillStyle = colors.land;
  g.strokeStyle = colors.border;
  g.lineWidth = 1.2;
  g.lineJoin = 'round';
  for (const c of world.countries) {
    g.beginPath();
    for (const ring of rings(c, world.scale)) {
      ring.forEach(([lon, lat], i) => {
        const x = ((lon + 180) / 360) * W;
        const y = ((90 - lat) / 180) * H;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.closePath();
    }
    g.fill('evenodd');
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Camera placement for the globe at a point in the scene, shared by the 3D scene and the label overlay. */
export function globeCamera(route, progress, aspect = 1) {
  const vs = route.map((r) => toVector(r.lon, r.lat));
  const sum = vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);
  const len = Math.hypot(...sum) || 1;
  const dir = sum.map((v) => v / len);
  let span = 0;
  for (let i = 0; i < route.length; i++) for (let j = i + 1; j < route.length; j++) span = Math.max(span, angleBetween(route[i], route[j]));
  const z = smooth(progress / 0.45);
  const far = 3.6;
  // Close enough that the whole route fills about two thirds of the narrower side.
  const half = Math.atan(Math.tan(((FOV / 2) * Math.PI) / 180) * Math.min(1, aspect));
  const near = Math.min(far - 0.2, Math.max(1.28, Math.cos(span / 2) + (Math.sin(span / 2) * 1.5) / Math.tan(half)));
  const dist = far + (near - far) * z;
  // Swing in from the west while zooming, and look a little from the south so the arc stands up.
  const swing = (1 - z) * 0.6;
  const c = Math.cos(swing);
  const s = Math.sin(swing);
  const turned = [dir[0] * c - dir[2] * s, dir[1] - 0.12 * z, dir[0] * s + dir[2] * c];
  const tl = Math.hypot(...turned);
  return { position: turned.map((v) => (v / tl) * dist), dist, span };
}

function arcPoints(route, span) {
  const pts = [];
  const at = [0];
  for (let i = 1; i < route.length; i++) {
    const leg = greatCircle(route[i - 1], route[i], 64);
    const w = angleBetween(route[i - 1], route[i]);
    const h = 0.004 + w * 0.18 + span * 0.02;
    const lifted = leg.map(([lon, lat], k) => toVector(lon, lat, 1.002 + h * Math.sin((Math.PI * k) / (leg.length - 1))));
    pts.push(...(i === 1 ? lifted : lifted.slice(1)));
    at.push(pts.length - 1);
  }
  return { pts, at };
}

// partOfLine works in 2D; for 3D points we walk the same way by hand.
function partOf3d(points, p) {
  const seg = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
    seg.push(d);
    total += d;
  }
  const want = Math.max(0, Math.min(1, p)) * total;
  const out = [points[0]];
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    if (acc + seg[i - 1] >= want) {
      const f = seg[i - 1] ? (want - acc) / seg[i - 1] : 0;
      out.push(points[i - 1].map((v, k) => v + (points[i][k] - v) * f));
      return { points: out, reached: i - 1 + f };
    }
    acc += seg[i - 1];
    out.push(points[i]);
  }
  return { points: out, reached: points.length - 1 };
}

export const MapGlobe = ({ layer, width, height, frame, colors, progress, font }) => {
  const route = layer.route;
  const texture = useMemo(() => worldTexture(colors), [colors]);
  const cam = globeCamera(route, progress, width / height);
  const drawn = ease((progress - 0.25) / 0.6);
  const arc = useMemo(() => arcPoints(route, cam.span), [route, cam.span]);
  const part = partOf3d(arc.pts, drawn);
  const tube = useMemo(() => {
    if (part.points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(part.points.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, Math.max(8, part.points.length * 2), 0.0022 * cam.dist, 8, false);
  }, [part.points, cam.dist]);

  // Labels are drawn flat on top, at each stop's place on screen.
  const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.01, 100);
  camera.position.set(...cam.position);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const s = Math.min(frame.width, frame.height);
  const labelSize = s * 0.034;
  const stops = route.map((stop, i) => {
    const v = new THREE.Vector3(...toVector(stop.lon, stop.lat, 1.003));
    const facing = v.clone().normalize().dot(camera.position.clone().normalize()) > 0.15;
    const p = v.clone().project(camera);
    const reached = drawn > 0 && part.reached >= arc.at[i] - 0.5;
    return { stop, v, facing, x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height, reached };
  });
  const pinR = 0.008 * cam.dist;
  return (
    <div style={{ position: 'absolute', inset: 0, background: colors.space ?? '#05070d' }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: FOV, position: cam.position }} gl={{ preserveDrawingBuffer: true, antialias: true }}>
        <CameraRig position={cam.position} fov={FOV} />
        <ambientLight intensity={1.6} />
        <directionalLight position={[cam.position[0] * 2 + 2, cam.position[1] * 2 + 3, cam.position[2] * 2]} intensity={1.4} />
        <mesh>
          <sphereGeometry args={[1, 128, 96]} />
          <meshLambertMaterial map={texture} />
        </mesh>
        <mesh scale={1.025}>
          <sphereGeometry args={[1, 64, 48]} />
          <meshBasicMaterial color={colors.route} transparent opacity={0.06} side={THREE.BackSide} />
        </mesh>
        {tube ? (
          <mesh geometry={tube}>
            <meshBasicMaterial color={colors.route} />
          </mesh>
        ) : null}
        {stops.map(({ v, reached }, i) =>
          reached ? (
            <mesh key={i} position={v}>
              <sphereGeometry args={[pinR, 16, 12]} />
              <meshBasicMaterial color={colors.pin} />
            </mesh>
          ) : null,
        )}
      </ThreeCanvas>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }}>
        {stops.map(({ stop, facing, x, y, reached }, i) =>
          reached && facing && stop.name ? (
            <text key={i} x={x} y={y - s * 0.032} textAnchor="middle" fontSize={labelSize} fontWeight={700} fill={colors.text} fontFamily={font} paintOrder="stroke" stroke={colors.water} strokeWidth={labelSize * 0.22}>
              {stop.name}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
};
