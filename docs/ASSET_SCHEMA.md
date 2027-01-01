# Asset schema (version 1)

## Conventions

- World units are abstract (the character is about 1.8 tall). +x right, **+y up**.
- Angles are radians, counter-clockwise.
- A character's origin is between its feet. The player position is the bottom centre of the collision body.
- A platform's `x, y` is its centre; `rotation` turns it about the centre.
- Texture pixels and UVs start at the **top left**, v downward. UVs are 0..1.

## Package layout

```
manifest.json
characters/<id>/character.json
characters/<id>/textures/atlas.png
scenes/<id>/scene.json
```

Paths are relative. A `.zip` of this layout is the import/export format.

## manifest.json

`{ schemaVersion, engineVersion, assets: [{ id, type: "character"|"scene", path, dependencies: [] }] }`

## character.json

| Field | Format |
| --- | --- |
| `schemaVersion`, `type`, `id`, `name` | `1`, `"character"`, `[A-Za-z0-9_-]+`, string |
| `texture` | `{ path, width, height }`; path relative to the character folder |
| `regions[]` | `{ id, name, x, y, w, h, pivotX, pivotY }` in pixels; pivot 0..1 (authoring aid) |
| `bones[]` | `{ id, name, parent, x, y, rotation, scaleX, scaleY, length }`, local to the parent; the bone points along its local +x |
| `mesh.vertices[]` | `{ x, y, u, v, weights: [{ bone, w }] }` in bind pose; 1–4 weights summing to 1 |
| `mesh.triangles[]` | `[i, j, k]`; array order is draw order (later on top) |
| `lookBones[]` | `{ bone, weight }` |
| `stateClips` | clip id for each of `idle run jump rise apex fall land` |
| `animations[]` | `{ id, name, duration, loop, tracks: [{ bone, channel, keys: [{ t, v, interp }] }] }` |

Transform composition: `world = parentWorld · Translate(x, y) · Rotate(rotation) · Scale(scaleX, scaleY)`.
Skinned vertex = Σ wᵢ · poseWorldᵢ · bindWorldᵢ⁻¹ · v.

Animation channels are `rotation`, `x`, `y` (added to the bind value) and `scaleX`, `scaleY` (multiplied).
Key times are in seconds and strictly increasing. `interp` applies from that key to the next:
`linear`, `step` or `smooth` (smoothstep).

## scene.json

`{ schemaVersion, type: "scene", id, name, spawn: {x,y}, bounds: {minX,maxX,minY,maxY}, killY, platforms: [{id,x,y,w,h,rotation,kind}], physics? }`

`kind` is `solid` or `oneway`; `w` and `h` are at least 0.2. `physics` overrides individual engine defaults.
