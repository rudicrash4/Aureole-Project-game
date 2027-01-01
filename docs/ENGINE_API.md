# Implementation notes and engine API

## Layout

| Path | Responsibility |
| --- | --- |
| `src/engine/types.ts` | Asset and physics types |
| `validate.ts`, `package.ts` | Validation, manifest, zip/URL loading |
| `skeleton.ts`, `animation.ts` | Bone matrices, skinning, clips, state machine |
| `physics.ts`, `loop.ts` | Player simulation, fixed timestep |
| `input.ts`, `touch.ts` | Input state, touch overlay and keyboard fallback |
| `renderer.ts`, `debug.ts` | Three.js orthographic renderer, debug lines |
| `runtime.ts` | `GameRuntime`, which ties the above together |
| `src/app/` | The game page (a thin client of the engine) |

Decisions:

- **Own collision solver** (AABB player body against rotated rectangles, separating-axis test, substeps of at
  most 0.08 units). The prototype needs only this, so a physics library would add weight without benefit.
- **CPU linear-blend skinning.** The rig has tens of vertices; one code path serves game and editor.
- **No UI framework.**

## Public API

Import only from the package root (`aureole-engine` → `src/engine/index.ts`). The package ships TypeScript
source; consumers compile it with their bundler.

- `ENGINE_VERSION`, `SCHEMA_VERSION`, `FIXED_DT`
- `readPackage(read)`, `readZip(bytes)`, `readUrl(base)` → `AssetPackage`; they throw `AssetError` with `issues[]`
- `zipPackage(pack)`, `packageFiles(pack)`, `buildManifest(pack)`, `loadImage(pngBytes)`
- `validateCharacter(data)`, `validateScene(data)` → `{asset, path, message}[]`
- `worldMatrices(bones, pose?)`, `sortBones`, `skin(character, pose?)`, `samplePose(clip, time)`, `Animator`
- `PlayerSim(scene)` with `.step(input, dt)`, `.reset()`, `.state`, `.config`
- `Renderer2D(canvas)`: `setPlatforms`, `setCharacter`, `updateCharacter`, `setLines`, `view`, `resize`, `render`, `dispose`
- `GameRuntime({canvas, character, image, scene, onFrame})`: `start`, `stop`, `reset`, `paused`, `debug`,
  `previewClip`, `input`, `sim`, `snapshot`, `dispose`
- `TouchControls(host, input, options)`: `releaseAll`, `dispose`

## Simulation

Fixed 60 Hz with render interpolation; frame gaps are capped at 0.25 s. Order per step: facing, horizontal
velocity, jump, gravity and thrust, speed limits, movement and collision, kill-plane check.

Defaults (`DEFAULT_PHYSICS`, overridable per scene through `scene.physics`), units and seconds:

| Key | Value | Key | Value |
| --- | --- | --- | --- |
| bodyWidth × bodyHeight | 0.7 × 1.7 | gravity | 30 |
| runSpeed | 7 | jumpSpeed | 12 |
| groundAccel / groundFriction | 60 / 55 | thrustAccel / thrustMaxRise | 48 / 9 |
| airAccel | 22 | maxSpeedX | 14 |
| maxRiseSpeed / maxFallSpeed | 18 / 20 | coyoteTime / jumpBuffer | 0.1 / 0.12 |

- Thrust never reduces an upward speed already above `thrustMaxRise`.
- In the air with no input, horizontal velocity is kept. Input never brakes speed already above run speed in
  the same direction.
- A contact with normal.y ≥ 0.65 is ground; the player does not slide on it.
- `oneway` platforms collide only when reached from above.

## Facing and look

Look-stick X beyond 0.25 sets facing; otherwise move X beyond 0.25; otherwise the last facing is kept.
Facing mirrors only the visual (`scale.x = ±1`), never the collision body. With look magnitude above 0.25,
`pitch = atan2(lookY, |lookX|)` is added to each `lookBones` rotation times its weight.

## Animation states

`jump` (first 0.12 s after a jump), `rise` (vy > 1.5), `apex`, `fall` (vy ≤ −1.5), `run` (|vx| > 0.4),
`land` (0.15 s after a hard landing), `idle`. State changes cross-fade over 0.08 s.
