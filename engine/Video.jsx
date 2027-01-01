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
import { zoom } from './lib/zoom.jsx';
import { AudioTracks } from './AudioTracks.jsx';
import { Captions } from './Captions.jsx';

const LAYERS = { text: TextLayer, shape: ShapeLayer, image: ImageLayer, video: VideoLayer, chart: ChartLayer, model3d: Model3DLayer };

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

const Scene = ({ scene, info, timeline, spec }) => {
  const frame = useCurrentFrame(); // frame within this scene
  const t = frame / timeline.fps;
  const defaults = spec.defaults ?? {};
  const layout = { width: timeline.width, height: timeline.height, safe: timeline.safe, fps: timeline.fps };
  return (
    <AbsoluteFill style={{ background: scene.background ?? spec.canvas.background ?? '#000000', overflow: 'hidden' }}>
      {(scene.layers ?? []).map((layer, i) => {
        const Component = LAYERS[layer.type];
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
            sceneProgress={Math.min(1, frame / Math.max(1, info.frames - 1))}
          />
        );
      })}
    </AbsoluteFill>
  );
};

export const Video = ({ spec, narrationTimings, audio, captions, silent }) => {
  const timeline = resolveTimeline(spec, { narrationTimings });
  const items = [];
  timeline.scenes.forEach((info, i) => {
    const scene = spec.scenes[i];
    items.push(
      <TransitionSeries.Sequence key={`s-${scene.id}`} durationInFrames={info.frames}>
        <Scene scene={scene} info={info} timeline={timeline} spec={spec} />
      </TransitionSeries.Sequence>,
    );
    if (info.transition.frames > 0) {
      items.push(<TransitionSeries.Transition key={`t-${scene.id}`} presentation={presentation(info.transition.type)} timing={linearTiming({ durationInFrames: info.transition.frames })} />);
    }
  });
  return (
    <AbsoluteFill style={{ background: spec.canvas.background ?? '#000000' }}>
      <TransitionSeries>{items}</TransitionSeries>
      <Captions spec={spec} words={captions} narrationTimings={narrationTimings} />
      {silent ? null : <AudioTracks audio={audio} />}
    </AbsoluteFill>
  );
};
