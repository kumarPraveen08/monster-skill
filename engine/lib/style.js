// Applies a resolved style to a scene: its colours, font, line weight, motion
// speed, default transition and default entrances. Pure data in, data out.

export function sceneStyle(spec, scene, styles) {
  const id = (scene.style ?? spec.defaults?.style ?? '').split('@')[0];
  return id ? styles?.[id] ?? null : null;
}

/** The defaults a scene's layers see: spec defaults win over the style. */
export function sceneDefaults(spec, style) {
  const t = style?.tokens ?? {};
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
  if (!styles || !Object.keys(styles).length) return spec;
  const scenes = spec.scenes.map((scene) => {
    const st = sceneStyle(spec, scene, styles);
    if (!st) return scene;
    return {
      ...scene,
      background: scene.background ?? st.tokens.background,
      transition: scene.transition ?? spec.defaults?.transition ?? st.tokens.transition,
    };
  });
  return { ...spec, scenes };
}
