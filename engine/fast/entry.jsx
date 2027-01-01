// Built for Node by src/render/fast.mjs: turns a frame of the video into HTML.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FastFrame } from './FastFrame.jsx';

export const frameHtml = (props) => renderToStaticMarkup(<FastFrame {...props} />);
