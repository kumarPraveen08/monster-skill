import { minimalLine } from './MinimalLine.jsx';
import { flatVector } from './FlatVector.jsx';
import { paperCollage } from './PaperCollage.jsx';
import { lineArt } from './LineArt.jsx';
import { stickFigure, StickFigureLayer } from './StickFigure.jsx';
import { horizonFilm } from './HorizonFilm.jsx';
import { retro3d } from './RetroWorld.jsx';
import { voxel } from './Voxel.jsx';
import { toon3d } from './Toon.jsx';
import { exploded } from './Exploded.jsx';
import { mapRoute } from './MapRoute.jsx';

// Families hold the code a group of styles shares. Styles are data on top.
export const FAMILIES = {
  'minimal-line': minimalLine,
  'flat-vector': flatVector,
  'paper-collage': paperCollage,
  'line-art': lineArt,
  'stick-figure': stickFigure,
  'horizon-film': horizonFilm,
  'retro-3d': retro3d,
  voxel,
  'toon-3d': toon3d,
  exploded,
  'map-route': mapRoute,
};

export const DefaultCharacter = StickFigureLayer;
