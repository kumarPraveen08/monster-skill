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

## Narration, captions and music

- Give a scene `"narration": "..."` and `"duration": "fit-to-narration"`, and the scene lasts as long as its voice line (plus a short lead-in and pause).
- `audio.narrator` picks the voice for the whole video: a saved voice name (`monster voices add ...`) or `{ "provider": "kokoro", "voice": "af_heart" }`. A scene can override it with `voice`. Without one, Kokoro voices both English and Hindi, locally. Indic Parler-TTS is an optional Hindi voice: `monster voices install indic-parler` (needs a Hugging Face token).
- `audio.captions` turns on word-by-word captions (`mode`: `word`, `phrase` or `line`; `position`: `bottom`, `middle` or `top`) inside the safe area. `.srt` and `.vtt` files are written next to the video.
- `audio.tracks` adds music (`kind: "music"`, dips under the voice unless `duckUnderVoice: false`), sound effects (`kind: "sfx"`) or recorded voice files. A track starts at `start` seconds, or when the scene named in `scene` starts.

For previews and tests, `MONSTER_VOICE_PROVIDER=tone` uses an offline stand-in voice (a soft tone per word) with exact word timings.

## Styles, maps and brand

- `defaults.style` (or a scene's `style`) names a look from `monster styles`. Your own saved styles work the same way.
- A `map` layer draws a route: `route` is 2 to 12 stops, each a city `name` (with `country` to choose between same-name cities) or `lat` and `lon`. `view` is `2d` (a flat map) or `3d` (a globe). Map data: Natural Earth, credited on screen.
- `brand` lays a logo (`logo`, `logoPosition`, `logoSize`), colours (`colors.background`, `text`, `accent`, `muted`, `palette`) and a font (`font.family`, with `font.src` for a font file next to the spec) over any style. See `examples/branded.json`.

## Examples

See [`examples/`](examples/): a 9:16 explainer, a 16:9 chart story, a 1:1 low-poly 3D clip and a narrated Hindi clip with captions.
