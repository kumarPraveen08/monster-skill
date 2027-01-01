// What the engine takes from 'remotion', for drawing frames without a browser. The frame
// and the video's size come from React context instead of Remotion's player.
import React, { createContext, useContext } from 'react';
export { interpolate, Easing } from 'remotion';

export const FrameContext = createContext(0);
export const ConfigContext = createContext({ width: 1080, height: 1920, fps: 30, durationInFrames: 1 });

export const useCurrentFrame = () => useContext(FrameContext);
export const useVideoConfig = () => useContext(ConfigContext);

export const AbsoluteFill = React.forwardRef(({ style, children, ...rest }, ref) => (
  <div ref={ref} {...rest} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column', ...style }}>
    {children}
  </div>
));
AbsoluteFill.displayName = 'AbsoluteFill';

export const staticFile = (p) => `/${String(p).replace(/^\/+/, '')}`;
export const Img = ({ src, style, className, alt = '' }) => <img src={src} style={style} className={className} alt={alt} />;
export const Freeze = ({ frame, children }) => <FrameContext.Provider value={frame}>{children}</FrameContext.Provider>;
export const Sequence = ({ from = 0, children }) => <FrameContext.Provider value={useCurrentFrame() - from}>{children}</FrameContext.Provider>;
export const delayRender = () => 0;
export const continueRender = () => {};
// Moving pictures and sound can't be drawn here; scenes with them use the browser engine.
export const OffthreadVideo = () => null;
export const Audio = () => null;
