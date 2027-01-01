// Applies a resolved style to a scene: its colours, font, line weight, motion
// speed, default transition and default entrances. Pure data in, data out.

export function sceneStyle(spec, scene, styles) {
  const id = (scene.style ?? spec.defaults?.style ?? '').split('@')[0];
  return id ? styles?.[id] ?? null : null;
}

/**
 * Styles with the brand kit laid over them: the brand's colours and font replace the
 * style's, and everything else (shapes, motion, families) stays the style's own.
 */
export function brandStyles(styles, brand) {
  if (!brand?.colors && !brand?.font) return styles;
  const c = brand.colors ?? {};
  const over = (tokens) => ({
    ...tokens,
    ...(c.background ? { background: c.background, background2: tokens.background2 ? c.background : undefined } : {}),
    ...(c.text ? { text: c.text } : {}),
    ...(c.accent ? { accent: c.accent } : {}),
    ...(c.muted ? { muted: c.muted } : {}),
    ...(c.palette ? { palette: c.palette } : {}),
    ...(brand.font ? { font: brand.font.family, ...(brand.font.weight ? { weight: brand.font.weight } : {}) } : {}),
    ...(tokens.map && (c.background || c.accent || c.text)
      ? { map: { ...tokens.map, ...(c.background ? { water: c.background } : {}), ...(c.accent ? { route: c.accent } : {}), ...(c.text ? { text: c.text } : {}) } }
      : {}),
  });
  return Object.fromEntries(Object.entries(styles ?? {}).map(([id, st]) => [id, { ...st, tokens: over(st.tokens ?? {}) }]));
}

/** The defaults a scene's layers see: spec defaults win over the style, and a brand fills in where there's no style. */
export function sceneDefaults(spec, style) {
  const b = spec.brand?.colors ?? {};
  const t = style?.tokens ?? { text: b.text, accent: b.accent, muted: b.muted, palette: b.palette, font: spec.brand?.font?.family, weight: spec.brand?.font?.weight };
  return {
    font: spec.defaults?.font ?? t.font,
    color: spec.defaults?.color ?? t.text,
    accent: t.accent,
    muted: t.muted,
    weight: t.weight,
    uppercase: t.uppercase,
    lineWeight: t.lineWeight,
    palette: t.palette ?? [],
  };
}

/** A layer with the style's motion applied: entrance when it has none, durations scaled by speed. */
export function styledLayer(layer, style) {
  const t = style?.tokens;
  if (!t) return layer;
  const speed = t.speed ?? 1;
  let animations = layer.animations;
  if ((!animations || animations.length === 0) && t.entrance && ['text', 'chart', 'shape'].includes(layer.type)) {
    animations = [{ preset: layer.type === 'chart' ? 'grow' : t.entrance }];
  }
  if (animations && speed !== 1) {
    animations = animations.map((a) => ({ ...a, start: a.start != null ? a.start / speed : a.start, duration: (a.duration ?? 0.5) / speed }));
  }
  return animations === layer.animations ? layer : { ...layer, animations };
}

/** The spec with each scene's background and transition filled from its style. */
export function applyStyles(spec, styles) {
  const brandBg = spec.brand?.colors?.background;
  if ((!styles || !Object.keys(styles).length) && !brandBg) return spec;
  const scenes = spec.scenes.map((scene) => {
    const st = sceneStyle(spec, scene, styles);
    if (!st) return brandBg && !scene.background ? { ...scene, background: brandBg } : scene;
    return {
      ...scene,
      background: scene.background ?? st.tokens.background,
      transition: scene.transition ?? spec.defaults?.transition ?? st.tokens.transition,
    };
  });
  return { ...spec, scenes };
}
