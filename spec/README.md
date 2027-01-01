# The video spec

A video is one JSON file that follows [`video-spec.schema.json`](video-spec.schema.json). Check one with `node bin/monster.mjs validate my-video.json`; every problem is named by scene and field.

## Shape

```json
{
  "version": 1,
  "canvas": { "aspect": "9:16", "fps": 30, "background": "#0b0b0f", "safeArea": "shorts" },
  "defaults": { "font": "Inter", "color": "#ffffff", "transition": { "type": "fade", "duration": 0.4 } },
  "scenes": [
    { "id": "title", "duration": 2.5, "layers": [ { "type": "text", "text": "Hello", "size": 0.1 } ] }
  ]
}
```

- **Times** are seconds. A layer's `start`, `end` and its animations count from the start of its scene.
- **Positions and sizes** are fractions of the frame (`x: 0.5, y: 0.5` is the centre), so one spec fits every aspect ratio. Text, shapes and charts sit inside the platform safe area unless `safeArea: false`; images, video and 3D fill the frame.
- **Font sizes** (`size`) are a fraction of the frame's shorter side.

## Canvas

| Field | Values |
| --- | --- |
| `aspect` | `9:16`, `16:9`, `1:1`, `4:5`, or `custom` with `width` and `height` (even numbers) |
| `resolution` | `720p`, `1080p` (default), `1440p`, `2160p`: the shorter side |
| `fps` | 24, 25, 30 (default), 50, 60 |
| `safeArea` | `generic` (default), `tiktok`, `reels`, `shorts`, `youtube`, `none` |

## Scenes

`id`, `duration` (seconds, or `"fit-to-narration"` with `narration` text), optional `background`, `layers`, and `transition` out to the next scene: `cut`, `fade`, `slide-left`, `slide-right`, `slide-up`, `slide-down`, `wipe`, `zoom`, with a `duration`.

## Layers

| `type` | Main fields |
| --- | --- |
| `text` | `text`, `size`, `font`, `weight`, `color`, `align`, `background` |
| `shape` | `shape` (`rect`, `circle`, `line`, `arrow`, `path`), `fill`, `stroke`, `strokeWidth`, `radius`, `path` |
| `image` | `src` (path next to the spec, or https), `fit` |
| `video` | `src`, `fit`, `trimStart`, `muted` |
| `chart` | `chart` (`bar`, `line`, `big-number`), `data` or `csv`, `color`, `prefix`, `suffix` |
| `model3d` | `primitive` (`box`, `sphere`, `icosahedron`, `torus`, `cone`, `cylinder`, `plane`) or `src`, `color`, `flatShading`, `camera` |
| `map`, `character` | In the schema; rendered once the styles that use them land |

Every layer takes `x`, `y`, `width`, `height`, `anchor`, `rotate`, `opacity`, `start`, `end`, `safeArea` and `animations`.

## Animations

Either a preset: `fade-in`, `fade-out`, `rise`, `drop`, `pop`, `slide-in-left`, `slide-in-right`, `grow`, `draw`, `typewriter`, `count-up`, `spin`, `float`; or a property tween: `{ "property": "x", "from": 0.2, "to": 0.8 }` on `opacity`, `x`, `y`, `scale`, `rotate`, `draw` or `value`. Both take `start`, `duration` and `easing`.

Every frame is computed from the time alone, so any frame can render on its own and scenes render in parallel.

## Audio

`audio.tracks` and `audio.captions` are in the schema now; voices, music and captions are rendered from milestone 3.

## Examples

See [`examples/`](examples/): a 9:16 explainer, a 16:9 chart story and a 1:1 low-poly 3D clip.
