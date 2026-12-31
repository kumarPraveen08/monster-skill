// Turns a layer's animations into its look at one moment. Pure: the same
// layer and time always give the same result, so any frame renders alone.
import { Easing, interpolate } from 'remotion';

const EASINGS = {
  linear: Easing.linear,
  ease: Easing.ease,
  'ease-in': Easing.in(Easing.cubic),
  'ease-out': Easing.out(Easing.cubic),
  'ease-in-out': Easing.inOut(Easing.cubic),
  'back-out': Easing.out(Easing.back(1.7)),
  'elastic-out': Easing.out(Easing.elastic(1)),
  'bounce-out': Easing.bounce,
  step: (t) => (t < 1 ? 0 : 1),
};

const PRESET_EASING = { pop: 'back-out', grow: 'ease-out', spin: 'linear', float: 'linear', typewriter: 'linear', draw: 'ease-in-out' };

export function progressAt(t, start = 0, duration = 0.5, easing = 'ease-out') {
  if (duration <= 0) return t >= start ? 1 : 0;
  const raw = interpolate(t, [start, start + duration], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (EASINGS[easing] ?? EASINGS['ease-out'])(raw);
}

/** The animated state of a layer at t seconds into its scene. */
export function layerState(layer, t) {
  const s = {
    x: layer.x ?? 0.5,
    y: layer.y ?? 0.5,
    dx: 0,
    dy: 0,
    opacity: layer.opacity ?? 1,
    scale: 1,
    rotate: layer.rotate ?? 0,
    spin: 0,
    draw: 1,
    reveal: 1,
    progress: 1,
  };
  for (const a of layer.animations ?? []) {
    const start = a.start ?? 0;
    const duration = a.duration ?? 0.5;
    if (a.preset) {
      const p = progressAt(t, start, duration, a.easing ?? PRESET_EASING[a.preset]);
      switch (a.preset) {
        case 'fade-in': s.opacity *= p; break;
        case 'fade-out': s.opacity *= 1 - p; break;
        case 'rise': s.opacity *= p; s.dy += 0.05 * (1 - p); break;
        case 'drop': s.opacity *= p; s.dy -= 0.05 * (1 - p); break;
        case 'pop': s.scale *= p; break;
        case 'slide-in-left': s.opacity *= p; s.dx -= 0.3 * (1 - p); break;
        case 'slide-in-right': s.opacity *= p; s.dx += 0.3 * (1 - p); break;
        case 'grow':
          if (layer.type === 'chart') s.progress *= p;
          else s.scale *= 0.6 + 0.4 * p;
          if (layer.type !== 'chart') s.opacity *= Math.min(1, p * 2);
          break;
        case 'draw': s.draw *= p; break;
        case 'typewriter': s.reveal *= p; break;
        case 'count-up': s.progress *= p; break;
        case 'spin': s.spin += 360 * p; break;
        case 'float': {
          const phase = Math.max(0, t - start) / Math.max(duration, 0.001);
          s.dy += 0.02 * Math.sin(phase * Math.PI * 2);
          break;
        }
        default: break;
      }
    } else {
      const v = interpolate(progressAt(t, start, duration, a.easing ?? 'ease-in-out'), [0, 1], [a.from, a.to]);
      switch (a.property) {
        case 'opacity': s.opacity = v; break;
        case 'x': s.x = v; break;
        case 'y': s.y = v; break;
        case 'scale': s.scale *= v; break;
        case 'rotate': s.rotate = v; break;
        case 'draw': s.draw = v; break;
        case 'value': s.progress = v; break;
        default: break;
      }
    }
  }
  return s;
}

/** Is the layer on screen at t seconds into its scene? */
export function layerVisible(layer, t) {
  return t >= (layer.start ?? 0) && (layer.end == null || t < layer.end);
}
