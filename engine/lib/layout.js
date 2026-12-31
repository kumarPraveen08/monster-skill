// Places a layer on the frame. Positions are fractions of the frame, or of the
// safe area for layers that should stay clear of platform buttons.
const ANCHORS = {
  center: [0.5, 0.5], 'top-left': [0, 0], top: [0.5, 0], 'top-right': [1, 0], left: [0, 0.5],
  right: [1, 0.5], 'bottom-left': [0, 1], bottom: [0.5, 1], 'bottom-right': [1, 1],
};
// Full-bleed media and 3D fill the frame; everything else stays inside the safe area.
const FULL_FRAME_BY_DEFAULT = new Set(['image', 'video', 'model3d', 'map']);

export function areaFor(layer, frame) {
  const useSafe = layer.safeArea ?? !FULL_FRAME_BY_DEFAULT.has(layer.type);
  const { width: W, height: H, safe } = frame;
  if (!useSafe) return { left: 0, top: 0, width: W, height: H };
  return { left: safe.left, top: safe.top, width: W - safe.left - safe.right, height: H - safe.top - safe.bottom };
}

/** CSS for a layer's box: absolute position, size and transform. */
export function boxStyle(layer, state, frame, { defaultWidth, defaultHeight, square = false } = {}) {
  const area = areaFor(layer, frame);
  const w = layer.width ?? defaultWidth;
  const h = layer.height ?? defaultHeight;
  if (square) {
    // Circles stay round on every aspect ratio: the smaller of the two sizes wins.
    const side = Math.min(w * area.width, (h ?? w) * area.height);
    const [ax, ay] = ANCHORS[layer.anchor ?? 'center'];
    return {
      position: 'absolute',
      left: area.left + (state.x + state.dx) * area.width,
      top: area.top + (state.y + state.dy) * area.height,
      width: side,
      height: side,
      transform: `translate(${-ax * 100}%, ${-ay * 100}%) rotate(${state.rotate}deg) scale(${state.scale})`,
      transformOrigin: `${ax * 100}% ${ay * 100}%`,
      opacity: state.opacity,
    };
  }
  const [ax, ay] = ANCHORS[layer.anchor ?? 'center'];
  const cx = area.left + (state.x + state.dx) * area.width;
  const cy = area.top + (state.y + state.dy) * area.height;
  return {
    position: 'absolute',
    left: cx,
    top: cy,
    width: w == null ? undefined : w * area.width,
    height: h == null ? undefined : h * area.height,
    transform: `translate(${-ax * 100}%, ${-ay * 100}%) rotate(${state.rotate}deg) scale(${state.scale})`,
    transformOrigin: `${ax * 100}% ${ay * 100}%`,
    opacity: state.opacity,
  };
}

export const shortSide = (frame) => Math.min(frame.width, frame.height);
