# The fast engine (no browser)

`monster render spec.json --engine=fast` draws 2D scenes without a browser. The same scene components are turned into HTML in Node and painted by [Takumi](https://github.com/kane50613/takumi), a Rust renderer (MIT or Apache-2.0). The frames go straight into FFmpeg with no image files in between.

- **What it draws:** every 2D style, text, shapes, charts, pictures from your computer, flat maps, captions, the brand logo and brand font, and every transition.
- **What still uses the browser:** 3D styles and models, the 3D globe, video clips, pictures from the web, and mixing narration and music. A video can mix both: each scene goes to the engine that can draw it, and the browser starts only if something needs it.
- **How close it looks:** across the 2D styles, a frame differs from the browser's by about half a level out of 255 on average, with well under 1% of pixels changed noticeably (text edges and curves). The test suite checks every 2D style against the browser.

## Compared on the sample specs

Final quality (1080p, 30 fps), silent, no cache, on a 4-core Linux machine:

| Sample | Length | Browser | Fast | Browser started? |
| --- | --- | --- | --- | --- |
| `chart-story` | 9.0 s | 11.1 s | 4.3 s | no |
| `quiet-quote` | 9.5 s | 24.8 s | 18.0 s | no |
| `coffee-journey` (paper collage, flat map) | 23.2 s | 71.8 s | 57.2 s | no |

Simple scenes gain the most (about 2.5 times faster); scenes with heavy drawing, like a detailed map or paper textures, gain less, because painting each frame is most of the work either way. The default stays the browser engine, which every style was designed and checked against.
