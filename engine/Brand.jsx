import React, { useState } from 'react';
import { continueRender, delayRender, Img, staticFile } from 'remotion';

const src = (s) => (/^https:\/\//.test(s) ? s : staticFile(s));

/** The brand's logo in a corner of the safe area, on every frame. */
export const BrandLogo = ({ brand, layout }) => {
  const { width: W, height: H, safe } = layout;
  const size = (brand.logoSize ?? 0.14) * Math.min(W, H);
  const pos = brand.logoPosition ?? 'top-right';
  const pad = Math.min(W, H) * 0.03;
  const style = {
    position: 'absolute',
    width: size,
    height: size,
    objectFit: 'contain',
    opacity: brand.logoOpacity ?? 1,
    [pos.startsWith('top') ? 'top' : 'bottom']: (pos.startsWith('top') ? safe.top : safe.bottom) + pad,
    [pos.endsWith('left') ? 'left' : 'right']: (pos.endsWith('left') ? safe.left : safe.right) + pad,
  };
  return <Img src={src(brand.logo)} style={style} />;
};

/** Loads the brand's font file before the first frame renders. */
export const BrandFont = ({ font }) => {
  const [handle] = useState(() => delayRender(`Loading the brand font ${font.family}`));
  useState(() => {
    const face = new FontFace(font.family, `url(${src(font.src)})`, font.weight ? { weight: String(font.weight) } : {});
    face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
        continueRender(handle);
      })
      .catch((err) => {
        console.error(`The brand font couldn't load: ${err.message}`);
        continueRender(handle);
      });
    return null;
  });
  return null;
};
