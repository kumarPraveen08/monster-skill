// One frame of the whole video, without Remotion's player: the scene (or the two scenes
// of a transition), the brand logo and the captions, for the no-browser engine.
import React from 'react';
import { ConfigContext, FrameContext } from './remotion-shim.jsx';
import { Scene } from '../Scene.jsx';
import { BrandLogo } from '../Brand.jsx';
import { Captions } from '../Captions.jsx';
import { transitionStyles } from './transitions.js';

const fill = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' };

export const FastFrame = ({ spec, styles, timeline, frame, captions, narrationTimings }) => {
  const active = timeline.scenes.filter((s) => frame >= s.start && frame < s.start + s.frames);
  const config = { width: timeline.width, height: timeline.height, fps: timeline.fps, durationInFrames: timeline.totalFrames };
  let looks = [{}];
  if (active.length === 2) {
    const [a] = active;
    const p = Math.min(1, Math.max(0, (frame - active[1].start) / Math.max(1, a.transition.frames)));
    looks = transitionStyles(a.transition.type, p);
  }
  return (
    <ConfigContext.Provider value={config}>
      <FrameContext.Provider value={frame}>
        <div style={{ ...fill, background: spec.canvas.background ?? '#000000' }}>
          {active.map((info, i) => (
            <div key={info.id} style={{ ...fill, ...looks[active.length === 2 ? i : 0] }}>
              <FrameContext.Provider value={frame - info.start}>
                <Scene scene={spec.scenes[info.index]} info={info} timeline={timeline} spec={spec} styles={styles} />
              </FrameContext.Provider>
            </div>
          ))}
          {spec.brand?.logo ? <BrandLogo brand={spec.brand} layout={{ width: timeline.width, height: timeline.height, safe: timeline.safe }} /> : null}
          <Captions spec={spec} words={captions} narrationTimings={narrationTimings} styles={styles} />
        </div>
      </FrameContext.Provider>
    </ConfigContext.Provider>
  );
};
