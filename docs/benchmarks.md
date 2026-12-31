# Benchmarks

No graphics card, from a cold cache, measured with `node scripts/benchmark.mjs` on 31 December 2026.

Machine: 4 CPU cores (Intel Xeon at 2.1 GHz), 16 GB of memory, Linux, software rendering only.

| Style | Length | Draft (360x640, 15 fps) | Final (1080x1920, 30 fps) |
| --- | --- | --- | --- |
| flat-space-explainer (2D) | 30 s | 17 s | 64 s |
| flat-space-explainer (2D) | 60 s | 31 s | 123 s |
| low-poly-retro-3d (3D) | 30 s | 22 s | 67 s |
| low-poly-retro-3d (3D) | 60 s | 41 s | 120 s |

Narration adds the time the voice takes to speak (Kokoro on CPU: a few seconds per scene). Globe maps take longer than other 3D scenes: the map-route example (4 s of flat map and 4 s of globe) takes about a minute at 1080x1920.

Run it on your own machine with `node scripts/benchmark.mjs`, and `--styles=` or `--lengths=` to choose what to time.
