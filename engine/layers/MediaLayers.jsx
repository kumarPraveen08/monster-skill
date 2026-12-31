import React from 'react';
import { Img, OffthreadVideo, staticFile } from 'remotion';
import { boxStyle } from '../lib/layout.js';

const resolve = (src) => (/^https:\/\//.test(src) ? src : staticFile(src));

export const ImageLayer = ({ layer, state, frame }) => (
  <Img src={resolve(layer.src)} style={{ ...boxStyle(layer, state, frame, { defaultWidth: 1, defaultHeight: 1 }), objectFit: layer.fit ?? 'contain' }} />
);

export const VideoLayer = ({ layer, state, frame }) => (
  <OffthreadVideo
    src={resolve(layer.src)}
    muted={layer.muted ?? true}
    trimBefore={Math.round((layer.trimStart ?? 0) * frame.fps)}
    style={{ ...boxStyle(layer, state, frame, { defaultWidth: 1, defaultHeight: 1 }), objectFit: layer.fit ?? 'cover' }}
  />
);
