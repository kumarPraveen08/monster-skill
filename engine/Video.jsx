import React from 'react';
import { AbsoluteFill } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { resolveTimeline } from './lib/timeline.js';
import { zoom } from './lib/zoom.jsx';
import { AudioTracks } from './AudioTracks.jsx';
import { BrandFont, BrandLogo } from './Brand.jsx';
import { Captions } from './Captions.jsx';
import { applyStyles, brandStyles } from './lib/style.js';
import { Scene } from './Scene.jsx';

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
