# Aureole Project — Game runtime and playable prototype

A mobile-first 2D player-platform prototype (Three.js, TypeScript, Vite) and the shared engine used by
[Aureole Editor](https://github.com/rudicrash4/Aureole-Project-Editor-).

## Run

Needs Node 22+.

```bash
npm ci
npm run dev        # development server
npm test           # unit tests
npm run build      # type-check + production build into dist/
npm run preview    # serve the build
npm run e2e        # browser smoke test of dist/ (needs Chrome; set CHROME_PATH if not /usr/bin/google-chrome)
npm run assets     # regenerate the sample character and scene
```

## Controls

| Touch | Keyboard (development) | Action |
| --- | --- | --- |
| Left stick | A / D, arrows | Move |
| Right stick | — | Facing and upper-body look pose |
| JUMP | Space | Jump (0.10 s coyote time, 0.12 s buffer) |
| THRUST (hold) | Shift / K | Upward thrust; momentum carries after release |
| RESET | R | Return to spawn |
| PAUSE | — | Pause / resume |
| Debug | — | Collision, skeleton, velocity/acceleration vectors, state readout |

Control tuning through the URL: `?deadzone=0.2&sensitivity=1.2&size=1.1&opacity=0.6&edge=24`.

**Load package** opens a `.zip` exported by the editor (see [asset schema](docs/ASSET_SCHEMA.md)).
To ship edited assets with the game, unzip the package into `public/assets/` and rebuild. The game plays
the first character and first scene listed in `manifest.json`.

## Deploy (GitHub Pages)

In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Every push to `main`
then tests, builds and deploys. The build uses relative paths, so it works under any repository path.

## Docs

- [Technical design](docs/GAME_ENGINE_TDD.md)
- [Implementation notes and engine API](docs/ENGINE_API.md)
- [Asset schema](docs/ASSET_SCHEMA.md)
- [Android test checklist](docs/ANDROID_TESTING.md)

## Known limitations

- Not yet tested on a physical Android device; browser tests use emulation with software WebGL.
- One character and one scene are played at a time.
- Collision shapes are rectangles (optionally rotated) of kind `solid` or `oneway`.
- One texture atlas per character; no IK or constraints.
- No audio, combat, networking or menus (out of scope).
