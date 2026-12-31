# Styles

Fifteen looks come built in. Each is an original design: no real brands, creators, logos, characters, menus or game screens.

```sh
monster styles                 # all of them
monster styles space explainer # best matches for some words
monster styles show map-route  # one style's full file
```

| Style | Kind | Good for |
| --- | --- | --- |
| minimal-line-motion | 2D | Steps and timelines, calm and clean |
| big-number-graph | 2D | Stats and growth, a big number counting up |
| flat-space-explainer | 2D | Science explainers |
| paper-collage-explainer | 2D | Handmade-feel explainers |
| line-art-growth | 2D | Thoughtful topics, a tree that grows |
| stick-figure-explainer | 2D | How-tos with a simple character |
| quiet-horizon-film | 2D | Quotes and reflective pieces |
| retro-console-3d | 3D | Playful missions in a low-poly city |
| low-poly-retro-3d | 3D | Journeys over rolling low-poly land |
| blocky-avatar-world | 3D | Short punchy clips in a block world |
| voxel-build | 3D | Things that build up step by step |
| cartoon-3d-what-if | 3D | "What if" stories |
| life-sim | 3D | Daily-life stories with need bars |
| exploded-breakdown | 3D | How a product is put together |
| map-route | 2D and 3D | Trips between real cities on a map or a globe |

Set one for the whole video with `"defaults": { "style": "<id>" }`, or for one scene with `"style"`.

## Maps

Any style can show a map: add a `map` layer with a `route` of 2 to 12 stops. A stop is a city name (`{ "name": "Agra" }`, with `"country"` when two cities share a name) or `lat` and `lon`. `"view": "3d"` draws a globe. City names and outlines come from Natural Earth (public domain), and the credit stays on screen.

## Your brand

`"brand"` in a spec lays your logo, colours and font over any style:

```json
"brand": {
  "logo": "assets/logo.png",
  "logoPosition": "top-right",
  "colors": { "background": "#14213d", "text": "#ffffff", "accent": "#ff5a5f" },
  "font": { "family": "My Font", "src": "assets/MyFont.woff2" }
}
```

## Your own styles

Ask Claude for a style from a description or a few reference images, or write one yourself. A style file extends a built-in style and changes its colours, font and options:

```json
{
  "id": "sunset-chalk", "name": "Sunset Chalk", "version": "1.0.0",
  "family": "line-art", "kind": "2d", "extends": "line-art-growth",
  "license": "Mine", "tags": ["chalk", "warm"],
  "description": "Chalky lines on a warm sunset board.",
  "tokens": { "background": "#2b1d2f", "text": "#fff4e6", "accent": "#ff9f68" }
}
```

```sh
monster styles colors photo.jpg       # the main colours of a reference image
monster styles add sunset-chalk.json  # checks it, then saves it in ~/.monster-skill/styles
monster styles preview sunset-chalk   # a draft of the shared sample in that style
monster styles remove sunset-chalk
```

A style can't use a real brand, studio, game or creator name; `add` refuses those.
