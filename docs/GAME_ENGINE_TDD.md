# Aureole Project — Game & Engine Technical Design Document

**Repository:** https://github.com/rudicrash4/Aureole-Project-game  
**Document:** Game and Engine Technical Design Document  
**Project identity:** Aureole Project  
**Target:** Mobile-first HTML5 game, playable in Android browser  
**Status:** Product and implementation specification

---

## 1. Mission

Aureole Project is a mobile-first, 2D action platform arena game prototype. Its gameplay direction takes inspiration from the fast movement, aiming, aerial control, and compact arena flow of Mini Militia. Its character presentation and broader visual mood may take inspiration from the bright anime-styled presentation of Blue Archive, while all shipped characters, names, artwork, maps, UI, and sounds must be original or properly licensed.

This repository is not only an engine demonstration. It must contain a complete, playable prototype built on the engine: a player character, a test arena, movement, aiming, fictional combat interactions, aerial movement, bots, HUD, menus, pause/restart, and mobile touch controls.

The engine and the prototype game are one deliverable. A technically impressive engine with no playable game is not a successful result.

## 2. Non-negotiable implementation instructions

The coding agent must:

- Inspect the entire existing repository before changing it.
- Preserve useful existing work and licenses. Do not assume the repository is empty.
- Independently analyze requirements, choose an appropriate architecture and implementation order, and execute the work.
- Do not organize the work into user-facing numbered phases or stop after producing a plan, scaffold, engine shell, mock UI, or placeholder-only demo.
- Deliver a coherent, runnable prototype in this repository. Make reasonable decisions for unspecified details and document those decisions.
- Use working implementations rather than controls that merely look interactive.
- Keep the game usable on Android touchscreens in portrait and landscape where practical; choose and document the primary gameplay orientation. Prefer landscape for arena gameplay unless repository evidence indicates otherwise.
- Optimize for mid-range and low-end Android devices, including devices comparable to an OPPO A18.
- Do not require a desktop, native IDE, keyboard, or mouse for normal gameplay.
- Run available tests, lint, build, and browser checks. Fix errors rather than reporting them as acceptable.
- Update README and technical documentation whenever architecture, controls, asset formats, or build instructions change.
- Do not claim that something was tested on a physical phone unless it actually was.

The agent may internally sequence tasks as needed. The prohibition is against artificial phase-based delivery and stopping at an incomplete intermediate milestone.

## 3. Product definition

### 3.1 Prototype experience

A player should be able to:

1. Open the game URL on an Android browser.
2. Reach a responsive title screen.
3. Start a local offline match.
4. Enter a compact arena with a controllable character.
5. Move, jump, aim, activate aerial thrust, and use a fictional game ability or equipment action through touch controls.
6. Encounter simple bots that move and interact with the player.
7. See clear feedback for health, match state, cooldowns, and important actions.
8. Pause, resume, restart, and return to the menu.
9. Complete a short match loop with a clear result screen.

The prototype must be fun enough to test the core movement and aiming loop. It does not need online multiplayer, a large campaign, progression economy, or a large content catalogue.

### 3.2 Core design pillars

- Responsive and readable touchscreen controls.
- Momentum-based movement and aerial control.
- Clear aiming and facing direction.
- Mesh-based skeletal character animation.
- Compact arenas with understandable collision.
- A clear separation between simulation, rendering, input, animation, and UI.
- Stable performance on mobile hardware.
- Offline-first operation after the game files are available.

### 3.3 Inspiration boundaries

Mini Militia is a gameplay reference, not an asset or code source. Blue Archive is a visual and character-presentation reference, not an asset source. Do not copy proprietary characters, logos, maps, UI layouts, sounds, or code. Build an original identity for Aureole Project.

## 4. Platform and technology direction

Use a browser-based stack that can be hosted as a static site, preferably GitHub Pages.

Expected direction:

- JavaScript or TypeScript; prefer TypeScript if it does not add unnecessary complexity.
- Three.js for rendering.
- HTML and CSS for menus, HUD, accessibility, and touch overlays.
- A 2D orthographic camera and a 2D world coordinate system.
- A deterministic or fixed-timestep simulation loop.
- A suitable 2D collision/physics implementation. Evaluate a maintained library such as Rapier 2D, Matter.js, or a small custom solver. Choose based on mobile bundle size, stability, collision needs, and integration cost; document the decision.
- Vite or another lightweight build tool if useful.
- No mandatory server for the initial offline prototype.

Do not force a particular dependency if the repository already contains a sound implementation. Avoid unnecessary frameworks and large bundles.

## 5. System architecture

Keep the following responsibilities separate:

- **Game application:** menus, match lifecycle, settings, result screen.
- **Engine core:** timing, scene lifecycle, entity/component or equivalent object model, event dispatch, asset loading.
- **Rendering:** Three.js scene, camera, layers, visual effects, animation rendering.
- **Simulation:** movement, gravity, thrust, collision, health, cooldowns, bot state.
- **Input:** touch pointer tracking, virtual joysticks, buttons, keyboard fallback for development.
- **Character runtime:** skeleton, mesh deformation, animation state, facing, attachment sockets.
- **Gameplay systems:** match rules, teams or free-for-all configuration, bots, damage events, respawn if selected.
- **UI:** responsive menus, HUD, pause and result overlays.
- **Asset pipeline:** manifests, validation, loading, caching, version checks.
- **Debug tools:** collision overlays, skeleton view, velocity vectors, performance counters.

Do not let rendering objects become the authoritative source of physics state. The simulation owns world position and velocity; rendering reflects simulation state.

## 6. Coordinate system, camera, and world

Use a consistent 2D coordinate system and document it. Define world units independently from screen pixels. Keep gameplay calculations resolution-independent.

Use an orthographic camera. The camera should follow the player smoothly without making controls feel delayed. Support arena bounds and camera limits. Avoid unnecessary post-processing and expensive full-screen effects on low-end devices.

Use separate render layers or equivalent ordering for background, terrain, characters, effects, and UI. UI must remain crisp and independent of world zoom.

## 7. Character runtime and skeletal animation

Characters are not flat sprite-sheet characters. The runtime must support mesh-based skeletal deformation.

Required concepts:

- A character root transform.
- A bone hierarchy with stable bone IDs.
- A deformable 2D mesh with vertices, triangles, UVs, and bone weights.
- Texture atlas references and named atlas regions.
- Bone transforms and parent-child relationships.
- Skinning/weight data for mesh deformation.
- Animation clips with keyed bone transforms, duration, loop settings, and interpolation.
- Named animation states such as idle, run, jump/takeoff, rising, airborne, falling, landing, and action.
- Attachment sockets for hand-held or character-mounted visual equipment.
- A facing transform that mirrors the visual rig consistently while keeping the physics body and collision coordinate system stable.
- Runtime validation for missing bones, invalid weights, missing textures, and invalid animation references.

The implementation should begin with a small working rig and sample character, but the data model must not block later IK, constraints, advanced weight painting, or more sophisticated rig editing.

### Facing and aiming

The character should face left or right according to the horizontal aim direction, with a documented dead zone to prevent rapid flipping around zero. Visual mirroring must also correctly mirror bone transforms and attachment sockets. Do not mirror the authoritative physics body.

Vertical aiming may change upper-body pose while preserving the last stable horizontal facing direction. Choose and document a consistent rule.

## 8. Input model and mobile controls

Touchscreen is the primary input method.

### 8.1 Required control layout

For landscape gameplay, provide:

- Left virtual joystick: horizontal movement and, if selected, jump direction.
- Right virtual joystick: aim direction and aim magnitude.
- A dedicated aerial-thrust button or clearly separated action control.
- A primary action button for the prototype's fictional game interaction.
- Optional jump button if jump is not integrated into the movement joystick.
- Pause button.

Do not overload one ambiguous touch region with movement, aiming, thrust, and primary action. Controls must be configurable enough to adjust size, opacity, and screen-edge placement.

### 8.2 Joystick behavior

Each joystick must support:

- Pointer/touch capture so a finger can move outside the initial contact area without losing control.
- Independent pointer IDs for simultaneous multi-touch.
- A dead zone and normalized output vector.
- A visible thumb position and base.
- Correct reset on pointer-up, pointer-cancel, focus loss, and page visibility changes.
- Safe handling of browser gestures so gameplay input does not accidentally scroll or zoom the page.
- Calibration for different aspect ratios and screen sizes.

The right joystick supplies an aim vector and magnitude. A configurable threshold may gate an action, but aiming must remain available at lower magnitudes. A dedicated action button is preferred for predictable mobile play.

### 8.3 Mobile UX

- Use safe-area insets.
- Keep important controls away from system navigation edges.
- Avoid tiny buttons and dense text.
- Provide a control calibration screen or an in-game layout preview.
- Support touch and mouse simulation for development.
- Prevent accidental text selection, context menus, and page scrolling during active play.
- Handle orientation changes and resize events without losing match state.
- Provide a visible pause path at all times.

## 9. Movement and aerial physics

Movement must be physics-driven rather than animation-driven.

The simulation should support:

- Horizontal acceleration and deceleration.
- Ground friction and air drag.
- Gravity.
- Jump impulse.
- Aerial thrust with acceleration, fuel or energy budget if appropriate, and cooldown/heat rules if selected.
- Horizontal air control.
- Maximum velocity limits.
- Ground and wall collision.
- Stable landing detection.
- Coyote time and input buffering if they improve responsiveness.
- Consistent fixed-timestep simulation with render interpolation.

Releasing thrust must not instantly cancel upward momentum. The character should continue moving according to velocity and gravity. The animation state follows the resulting physical state; it must never teleport the character to match an animation.

Use a fixed simulation timestep and an accumulator. Clamp unusually large frame deltas after tab suspension. Prevent tunnelling where practical through continuous collision checks or substeps.

### Animation-state relationship

The physics simulation determines whether the character is grounded, rising, near apex, falling, or landing. The animation controller selects the matching pose. Visual effects should follow actual thrust state, not merely whether the thrust button is being touched.

## 10. Arena, collision, and camera requirements

Create at least one complete test arena with:

- Ground and side boundaries.
- Several platforms or obstacles.
- Clear collision surfaces.
- A readable background with parallax only if performance permits.
- Spawn positions for player and bots.
- A camera framing that keeps the active play area understandable.

Separate these concepts:

- **World collision:** movement against ground, walls, and platforms.
- **Character hit regions:** gameplay overlap regions used by the fictional combat/action system.
- **Visual rig:** bones and mesh deformation.

They must not share mutable geometry or become dependent on each other's editor representation.

Provide debug toggles for world collision shapes, character hit regions, skeleton bones, sockets, and velocity.

## 11. Fictional gameplay interaction and match loop

Implement a minimal but complete local match loop. The initial interaction system must remain stylized and fictional; do not model real-world weapon operation or real-world equipment specifications.

Required gameplay architecture:

- Input command to gameplay action separation.
- Cooldowns and resource values where appropriate.
- Clear hit/overlap feedback.
- Health or another simple match-state value.
- Bot state machine with idle, move, approach/avoid, aim/face, action, and recovery states.
- Bot behavior that is readable and bounded; no need for advanced tactical simulation.
- Match start, active, paused, completed, and result states.
- Restart and return-to-menu behavior.
- Deterministic handling of pause/resume and simulation time.

Keep gameplay values in data/configuration rather than scattering magic numbers through rendering code.

## 12. UI and game screens

Required screens:

1. Loading/initialization state.
2. Title screen.
3. Local practice or match setup screen.
4. Active match HUD.
5. Pause overlay.
6. Match result screen.
7. Settings screen for audio and touch-control layout.

The active HUD should show only essential information: player status, match status, action readiness/cooldown, and pause. Keep it readable on a small phone display.

All buttons must work. Avoid placeholder buttons that do nothing.

## 13. Asset format and repository organization

Use stable IDs and versioned JSON metadata. Paths must be relative to the asset package root. Keep character and equipment packages independent.

Suggested structure (adapt to existing repository conventions):

~~~
public/
  assets/
    manifest.json
    characters/
      sample_character/
        character.json
        textures/
        mesh/
        skeleton/
        animations/
        hit-regions/
        attachments/
    equipment/
      sample_equipment/
        equipment.json
        textures/
        mesh/
        animations/
        attachments/
    arenas/
      test_arena/
        arena.json
        textures/
        collision/
    effects/
    audio/
src/
  app/
  engine/
  rendering/
  simulation/
  input/
  characters/
  gameplay/
  ui/
  assets/
  debug/
tests/
docs/
~~~

The manifest must identify package IDs, schema versions, asset paths, dependencies, and compatibility. Runtime loading must validate required fields and show useful errors instead of silently failing.

## 14. Shared engine contract with the editor

The editor repository must use the same engine runtime and asset schema as this game. The game repository is the canonical source for the engine API and schema.

Preferred integration: expose the engine as a versioned package or stable public module from this repository; the editor should pin a known revision or package version rather than copy-pasting engine code. Avoid a Git submodule if it makes browser-based development or GitHub Pages deployment fragile; choose the simplest reliable approach and document it.

The editor must be able to load the same character/equipment packages, render them through the same runtime, and run the same simulation in its test workspace. Do not create an editor-only renderer that behaves differently from the game.

Publish a clear compatibility contract covering:

- Engine version.
- Asset schema version.
- Character and equipment package schema.
- Skeleton, mesh, animation, socket, hit-region, and collision data.
- Coordinate conventions and units.
- Runtime loading and validation errors.

## 15. Performance and reliability targets

Target smooth and stable gameplay on Android devices with limited CPU, GPU, and memory.

- Prefer low draw-call counts and shared materials.
- Avoid unnecessary allocations in the main simulation loop.
- Reuse geometries and textures.
- Use sensible texture dimensions and compressed assets where practical.
- Avoid expensive real-time shadows and post-processing unless demonstrably affordable.
- Pause or reduce background work when the page is hidden.
- Dispose GPU resources when unloading scenes or assets.
- Provide a low-effects setting.
- Track frame time, draw calls, active entities, and memory-sensitive asset counts in debug mode.

The project should remain playable at a lower frame rate if necessary; simulation behavior must not become frame-rate dependent.

## 16. Testing and acceptance criteria

The prototype is acceptable only when all applicable checks pass:

- The production build completes.
- The deployed/static build loads without a development server.
- The game starts on a mobile browser.
- Touch input supports simultaneous left and right joystick use plus an action button.
- Touch cancellation and orientation changes do not leave controls stuck.
- The player can move, jump, aim, use aerial thrust, collide with the arena, and land.
- Upward momentum persists naturally after thrust release.
- Facing and visual attachments remain correct when aiming left and right.
- Character mesh deformation follows the skeleton.
- Animation states follow simulation state.
- At least one bot participates in a local match.
- The match can be paused, resumed, restarted, and completed.
- No required UI control is inert.
- Asset validation catches missing or malformed references.
- No severe console errors occur during the normal match loop.
- Performance is profiled on representative mobile settings; do not fabricate physical-device test results.

## 17. Build, deployment, and documentation

Provide:

- Clear install/build/preview commands.
- A GitHub Actions workflow for validation and production build.
- Static hosting compatibility, including correct base paths for GitHub Pages.
- A README describing the game, controls, development commands, deployment, and known limitations.
- A technical overview and asset-format documentation.
- A short manual test checklist suitable for an Android phone.

Do not add secrets or personal access tokens to the repository. Do not put credentials in client-side code.

## 18. Final delivery definition

The work is complete when this repository contains a coherent, playable mobile-first Aureole Project prototype and its shared engine, not merely an architecture document or engine shell. The editor repository must be able to consume the same runtime and assets without duplicating their implementation.

When a requirement cannot be fully implemented, state the exact limitation, provide the best working fallback, and ensure the remaining prototype still runs.