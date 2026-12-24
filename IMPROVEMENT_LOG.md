# ROAD HAVOC — autonomous improvement review

Baseline: `afa12cc` · 2026-12-24 · maximum 10 cycles.

Keep the existing quarter-view camera, painted 2D cars/scenery, settings, items, AI and online play. Use Chrome DevTools for inspection and installed Chrome with native Playwright keyboard/touch input for repeatable driving. Fixtures set the starting location only; live browser frames advance the driving checks.

## Initial inspection

- Production build succeeds; all 26 existing unit tests pass.
- Actual Chrome driving exposes a car crossing through a guardrail: collision waits until the **center** is outside the rendered barrier and ignores the rotated body footprint.
- Console inspection also finds a deprecated shadow mode and repeated empty-texture warnings. Investigate after collision handling.
- Drift marks are emitted by frame count; inspect consistency at different frame rates after the driving fix.

## Cycle 01 — guardrail contact

**Problem:** A visible rail cuts through the vehicle; angled and boosted approaches continue outside the road. The old center-distance boundary also does not describe the actual opening into the shortcut.

**Scope:** Shared physical/rendered guardrail segments, fixed-body contact resolution, race integration; focused contact tests, live driving screenshots and existing AI/jump regressions. No saved profile or network message schema changes.

**Before:** See `artifacts/improvements/cycle-01/before/`. `tests/driving-review.mjs` drives the same 45° approach at 450 and 850 physics units/sec using native W, then checks steering release, braking, pause and restart.

**Change:** Rendering and physics now share 220 finite rail segments, including shortcut openings. Rotated vehicle rectangles resolve against the actual rails after car-to-car collisions, retaining tangential momentum. Collision sparks originate at the contact edge.

**Verified:**

- Installed Chrome, native W/D/S/Escape and restart: pass. Same section, 45° angle and fixed camera, initial speeds 450 / 850. Peak penetration **61.24 / 64.02 → -0.07 / -0.10** physics units (negative means separation). Before/after contact screenshots were visually inspected: the car stays on the road side of the rail.
- Render calls at those views remain **95 / 99**. No browser errors; two pre-existing renderer warnings remain for cycle 03.
- 28 unit tests pass, including all eight cars at three approach angles, glancing momentum, finite endpoints and airborne clearance. Existing AI pace thresholds remain unchanged and pass.
- 10 seeded races, 100 cars, all finish three laps; **zero stuck recoveries**. Combat wreck respawns remain part of the existing rules. Results: `artifacts/simulation.json`.
- Real browser ramp takeoff/landing passes: peak scale **1.38×**, ground scale returns to **1.00×**, both jump events occur. Results: `artifacts/jump/`.
- Production build passes. No profile or wire-format changes.

**Next:** Examine drift feedback at low frame rates, followed by renderer startup warnings.

## Cycle 02 — readable, continuous drift feedback

**Problem:** Tire marks and smoke are emitted every third rendered frame. Lower frame rates leave disconnected dashes and less tire smoke despite the same maneuver.

**Scope:** `RoadScene.drawCar`, per-car render state, restart clearing, bounded instanced marks/particles; live Chrome drift/reward checks at 30 and 60 fps. Physics, rewards and camera settings stay unchanged.

**Change:** Each pair of tire marks connects the previous and current rear-wheel positions with a darker, bounded instanced segment. Smoke/sparks use elapsed time, with a lower emission budget for LOW quality and opponents. Airborne/non-drifting states clear the trail anchor; long position jumps cannot draw a stripe across the map.

**Verified:** `tests/drift-review.mjs` uses native W/D/Space through the same park corner, limiting only the render callback; the normal live 120 Hz physics loop still drives the car.

- Same maneuver at 30 / 60 fps: maximum separation between tire marks **0.915 / 0.408 → 0.020 / 0.020 world units** (the new 0.02 is intentional segment overlap). Paired screenshots inspected in `artifacts/improvements/cycle-02/`.
- Peak smoke particles **16 / 32 → 47 / 46**; rendering remains **153 draw calls** in both views. The existing 1,200-mark and 400-particle caps remain in place.
- Drift charge remains **0.74144** at both rates; release still earns the mini boost and nitro reward. Airborne/teleport trail checks pass.
- 28 unit checks and production build pass. Native desktop Shift and mobile touch nitro checks pass, including item boost, brake cancellation, flame/dust/spark effects and retained camera settings (`artifacts/painted-nitro/`). No browser errors.

**Next:** Inspect paired screenshots, verify continuous wheel trails and release reward, then resolve startup texture/shadow warnings.

## Cycle 03 — clean first texture upload

**Problem:** Cloning an unloaded atlas marks an empty image for GPU upload; Chrome repeatedly attempts the invalid upload before the download ends. The selected shadow mode is also removed in the installed Three.js version and falls back with a warning.

**Scope:** Shared illustration texture initialization/load callback and supported shadow mode. Inspect the first load with a deliberately delayed atlas, then native driving and six restarts. Preserve the shared image/GPU source per atlas.

**Change:** Atlas frames retain their shared pixel source but request an upload only after the real image exists. The source load callback updates all cached frames, including those created during download. Use the supported PCF shadow mode that Three.js was already falling back to.

**Verified:** `tests/texture-review.mjs` delays the landmark atlas by 2.5 seconds, captures the same scene during/after loading, drives with native W and restarts six times. Before: **94 empty-texture warnings + 1 shadow warning**. After: **0 warnings, 0 errors**; all eight atlas frames load from one source; **109 draw calls** remain unchanged. GPU resources remain bounded (115 → 114 geometries, 31 → 31 textures); production build passes. Paired ready screenshots inspected in `artifacts/improvements/cycle-03/`.

**Discarded experiment:** A transparent 1-pixel placeholder caused a GPU storage-size warning when the full atlas replaced it. That prototype was removed before commit; deferred upload is the verified implementation.

**Next:** Run final desktop/mobile, online and offline regressions, inspect the release build, then publish verified commits.

## Cycle 04 — collision feedback for both drivers

**Problem:** Car-to-car events name only one of the two participants, so the other local driver receives no camera feedback. Collision values are raw impact speeds, but the renderer clamps them directly to 1, making a small contact as strong as a major crash.

**Scope:** Collision event participant metadata, bounded snapshot validation, severity-scaled particles/camera response. Keep one event per collision, existing damage/impulses and the saved shake setting. Verify both player indices with native driving at two approach speeds, then actual online sessions.

**Change:** One collision event now carries both participant IDs and the contact midpoint. Camera feedback and spark count scale with impact speed; a smaller hit cannot overwrite a larger active shake. Restart clears residual shake, and disabling shake still holds the camera steady. The optional second participant is validated at the network boundary; existing events without it remain valid.

**Verified:** Paired evidence: `artifacts/improvements/cycle-04/`; driver: `tests/impact-review.mjs`.

- Native W approaches at 100 / 600 speed units, repeated for local driver indices 0 and 1. Previously driver 0 had **0 / 0** shake and driver 1 **1 / 1**. Both now receive **0.319 / 1.000**, with **8 / 18** sparks. Damage is identical before/after (remaining HP **102.94 / 61.25**); exactly one contact event is emitted.
- Shake disabled: **0 camera displacement**. Restart: **0 residual shake**. No console warnings/errors.
- 29 unit checks and production build pass, including serialization to the other participant and rejection of invalid participant IDs.
- Actual public PeerJS signaling/WebRTC with four isolated installed-Chrome contexts passes: native host keyboard and guest touch, **both peers receiving the collision response**, repair, reset, background hold/resume, synchronized finish order, rematch, guest-to-AI handoff, host departure. Report: `artifacts/multiplayer/report.json`.

**Next:** Final release regressions and deployment; remaining device-specific performance/input calibration requires physical phones.

## Final verification and stopping point

Four implementation/verification/commit cycles completed:

1. `7577fcc` — guardrail geometry and rotated vehicle contact.
2. `e5a945f` — connected drift trails and frame-rate-independent smoke emission.
3. `5a3617e` — deferred image upload and supported shadow mode.
4. `40585d6` — proportional collision feedback for both participants.

No further core gameplay failure was reproduced in the release checks below. Stop at four cycles: the remaining release work is physical-device calibration and longer human play sessions; adding features or changing the established art/camera again has no demonstrated benefit in this review.

### Performance comparison

`tests/performance-review.mjs` compares baseline `afa12cc` in a separate temporary checkout/server with the final source. Same installed Chrome, 12-car seed, AUTO quality, 8 seconds of live racing per viewport; discard the first warm-up second. No accelerated physics or video capture.

| View | Median FPS before → after | p95 frame time before → after | Mean update/render submission before → after | Max draw calls |
|---|---|---|---|---|
| Desktop 1440×900 | 59.88 → 59.88 | 16.8 → 16.7 ms | 1.39 → 0.94 ms | 154 → 154 |
| Mobile emulation 390×844, DPR 2 | 59.88 → 59.88 | 16.7 → 16.8 ms | 1.02 → 1.25 ms | 136 → 136 |

Frame pacing stays within the recorded regression budget. CPU differences include run-to-run host noise; these measurements do **not** certify physical phone FPS or input latency. Raw results: `artifacts/improvements/performance/`.

### Release checks

- **29/29 unit checks**, production build and `git diff --check`: pass.
- **21 course/viewport views** (desktop, portrait, landscape), player framing and LOW quality: pass. Six restarts retain **531 geometries / 43 textures**. `artifacts/improvements/release/quarter-view.json`.
- **126 mobile layouts**, all three steering modes, four simultaneous native touches, release/cancel, pause and rotation: pass. `artifacts/improvements/release/mobile-controls.json`.
- The mobile test initially sampled the preceding steering value at its fixed 60 ms delay. Exact steering assertions now wait for the delivered state with a bounded 1-second timeout; the full suite passes. Longest extra wait was 256 ms during the concurrent browser run. This is a browser-driver timing observation, not a physical touch-latency measurement; game input code was not changed.
- Purchase/upgrade persistence, manual gas, simultaneous joystick/gas, Escape, results/restart and saved ghost: pass. `artifacts/improvements/release/interactions.json`.
- **Two real WebRTC peers, three continuous laps**, normal real-time physics with AI test drivers: complete in **114.492 s**, same finish order on both peers, zero human-driver respawns, no browser exceptions. No teleportation or accelerated simulation in this run. `artifacts/improvements/release/online-three-laps.json`.
- Production subdirectory/offline boot and **24 cached files** including painted art: pass. `artifacts/improvements/release/offline.json`.
- Fresh Chrome DevTools MCP reload, live race and native Escape pause: **no console warnings or errors**. Existing camera/controls/settings remain intact.

**Remaining checks:** Actual Android/iOS touch latency, sustained heat/battery/FPS, and human difficulty/playability sessions. WebRTC still depends on the existing public signaling/NAT connectivity; no relay infrastructure was introduced.

**Deployment:** Source `422d238` published successfully through [GitHub Pages run 51480728522](https://github.com/boss489/road-havoc/actions/runs/51480728522). Public URL: https://boss489.github.io/road-havoc/.

- Public browser smoke passes at 390×844, DPR 2: eight cars, saved upgrade persistence, native mobile nitro **287 km/h**, 780×1688 canvas, pause/resume and offline reload/play. **24 cache files**, no script exceptions or failed HTTP responses. `artifacts/improvements/release/production.json` and `production-mobile.png`.
- Chrome DevTools MCP separately confirms live bundle `index-w1OOTqZ7.js`, no development hooks, actual mobile race/native Escape pause, and **no console warnings/errors**.
- The final deployment receipt commit changes documentation/test evidence only; it skips a redundant build of the identical published game.
