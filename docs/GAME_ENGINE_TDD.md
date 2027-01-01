# Aureole Project — Game Runtime & Playable Prototype TDD

**Repository:** https://github.com/rudicrash4/Aureole-Project-game  
**Project:** Aureole Project  
**Document:** Game Runtime and Playable Prototype Technical Design  
**Target:** Mobile-first HTML5, Android touchscreen  
**Status:** Authoritative implementation brief

---

## 1. Purpose and delivery expectation

Aureole Project is a mobile-first 2D character-platform prototype. Its immediate purpose is to establish a responsive, reliable player controller and a working character runtime on a small platform test environment.

This repository must contain **both the engine/runtime and a playable prototype that uses it**. An engine shell, architecture-only commit, static mockup, or isolated control demo is not a completed result.

The coding agent is responsible for inspecting the repository, choosing the implementation strategy, planning its own work, implementing the complete deliverable, testing it, and documenting decisions. The agent must not ask the user to manage implementation phases and must not deliver a sequence of phase-based placeholders. Internal task ordering is unrestricted; the required outcome is one coherent, working prototype.

## 2. Exact prototype scope

### Included now

- A working 2D runtime.
- One controllable player character.
- Mesh-based skeletal character rendering and animation support.
- Touchscreen-first virtual controls.
- Responsive player movement.
- Jumping and momentum-based aerial movement.
- Gravity, thrust, air control, and landing behavior.
- Facing direction and visual aim/look direction.
- A small test environment made from ground, walls, and simple platforms.
- Reliable collision between the player and the test environment.
- A camera that follows the player.
- Minimal in-game control feedback and a reset/restart capability.
- Debug visualization for collision, skeleton, velocity, and player state.
- A sample character and sample platform test scene so the prototype works immediately after launch.
- Automated checks, build/deployment configuration, and clear documentation.

### Explicitly deferred

Do not spend the current implementation budget on:

- Full maps, level editor, large environments, or world streaming.
- Main-menu systems, progression, inventory, account systems, or extensive HUD.
- Multiplayer, matchmaking, online services, or networking.
- Bots, teams, match rules, combat, damage, or weapon systems.
- Large character/equipment catalogues.
- Audio production, complex visual effects, or cosmetic systems.

Keep the architecture extensible enough to add these later, but do not build them now. The current game screen may be a clean test scene with only the controls and essential debug/status information.

## 3. Product and platform requirements

- Primary device: Android phone using a modern mobile browser.
- Primary input: touchscreen; keyboard and mouse may exist only as development fallbacks.
- Primary orientation: landscape, unless repository evidence gives a strong reason otherwise.
- Must adapt to different phone aspect ratios and safe-area insets.
- Must not require a PC, keyboard, mouse, native application, or backend to play.
- Must work as a static web deployment, preferably GitHub Pages.
- Must be lightweight enough for low-end Android hardware, including devices comparable to an OPPO A18.
- Do not claim physical-device testing unless it has actually been performed.

## 4. Technology and architecture

Inspect the existing repository before choosing or changing tools. Prefer a small, maintainable browser stack.

Expected direction:

- TypeScript or JavaScript.
- Three.js for rendering.
- Orthographic camera and a 2D world coordinate system.
- HTML/CSS for the touch-control overlay and minimal status UI.
- A fixed-timestep simulation.
- A suitable 2D collision implementation. Evaluate the existing code first; if no suitable implementation exists, choose a lightweight maintained option or implement a small, well-tested solver. Record the rationale.
- Vite or an equivalent lightweight build tool if needed.
- Static hosting with correct GitHub Pages base-path handling.

Keep these responsibilities independent:

1. **Application/runtime lifecycle** — initialization, update, pause/resume, resize, cleanup.
2. **Input** — touch pointers, virtual joysticks, buttons, keyboard fallback.
3. **Simulation** — position, velocity, acceleration, gravity, thrust, collision, grounded state.
4. **Character runtime** — skeleton, mesh deformation, animation state, facing.
5. **Rendering** — Three.js scene, camera, character and platform visuals.
6. **Scene data** — test floor, walls, platforms, spawn point, camera bounds.
7. **Debugging** — collision outlines, bone display, velocity vectors, state readout.

Simulation state is authoritative. A Three.js object or animation must never become the source of truth for player physics.

## 5. Shared engine ownership and editor integration

This repository is the canonical owner of the game runtime and shared engine implementation. The editor repository must consume the exact same engine implementation and asset contract.

Provide a stable public entry point and explicit version information, for example:

- Engine package/version.
- Runtime API entry point.
- Asset schema version.
- Coordinate convention and world units.
- Character, skeleton, mesh, animation, and platform-scene formats.

Prefer a pinned package version or a Git dependency pinned to an exact commit. Do not make the editor load an unpinned default branch at runtime. Do not copy the engine implementation into the editor. If a submodule or package arrangement is unreliable for the current hosting/build setup, choose another reproducible pinned integration and document it.

The game must still run independently if the editor is unavailable.

## 6. World coordinates, camera, and platform test scene

Use a documented coordinate convention. World units must be independent of screen pixels. Keep physics calculations resolution-independent.

The test scene must be intentionally small and functional, not a full map:

- A stable ground surface.
- A few platforms at different heights.
- Optional simple vertical boundaries.
- A clear player spawn point.
- Enough open space to test horizontal movement and aerial control.
- Simple colors/materials with strong visual contrast.
- No decorative environment systems that reduce mobile performance.

The camera follows the player smoothly while avoiding excessive lag. Clamp it to the test-scene bounds where appropriate. UI and touch controls must not scale with world zoom.

Represent platforms as data-driven collision objects, not hard-coded special cases in the player controller.

## 7. Player character runtime

The player must use a mesh-based skeletal representation, not a single flat sprite as the final character architecture.

The runtime data model must support:

- Character root transform.
- Stable bone IDs and parent-child hierarchy.
- 2D mesh vertices, triangle indices, UV coordinates, and bone weights.
- Texture atlas references and named regions.
- Bone local transforms and evaluated world transforms.
- Skinning/deformation of the mesh.
- Animation clips with keyed bone transforms, duration, loop setting, and interpolation.
- Runtime animation states such as idle, run, jump/takeoff, rising, airborne, falling, and landing.
- A facing transform that mirrors the visual character consistently.
- Validation for missing bones, invalid weights, invalid indices, and missing asset references.

Start with one modest sample rig and a small set of usable animations. Keep the data model extensible for later IK, constraints, and advanced weight painting, but do not build a large character editor inside the game runtime.

### Facing and look direction

- The player should face left or right based on the horizontal input/look direction.
- Add a dead zone so the character does not rapidly flip when the direction is near zero.
- Mirror the visual rig consistently while keeping the physics body and collision shapes stable.
- A vertical look direction may adjust the upper-body pose while preserving the last stable horizontal facing direction.
- Document the exact rule and test both directions.

## 8. Mobile touchscreen controls

Touch is the primary and required input method. The game must be playable without a physical controller.

### Required control layout

For landscape orientation:

- **Left virtual joystick:** horizontal movement.
- **Right virtual joystick:** look/aim direction and magnitude. In this prototype it controls visual facing/pose only; it does not trigger combat or weapon actions.
- **Jump button:** initiates a jump when the player is grounded or within the chosen input-buffer/coyote-time window.
- **Aerial-thrust button:** applies upward thrust while held, subject to configured movement limits.
- **Reset button:** returns the player to the spawn point and clears movement state.
- **Optional pause control:** pauses simulation without losing the current scene.

Do not combine movement, look direction, jump, and thrust into one ambiguous touch zone.

### Multi-touch and pointer requirements

- Left joystick, right joystick, and buttons must work simultaneously.
- Track each active pointer by its pointer ID.
- Use pointer capture where supported.
- Moving a finger outside the original touch region must not drop the active input.
- Reset input correctly on pointer-up, pointer-cancel, window blur, page visibility change, and orientation/viewport changes.
- Prevent browser scrolling, text selection, context menus, and pinch-zoom gestures over the active gameplay surface where appropriate.
- Use large touch targets with visible joystick base/thumb feedback.
- Provide configurable dead zones, sensitivity, control size, opacity, and edge offsets.
- Respect safe-area insets and keep controls clear of Android system navigation areas.
- Handle touch and mouse through a shared pointer abstraction; mouse is only a fallback for testing.

### Input data contract

The input layer should publish normalized, frame-independent values, for example:

- `moveX`: horizontal movement in [-1, 1].
- `moveY`: reserved for future use; do not require it for the current platform prototype.
- `lookX`, `lookY`: normalized look vector.
- `lookMagnitude`: joystick magnitude in [0, 1].
- `jumpPressed`: one-shot press event.
- `jumpHeld`: held state if useful.
- `thrustHeld`: held state.
- `resetPressed`: one-shot reset event.

Separate one-shot events from continuous values. Do not infer a button press from a joystick magnitude unless explicitly configured.

## 9. Player movement and aerial physics

Movement must be physics-driven. Animation describes the movement; it does not move the player.

Required simulation behavior:

- Horizontal acceleration from movement input.
- Ground deceleration/friction when movement input is released.
- Tunable air control.
- Gravity.
- Jump impulse.
- Held aerial thrust that applies acceleration.
- Momentum persists after thrust is released; releasing thrust must not instantly cancel upward velocity.
- Maximum horizontal and vertical speed limits.
- Ground/platform collision.
- Wall collision if boundaries are present.
- Stable landing and grounded-state detection.
- Optional coyote time and jump input buffering when they improve touchscreen responsiveness.
- No frame-rate-dependent movement.

Use a fixed timestep with an accumulator and render interpolation. Clamp large elapsed-time spikes after browser tab suspension. Use substeps or continuous collision methods where needed to prevent the player passing through thin platforms.

The exact tuning values should be selected by the coding agent, exposed as configuration, and documented. Do not scatter movement constants through rendering code.

### Physics state

The player simulation should expose at least:

- Position.
- Velocity.
- Acceleration.
- Grounded state.
- Current support platform ID, if grounded.
- Rising/falling state.
- Current movement input.
- Current thrust state.
- Facing direction.
- Last stable spawn point.

### Animation relationship

The simulation determines grounded, rising, near-apex, falling, and landing states. The animation controller selects the matching pose. The character must never be teleported or repositioned to match an animation.

## 10. Collision model

Keep the following data separate:

- **World collision:** player interaction with ground, walls, and platforms.
- **Character visual mesh:** rendered/deformed character geometry.
- **Skeleton:** bone hierarchy and transforms.
- **Future gameplay hit regions:** not required for this prototype.

The player collision body should be a stable simple shape independent of the rendered mesh. Platform collision should be defined in scene data. Provide debug rendering for collision bounds and contact points.

Acceptance cases must include:

- Landing on the top of a platform.
- Moving off a platform edge.
- Hitting the underside or side of a platform where supported.
- Jumping repeatedly without accumulating incorrect vertical velocity.
- Releasing thrust while rising and observing natural momentum/gravity behavior.
- Resetting after the player falls outside the test area.

## 11. Runtime screen and minimal UI

Do not build the full game GUI now. The initial screen is a playable test environment.

Only include UI needed to operate and evaluate the prototype:

- Touch controls.
- A small pause/reset affordance if implemented.
- Optional compact debug readout that can be hidden.
- Clear loading/error feedback.

Do not add a full title/menu flow, inventory, settings hub, progression, match HUD, or decorative UI. Keep the application entry point simple: load the test scene and make the player controllable.

## 12. Asset structure and schema

Adapt to existing repository conventions, but keep stable IDs, versioned metadata, and relative asset paths.

Suggested structure:

```
public/
  assets/
    manifest.json
    characters/
      sample_player/
        character.json
        textures/
        mesh/
        skeleton/
        animations/
    scenes/
      player_platform_test/
        scene.json
        collision.json
        visuals/
src/
  app/
  engine/
  input/
  simulation/
  physics/
  rendering/
  camera/
  characters/
  animation/
  scenes/
  assets/
  debug/
tests/
docs/
```

The manifest must declare asset IDs, schema versions, paths, and dependencies. Validate JSON, missing files, duplicate IDs, invalid mesh indices, missing bones, invalid weights, and unsupported schema versions. Errors must identify the asset and field.

Document:

- World coordinate orientation and units.
- Angle units and rotation direction.
- Pivot conventions.
- Bone transform composition.
- Mesh vertex and skin-weight format.
- Animation keyframe/interpolation format.
- Scene/platform collision format.
- Engine and asset schema versions.

## 13. Performance and reliability

Optimize for Android devices with limited CPU, GPU, and memory:

- Keep draw calls and material count low.
- Avoid per-frame allocations in the simulation loop.
- Reuse geometries and textures.
- Avoid expensive post-processing and real-time shadows.
- Use sensible texture dimensions.
- Pause or reduce background work when the page is hidden.
- Dispose GPU resources correctly.
- Keep UI rendering separate from world rendering.
- Provide a low-effects fallback if needed.
- Track frame time and basic runtime state in debug mode.

A lower rendering frame rate must not change physics behavior.

## 14. Testing and acceptance criteria

The prototype is complete only when:

1. The production build succeeds.
2. The deployed static build loads from its configured base path.
3. The game starts in the player-platform test scene.
4. The player is visible and controllable.
5. Left and right joysticks can be used simultaneously.
6. Jump and thrust buttons work while either joystick is active.
7. Pointer cancellation and focus loss never leave controls stuck.
8. Orientation and viewport changes do not break input.
9. The player accelerates, decelerates, jumps, rises, falls, and lands correctly.
10. Upward momentum persists naturally after thrust release.
11. The player collides reliably with the ground and platforms.
12. The camera follows the player without affecting physics.
13. Character mesh deformation follows the skeleton.
14. Animation state follows actual simulation state.
15. Facing works in both directions without mirroring physics collision.
16. Reset returns the player to a valid spawn state.
17. Debug collision and velocity views are useful.
18. No severe console errors occur during normal play.
19. Automated tests cover input normalization, physics behavior, collision, and state transitions.
20. The README explains how to run, build, deploy, and test on an Android phone.

Do not claim physical-device validation unless it has actually been done. Provide a manual mobile test checklist when device testing is unavailable.

## 15. Build, deployment, and final delivery

Provide a reproducible install/build/test workflow and a GitHub Actions workflow for validation and production build. Ensure static hosting works with the actual repository path.

Update the README and relevant docs to describe the real implementation, controls, dependencies, asset format, engine API, build commands, deployment, and known limitations.

The final delivery is a **working mobile touchscreen player-platform prototype powered by the shared Aureole runtime**. Do not stop after writing a plan, creating an engine scaffold, or making a visual mockup. Make the technical decisions needed to deliver the complete scoped prototype and document them.
