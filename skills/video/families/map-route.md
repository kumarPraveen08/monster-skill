# Map route family

Style: map-route (any style can also show a map in its own colours).

- A `map` layer with `route`: 2 to 12 stops, each `{ "name": "Agra" }` (add `"country"` when two cities share a name) or `{ "lat": 27.17, "lon": 78.01 }`.
- `"view": "2d"` draws a flat map that eases in to the route; `"view": "3d"` draws a globe that swings round to it. The route draws itself over the scene, so give it 3.5 to 5 seconds.
- Put a short title at `y` 0.12; stop names appear on the map. The map data credit (Natural Earth) stays on screen; don't cover the bottom right corner.
