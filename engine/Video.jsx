import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { resolveTimeline } from './lib/timeline.js';
import { layerState, layerVisible } from './lib/animate.js';
import { TextLayer } from './layers/TextLayer.jsx';
import { ShapeLayer } from './layers/ShapeLayer.jsx';
import { ImageLayer, VideoLayer } from './layers/MediaLayers.jsx';
import { ChartLayer } from './layers/ChartLayer.jsx';
import { Model3DLayer } from './layers/Model3DLayer.jsx';
import { MapLayer } from './layers/MapLayer.jsx';
import { zoom } from './lib/zoom.jsx';
import { AudioTracks } from './AudioTracks.jsx';
import { BrandFont, BrandLogo } from './Brand.jsx';
import { Captions } from './Captions.jsx';
import { DefaultCharacter, FAMILIES } from './families/index.js';
import { applyStyles, brandStyles, sceneDefaults, sceneStyle, styledLayer } from './lib/style.js';

const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const LAYERS = { text: TextLayer, shape: ShapeLayer, image: ImageLayer, video: VideoLayer, chart: ChartLayer, model3d: Model3DLayer, map: MapLayer };

function presentation(type) {
  switch (type) {
    case 'slide-left': return slide({ direction: 'from-right' });
    case 'slide-right': return slide({ direction: 'from-left' });
    case 'slide-up': return slide({ direction: 'from-bottom' });
    case 'slide-down': return slide({ direction: 'from-top' });
    case 'wipe': return wipe({ direction: 'from-left' });
    case 'zoom': return zoom();
    default: return fade();
  }
}

const Scene = ({ scene, info, timeline, spec, styles }) => {
  const frame = useCurrentFrame(); // frame within this scene
  const t = frame / timeline.fps;
  const style = sceneStyle(spec, scene, styles);
  const family = style ? FAMILIES[style.family] : null;
  const defaults = style ? sceneDefaults(spec, style) : spec.brand ? { ...spec.defaults, ...defined(sceneDefaults(spec, null)) } : spec.defaults ?? {};
  const layout = { width: timeline.width, height: timeline.height, safe: timeline.safe, fps: timeline.fps };
  const sceneProgress = Math.min(1, frame / Math.max(1, info.frames - 1));
  const familyProps = { style, layout, t, frame, sceneProgress, sceneId: scene.id, sceneIndex: info.index, spec };
  return (
    <AbsoluteFill style={{ background: scene.background ?? spec.canvas.background ?? '#000000', overflow: 'hidden' }}>
      {family?.Backdrop ? <family.Backdrop {...familyProps} /> : null}
      {(scene.layers ?? []).map((raw, i) => {
        const layer = styledLayer(raw, style);
        const Component = layer.type === 'character' ? family?.Character ?? DefaultCharacter : family?.layers?.[layer.type] ?? LAYERS[layer.type];
        if (!Component || !layerVisible(layer, t)) return null;
        const local = t - (layer.start ?? 0);
        return (
          <Component
            key={layer.id ?? i}
            layer={layer}
            state={layerState(layer, local)}
            frame={layout}
            defaults={defaults}
            language={spec.language}
            sceneProgress={sceneProgress}
            t={local}
            style={style}
            textStyle={family?.textStyle ? family.textStyle(style, layer) : null}
          />
        );
      })}
      {family?.Overlay ? <family.Overlay {...familyProps} /> : null}
    </AbsoluteFill>
  );
};

export const Video = ({ spec: rawSpec, styles: rawStyles, narrationTimings, audio, captions, silent }) => {
  const styles = brandStyles(rawStyles, rawSpec.brand);
  const spec = applyStyles(rawSpec, styles);
  const timeline = resolveTimeline(spec, { narrationTimings });
  const items = [];
  timeline.scenes.forEach((info, i) => {
    const scene = spec.scenes[i];
    items.push(
      <TransitionSeries.Sequence key={`s-${scene.id}`} durationInFrames={info.frames}>
        <Scene scene={scene} info={info} timeline={timeline} spec={spec} styles={styles} />
      </TransitionSeries.Sequence>,
    );
    if (info.transition.frames > 0) {
      items.push(<TransitionSeries.Transition key={`t-${scene.id}`} presentation={presentation(info.transition.type)} timing={linearTiming({ durationInFrames: info.transition.frames })} />);
    }
  });
  return (
    <AbsoluteFill style={{ background: spec.canvas.background ?? '#000000' }}>
      {spec.brand?.font?.src ? <BrandFont font={spec.brand.font} /> : null}
      <TransitionSeries>{items}</TransitionSeries>
      {spec.brand?.logo ? <BrandLogo brand={spec.brand} layout={{ width: timeline.width, height: timeline.height, safe: timeline.safe }} /> : null}
      <Captions spec={spec} words={captions} narrationTimings={narrationTimings} styles={styles} />
      {silent ? null : <AudioTracks audio={audio} />}
    </AbsoluteFill>
  );
};
