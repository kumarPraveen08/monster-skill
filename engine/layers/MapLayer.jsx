import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import world from '../data/world.json';
import { boxStyle, shortSide } from '../lib/layout.js';
import { greatCircle, mercator, partOfLine, rings } from '../lib/geo.js';
import { MapGlobe } from './MapGlobe.jsx';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;
const smooth = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

export const MAP_DEFAULTS = { water: '#0e1726', land: '#22324a', border: '#3a4f6e', grid: '#16233a', route: '#ffb000', text: '#f4f6fb', pin: '#ffffff' };

const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c ?? '') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : null);
const mix = (a, b, t) => {
  const [x, y] = [hex(a), hex(b)];
  if (!x || !y) return null;
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

const luma = (c) => {
  const v = hex(c);
  return v ? (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255 : null;
};

/**
 * Colours for the map. A style with map tokens sets them; any other style gets a map
 * drawn in its own colours (sea in its background, land a step towards its text colour).
 */
export function mapColors(style, defaults) {
  const t = style?.tokens ?? {};
  if (t.map) return { ...MAP_DEFAULTS, route: t.accent ?? MAP_DEFAULTS.route, text: t.text ?? MAP_DEFAULTS.text, ...t.map };
  const fg = t.text ?? defaults?.color;
  // The sea takes the style's background, unless the style's text would vanish on it
  // (bright text over a bright sky): then the sea is a deep shade of that background.
  let bg = t.background;
  const [lb, lf] = [luma(bg), luma(fg)];
  if (lb != null && lf != null && Math.abs(lb - lf) < 0.45) bg = mix(bg, lf > 0.5 ? '#000000' : '#ffffff', 0.78);
  const land = mix(bg, fg, 0.14);
  if (!land) return { ...MAP_DEFAULTS, route: t.accent ?? defaults?.accent ?? MAP_DEFAULTS.route };
  return { water: bg, land, border: mix(bg, fg, 0.32), grid: mix(bg, fg, 0.06), route: t.accent ?? MAP_DEFAULTS.route, text: fg, pin: bg, space: mix(bg, '#000000', 0.5) };
}

/** When each part of the map's motion happens, as shares of the scene. */
export function mapTiming(p) {
  return { zoom: smooth(p / 0.4), route: ease((p - 0.18) / 0.62), labels: p };
}

// Where each stop sits along the whole route (0 to 1), and the route's points.
function routeLine(route, project) {
  const pts = [];
  const at = [0];
  for (let i = 1; i < route.length; i++) {
    const leg = greatCircle(route[i - 1], route[i], 48).map(([lon, lat]) => project(lon, lat));
    // Lift short legs into a gentle arc so a trip reads as travel, not a ruler line.
    const [ax, ay] = leg[0];
    const [bx, by] = leg[leg.length - 1];
    const len = Math.hypot(bx - ax, by - ay);
    const nx = len ? -(by - ay) / len : 0;
    const ny = len ? (bx - ax) / len : 0;
    const lifted = leg.map(([x, y], k) => {
      const u = k / (leg.length - 1);
      const bump = Math.sin(Math.PI * u) * len * 0.12;
      return [x + nx * bump * -1, y + ny * bump * -1];
    });
    pts.push(...(i === 1 ? lifted : lifted.slice(1)));
    at.push(pts.length - 1);
  }
  return { pts, at };
}

const FlatMap = ({ layer, frame, box, colors, progress, font }) => {
  const W = box.width;
  const H = box.height;
  const route = layer.route;
  const s = shortSide(frame);
  const { zoom, route: drawn } = mapTiming(progress);

  // Fit the route with room around it; very close stops still show a region, not a street.
  const merc = route.map((r) => mercator(r.lon, r.lat));
  const xs = merc.map((m) => m[0]);
  const ys = merc.map((m) => m[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const minSpan = 0.2; // about 11 degrees, so a short trip still shows its region
  const spanX = Math.max(minSpan, Math.max(...xs) - Math.min(...xs));
  const spanY = Math.max(minSpan, Math.max(...ys) - Math.min(...ys));
  const fit = Math.min((W * 0.62) / spanX, (H * 0.5) / spanY);
  const scale = fit * (0.45 + 0.55 * zoom);
  const project = (lon, lat) => {
    const [mx, my] = mercator(lon, lat);
    return [W / 2 + (mx - cx) * scale, H / 2 - (my - cy) * scale];
  };

  // Only countries whose box can be on screen are drawn.
  const half = [(W / 2) / scale, (H / 2) / scale];
  const view = [cx - half[0], cy - half[1], cx + half[0], cy + half[1]];
  const paths = world.countries
    .filter((c) => {
      const [a, b] = mercator(c.box[0] / world.scale, c.box[1] / world.scale);
      const [d, e] = mercator(c.box[2] / world.scale, c.box[3] / world.scale);
      return d >= view[0] && a <= view[2] && e >= view[1] && b <= view[3];
    })
    .map((c) => ({
      key: c.a3 + c.name,
      d: rings(c, world.scale)
        .map((ring) => `M${ring.map(([lon, lat]) => project(lon, lat).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`)
        .join(''),
    }));

  const line = routeLine(route, project);
  const part = partOfLine(line.pts, drawn);
  const tip = part.points[part.points.length - 1];
  const lw = s * 0.006;
  const grid = [];
  for (let lon = -180; lon <= 180; lon += 10) grid.push(`M${project(lon, -80).join(' ')}L${project(lon, 80).join(' ')}`);
  for (let lat = -80; lat <= 80; lat += 10) grid.push(`M${project(-180, lat).join(' ')}L${project(180, lat).join(' ')}`);
  const labelSize = s * 0.034;
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
      <rect width={W} height={H} fill={colors.water} />
      <path d={grid.join('')} stroke={colors.grid} strokeWidth={s * 0.0015} fill="none" />
      {paths.map((p) => (
        <path key={p.key} d={p.d} fill={colors.land} stroke={colors.border} strokeWidth={s * 0.0018} strokeLinejoin="round" />
      ))}
      <polyline points={line.pts.map((q) => q.join(',')).join(' ')} fill="none" stroke={colors.route} strokeOpacity={0.18} strokeWidth={lw} strokeDasharray={`${lw * 1.5} ${lw * 2}`} />
      <polyline points={part.points.map((q) => q.join(',')).join(' ')} fill="none" stroke={colors.route} strokeWidth={lw} strokeLinecap="round" strokeLinejoin="round" />
      {route.map((stop, i) => {
        const [x, y] = project(stop.lon, stop.lat);
        const reached = part.reached >= line.at[i] - 0.5 || (i === 0 && drawn > 0) ;
        const pop = reached ? 1 : 0;
        const r = s * 0.012 * pop;
        const label = stop.name ?? '';
        const above = y > H * 0.25;
        return (
          <g key={i} opacity={pop}>
            <circle cx={x} cy={y} r={r * 1.9} fill={colors.route} opacity={0.25} />
            <circle cx={x} cy={y} r={r} fill={colors.pin} stroke={colors.route} strokeWidth={s * 0.004} />
            {label ? (
              <text x={x} y={above ? y - s * 0.035 : y + s * 0.055} textAnchor="middle" fontSize={labelSize} fontWeight={700} fill={colors.text} fontFamily={font} paintOrder="stroke" stroke={colors.water} strokeWidth={labelSize * 0.22}>
                {label}
              </text>
            ) : null}
          </g>
        );
      })}
      {drawn > 0 && drawn < 1 ? <circle cx={tip[0]} cy={tip[1]} r={lw * 1.6} fill={colors.pin} /> : null}
    </svg>
  );
};

export const MapLayer = ({ layer, state, frame, defaults, sceneProgress, style }) => {
  const box = boxStyle(layer, state, frame, { defaultWidth: 1, defaultHeight: 1 });
  // Keyed by value: the defaults object is new on every frame, and the globe's texture follows these colours.
  const colorKey = JSON.stringify(mapColors(style, defaults));
  const colors = useMemo(() => JSON.parse(colorKey), [colorKey]);
  const view = layer.view ?? style?.options?.view ?? '2d';
  const font = `${defaults?.font ?? 'Inter'}, "Noto Sans Devanagari", sans-serif`;
  const s = shortSide(frame);
  const safeBottom = frame.height - (frame.safe?.bottom ?? frame.height * 0.05);
  const safeRight = frame.width - (frame.safe?.right ?? frame.width * 0.05);
  return (
    <AbsoluteFill>
      <div style={{ ...box, overflow: 'hidden' }}>
        {view === '3d' ? (
          <MapGlobe layer={layer} width={box.width} height={box.height} frame={frame} colors={colors} progress={sceneProgress} font={font} />
        ) : (
          <FlatMap layer={layer} frame={frame} box={box} colors={colors} progress={sceneProgress} font={font} />
        )}
      </div>
      <div style={{ position: 'absolute', left: 0, width: safeRight, top: safeBottom - s * 0.03, textAlign: 'right', fontFamily: 'Inter, sans-serif', fontSize: s * 0.018, color: colors.text, opacity: 0.85 * state.opacity }}>
        {world.attribution}
      </div>
    </AbsoluteFill>
  );
};
