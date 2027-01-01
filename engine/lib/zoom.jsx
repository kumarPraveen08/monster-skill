import React from 'react';
import { AbsoluteFill } from 'remotion';

// A transition presentation: the old scene grows and fades while the new one settles in.
const ZoomPresentation = ({ children, presentationDirection, presentationProgress }) => {
  const p = presentationProgress;
  const style = presentationDirection === 'exiting'
    ? { transform: `scale(${1 + 0.25 * p})`, opacity: 1 - p }
    : { transform: `scale(${0.85 + 0.15 * p})`, opacity: p };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

export const zoom = () => ({ component: ZoomPresentation, props: {} });
