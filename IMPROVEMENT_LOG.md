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

## Mobile controls follow-up — 2026-12-25

**Problem reproduced:** In the default automatic-throttle layout, brake was above the left steering pad: two-thumb corner braking required moving the steering thumb. Captured button touches also remained on their original action when the right thumb moved from DRIFT to NITRO or BRAKE. Native touch driving reproduced both issues in portrait and landscape. Small steering corrections already behaved consistently, so the existing steering curve and physics were retained.

**Changes:**

- Move brake above DRIFT in the right action cluster, with a visible BRAKE label and a larger normal touch target (57×58 CSS pixels on phones). Manual gas retains its separate left-side button.
- Let a held touch slide between continuous driving buttons, including left/right buttons. Gaps release the current action; returning to a button presses it again. Sliding over ITEM never consumes an item: it still requires a separate tap.
- Track each pointer independently so release/cancel and two fingers on one button leave no stuck input. Keyboard and mouse behavior are preserved.
- Keep portrait instruments above the action cluster as button size/height changes. Constrain the top-row button widths to prevent overlap on 320-pixel screens using large buttons. Add a short explanation in the control settings.

**Verification and comparison:**

- `tests/mobile-feel-review.mjs` runs native CDP touches in installed Chrome, DPR 2, at **390×844 and 844×390**. Same seeded car, course fractions .14/.29, initial speeds and camera setup before/after; driving uses real animation frames and the normal 120 Hz physics. Initial placement and paused input setup are test fixtures, not a full human-driven lap.
- Gentle 12-pixel steering at approximately 261 km/h: maximum centerline offset remains **4.17 / 7.85 world units** in portrait/landscape, before and after. Release settles the wheel below .01 within .2 seconds. No sensitivity retuning was necessary.
- With the left steering touch held, the right touch now switches **DRIFT → NITRO → BRAKE**. Before, all three positions kept DRIFT active. After, each exclusive action is correct and the earned drift mini-boost releases (.325–.333 seconds still remaining at the exit sample). Braking reduces speed while steering remains held; no collision events in the corner fixture.
- Paired screenshots and raw reports: `artifacts/improvements/mobile-feel/{before,after}/`. The short driving samples have **16.7–16.8 ms p95 frame times**, with no browser warnings/errors; this is desktop mobile emulation, not phone performance certification.
- Expanded `tests/mobile-controls.mjs`: **126 layouts pass**, all three steering modes, 320–844-pixel widths, .75–1.3 button scales and 0/100 height settings. Controls remain on screen, touch targets ≥44 pixels, no button overlap or obscured portrait instruments. Native multi-touch, sliding through gaps, selective release, cancellation, item-once, pause/resume and orientation clearing pass. Report: `artifacts/improvements/mobile-feel/layouts/report.json`.
- Existing native keyboard acceleration/steering/braking, two guardrail approaches, pause and restart pass with no warnings/errors. Report: `artifacts/improvements/mobile-feel/keyboard-regression.json`.
- **29/29 unit checks**, production build and whitespace checks pass. Fresh Chrome DevTools MCP inspection confirms a 12-pixel portrait gap between the instruments and upper action buttons, with no console errors/warnings.

**Next / limits:** Deploy and verify the public mobile build. Physical Android/iOS thumb ergonomics, touch latency and sustained thermal performance still require actual phones. No new dependencies, gameplay features or saved-setting migrations were introduced.

**Public release verified:** Commit `7487282` deployed successfully in [GitHub Pages run 51798249388](https://github.com/boss489/road-havoc/actions/runs/51798249388). Public URL: https://boss489.github.io/road-havoc/.

- The expanded mobile control suite also passes on the public build: all **126 layouts**, sliding between actions, multi-touch and input cleanup. `artifacts/improvements/mobile-feel/public-controls/report.json`.
- Production mobile smoke passes at 390×844/DPR 2: native nitro **258 km/h**, pause/resume, saved upgrades and offline reload/play with **24 cached files**. No script exceptions or failed HTTP responses. `artifacts/improvements/mobile-feel/production.json` and `production-mobile.png`.
- Chrome DevTools MCP independently confirms bundle `index-C8sUyOR-.js`, no development hooks, the corrected control/instrument positions, live race/pause and no console warnings/errors. Cache version: `road-havoc-7fae6acd5d6e`.
- Work complete. The remaining validation is physical-phone ergonomics, latency and sustained performance. This receipt commit changes documentation/evidence only and skips rebuilding the already published game.

## Tablet joystick sizing — 2026-12-25

**Reported problem:** The joystick felt too small on a Galaxy Tab. Browser inspection reproduced a **95 px portrait / 100 px landscape** pad and **48 px** thumb at tablet viewports. The saved button-size setting had no effect on either element.

**Changes:**

- Touch-capable viewports with both dimensions at least 600 CSS pixels now use a **160 px joystick / 68 px thumb** and a larger drag pad. Phone default dimensions remain 95/100 px.
- Reuse the existing saved size setting for the joystick, thumb and drag pad as well as the buttons. Tablet joystick range is **120–208 px** at 75–130%; rename the setting to **조작부 크기** and explain that it includes the joystick. No storage migration or extra setting.
- Limit full-steering travel to **56 CSS pixels**, so increasing the target size does not demand an excessively long thumb movement. Preserve the 4 px jitter zone, proportional steering, pointer capture and release behavior.
- Extend portrait instrument clearance through 720 px width to accommodate the enlarged drag pad on narrow tablets.

**Verified:**

- `tests/tablet-controls.mjs`: before/after size measurements at 600×960, 800×1280, 1280×800, 1600×1000, plus phone portrait/landscape, at 75/100/130% scale. Default tablet pad **95/100 → 160 px**, maximum saved size **95/100 → 208 px**, thumb **48 → 68 px** at default scale. Save through the actual settings form and reload: 208 px persists.
- Native CDP touches verify jitter rejection, full left/right lock within 56 px, and cancellation across tablet sizes/scales. Live normal-frame cornering at the same .29 course section passes in both tablet orientations: full steering, active drift and **.74144 charge** before/after. No browser warnings or errors.
- `tests/mobile-controls.mjs`: expanded to **216 layout combinations**, three control modes, phone/tablet portrait/landscape, size and height extremes. No overlapping/offscreen buttons or obscured narrow-portrait instruments; minimum 44 px touch targets. Existing multi-touch, action sliding, item use, pause and orientation-reset checks pass.
- **29 unit tests**, production build and `git diff --check` pass. Chrome DevTools MCP independently confirms the 160/68 px tablet dimensions and no console warnings/errors.
- Evidence: `artifacts/improvements/tablet-controls/{before,after,layouts}/`.

**Next / limits:** Publish and verify the deployed tablet UI. Tests emulate CSS viewports and touch input in Chrome; physical Galaxy Tab hand reach, display scaling and touch latency remain unverified.

**Published and checked:** `f5860e8` deployed successfully in [GitHub Pages run 51800331907](https://github.com/boss489/road-havoc/actions/runs/51800331907). The public tablet test passes all 18 viewport/scale measurements, native touch full-lock/cancel checks, and settings save/reload at **208 px**. No browser errors/warnings. Public screenshots/report: `artifacts/improvements/tablet-controls/public/`. Published bundles: `index-mV5YmRLG.js`, `index-OkUPGKRI.css`; offline cache version `road-havoc-7e77edd9f602`. Complete; physical Galaxy Tab calibration remains the stated limitation. This evidence-only receipt skips a redundant deployment.


## Tap to Steer and reverse — 2026-12-27

**Request:** Replace the default mobile joystick with Tap to Steer and add reverse for recovering from obstacles.

**Changes:**

- Reuse the existing left/right button mode as **Tap to Steer**, now the default for fresh profiles. Hold either direction to steer, slide between them, and release to center; the right thumb retains drift, nitro, brake and items. Existing saved steering preferences, progress and other settings are preserved. Existing players can select **설정 → 터치 조향 → Tap to Steer · 좌우 터치**.
- Increase the normal phone steering targets from 57×65 to **74×88 CSS px**; tablet targets are **104×112 landscape / 106×112 portrait** at default scale. The existing size setting and constrained narrow-screen layout still apply.
- Hold **BRAKE / R** or **S / ↓** to stop, then keep holding near rest for **0.4 seconds** to reverse. Reverse is limited to 100 world units/s (48 km/h maximum), reverses yaw correctly, and cannot use nitro/drift. Release returns to forward propulsion with automatic throttle; manual throttle still requires GAS/W/↑.
- Reuse signed throttle for human reverse intent. Ordinary nonnegative AI braking still holds a stopped car; cancelling reverse intent or resetting clears the reverse hold. Show **R · KM/H** and highlight BRAKE / R while reversing. Update settings/help instructions.
- Serialize the reverse hold and validate signed input in multiplayer. Increment the wire protocol to **2** so mixed builds cannot misread the changed snapshot layout; all room participants need the current build.

**Browser comparison:**

- `tests/tap-reverse.mjs` uses installed Chrome and native CDP touch input, DPR 2, at **390×844, 844×390, 800×1280 and 1280×800**. Before captures run against source `e345988` in an isolated temporary checkout; after captures use the working tree. Initial placement is a fixture; movement runs through normal animation frames and 120 Hz physics.
- At the same .29 corner, two-thumb steering/drift earns **0.741–0.745 charge**, releases the mini-boost and switches to nitro in both builds, without collision. Steering settles below .01 after release. Short samples retain **16.7–16.8 ms p95** frame times; these are desktop emulation measurements.
- At the same .14 guardrail fixture, a short .2-second brake holds still. Continuing the hold previously left the car stationary; now it backs away **87–90 world units**, reaches about **46 km/h in reverse**, shows R and does not boost. Reverse right steering rotates the nose left; cancellation restores forward travel. Pause/resume and reset checks pass.
- Evidence: `artifacts/improvements/tap-reverse/{before,after}/` contains paired ready, corner, wall and reverse screenshots and raw reports.
- `tests/mobile-controls.mjs`: **216 layouts** across all three steering modes and scale/height extremes, no overlap/offscreen controls or obscured narrow-portrait instruments, targets at least 44 px. Multi-touch, left/right sliding, drift/nitro/brake transitions, item-once, pause and orientation cleanup pass. `artifacts/improvements/tap-reverse/layouts/report.json`.
- **32/32 unit checks**, production build and whitespace checks pass. Unit checks cover all eight cars on road/offroad, stop-before-reverse, no reverse boost, direction changes, hold cancellation/reset, normal AI braking, signed peer validation and reverse snapshots. Chrome DevTools MCP independently confirms the 104×112 tablet controls and no console warnings/errors.

**Additional regression checks:**

- Native keyboard W/D/S: acceleration, steering release, stopping despite W held, continued S hold into reverse and forward recovery on S release all pass. Two live 45° guardrail approaches at 450/850 world units/s retain correct contacts, with no penetration; pause/restart restores the grid. No warnings/errors. `artifacts/improvements/tap-reverse/keyboard/report.json`.
- Four isolated Chrome peers through public PeerJS signaling and real WebRTC pass native guest reverse, R display, reverse steering and cancellation on host/guest. Existing collision feedback, repair, authoritative reset, host hold/resume, finish order, rematch and disconnect-to-AI checks pass. `artifacts/improvements/tap-reverse/multiplayer/report.json`. The reverse fixture stays near the following contact fixture so artificial teleport interpolation does not suppress proximity-based effects.

**Next:** Publish and check the public build. Physical Galaxy Tab thumb reach, display scaling and touch latency remain unverified.


**Published and verified:** Source `9106a65` deployed successfully in [GitHub Pages run 52028488617](https://github.com/boss489/road-havoc/actions/runs/52028488617). Public game: https://boss489.github.io/road-havoc/.

- Public Chrome smoke at 390×844 / DPR 2 confirms fresh-profile Tap to Steer, native brake hold into reverse with R display, cancellation back to automatic forward, native nitro **260 km/h**, pause/resume, eight cars and saved upgrade persistence. Offline reload/play succeeds with **24 cached files**. No script exceptions or failed HTTP responses. `artifacts/improvements/tap-reverse/public/{report.json,reverse.jpg}`.
- Public HTML serves `index-BJxDN3em.js` and `index-DentpEnT.css`; offline cache is `road-havoc-4c9a8cae0d2a`. Chrome DevTools MCP independently confirms the production bundle, no development hooks, 104×112 tablet steering buttons and no console warnings/errors.
- Complete. Existing saved steering preferences remain intact; select Tap to Steer in settings to switch an existing joystick profile. Physical Galaxy Tab ergonomics/latency remain the stated limitation; online room participants must all refresh to the current protocol. This evidence-only receipt skips a redundant deployment.


## Tap to Steer correction: screen-edge regions — 2026-12-27

**Correction:** The user meant touching the left/right sides of the screen. The previous release grouped two direction buttons on the left; that did not match the intended interaction.

**Changes:**

- Replace the grouped direction buttons with transparent, full-height steering regions covering the outer **35% on each side**. Left holds steer left, right holds steer right, moving into the empty central 30% releases steering. Subtle edge chevrons and a tint show the held side.
- Keep visible actions above the steering regions so pressing an action never also steers. In Tap mode, drift/brake sit at the lower left and nitro/item at the lower right; manual gas remains beside drift. Pause and track reset also retain priority.
- Reuse the existing per-pointer input and capture/release handling. Expand input cleanup to include the new steering regions so pause, resize and cancellation remove their pressed states.
- Update settings/help text to **Tap to Steer · 화면 양끝**. Reuse the saved `buttons` value so existing Tap profiles adopt the correction automatically. Joystick/drag preferences, reverse, physics and networking are unchanged.

**Verified:**

- `tests/tap-reverse.mjs`: paired captures before source edits (HEAD `4be92c4`) and after, at **390×844, 844×390, 800×1280, 1280×800**, DPR 2, installed Chrome/native CDP touches. Same initial .29 corner and .14 wall fixture, with movement through normal frames and 120 Hz physics.
- Steering targets change from 74×88 / 88×88 phone buttons and 106×112 / 104×112 tablet buttons to **136.5×844 / 295.39×390 / 280×1280 / 448×800** screen regions. Right steering plus left drift earns **.741–.745 charge**, nitro transition works, and release centers steering. Reverse escape and reverse steering still pass. Driving samples retain **16.7–16.8 ms p95** frame times with no warnings/errors.
- `tests/mobile-controls.mjs`: **216 layouts**, all three modes, size/height extremes, phone/tablet orientations. Foreground controls remain on screen and separate; transparent zones intentionally lie underneath them. Center release, action priority, multi-touch, item handling, pause and orientation cleanup pass. **72 native probes** near both screen edges at three heights confirm interaction outside the small chevron glyphs. Pause/reset/action hit targets remain above the zones.
- **32 unit tests**, production build and whitespace checks pass. Chrome DevTools MCP independently confirms 448×800 tablet regions, separate action positions, and no console warnings/errors.
- Evidence: `artifacts/improvements/edge-steering/{before,after,layouts}/`. No dependencies, input-protocol or saved-data changes.

**Next:** Publish and verify the production screen-edge interactions. Physical Galaxy Tab ergonomics, latency and operating-system edge gestures remain unverified; browser touch emulation does not certify those.


**Published and verified:** Source `746622b` deployed successfully through [GitHub Pages run 52108649763](https://github.com/boss489/road-havoc/actions/runs/52108649763). Public URL: https://boss489.github.io/road-havoc/.

- Production native-touch smoke at 390×844/DPR 2 passes both outer-edge presses and cancellation, reverse and forward recovery, nitro **254 km/h**, pause/resume, saved upgrade persistence and offline reload/play with **24 cached files**. No script exceptions or failed HTTP responses. Evidence: `artifacts/improvements/edge-steering/public/{report.json,reverse.jpg}`.
- Chrome DevTools MCP separately confirms two **448×800** tablet steering regions, correct left/right hits 8 px from the viewport edges, the production bundle and no console warnings/errors. Published files: `index-BW710plY.js`, `index-dXE2AgLS.css`; cache `road-havoc-7be185e5f96c`.
- Complete. Existing Tap profiles use the new regions after refresh. Physical tablet ergonomics, latency and operating-system edge gestures remain unverified. This documentation/evidence receipt skips rebuilding the identical published game.

## Fence gaps and snagging — 2026-12-27

**Problem reproduced:** Four unintended 25-world-unit fence gaps at the two road-width transitions (approximately 38.5% and 47.5% around the circuit). A segment used its starting width for both ends, so the next segment began at a different position. Native browser W input along either narrowing fence caught the exposed end cap: after one second the car had advanced only 58–64 units and slowed to 1.6–4.8 units/s. The shortcut entrance also had a rail protruding into the ramp because the opening check considered only each rail's first point.

**Changes:**

- Compute each fence endpoint from the width at that endpoint. Adjacent segments now meet exactly, with a gradual connection across the width change.
- Clip complete fence segments against the straight shortcut lane plus its verge. Retain the intentional entrance and exit, with all four exposed endpoints at the verge; remove the rail crossing the ramp.
- Fix the shared `track.barriers` geometry used by drawing and collisions. No changes to controls, vehicle physics, saved profiles, networking or assets. Preserve the preceding two-button mobile gesture changes in source `43ef501`.

**Verified:**

- Added three regression checks; all three fail against the original source and pass after the fix. Every circuit joint is closed except the four intended shortcut endpoints. All eight cars clear three lateral positions across all 61 shortcut samples. All eight cars pass both narrowing joints at 300 and 900 units/s without snagging.
- `tests/fence-review.mjs`: six paired native Chrome driving runs, including both sides of both width transitions, a fast narrowing approach and full shortcut travel. Identical initial positions, headings, speeds and camera setup before/after; actual movement uses keyboard input and normal animation frames. The three previously stuck runs now advance **327 / 330 / 543 units**, retaining **404 / 362 / 505 units/s**. Shortcut wall hits **1 → 0**, with both takeoff and clean landing. Paired screenshots inspected; gaps and the fence across the ramp are visibly removed.
- Browser p95 frame times remain **16.7–16.8 ms** in the short paired samples. Rail count **220 → 221**. No browser exceptions or console warnings/errors. Chrome DevTools MCP separately confirms the repaired visible joints and clean console.
- `tests/driving-review.mjs`: native acceleration, cornering, steering release, braking/reverse, forward recovery, pause and restart pass. Both 450/850-unit/s angled wall impacts retain collision response with no penetration.
- **42/42 unit tests**, including all eight AI cars finishing within the existing pace/collision budgets, production build and `git diff --check` pass.
- Evidence: `artifacts/improvements/fence-continuity/{before,after,keyboard}/`; browser replay: `node tests/fence-review.mjs`.

**Next / limits:** Publish and verify the public build. Physical phone/tablet driving was not tested; browser results cover these reproducible routes, not every possible collision angle.

**Published and verified:** Source `541bfad` deployed successfully in [GitHub Pages run 52117243961](https://github.com/boss489/road-havoc/actions/runs/52117243961). Public game: https://boss489.github.io/road-havoc/.

- The public JavaScript, CSS, Three.js bundle and service worker match the locally tested production files byte for byte: `index-BF9JfbJ3.js`, `index-D4JZLx1D.css`, `three-DJVy89Kb.js`; cache `road-havoc-7a1800538ac0`.
- Public mobile Chrome at 390×844 / DPR 2 passes native screen-edge steering, nitro **295 km/h**, the current drift double-tap brake/reverse gesture, forward recovery, pause/resume, saved upgrades and offline reload/play with **24 cached files**. No script exceptions or failed HTTP responses. Evidence: `artifacts/improvements/fence-continuity/public/`.
- Chrome DevTools MCP independently confirms the production bundle and clean console. Complete; physical-device driving remains untested. This evidence-only receipt skips a redundant deployment.

## Route variety by difficulty — 2026-12-29 · LOCAL ONLY

**Request:** Make the road routes substantially different by difficulty. Do not deploy. Baseline: `308132e` (ten-region world tour and road surface dynamics).

**Changes:**

- Keep Sunset Bay as the familiar reference circuit; redesign the other nine. Neon District has a wide city loop; Dust Run a tri-oval; Iron Harbor an L-shaped braking course; Cliff Edge linked switchbacks; Frostline broad double-apex bends; Rain City two tight street hooks; Ember Pass a deep W; Velocity long straights and a finishing chicane; Champion Circuit narrow linked S-bends and hairpins.
- Assign five difficulty levels, course-specific narrowing and jump-shortcut endpoints. Beginner roads are 340–360 units wide with gentler curvature; the final course narrows to 180. Route lengths now range from 11,542 to 17,003 world units. Existing backgrounds, road materials, car physics and controls are retained.
- Show difficulty, route character and a short driving tip in course selection and the world tour. Close the preview polyline at its start so each map displays a complete lap.
- Fix the final guardrail segment for control-point counts whose sample total is not divisible by nine. Preserve the shared visible/collision rails and intentional shortcut openings. Resolve shortcut progress hints using actual sample distances rather than assuming evenly spaced control points.
- Preserve purchases, tuning, credits and tour progress. Archive changed-layout lap records as **이전 루트** and start a separate current-layout best. Keep old ghosts stored and use a versioned key for new recordings. Increment the multiplayer protocol to **4**, preventing peers on old geometry from joining the new build.

**References actually consulted:**

- [FIA official Monza circuit map, 2021](https://www.fia.com/sites/default/files/decision-document/2021%20Monza%20Event%20-%20MONZA%20-%20circuit%20map.pdf): straight/chicane contrast.
- [Honda Suzuka circuit introduction](https://global.honda/en/F1/circuit/suzuka/introduction/): linked esses, double-apex corner rhythm and braking transitions.
- [Honda Monaco circuit introduction](https://global.honda/en/F1/circuit/circuit-de-monaco/): narrow street geometry and slow, tight direction changes.
- The game routes use original coordinates informed by those principles.

**Verified:**

- **53/53 unit tests**, production build and `git diff --check` pass. Existing AI budgets are unchanged: all eight stock cars finish all ten circuits without stuck recovery; each region also completes full classic/combat grids and its boss race within the existing recovery limits. Regional multiplayer snapshots still round-trip correctly.
- New regression checks cover normalized route-shape differences, beginner/final-course geometry, all ten fence lap seams, shortcut clearance for the widest stock car, unequal-spacing shortcut hints, and saved-record migration/reload.
- `node tests/route-review.mjs` passes in installed Chrome against local Vite. Native menu selection and keyboard input drive every shortcut through takeoff, clean landing and exit with **zero wall hits**. Initial vehicle placement is a fixture; motion uses the normal animation loop and 120 Hz physics.
- Native CDP screen-edge touch steering and release-centering pass on beginner, intermediate and final courses at phone/tablet sizes. Pause/restart retains the selected course. Course descriptions fit desktop, 390×844 phone and 800×1280 tablet layouts without horizontal overflow. Browser checks also confirm old ghosts remain stored while a slower new-layout recording can be saved separately.
- No browser exceptions or console warnings/errors. Short driving samples have **16.7–16.8 ms p95** frame times and 54–150 draw calls; these are desktop Chrome measurements after the change, not a paired performance comparison.
- Visually reviewed course-selection UI, representative driving captures, and the before/after route comparison. The comparison uses geometry serialized before source changes from baseline `308132e` and the final geometry.

**Evidence:** `artifacts/improvements/route-variety/comparison.webp`, standalone `routes.html`, `geometry.json`, and `browser/` screenshots/report. Replay with `node tests/route-review.mjs` while local Vite is running on port 5178.

**Next / limits:** Ready for local user review. No push or deployment was performed. Physical Galaxy Tab handling and a fresh live WebRTC session were not checked in this cycle; browser emulation and regional snapshot tests cover the stated checks. Deployment remains deferred until requested.

## 2026-12-29 · SUNSET BAY 1차 (로컬 전용)

### 1. 기준 상태와 범위

- HEAD `404b216afe27eff0c199f53ea25b6a53cfb31e8a`. 시작 시 미추적 `ROAD-HAVOC-WEB.md` 한 파일뿐. 86줄 전체 확인, SHA-256 `c94b7ad8f7d98096d50c142fee6daed077efe1d4b0ffca54197a3edee9b8ef71`. 별도 AGENTS.md 없음. 현재 턴 gpt-6.3-astra / ultra, CODEX_VERSION 0.180.0 (PATH CLI·세션 생성 기록은 0.161.0), macOS arm64 27.0.1, Node 26.10.0.
- main → RoadScene → Race(120 Hz) → recordRace → IndexedDB road-havoc v1/save/profile, 기존 백업·고스트 키 유지. 보스 최초 우승 시 이미 무료 전용 도색, 장갑·범퍼, 1,500 + 지역 인덱스 × 500 CR이 있어 중복 차량용 지급 체계를 추가하지 않는다. Vite 상대 경로, Pages dist, 친구 대전 프로토콜 유지.
- 로컬 listen EPERM, Playwright Chrome 및 Chromium 시작 실패(Mach port 권한), DevTools MCP 기존 프로필 사용 중. 다른 프로필·프로세스에는 손대지 않고 프로젝트 내부 격리 QA 빌드로 확인 시도. 공개 배포·푸시·PR 금지.

### 2. 변경 전 브라우저 확인

- Playwright Chromium 161.0.8219.4를 단일 프로세스로 실행해 WebGL2 동작 확인. 별도 컨텍스트에서 127.0.0.1:5198/road-havoc/ 요청에 프로젝트 내부 Vite 출력 파일을 직접 응답했다. HTTP 서버·서비스워커 검증과 구분한다.
- 신규 홈 → 레이스 시작 → 출발선으로 2회 클릭. 실제 D·Shift 키를 눌러 조향과 부스트 입력을 확인했다. 기존 홈에는 진행에 따른 안내가 없고, 항구 구간에는 기술 안내가 없었다. 기존 JACK은 7초 이후 위치 무관하게 경고 후 일반 추적 AI로 가속했다.
- `artifacts/improvements/sunset-bay/before/`: home, drive, harbor(1100×700, 코스 43.2% 위치 고정), report.json(로드된 index-CnS6zvzk.js, 키 입력). 변경 전 사람의 완주·재시도는 관찰하지 않았다.

### 3. 경기 판정·저장

- SUNSET BAY HARBOR JUMP 42.6–46.8%를 공통 코너로 지정했다. 실제 드리프트 충전 임계치(0.4 초과)와 미니 부스터를 재사용한다. 단독 연습은 결과를 만들지 않는다. CLASSIC은 출구 이후 지름길 전까지 근접 차량별 앞뒤 변화를 검사하고, TIME은 복귀·이탈·역주행·불연속 구간을 버린다.
- COMBAT과 JACK은 같은 공격 상태·경로를 사용한다. 진행 방향의 차선 고정, 빈 공간 재확인, 1.2초 예고와 회피 후 1.5초 감속. 초기 모의 주행에서 니트로 사용 시 448 단위까지 격차가 벌어져 공격이 취소되어 예고 중 가속과 발동 거리 조정. 기존 다른 9개 보스와 온라인은 분리했다.
- 기존 보스 테스트의 임의 7초 시점을 실제 경고 발생 및 144틱으로 변경했다. 이 시점 npm test 53/53 통과. 프로필 v1에 항구 학습·목표·기록과 독립 버튼 설정을 추가하고, 경기 상금과 첫 격파 지급을 결산 단계로 분리했다.

### 4. 첫 출발과 경기 후 동선

- 홈은 자유 주행으로 선택한 코스와 실제 투어 진행 지역을 구분한다. 첫 출발, 다음 종목, 보스, 다음 지역 시승, 최종 완료 후 미달성 목표 또는 기록 도전을 연결했다. 빠른 경기와 친구 대전은 별도 버튼이다.
- 시승은 명시적으로 선택해야 하며 차량 ID만 해당 경기에 전달한다. 원래 선택·튜닝을 덮어쓰지 않고 경기 차량의 외형을 사용한다. 차고 가격, 도색 무료 안내, 첫 보상과 반복 상금, 선택 목표와 다음 해금 안내를 연결했다.
- 독립 버튼을 켜면 니트로 두 번 탭의 아이템 경로를 비활성화한다. 일시정지 복귀 시 프레임 시각을 초기화한다. 타입 검사와 diff 공백 검사 통과. 다음 단계는 실제 렌더링·키·터치 검증이다.

### 5. 1차 브라우저 검증과 발견 사항

- 실제 D + Space로 파란 준비 표시를 확인하고 손을 떼 미니 부스터를 발동했다. 연습 직전 아이템 캡슐이 차량 옆을 가려 연습에서만 제거했다. 첫 출발 1회, 건너뛰기 포함 2회, 모두 0경기·2,500 CR. 실제 A 조향 뒤 포커스를 이동하자 일시정지됐고, 복귀 후 조향 0을 확인했다. 헤드리스의 새 탭 전환은 숨김 이벤트를 만들지 않아 실제 브라우저 프레임 포커스 전환으로 확인했다.
- CLASSIC은 시작 후 개발 훅 자동 조향·가속 시뮬레이션으로 3랩을 마치고 상금과 경기 수 반영 확인. 1100×700 결과 캡처에서 다음 경기 버튼이 아래로 밀려 개선 필요. 사람의 완주율·재시도율은 측정하지 않음.
- 프로덕션 1차 `index-DDL40_kS.js` 로드 확인. Playwright가 /road-havoc/ 아래에 dist 파일을 응답하고 실제 브라우저에서 첫 코스·마지막 코스, 이미지, WebGL2, WAV 디코드와 부스트를 확인했다. 서비스 워커는 이 환경의 요청 가로채기와 충돌하지 않도록 차단했다.

### 6. 돌진과 가로 화면

- 브라우저의 실제 Race·RoadScene에 동일 구간 배치와 고정 틱 조향을 적용했다. 사선과 진행 화살표, 경고 → 돌진 → 피격 또는 회피, 회피 직후 1.49초 남은 감속을 확인했다. 좌우 입력을 바꿔도 고정 차선은 0으로 유지됐다. COMBAT은 회피 후 해당 표적을 충격파로 맞혀 성공했다. `duel/`의 경고·피격·회피·반격 캡처 참조.
- `mobile/`: 390×844 홈 및 844×390, 1280×800 가로 화면. 설정 저장·새로고침 후 CDP 멀티터치로 조향을 유지하면서 실드를 1번 사용했다. 니트로 2회 탭으로 수리 아이템을 소비하지 않았다. 버튼과 중앙 안내 영역 분리 확인. 실제 기기 측정 아님.
- 결과 화면은 세부 주행 지표를 펼쳐 볼 수 있게 바꾸고, 상금·다음 경기·재도전을 위로 이동했다. 짧은 화면에서는 버튼을 하단에 고정했다.

### 7. 보상·기존 사용자·선택 목표·친구 대전

- 격리한 IndexedDB에 새 필드가 없는 v1 세이브를 넣고 새로고침했다. 자유 주행 지역 4, VOLT 선택·엔진 4, 드래그 조향, 38초 베스트, 7,400 CR 유지. 앞 지역을 클리어한 경우 자유 주행 코스가 아니라 실제 5번째 지역 COMBAT으로 이어졌고, 전 지역 완료 시 미달성 목표 안내를 확인했다.
- `tour/`: 마지막 체크포인트 배치로 JACK 패배 → 다시 도전 및 소유·미소유 각각 첫 승리·재승리 검증. 재결산 콜백과 재로딩을 포함해 첫 우승 6,700 + 1,500 CR, 재승리 6,700 CR. 기존 터보 3 유지, 장갑·범퍼·무료 전용 도색, 원래 차량 보존, 시승 선택·취소 확인. 미보유 안내에서 차량 지급이 분명하도록 ‘차량’을 추가했다.
- `goals/`: 선택 목표 모두 실패해도 3종 완주 후 보스에 진입했다. 근접 추월, 복귀로 인한 구간 무효, 기준 기록과 재도전 경신, 새로고침 후 최고 기록 보존 확인. 초기 비교는 느린 기록을 만들기 위해 테스트 시계에 0.75초를 추가한 입력이다.
- `friends/`: 로컬 두 페이지에서 잘못된 코드 거부, 8자리 코드 입장, 코스 변경, 준비·출발, 게스트 조향 전달, 호스트 튜닝 제외, 결과 후 CR·경기 수 불변 확인. 외부 서버 대신 메모리 시그널링으로 OFFER/ANSWER까지 도달했지만 ICE 연결 불가. 두 페이지 사이 데이터 전송은 테스트 전용 BroadcastChannel로 대체했으며 실제 WebRTC 대전 성공이 아니다.

### 8. 실시간 3랩 및 재조정

- `live/`: 검증 빌드 index-C-xEierm.js에서 빠른 경기의 JACK 전을 렌더 루프로 달렸다. Shift 키 입력 후 자동 조향, 위치 이동·시간 건너뛰기·결승 배치 없음. 6,019프레임, 게임 시간 113.425초, 2위 완주, 2,610 CR 수입, 잔액 5,110 CR. 자발적 재도전이 아닌 자동화 테스트다.
- 720×405 결과 화면에서 고정 버튼 아래로 상금이 잘려 보였다. 짧은 화면은 상금·다음 행동을 먼저 배치하도록 재수정한다.
- 동일 돌진 배치에서 115 HP 중 4.62만 남는 문제를 발견해 돌진 목표 속도를 900 → 710으로 낮췄다. 재검증에서 피격 후 33.24, 회피 후 115 HP. 차량 폭에 맞춘 탈출 공간, 표식 링·이름 확대, 회피 후 4초 반격 표식과 EMP·오일 반격도 반영했다. 상대의 뒤쪽 추돌을 반격으로 인정하지 않는다. 타입 검사, 빌드, 단위 테스트 60/60 통과.

### 9. 최종 재검증 및 인계

- `npm test` **60/60**, `node_modules/.bin/tsc --noEmit`, `npm run build`, `git diff --check` 성공. `tests/simulation.ts`는 기존 산출물 보호를 위해 별도 작업 디렉터리에서 실행했다. CLASSIC·COMBAT 10개 시드, 8대 및 12대 그리드 총 100대 전원 3랩 완주. 결과는 `artifacts/improvements/sunset-bay/simulation.json`.
- 최종 검증용 번들 **index-DanZfW0V.js**, 실제 배포용 번들 **index-CH6lJMEU.js**, CSS **index--Ek6qf0M.css**. 브라우저에서 로드한 script URL과 요청 목록은 각 report.json에 기록했다. 개발 훅이 없는 dist를 /road-havoc/에서 열어 홈·빠른 경기·10번째 코스, 차량 및 배경 텍스처, WebGL2, WAV 26.67초 디코드(running), 실제 ShiftLeft·KeyD 입력 확인. 생성한 캐시 목록 24개 경로·파일 검증. 정적 파일 응답은 Playwright route 사용, 외부 HTTP 배포나 서비스워커 오프라인 전환 시험이 아니다.
- **최종 8개 브라우저 시나리오 통과**: `node tests/sunset-review.mjs <단계>`에서 단계는 after / goals / duel / tour / mobile / friends / production / live. production은 먼저 빌드한다. before는 변경 전 코드의 보존 자료다. 최종 캡처는 39장, 경로는 `artifacts/improvements/sunset-bay/` 아래. 각 단계 report.json의 errors는 빈 배열.
- 신규: `before/home.jpg`, `after/home.jpg`, 두 디렉터리의 `harbor.jpg`로 동일 구간 비교. `after/lesson.jpg`, `after/release.jpg`는 직접 키 입력에 따른 학습 화면. `after/finish.jpg`는 개발 훅으로 시뮬레이션한 완주. 첫 출발 클릭 수는 기본 CLASSIC 2회 → 학습 포함 1회, 즉시 건너뛰면 2회. 조향 중 실제 프레임 포커스 전환 시 시간·위치 정지, 재개 첫 관찰 0.317 → 0.333초·조향 중립. 별도 페이지 이탈의 브라우저 visibilitychange는 isTrusted=true, paused=true, 키 0개·steer=0. 헤드리스에서 실제 OS 탭 전환 후 복귀를 한 번에 재현하지는 못했다.
- 기존: `tour/`에서 구형 프로필 복원, 중복 콜백·반복 우승·재로딩, 도색·시승, 계속하기와 최종 완료 안내 확인. 별도 구매 흐름에서도 7,400 − BULLDOG 6,500 − 엔진 500 = 400 CR, 다시 열었을 때 차량 선택·엔진 1 확인. `goals/` 최종 비교는 시계 가산 없이 다른 진입 속도로 실제 물리를 사용했다(기준 1.63초 → 1.57초). `duel/`은 고정 배치와 조향 입력으로 회피·피격·반격 재확인.
- `live/finish.jpg`: 짧은 가로 화면에서 상금과 세 버튼을 먼저 배치했다. 실제 렌더 루프로 다시 3랩 완주, 5,042프레임, 113.158초, 2위, 2,610 CR. 결과 버튼과 상금이 겹치지 않는지 좌표 검사와 이미지 검토 모두 통과. 첫 Shift 이후 자동 조향을 썼으며 수동 3랩이나 실제 사용자의 자발적 재도전은 관찰하지 않았다.
- `mobile/`은 터치 에뮬레이션이다. 실물 휴대폰·태블릿, 실사용자 간 인터넷 WebRTC 대전은 미검증. `friends/`는 메모리 시그널링과 대체 전송을 사용한 흐름 검사다. 기존 사용자 브라우저 저장소를 열거나 변경하지 않았다. HEAD와 문서 해시 유지, 미추적 문서 원본 그대로. 커밋·푸시·PR·배포 없음.

**변경 파일**

- 게임: `src/main.ts`, `src/race.ts`, `src/sunset.ts`(신규), `src/scene.ts`, `src/storage.ts`, `src/input.ts`, `src/style.css`.
- 검증: `tests/sunset.test.ts`, `tests/sunset-review.mjs`(신규), `tests/core.test.ts`, `tests/input.test.ts`. `tests/world-tour.mjs`는 새 버튼명 및 경고 시험용 가속 입력 반영.
- 기존 버튼명 참조만 갱신한 tests/ 내 .mjs: browser, deployment, drift-review, driving-review, interactions, items, jump, mobile-controls, mobile-feel-review, multiplayer, multiplayer-public, multiplayer-race, multiplayer-start, offline, route-review, tablet-controls, tap-reverse. 기존 브라우저 스크립트 전부를 개별 실행한 것은 아니다.
- 기록: `IMPROVEMENT_LOG.md` 및 `artifacts/improvements/sunset-bay/`. Vite 빌드 산출물은 기존처럼 Git에서 제외된 dist에 있다.

## SUNSET BAY 후속 · 출발 화면 및 선택 목표

### 1. 기준 상태
- HEAD `16824fe`, 미추적 `ROAD-HAVOC-WEB.md` 원본 SHA-256 `c94b7ad8f7d98096d50c142fee6daed077efe1d4b0ffca54197a3edee9b8ef71`. 기존 배포는 변경하지 않는다.
- Mac arm64, Node 24.21.0, Chromium 161.0.8219.4에서 WebGL2 동작 확인. 사용자 프로필과 분리한 Playwright 컨텍스트에서 로컬 파일만 제공한다.
- 홈의 투어 추천과 빠른 경기, 구형 해금 분기, 매 프레임 반환되는 기본 목표 문구, 차량 텍스처 로딩과 출발 순서를 확인했다. 이미지 준비와 해상도는 별도로 비교한다.

### 2. 수정 전 브라우저 재현
- `node tests/start-feedback.mjs before` 통과. 계측 빌드 `index-DanZfW0V.js`. `artifacts/improvements/start-feedback/before/`에 비교용 화면과 실제 모듈 URL·카메라·좌표·이미지 크기를 기록했다.
- 빈 컨텍스트에서 VIPER와 BULLDOG PNG 응답만 보류했다. 카운트다운 3이 처음 표시될 때 양쪽 차체가 없고 이름표와 그림자, 장착물만 남았다. 같은 카메라·좌표로 재시작하니 두 이미지 모두 256×512였다.
- 1100×700 CSS px 데스크톱에서 LOW 880×560, AUTO/HIGH 1100×700. 844×390 CSS px 가로 모바일 에뮬레이션(DPR 2.5)에서 LOW 675×312, AUTO 1688×780, HIGH 2110×975. LOW에서 전체 화면 세부 표현이 줄었다. 별개로 가로 화면의 큰 카운트다운이 내 차를 직접 덮고 홈 진입 버튼도 첫 화면 밖에 있었다.
- 출발 격자와 체크무늬는 고정 노면 표시, 연녹색 꺾쇠는 부스터, 붉은 띠와 흰 화살표는 실제 돌진 예고였다. 출발 시 돌진 경로는 꺼져 있었다. 사용자가 본 표식이나 기기의 흐림 원인까지 특정하지는 못했다.
- 두 화면 모두 CLASSIC 출발 후 4초가 지나도 동일한 목표 배너가 남았다.

### 3. 첫 수정과 재검증
- 추천 버튼에 보스 해금 및 1:1 형식을 표시하고 같은 투어 지역의 일반 경기로 바로 가는 버튼을 추가했다. 빠른 경기에서 보스 연습, 정식 보스전, 일반 경기의 참가 대수와 보상 안내를 구분했다. 저장 및 해금 로직은 그대로 두었다.
- 출발 후 2.2초 및 상태 전환에만 목표를 표시한다. 안내 키가 같으면 경과 시간이나 문구가 바뀌어도 만료 시각을 연장하지 않는다. 연습과 실제 돌진 경고가 우선한다.
- 기존 이미지 캐시를 공유해 출전 차량의 준비를 기다린다. 실패 또는 3초 초과 시 대체 차체를 표시하며 늦은 응답은 즉시 원본으로 교체한다. LOW 해상도 설정과 트랙 표식은 유지했다.
- 타입 검사와 1회차 `node tests/start-feedback.mjs after` 통과. 계측 빌드 `index-C6rb5W5U.js`에서 두 뷰포트 모두 로딩 대기 → 첫 숫자에서 양쪽 이미지 확인 → 실제 돌진 예고 → 일반 경기의 목표 소멸까지 확인했다. 가로 화면의 숫자를 우측으로 옮겨 차량을 가리지 않게 했다.

### 4. 저장 분기와 폴백 재현
- 신규 → 학습 → 건너뛰기 → 일반 8대, 구형(투어 배열 없이 3경기), 명시적 legacy 플래그, 현행 3종 완주 → JACK IRON 1:1을 확인했다. 현행 3경기 중 CLASSIC만 끝낸 경우 COMBAT 10대로 이어졌다. 해금 상태에서 일반 경기 버튼은 10대로 시작했고, 빠른 경기 재진입 시 보스 선택이 남지 않았다. 테스트 저장본의 VOLT, 엔진 4, 9,234 CR와 진행 기록을 다시 저장해 불러와도 동일했다.
- 잠긴 빠른 경기의 1:1 연습 승리에는 기존 경기 상금만 지급됐고 보스 승리, 차량, 다음 지역 해금이 추가되지 않았다. 기존 회귀 검사에서 보스 예고·회피·피격, 목표 판정, 중복 보상 차단, 튜닝, 학습, 조향과 아이템 멀티터치 통과. 친구 대전은 ICE 연결이 성립하지 않아 2탭의 테스트용 BroadcastChannel로 흐름만 확인했다.
- 오류 + 지연을 함께 주니 대체 차체로 출발했다. 이후 원본이 256×512로 로드돼도 첫 구현의 128×256 대체 차체가 화면에 남았다. 타임아웃·늦은 응답·재시작 캡처 SHA-1이 모두 `39ed6c2a6058d5c9373095874b0b0016da9ce7ac`였다. 원본과 GPU 텍스처 크기를 맞추고 렌더 결과도 대조한다.

### 5. 폴백 재수정
- 차량 원본 8종 모두 256×512임을 확인하고 대체 차체도 같은 크기로 그렸다. 테스트에서 HTML 이미지와 대체 캔버스를 구분하고 WebGL 업로드 오류를 감지하도록 했다.
- PNG 화면에서 각 차체의 동일한 36×36 영역을 비교했다. 보스 이미지가 늦게 도착했을 때 보스 영역의 채널값 3,717개, 내 차 0개가 바뀌었다. 요청 실패 후 재시작 때는 내 차 3,752개, 보스 0개가 바뀌어 실제 원본 복귀를 확인했다. `after/fallback-*.jpg`는 첫 실패, 같은 이름의 PNG는 재수정 후 증빙이다.
- 기존 로컬 dist `index-CH6lJMEU.js`(`road-havoc-b2d0b8244ab1`)도 계측 훅 없이 데스크톱 및 가로 모바일에서 재현했다. 두 브라우저가 받은 스크립트와 디스크 파일 바이트가 일치한다. `production-before/`에 보관했다.

### 6. 모바일 HUD와 홈 재점검
- 390×844에서 구간명과 선택 목표가 겹쳤다. 320×568에서는 속도계가 내 차를 덮었고 홈 제목이 세 줄로 밀려 차량 정보가 일부 버튼 앞에 표시됐다. 세로의 구간명과 카운트다운, 짧은 세로의 기본 조작 속도계 위치, 작은 화면 제목과 보상 줄바꿈을 조정했다.
- `after/prompts.json` 및 `after/prompts-*.jpg`에 844×390, 667×375, 390×844, 320×568 결과를 남겼다. 네 화면 모두 홈 버튼 4개의 중심 좌표에 해당 버튼이 있고 안내가 구간명·아이템·미니맵·속도계·카운트다운을 가리지 않는다. 출발, 유휴, 추월 활성, 만료, 달성, 만료 및 60초 시점의 실제 DOM 문구를 확인했다.
- 직전 프로덕션 검사에서 키보드 이벤트의 터치 대상이 undefined였는데 검사 코드가 null로 비교해 실패했다. 기록 형식을 통일한 뒤 데스크톱 키보드와 가로 모바일 멀티터치 모두 통과했다. 최종 CSS를 포함해 다시 빌드해 검사한다.

### 7. 모바일 HUD 조정 빌드 대조
- 로그인 셸 Node 24.21.0으로 `node_modules/.bin/tsc --noEmit`, `npm run build`, `npm test`를 재실행해 61/61 통과했다. 중간 검사의 비로그인 셸은 Homebrew Node 26.10.0이었다.
- 로컬 `/road-havoc/`에 제공한 이 단계의 파일은 `index-C54eNsPt.js`, `index-CgEc5mD3.css`, `three-xlZWUsrb.js`다. 두 브라우저가 받은 메인 JS 바이트를 디스크와 대조했다. SHA-256은 `b97eddaafab6b502a1f8e19ebbec2963f5a3fb54d38074b5006d2826c1f0c545`, 생성된 캐시명은 `road-havoc-8e32f14a8e63`이다. 캐시 목록의 24개 파일을 읽었다. 서비스 워커는 비교를 위해 차단했다.
- 개발 훅이 없는 로컬 프로덕션 브라우저에서 터치 좌측 조향 + 니트로, D + Shift가 신뢰된 브라우저 이벤트로 전달되어 부스트가 켜졌다. 홈에서 보스 2대와 일반 8대를 각각 시작해 확인했다.
- 계측 화면 8쌍에서 카메라 좌표, 차량·위치, CSS 크기, 렌더 크기 및 품질이 전후 동일했다. 변경 전 두 환경에서 cold와 warm-auto가 달랐고, 변경 후 두 환경 모두 첫 카운트다운 PNG 전체를 디코딩한 픽셀 데이터가 동일했다.

### 8. 실시간 완주와 빠른 경기 출발 확인
- `regression/live/`에 게임 시간을 건너뛰지 않고 Shift로 니트로를 사용한 뒤 게임 자동 주행으로 끝낸 JACK IRON 연습 3랩을 기록했다. 720×405 LOW, 3,911프레임, 경기 113.89초, 실시간 122.80초, 2위, 2,610 CR. 보스 해금 보상은 없었다. 수동 3랩 기록은 아니다.
- `regression/controls/`에서 프로덕션 빌드의 조이스틱·드래그·화면 양끝 조향, 216개 배치와 72회 가장자리 입력, 동시 터치·취소·회전·일시정지 복귀 검사를 통과했다. `tests/mobile-controls.mjs`의 로컬 파일 제공 및 브라우저 시작 옵션만 실행 중에 조정했다.
- 가로 모바일에서 일반 경기를 선택한 뒤 출발 버튼까지 내리면 선택한 카드가 화면을 벗어나고 보스 카드만 보일 수 있었다. 출발 버튼 옆의 차량명 위에 실제 선택 모드와 인원 또는 1:1 연습 여부를 표시하고 이에 대한 브라우저 단언을 추가했다. 7단계 빌드와의 차이는 이 메뉴 표시다.

### 9. 최종 결과 및 증빙 위치
- **최종 프로덕션**은 `index-DAKR7Ynm.js`, `index-Bfa4_PD2.css`, `three-xlZWUsrb.js`, 캐시 `road-havoc-abe850161d62`. 실제 받은 메인 JS SHA-256 `146c0d234be09c65cb936ff1e5b3d7ff9ba22c88a2314289b972fb744a0d7f49`가 양쪽에서 dist와 일치했다. 계측용 번들은 `index-Decw79cg.js`로 분리했다.
- 마지막 메뉴 수정 후 Node 24.21.0에서 `npm test` 61/61, `node_modules/.bin/tsc --noEmit`, `npm run build`, `node tests/start-feedback.mjs after`, `node tests/start-feedback.mjs production`, 기존 sunset-review의 production 시나리오 모두 통과했다. 실제 가로 화면의 출발 버튼 옆에 ‘일반 경기 · 8대’가 보였다. 연습과 정식 보스전 표시도 각각 단언했다. WebGL2, 사운드 디코딩·재생 상태, 이미지·차량·10번째 코스, 키보드·터치, 24개 캐시 파일을 확인했다.
- `artifacts/improvements/start-feedback/` 아래 캡처 117장과 JSON 20건을 보관했다. `before/`와 `after/`의 `{desktop,mobile}-{cold,warm-auto,warm-low,warm-high}.png`는 카메라와 위치를 고정한 시험이다. 첫 카운트다운에서 멈춘 뒤 저장해 이미지 준비를 사전에 기다리지 않았다. 최종본에서 두 환경 모두 cold와 warm-auto가 픽셀 단위로 일치했다.
- `production-before/`와 `production/`은 실제 구·신 dist, `after/saves.json`은 격리된 IndexedDB 시나리오, `after/prompts.json`은 목표 문구·가림, `after/fallback.json`은 요청 실패/지연과 복구 비교다. `regression/`에는 각 단계의 학습·목표·회피/피격·보상·모바일 조작·친구 대전·3랩·프로덕션 검증을 별도 저장했다. 이전 작업의 sunset-bay 증빙은 덮어쓰지 않았다.
- 구현 파일은 `src/main.ts`, `src/models.ts`, `src/sunset.ts`, `src/style.css`. 검사는 `tests/sunset.test.ts`, 신규 `tests/start-feedback.mjs`. 저장 형식·해금 조건·보상 계산과 사용자 저장소는 바꾸지 않았다.
- 브라우저는 Playwright Chromium, 네트워크는 로컬 빌드 경로 매핑, 실제 조작은 키보드와 CDP 터치다. 목표·보상 분기는 일부 개발용 위치/시간 설정을 사용했다. 실물 기기, 실제 인터넷 친구 대전, 공개 사이트와 서비스 워커 갱신은 미검증이다. 사용자가 본 유도선과 개인 기기에서의 흐림 원인은 특정되지 않았다. HEAD와 미추적 문서를 보존했다. 커밋·푸시·PR·배포는 하지 않았다.

## 니트로 화면 버튼 ON/OFF 전환

### 1. 변경 전 점검
- 기준 HEAD `2415cb0`. 미추적 `ROAD-HAVOC-WEB.md` SHA-256 `c94b7ad8f7d98096d50c142fee6daed077efe1d4b0ffca54197a3edee9b8ef71`. Mac arm64, CLI 0.180.0, Node 24.21.0.
- 기존 입력은 손가락을 누르는 동안 니트로를 쓰고 설정에 따라 두 번째 탭을 아이템으로 처리한다. 한 렌더 프레임에 물리 계산을 최대 12회 수행하며 VOLT는 소진 다음 계산에서 충전될 수 있다. 프레임 단위 잔량 검사만으로는 소진을 놓칠 수 있다.
- 사용자 저장소와 분리한 Playwright Chromium에서 로컬 파일을 `/road-havoc/` 아래에 제공해 검증한다. 이번 증빙은 `artifacts/improvements/nitro-toggle/`에만 기록한다.

### 2. 브라우저 기준 동작
- `node tests/nitro-review.mjs before`에서 Chromium 161.0.8219.4, 모바일 844×390, DPR 2, 계측 번들 `index-Decw79cg.js`로 실행했다. 실제 터치로 누르는 동안 잔량이 65에서 감소했고 손을 떼면 입력과 부스트가 모두 꺼졌다. 실드 지급 후 연속 두 번 탭하면 실드가 소모됐다.
- `before/report.json`에 신뢰된 포인터 이벤트 시각, 물리 상태와 잔량을 기록했다. 화면은 `before/down.jpg`, `release.jpg`, `double.jpg`에 보관했다.

### 3. 입력 및 HUD 구현
- 화면 니트로는 전용 포인터를 처음 누를 때 한 번 전환한다. 손을 떼도 유지하고 중복 포인터와 이동 이벤트는 재전환하지 않는다. 조향 중 버튼 사이로 미는 기존 순간 조작, Shift 홀드와 드리프트 두 번 탭 제동은 유지했다.
- 니트로 소진은 물리 단계에서 기억하고 버튼·Shift 입력을 해제할 때까지 재충전으로 다시 추진하지 않는다. 친구 대전은 소진 여부를 호환 가능한 선택 필드로 공유한다. 화면은 ON/OFF 및 가속·제동 등으로 켜 둔 상태에서 추진하지 못할 때의 대기를 구분한다.
- 기존 itemButton 값이 없거나 false여도 로드 시 true로 정규화한다. 설정 체크박스와 이전 제스처 안내를 제거했다. 타임어택과 주행 학습은 아이템 버튼 및 E 입력을 끈다. 타입 검사를 통과했다.

### 4. 1차 터치 검증과 발견 사항
- 844×390에서 손을 뗀 뒤 추진하며 잔량 50.24 → 31.84, 다시 누른 뒤 26.86에서 정지했다. 탭 간격 209ms에서 실드 보존, 왼쪽 조향 중 ITEM 사용 1회, 터치 취소 및 Shift 해제를 확인했다.
- 568×320에서 미니맵 하단과 ITEM 상단의 경계가 겹쳤다. 일반 HUD가 3프레임마다 갱신되어 부스트 중 잔량 표시도 최대 몇 단위 늦었다. 두 항목을 보완하고 추가로 중단·충전·재시작을 재검증한다.

### 5. UI 간격과 중단 상태 보완
- 가로 480px 높이 이하 아이템 경기에서 미니맵을 일시정지 옆으로 옮겼다. 320×568, 390×844, 568×320, 667×375, 844×390에서 조작부·미니맵·계기판·안내 충돌이 없었다. HUD 숫자와 속도선은 매 렌더마다 동기화한다.
- 첫 수명 주기 검사에서 일시정지·창 포커스 이탈 직후 멈춘 입력과 추진 효과가 true로 남았고 VOLT 재시작 첫 화면의 65가 실제 72와 달랐다. 입력을 비울 때 물리의 니트로 요청과 효과를 해제하고 부스터 패드·아이템·미니 부스트는 보존했다. 완주 후 자동 주행도 플레이어 니트로를 사용하지 않는다. 첫 잔량은 차종의 실제 값을 사용한다.
- 구형 itemButton=false를 저장·새로고침한 격리 프로필에서 9,021 CR, VOLT, 엔진 3단계가 유지됐다. 타임어택과 주행 학습은 ITEM과 보유칸이 숨겨지고 E로도 실드가 소비되지 않았다. README 조작 설명도 변경했다.

### 6. 재검증과 작은 화면 추가 진단
- 계측 Chromium에서 50ms 터치와 70ms 간격으로 보낸 두 번의 탭이 신뢰된 pointerdown/up에서 true, true, false, false로 기록됐다. 실드는 남았고 ITEM을 조향과 함께 눌렀을 때 1회 사용했다. 중단·포커스 이탈·완주 직후 입력과 물리 추진·속도선·버튼은 모두 OFF였다. VOLT의 잔량이 1.20에서 2.34까지 회복해도 다시 켜지지 않았다.
- 12종 화면 전환 검사 중 360×800에서 조향 영역이 화면 밖으로 나오는 현상을 재현했다. 오른쪽 영역 자체는 126×800이고, 공용 버튼 누름 효과가 세로로 0.734px 밀었다. 양쪽 전체 높이 조향 영역만 누름 효과의 위치 이동에서 제외했다. 드리프트 두 번 탭 검사는 브라우저 처리 지연에 관계없이 기존 시간 조건으로 CDP 터치를 보낸다.
- 단위·회귀 검사 64/64, 타입 검사, 프로덕션 빌드 통과. 새 번들 `index-D-l__obZ.js`, `index-Bbg0WCOJ.css`, 오프라인 목록 24개.

### 7. 프로덕션과 회귀 검증
- `node tests/nitro-review.mjs production`은 로컬 dist를 Playwright 요청 경로 `/road-havoc/`에 연결했다. 개발용 __havoc가 없는 상태로 실제 응답과 디스크의 `assets/index-D-l__obZ.js`가 일치했다. SHA-256 `c33fc246e02b04d8b9d4ed169d85c753797ec35302e6ec91f23fd0ac8ad46cca`, 캐시 `road-havoc-2fdc65c93dcf`. 시작 65, 첫 탭 해제 후 44 → 21, 다시 눌러 14 → 14. 실제 포인터 취소, Shift, 70ms 간격 두 탭과 다섯 화면의 버튼 위치를 확인했다.
- `tests/mobile-controls.mjs`를 동일한 dist에 연결해 조향 3종 × 화면 12종 × 크기 3종 × 높이 2종 총 216개, 가장자리 터치 72회가 통과했다. 네 손가락 동시 가속·조향·드리프트·니트로와 일부 해제, 브레이크, 회전·재개도 확인했다. `controls/report.json` 참조.
- `tests/sunset-review.mjs`의 friends, mobile, production 통과. 격리한 탭 두 개에서 게스트의 조향·니트로 ON/OFF·실드 사용을 호스트에서 확인하고 결과까지 진행했다. ICE 연결이 성립하지 않아 기존 테스트의 로컬 BroadcastChannel 대체 통신을 사용했다. 모바일·태블릿 조향 중 아이템 1회, 데스크톱 Shift+D, WebGL, 오디오와 캐시 대상 파일 24개도 확인했다.
- `tests/painted-nitro.mjs`의 배경 검사가 현재 그룹 안의 오브젝트를 찾도록 검색 범위만 고쳤다. 최소 16개 조건에 30개를 확인했고 데스크톱·모바일 불꽃, 먼지, 속도선, 카메라, 니트로 아이템과 제동 시 효과 해제를 검증했다.
- 로컬 서버 포트 대신 브라우저 요청 가로채기로 저장소의 빌드 파일을 제공했다. 기존 브라우저 검사는 실행 시 출력 폴더·로컬 경로·Chromium 실행 옵션을 조정했다. 프로덕션은 서비스 워커를 차단한 새 컨텍스트로 확인했다. 실제 스마트폰, 외부망 WebRTC 실대전, 배포 서버·서비스 워커 설치 및 오프라인 전환은 미검증이다.
- 구형 설정 true/false/누락 검사를 포함한 최종 `npm test` 65/65, `tsc --noEmit`, `npm run build` 통과. 기존 시뮬레이션은 결과 경로를 이번 폴더로 바꿔 실행했고 고정 시드 10경기에서 100대 모두 3바퀴를 완주했다.

### 8. 최종 확인
- 최종 계측 번들 `index-BuFxZ_4F.js`에서 제동 중 ON 대기와 잔량 37.78 유지까지 검사했다. 첫 탭 해제 후 물리 잔량 46.22 → 25.13, OFF 후 20.15 → 20.15. VOLT 소진 후 1.15 → 2.08로 회복하는 동안 OFF였다. 소진은 낮은 초기 잔량, 아이템은 실드 지급, 완주는 마지막 게이트 설정을 사용했고 실제 입력·물리·결과 화면을 검사했다.
- `artifacts/improvements/nitro-toggle/`에 전후·프로덕션·조작부·효과·회귀 캡처 38장과 JSON 9개를 남겼다. 브라우저 보고서 8개 모두 통과, 페이지 오류 0건. 테스트 스크립트 문법 및 `git diff --check` 통과.
- HEAD `2415cb0`, 미추적 `ROAD-HAVOC-WEB.md` 원본 해시와 사용자 저장소를 유지했다. 커밋·푸시·PR·배포는 하지 않았다.

## 코스·노면·고도 개편

### 1. 기준점과 공식 개발 자료
- HEAD 2415cb0, Mac arm64, CLI 0.180.0, gpt-6.3-astra ultra. 기존 미커밋 src와 diff, 사용자 문서와 니트로 테스트·증빙의 해시를 test-results/terrain-base에 별도로 보관했다. 기존 증빙과 구별해 artifacts/improvements/terrain 아래에 기록한다.
- [Rush Rally Origins](https://www.brownmonster.co.uk/rushrallyorigins/index.html)와 [Brownmonster의 타이어 개발기](https://brownmonster.co.uk/blog/2024/005_tyre_models/index.html)에서 탑다운 조작에 맞춘 노면별 횡미끄러짐과 반응을 참고했다. [Pixelbite 환경 개발기](https://www.pixelbite.se/environments/)의 높이·경로·재질·소리 연결과 [Trackmania](https://www.trackmania.com/?lang=en&rub=home)의 노면 전환과 점프·급회전 배치를 참고했다. 맵, 수치, 텍스처, 효과음은 프로젝트 자체 자료와 새 설계로 구성한다.

### 2. 변경 전 10개 코스 비교
- Playwright Chromium에서 빠른 경기 타임어택으로 10개 지역을 열어 실제 HUD 미니맵과 주행 화면을 캡처했다. Neon은 D·Shift 입력과 VIPER 좌표 (1700,3150), 북향, 속도 400의 고정 비교 화면도 보관했다. before/metrics.json은 600점 등거리 분석이며 peakCurvature는 곡률 × 1000이다.
- Neon 길이 12163, 누적 절대 회전 360°, 최대 곡률 0.001316, 높이차 8, 접지 0.945~0.98이다. Dust도 363°에 그쳤다. 타 지역은 이미 좌우 굴곡이 있지만 고저차 7~16.5가 일곱 국소 요철에 집중돼 있고 같은 지역에서 재질 전환은 없다. Sunset의 학습·보스 경로와 기준 기록은 그대로 둔다.

### 3. NEON DISTRICT 1차 구현과 재확인
- 직접 그린 22개 제어점, 고가 시케인, 헤어핀, 마지막 장직선, 세 차례 젖은 노면 및 램프 지름길을 적용했다. 높이는 월드 좌표의 부드러운 경사로, 재질은 트랙 거리로 지정했다. 차량과 레일·포장·미니맵·AI가 함께 읽는다.
- 실제 D·Shift 주행 및 좌표 (1700,3150)에서 카메라 평면 좌표와 방향이 일치하는 before/neon-same.jpg와 neon/neon-same.jpg를 확인했다. 고도에 따라 카메라 높이만 이동했다. 길이 16295, 회전 1025°, 고저차 150.4, 접지 0.80~1.00. 29번 시드 time/classic/combat/boss 모두 완주했지만 combat 한 대가 복귀 2회로 추가 진단한다.

### 4. 나머지 지역과 AI 주행
- 2~9번 지역에 각기 다른 제어점, 재질 순서, 오르막 길이·방향을 적용했다. 첫 시뮬레이션에서 Dust·Harbor·Champion의 일부 차량이 지름길 레일에 막혔다. 진입각에 비례해 감속하고 입구를 놓치면 본선을 따라가도록 했다. 막힌 AI는 짧게 후진 후 다시 조향한다. 램프는 방향·폭·끝 위치를 확인하고 속도에 따라 체공 거리를 제한한다.
- 기본 차량 8종 × 10지역 단독 주행을 통과했다. 1차 다인 검사에서 Frostline과 Champion의 입구 정체를 확인해 이탈 기준과 후진을 보완했다. 재검사 tests/terrain-grid.mjs의 10개 지역 × 3개 시드 × 8대 모두 완주했다. 240대의 막힘 강제 복귀는 0회였다.

### 5. 물리·화면·소리 연결과 화면 재검토
- 공통 노면에서 횡접지, 조향 응답, 가속·제동, 구름 저항과 속도별 타이어 소리를 계산한다. 기존 Web Audio 잡음 버퍼를 필터링해 주행음만 추가했다. 바퀴 위치에서 입자와 자국을 만들고 저사양·휴대폰에서는 지면 입자에 72개 내외의 예산을 배정했다.
- review/ 첫 주행에서 모래·눈 분진의 대비 부족, 헤어핀을 가리는 상자, 고가 아래 배경의 단조로움을 발견했다. 바퀴 흔적과 분진, 지형 윤곽·경사면과 카메라, 상자 위치를 보완했다. mobile/에서 오르막과 내리막, 흙·모래·자갈·얕은 물을 확인했다. 빙설 화면은 밝은 배경 때문에 추가 대비 조정이 필요하다.
- Sunset 레이아웃은 1 유지, 나머지 9개는 3으로 변경했다. 기존 버전별 고스트 키를 유지하고 1·2세대 베스트가 함께 있는 경우 둘 다 보존한다. 친구 대전은 새 물리와 맵에 맞춰 로비 프로토콜을 5로 올려 구버전과 섞이지 않게 한다. 기존 검사 65개 통과.

### 6. 주행 비교와 기록 분리 재검사
- 같은 VIPER가 평지에서 속도 300으로 시작해 120 Hz로 36틱을 달렸다. 포장·흙·얕은 물 순으로 가속 후 속도 353.1 / 343.8 / 330.0, 타력 290.2 / 284.6 / 275.2, 제동 181.5 / 186.8 / 186.1, 조향 회전량 0.142 / 0.125 / 0.113 rad를 측정했다. 속도는 게임 내부 단위다. 눈길은 밝은 바탕에서 자국과 HUD가 더 잘 보이게 조정했다.
- Chromium에서 지역별 8대씩 80대가 3랩을 마쳤다. 테스트용 이전 저장의 8591 CR, 엔진 4단계, 구기록과 고스트 3개를 유지하고 Neon v3 고스트를 따로 기록한 뒤 다시 읽었다.
- 새 코스 지름길의 고정 감속 배율을 제거해 표시된 재질과 경사로 속도를 결정하도록 수정했다. 최종 10지역 × 3시드 × 8대 총 240대 완주, 막힘 강제 복귀 0회. 타입 검사와 단위·회귀 테스트 71/71 통과.

### 7. 최종 번들과 브라우저 입력
- 최종 빌드 /road-havoc/assets/index-DJuOAll8.js의 응답과 dist 파일의 바이트가 일치했다. SHA-256 62ab870c5b861d1693de88e760854ad0a143a077b565318240d1d0383e8980df. WebGL 및 Web Audio 실행, D·Shift와 휴대폰 가로 844×390 니트로 ON → 좌측 조향 → OFF 입력을 확인했다. 오프라인 목록 24개와 리소스 존재 여부를 확인했다. Playwright 로컬 응답을 사용했으며 서비스 워커는 차단했다.
- Sunset 학습·일시정지·보스 예고와 회피·피격 검사를 통과했다. Neon 친구 대전은 탭 2개에서 게스트 조향·니트로 ON/OFF·실드·결과 전달을 확인했다. 신호 교환은 테스트 환경이며 ICE가 연결되지 않아 로컬 BroadcastChannel로 데이터 경로를 대체했다. 실제 인터넷 대전은 미검증이다.

### 8. 실시간 완주, 호환성 및 증빙 최종 확인
- Chromium 161에서 빠른 경기 → Neon → TIME ATTACK을 새로 시작했다. tests/terrain-review.mjs keys는 매 프레임 위치와 도로를 읽고 Playwright 키보드로 A·D·S·Shift를 눌렀다. 게임 내부 자동 주행·순간이동·시간 가속 없이 656개 신뢰 입력, 게이트 0 → 49, 42.025 / 40.167 / 39.167초, 결과 화면 02:01.36, 충돌·강제 복귀 0회. 사람의 수동 플레이와 구분한다. 나머지 지역은 구간별 위치 지정과 브라우저 내 가속 자동 주행으로 확인했다.
- 최종 10개 코스의 3랩 80대 브라우저 완주와 별도로 기존 SUNSET BAY 시뮬레이션 10시드 100대도 전원 완주했다. 최종 Neon의 구간별 경사와 차체 피치는 상승 +0.164 / +0.148 rad, 하강 −0.162 / −0.174 rad다. 모바일 6개 지역의 대표 캡처에서 동시 입자 최대 54개, 드로 콜 최대 64회, 삼각형 최대 43362개였다. 실기기 프레임 속도는 측정하지 않았다.
- 니트로 개발·프로덕션 회귀를 별도 폴더에서 통과했다. 390×844, 320×568, 568×320, 667×375, 844×390에 조작부 겹침 0건. 투어 구형 저장·보스 보상 중복·차량 구입 및 튜닝 검사 통과. 테스트용 v4 참가 요청이 v5 호스트에서 거부되고 인원이 그대로인 것을 확인했다. Iron Harbor의 실제 Web Audio 주행음 게인은 포장 0, 물 0.160, 젖은 도로 0.051이었다. compat-audio.json에 기록했다. 청취 평가는 하지 않았다.
- [전후 비교와 주행 캡처](artifacts/improvements/terrain/index.html)를 390 / 844 / 1280 폭에서 열어 이미지 45개와 링크, 가로 넘침을 확인했다. 같은 좌표의 최종 화면은 경사를 따라 카메라가 기울며, 1차 Neon 비교는 이전 카메라 각도를 유지한다. 폴더 전체에는 중간 비교·회귀 포함 캡처 204장과 통과한 브라우저 보고서 16개가 있다. 스크립트 구문, git diff --check, 기존 증빙과 테스트·미추적 사용자 문서의 SHA-256 49개를 확인했다.
- 재검사 명령은 npm test, npm run build, node --experimental-strip-types tests/terrain-grid.mjs, node --experimental-strip-types tests/terrain-review.mjs 뒤에 after / mobile / keys / laps / saves / production 중 하나를 지정한다. before는 변경 전 증빙이므로 덮어쓰지 않는다.
- HEAD 2415cb0 유지. 사용자 실저장에 접근하지 않고 격리된 프로필로 검증했다. 실물 휴대폰·인터넷 실대전·공개 서버·오프라인 서비스 워커 동작은 미검증이다. 커밋·푸시·PR·배포는 하지 않았다.

### 9. 추가 호환성 확인 · 2026-12-29

- **양방향 참가 차단**　git archive로 HEAD 2415cb0의 실제 소스를 저장소 안 test-results/terrain-check/v4에 분리해 빌드했다. v4(index-Decw79cg.js)와 기존 코스 v5(index-o0NUYHsa.js)의 Chromium 탭에서 NEON 방을 열고 같은 버전 2명이 준비한 뒤 다른 버전 1명이 참가했다. 양방향 모두 게임이 보낸 hello에 버전 오류로 응답했다. 거절된 쪽에서 연결 오류를 확인했고 기존 2명·준비 상태·코스·경기 번호 0·로비 상태·경기 미생성·잔액과 경기 수가 유지됐다. 신호 교환은 메모리에서 처리했고 ICE 연결이 성립하지 않아 데이터는 로컬 BroadcastChannel로 전달했다. 인터넷 WebRTC는 미검증이다. [양방향 보고서](artifacts/improvements/terrain/compat/versions.json)
- **기존 투어·저장 증빙 재검토**　기존 [투어](artifacts/improvements/terrain/regression/tour/report.json)와 tests/sunset-review.mjs의 tour 검사에서 JACK IRON 첫 승, BULLDOG 1대·장갑·범퍼·기보유 터보 3단계, 첫 승 1500 CR 1회, 재승 시 일반 보상만 지급, 재로드 후 잔액 및 NEON 해금·BULLDOG 시승 진입을 확인했다. [저장](artifacts/improvements/terrain/saves/report.json)에서 8591 CR·엔진 4단계·Sunset 기록 37, 이전 Neon 기록 42/31, ghost·ghost-1·ghost-1-v2와 새 ghost-1-v3 공존 및 재로딩을 확인했다. 동일한 투어·저장 시나리오는 반복하지 않았다.
- **경계 문제 재현 및 국소 수정**　Iron Harbor의 포장→물→젖은 포장과 물→포장, Dust Run의 흙→모래, 흙→자갈, 지름길 입구 자갈→포장을 조사했다. VIPER 속도 330의 고정 자세 5종과 120 Hz 물리 진행을 조합해 좌우 뒷바퀴에서 새로 생성한 입자를 실제 렌더링된 도로 삼각형과 대조했다. 차 중심 기준으로 양쪽에 같은 재질을 내보내 36건 중 22건이 실패했고 984개 중 284개가 다른 재질 위에서 발생했다. src/scene.ts에서 각 방출점에 해당하는 도로 단면과 위에 그려지는 지름길 포장을 확인하도록 수정했다. 차체 물리·기록·코스·니트로는 그대로다.
- **재검증**　Chromium 데스크톱 1120×700 및 모바일 에뮬레이션 844×390 각각 36/36 통과. 새 입자 1034개와 632개 모두 재질 일치. 각 환경에서 양쪽이 마른 포장인 대조군 4건의 신규 노면 입자 0개, 방출 중단 61프레임 뒤 잔존 0개. [수정 전](artifacts/improvements/terrain/compat/before/report.json) · [수정 후](artifacts/improvements/terrain/compat/after/report.json) · [모바일](artifacts/improvements/terrain/compat/mobile/report.json). 실물 휴대폰 미검증.
- **최종 결과**　tsc --noEmit, npm run build, npm test 71/71, git diff --check 통과. Chromium에서 로컬 /road-havoc/assets/index-C6Pws0Vc.js 응답과 dist 파일 일치, 니트로 ON·좌회전·OFF 확인. 이전 빌드 증빙은 보존했다. [새 빌드](artifacts/improvements/terrain/compat/production/report.json) · [검증 요약](artifacts/improvements/terrain/compat/summary.json). 검사 스크립트와 실행 로그는 test-results/terrain-check/에 있다.
- [비교 페이지](artifacts/improvements/terrain/index.html)의 이미지 45개와 링크 109개, 지역별 주행 전후 JPG 20개 및 미니맵 PNG 20개를 확인했다. [10개 지역 전후 미니맵 한 장](artifacts/improvements/terrain/compat/maps.png) · [파일 목록](artifacts/improvements/terrain/compat/gallery.json). 기존 코스 자료 234개와 사용자 문서·니트로 자료 49개 해시 유지. 작업 전후 git status 목록 동일. 커밋·푸시·PR·배포 없음.

## MAGMA RIFT · 11번째 보너스 코스
### 1. 기준점
- HEAD 66cee0b, Darwin arm64, Node 24.21.0. 사용자 문서와 이전 증빙 해시를 test-results/magma-rift에 보관했다. 공개판 v5 소스는 git archive로 이 저장소 안에 분리했다.
- 0~9 투어와 보너스의 누적 포인트·챔피언 조건을 분리하고 저장 슬롯은 뒤에 붙인다. Chromium 요청은 다른 서버와 공유하지 않는 격리 주소에서 로컬 파일로 응답한다. 증빙은 artifacts/improvements/magma-rift에만 추가한다.

### 2. 보너스 접근과 고정 낙하지점
- ID 10, layoutVersion 1을 끝에 추가했다. 투어 조건은 0~9만 집계한다. 일반·전투·타임어택 기록은 별도 슬롯에 보관하고 ASH WARDEN은 연습 상대로만 등장한다.
- 트랙 거리의 9.4 / 28.1 / 53.1 / 65.6 / 84.4%에서 2.5초간 예고한다. 타임어택 일정은 고정이며 나머지 경기는 시드와 경과 틱을 공유한다. v6 게스트는 호스트 시간으로 재구성한다. first/grid.json의 3시드 15경기 105대 전원 3랩 완주, 막힘 복귀 0회.

### 3. 첫 두 차례 브라우저 주행
- 빠른 경기 → 11 MAGMA RIFT → TIME ATTACK을 선택했다. 직진 시 첫 낙석 피해는 26이었다. first에서 늦게 조향한 차량이 원 안에 남아 피격됐고 중앙 알림이 낙하 궤적을 가렸다. 남은 시간과 방향을 좌측에 옮기고 용암 지역 카메라 시야를 넓혔다. 바닥 아이콘을 카메라 방향과 맞추고 비산 파편을 보강했다.
- second에서는 2.98초에 A를 누르고 D로 복귀했다. 직진 HP 89, 회피 HP 115를 확인했다. mobile-one은 작은 세로 화면에서 원 가장자리가 잘리고 브라우저 터치 지연으로 844·568 가로 화면에서 레일 접촉이 있었다. 세로 화면에서 예고 지점을 향해 시선을 보정하고 소프트웨어 렌더링 중 입력 전달 지연과 화면 복사 시간만 멈추는 검사를 추가했다. 이전 실패 기록은 별도 보존했다.

### 4. 작은 화면과 친구 대전 재검사
- mobile-two에서 손가락 입력 전송 중에만 시뮬레이션을 정지해 지연을 분리했다. 작은 세로 화면에서 돌이 미니맵과 겹쳤고 일반 경기의 아이템 정보가 경고와 만났다. 돌의 시작 높이를 조정하고 경고 동안 미니맵·랩 시간·아이템 표시를 간소화했다. mobile-grid-final에서 남은 320px 랩 시계와 미니맵 겹침까지 수정했다.
- mobile-grid-check에서 320×568, 390×844, 568×320, 844×390 네 화면의 일반 경기 HUD 교차와 잘림은 0건, 네 버튼 중심의 실제 터치 대상 판정은 16/16이었다. mobile-final에서 네 화면의 신뢰된 터치 조향이 모두 HP 115로 통과했다. final에서 A·D 회피 HP 115, 자동 가속 직진 HP 89. 차량 위치나 경기 시간을 주입하지 않았다.
- tests/magma-rooms.mjs에서 66cee0b v5와 v6를 각각 빌드했다. 양방향 혼합 버전 모두 입장 전 오류, 기존 2인 방과 준비·경기 상태 유지. v6끼리 MAGMA RIFT에서 시드·경고 좌표·경과 틱, 게스트 A 입력의 호스트 수신, 첫 충돌 이벤트 1회 확인. 로컬 신호 처리와 BroadcastChannel 대체 통신을 썼다. 인터넷 WebRTC는 미검증. 결과는 rooms/versions.json에 있다.

### 5. 저장·보상 및 다섯 지점 주행
- saves-reload/browser.json에서 격리된 IndexedDB에 정규 투어 10개 완료, JACK IRON 첫 승 완료, 1,050점, 32,003 CR, BULLDOG·터보·도색·장갑·범퍼, VIPER 엔진, 코스별 베스트와 고스트 10개, NEON 구기록 2개를 넣었다. 재로딩으로 챔피언을 확인하고 지역 목록의 11번 자유 주행에서 타임어택에 진입했다. 경고 중 일시정지 400ms 동안 틱과 카운트가 유지됐다. 니트로를 켜고 재시작한 뒤 0초·첫 충돌까지 570틱·경고 없음·니트로 OFF를 확인했다.
- 완주는 브라우저에서 실제 물리 틱으로 AI 운전을 가속했다. 124.392초 완주 후 CR 증가량이 완주 상금과 일치했다. 재로딩 뒤 기존 10개 기록과 고스트·보유품이 그대로이고 ghost-10-v1과 신규 베스트를 읽었다.
- VOLT 3랩 주행 도중 다섯 지점에서 좌우 예고와 링 위치를 비교했다. 멀리서 이미 끝날 경고가 잠깐 뜨던 현상을 줄이고 한 번 띄운 타이머는 지나거나 충돌할 때까지 유지했다. 용암 위에 거꾸로 보이던 지명 표식을 제거하고 현무암 윗면 겹침을 조정했다. 수정 전 sites, 수정 후 sites-final에 주행 화면이 있다.
- 일반 경기와 친구 대전에서 중앙 아이템·지연 시간 표시가 원을 잠시 가려 경고 중에는 좌측에 배치했다. 시드가 다른 스냅샷은 좌표 보간 전에 걸러내도록 수신 경로도 점검했다.

### 6. 최종 확인 · 2026-12-29
- [비교 페이지](artifacts/improvements/magma-rift/index.html)에서 기존 EMBER PASS, 신규 다섯 지점, 낙하·피격·회피, 모바일 및 친구 대전을 비교할 수 있다. Chromium에서 320px 및 1200px 폭으로 이미지 14장 디코딩, 가로 잘림 없음, 링크 29개 존재를 확인했다.
- [테스트](artifacts/improvements/magma-rift/checks/verified-tests.txt) 79/79, [타입 및 빌드](artifacts/improvements/magma-rift/checks/verified-build.txt), git diff --check 통과. 반경 92 경계 안쪽·정확한 경계·바깥쪽, 경고 중 무피해, 1회 판정, 지연 진입, 보호막·장갑·복귀·공중 상태, 시드와 네트워크 틱을 검사했다.
- [AI 3랩](artifacts/improvements/magma-rift/final/grid.json) 시드 17·29·401에서 일반 8/12대, 전투 12대, 보스 2대, 타임어택 1대를 모두 AI로 진행했다. 15경기 105/105 완주, 49게이트, 복귀 0회, 지름길 이용 35대, 낙석 피격 0회. 이 표본 밖의 모든 조합까지 보장하지 않는다.
- [친구 대전 최종](artifacts/improvements/magma-rift/rooms-final/versions.json)에서 v5↔v6 혼합 방 양방향 거절과 기존 대기 상태 보존, v6 게스트 입력·낙석 동기화·다른 시드 무시 통과. [최종 일반 경기 HUD](artifacts/improvements/magma-rift/mobile-grid-verified/browser.json) 네 화면의 잘림과 겹침 0건.
- 테스트 훅 없는 dist의 /road-havoc/assets/index-Cm9hH8UY.js 응답 SHA-256 3c4739f4503b8d65258f03f36bf23502f46f92d0c58414a3def22831b0f701e6과 디스크 파일 일치. [직진·재시작·니트로](artifacts/improvements/magma-rift/production-verified/browser.json)에서 경고 시 체력 100%, 4.75초 피격 후 77.3913%, 재시작 시 100%와 니트로 OFF. 니트로 전환을 보는 별도 조향 중에는 왼쪽 레일에 닿았다. [터치 회피](artifacts/improvements/magma-rift/production-drive/browser.json)는 화면에 표시된 시간과 경고만 사용했다. 844×390 화면에서 왼쪽 3.08~3.40초, 오른쪽 3.68~4.18초 터치, 5.35초 체력 100%와 속도 247 확인. 이 두 검사는 위치·경과 시간 주입이나 촬영 정지가 없다.
- 루프백 포트 바인딩이 EPERM으로 제한돼 브라우저의 127.0.0.1:46371/road-havoc/ 요청에 로컬 파일을 직접 응답했다. 외부 서버나 공용 포트를 사용하지 않았다. 실물 폰, 인터넷 WebRTC, 실제 배포·오프라인 재접속, 물리 스피커·기기 진동은 미검증이다. 사용자 프로필은 사용하지 않았다. 이전 증빙 740개와 ROAD-HAVOC-WEB.md의 기준 해시 741개 일치. HEAD 66cee0b 유지, 커밋·푸시·PR·배포 없음.


## 마을·산악·항만·도심과 교차 교통 · 2026-12-30

### 1. 변경 전 주행
- main 68c925e에서 시작. ROAD-HAVOC-WEB.md 원문과 코스, 물리, 저장, 친구 대전, 그래픽 구성 확인. 이전 증빙 해시를 test-results/districts/old.sha에 저장했다.
- 빠른 경기에서 4개 지역을 선택하고 Chromium 키보드로 니트로를 사용했다. artifacts/improvements/districts/before에 실제 초반 주행, 중간 자동주행과 같은 Three.js 월드를 위에서 렌더한 지도를 저장했다. 사막·산의 반복되는 빈 지면과 길에서 떨어진 부두 시설이 주요 개선 대상이다.

### 2. 레이아웃과 이동 차량
- 1~4번 지역의 제어점과 구간을 조정했다. 초급 DUST RUN의 마지막 코너 여유와 지역별 길이 차이에 관한 첫 검사 실패를 수정해 기존 기준 통과. 여섯 교차 구간을 배치하고 일반·전투와 친구 대전에만 교통을 적용한다. 고정 시간표와 차량 방향·속도로 AI가 통과할 차선을 예측한다.
- 변경한 4개 지역은 v4, 나머지는 기존 레이아웃 버전 유지. 이전 고스트 키를 보존하며 v3 랩도 별도 보관한다. 통신은 v7로 구분하고 호스트 시간으로 교통을 재구성한다.

### 3. 환경을 만들고 화면으로 재검사
- 땅을 코스 전체에 걸친 지형 메시와 지역별 캔버스 한 장으로 구성했다. 높이와 노면은 기존 물리 자료를 공유한다. DUST RUN은 마을 광장과 과수원·농수로, CLIFF EDGE는 산장·침엽수·강과 암벽·교량, IRON HARBOR는 수로·선박·크레인, NEON DISTRICT는 가로망·상가·시장으로 공간을 나눴다.
- layout 첫 지도에서 마을의 건물 배치 여유를 지나치게 크게 잡아 나무만 남는 문제를 발견했다. 코스 충돌 여유는 그대로 두고 필지 내 배치와 간격을 수정했다. 전체 지도용 카메라의 깊이 정밀도, 계곡 암벽과 산악 차량의 차고, 신호와 경고 시점도 보완했다. before와 final의 1~4-map.jpg는 동일 축척의 실제 Three.js 월드다.
- drive1에서 마을 회피는 성공했지만 산악 승용차 앞쪽으로 통과하려다 접촉했다. 보급품이 횡단 표시 위에 겹쳐 첫 보급을 교차로 다음으로 옮겼다. 첫 승용차가 조금 더 일찍 지나가도록 하고 반대쪽으로 조향했다. drive2와 mobile1에서 키보드·터치 각각 직진 버스 115→96, 승용차 115→103, 회피 두 곳 115 유지. 시드 17 고정, 입력 전달과 화면 복사 중 일시정지, 차량 위치를 옮기지 않았다.
- 최적화 전 프로덕션 production/browser.json에서는 테스트 전용 훅 없이 브라우저 HUD만 읽었다. 844×390 화면에서 신뢰된 좌우 터치로 버스를 통과해 5.75초 체력 100%. 이후 니트로 ON과 OFF, 재시작도 확인했다. 이 주행에는 시드 고정, 시뮬레이션 정지, 위치 주입이 없다.

### 4. 진행도·호환성·다인 경기
- saves/browser.json에서 구형 11개 기록과 11개 고스트를 넣은 격리 IndexedDB를 사용했다. v1·2·3 랩 보관, 4개 지역 새 슬롯, 기존 BULLDOG·튜닝·CR·챔피언 10/10을 확인했다. 지역 목록 자유 주행에서 타임어택을 실행해 물리 틱을 가속한 AI로 완주하고 v4 고스트를 저장·재로딩했다. 사용자의 브라우저 저장에는 접근하지 않았다.
- rooms-traffic 및 rooms-magma에서 직전 68c925e v6와 v7 양방향 입장 거절과 준비된 2인 방 유지, 동버전 v7 실제 로비 경유 및 게스트 조향·버스/화산암 동기화·이벤트 수신을 확인했다. 로컬 시그널링과 BroadcastChannel 대체 통신을 썼다.
- final/grid.json은 시드 17·29·401에서 4개 지역별 8대 일반·12대 전투를 진행한 결과다. 24경기 240대가 모두 3랩과 49개 게이트를 통과했다. 교통 접촉 15회, 지름길을 사용한 차량 87대, 막힘 자동 복귀 0회.

### 5. 모바일 비용과 최종 빌드 검증

- 교차로 표식과 지붕 무늬 등을 평면으로 바꾸고 지형 분할을 줄였다. 계곡 양쪽 타일에는 세밀한 분할을 남겼다. 새 네 지역의 짧은 화면 변이 600px 미만이면 AUTO에서 그림자 맵만 2048에서 1024로 줄인다. 사용자의 설정·차량 렌더 해상도는 변경하지 않는다. 마을에서 관측한 최대 삼각형 수가 58,336에서 44,724로 줄었다.
- [변경 전](artifacts/improvements/districts/mobile-perf-old2/browser.json), [변경 후 AUTO](artifacts/improvements/districts/mobile-perf2/browser.json), [설정에서 선택한 LOW](artifacts/improvements/districts/mobile-perf-low/browser.json)를 같은 순서로 비교했다. Chromium 161 헤드리스, 모바일 DPR 2, 화면별 일반 경기 시작 후 40프레임에 한정한 평균이다. 4개 화면 모두 경고·미니맵·아이템·드리프트·니트로 등 검사한 영역 사이의 겹침과 화면 이탈은 0건이다.

| 화면·지역 | 이전 AUTO FPS | 개편 AUTO FPS | 개편 LOW FPS | 개편 AUTO 최대 드로 콜 |
| --- | ---: | ---: | ---: | ---: |
| 844×390 마을 | 9.3 | 18.3 | 37.7 | 98 |
| 390×844 산악 | 16.1 | 10.8 | 49.8 | 82 |
| 568×320 도심 | 29.3 | 27.9 | 49.8 | 93 |
| 320×568 항만 | 24.1 | 29.3 | 39.7 | 80 |

- 산악 세로와 도심 가로는 이전보다 느렸다. 짧은 측정이라 실행 시점에 따른 편차가 있고 실기기 수치로 해석할 수 없다. 특히 산악 AUTO의 프레임 저하는 남은 위험이다.
- [모바일 최종 대조](artifacts/improvements/districts/mobile-final/browser.json)에서 같은 출발 그리드의 기본 VIPER로 마을 버스와 산악 승용차를 각각 회피해 체력 115를 유지했다. 직진하면 96과 103이 됐다. [데스크톱](artifacts/improvements/districts/drive-final/browser.json)도 교통 접촉 1회와 0회를 구분했다. 산길 오른쪽 회피 후 경계에 닿은 주행은 교차 차량 접촉 없이 체력 111.44로 끝났다. 입력 이벤트는 모두 isTrusted였다. 두 대조 실험에서 시드를 고정하고 입력 전달·캡처 중 물리만 잠시 멈췄다. 좌표, 속도, 경기 시간은 주입하지 않았다.
- [최종 프로덕션 실시간 주행](artifacts/improvements/districts/production-lane/browser.json)은 844×390 터치로 홈 → 빠른 경기 → DUST RUN → 일반 경기를 실행했다. 버스에 닿은 첫 시도(83.48%, production-final)와 늦게 핸들을 꺾어 경계에 닿은 시도(85.52%, production-pass) 모두 무피해 검사에 실패했다. 게임 물리와 판정을 그대로 두고 약 3초에 먼저 왼쪽으로 이동하고 복귀 시점을 조절했다. 5.28초에 교차로를 벗어났고 6.92초까지 체력 100%였다. 이후 코너 진입 중 체력이 감소했다. 니트로 ON/OFF, 잔량 65→54→42와 재시작 후 OFF·체력 100%도 확인했다. 이 테스트는 HUD와 실제 터치만 사용하며 프레임과 입력 지연에 따라 결과가 달라질 수 있다.
- 테스트 훅이 없는 `dist`를 격리된 Chromium에서 `/road-havoc/` 요청 경로에 직접 연결했다. `index-CtMT5zc3.js` 응답과 디스크 SHA-256 `c726e1560b8f134d5d29588f3551bdcb57c0d4b747df8b3cb627dd704a0fcf17` 일치. 서버 포트를 열지 않았다. 서비스 워커는 차단했다. 실물 휴대전화, 실제 인터넷 WebRTC, 공개 Pages 배포와 오프라인 재접속은 미검증이다.
- [타입 검사와 빌드](artifacts/improvements/districts/checks/release-build.txt), [테스트 86/86](artifacts/improvements/districts/checks/release-tests.txt), [기존 완주 시뮬레이션 10경기](artifacts/improvements/districts/checks/legacy.json), [교통 시뮬레이션 24경기](artifacts/improvements/districts/final/grid.json) 통과. 240대 중 219대가 회피 판단 구간에 진입했다. 기존 증빙 884개의 SHA-256이 일치한다. 미추적 ROAD-HAVOC-WEB.md의 SHA-256도 시작 시점과 같다.
- [비교 페이지](artifacts/improvements/districts/index.html)의 [320px·1200px 검사](artifacts/improvements/districts/checks/gallery.json)에서 이미지 36장을 디코딩했고 링크 65개 대상이 존재하며 가로 넘침은 없었다. 최적화 후 전체 지도는 `tour-final/`, 초기 지도는 `before/`에 있다. [조사 자료와 반영 내용](BACKGROUND-REFERENCES.md#마을과-산길의-교차로)을 별도로 적었다.

재현할 때는 `npm run build` 후 `node tests/districts.mjs`에 `tour-review`, `drive-review`, `mobile-review`, `production-review`, `saves-review`, `mobile-perf-review`, `mobile-perf-review-low` 중 하나를 붙인다. 결과는 해당 이름의 폴더에 저장한다. 교통 완주는 `node --experimental-strip-types tests/district-grid.mjs grid-review`, 로컬 방은 `node tests/magma-rooms.mjs rooms-review traffic`으로 확인한다. 마지막 traffic 인수를 빼면 용암 경기를 검사한다. 원격 변경 없이 로컬 작업 트리만 변경했다.

## 2026-12-30 · 정규 10코스 교통과 도심 횡단보도

기준 커밋은 `9248065`다. 기존 교차로 6곳과 차선 8구간을 유지하고 여섯 코스에 차선 통행 10구간을 추가했다. [Pixelbite의 코스 소개](https://www.pixelbite.se/routes/)에서 지역마다 다른 길의 성격을, [EA의 게임 소개](https://www.ea.com/games/need-for-speed/need-for-speed-unbound/features)에서 위험도와 추격 결과를 연결하는 방식을 참고했다. 차량·보행자·경광등은 기존 게임의 도형으로 만들었고 사이렌은 Web Audio로 합성했다.

### 배치와 수정

- 출발 구간, 지름길, 상자, 아이템, 부스트, 점프를 피했다. 신규 구간은 폭 230 이상, 절대 곡률 0.0021 미만이다. [선셋 베이](artifacts/improvements/patrol/sunset-bay.jpg)와 [챔피언 서킷](artifacts/improvements/patrol/champion-circuit.jpg)은 저속차만 한 구간씩 뒀다. [설산 셔틀](artifacts/improvements/patrol/frostline.jpg), [빗길 버스](artifacts/improvements/patrol/rain-city.jpg), [화산재 작업차](artifacts/improvements/patrol/ember-pass.jpg), [고속 대향차](artifacts/improvements/patrol/velocity.jpg)도 확인했다.
- 첫 검증에서 챔피언 코스 차량이 추월 직전에 구간을 벗어났다. 첫 통과 기준 시점을 39.1초에서 40.35초로 옮겨 기본 차량의 접근 경고와 화면을 다시 확인했다. 지역별 캡처는 홈에서 진입한 계측 빌드에서 AI가 운전했다.
- [네온 디스트릭트](artifacts/improvements/patrol/neon-district.jpg)와 [레인 시티](artifacts/improvements/patrol/crosswalk.jpg)의 싱글 일반·전투에만 횡단보도를 뒀다. 보행자는 신호가 바뀌고 2초 후 걷기 시작한다. 접촉하면 한 번만 물러나며 피해·점수·아이템·미션 판정은 없다. 정차, 저속 양보, 공중 통과, 복귀 무적은 추격을 일으키지 않는다.
- 첫 주행에서 다른 경주차가 경찰차를 가렸다. 비어 있는 옆 차선을 고르고, 속도를 제한해 연속적으로 이동하며, 카메라가 뒤쪽까지 보여 주도록 조정했다. 검거 게이지가 가득 차면 즉시 속도가 45% 줄고 2초 동안 감속한다. 경찰차는 물리 충돌이나 무기 표적에 포함되지 않는다.

### 플레이와 회귀 확인

- [검증 요약](artifacts/improvements/patrol/report.json) · Chromium 161, `/road-havoc/` 로컬 프로덕션 번들 `index-CP0A3w1c.js`의 실제 응답 SHA-256이 디스크와 일치했다. 홈 → 빠른 경기 → RAIN CITY에서 시드 17과 프레임 간격 100ms를 고정했다. 플레이어 좌표를 바꾸지 않고 키·터치 이벤트 199건의 isTrusted를 확인했다.
- 390×844와 320×568에서 조향으로 지나갔을 때 체력 100%를 유지했고 경찰이 나오지 않았다. 1160×704에서는 경고 후 접촉, [추격](artifacts/improvements/patrol/chase.jpg), [검거](artifacts/improvements/patrol/caught.jpg), 감속·해제를 확인했다. 제동을 오래 유지한 첫 시도에서는 다른 경주차와 연속 충돌해 차량이 파괴됐다. 제동 시간을 줄여 검거 후 해제까지 확인했다.
- 844×390 전투 경기에서 [출동](artifacts/improvements/patrol/dispatch.jpg) 후 [니트로 ON과 오일 1회 사용](artifacts/improvements/patrol/nitro-item.jpg), [추격 해제와 OFF](artifacts/improvements/patrol/clear.jpg)를 확인했다. 568×320에서는 터치 위치를 아이템 버튼 바깥으로 수정해 정지·재개·재시작을 검사했다. 네 크기에서 경고·조작 버튼의 화면 이탈이나 겹침은 없었다. 별도 계측 빌드에서는 출동 사이렌의 주파수 상승을 1회 확인했고 추격 시작 후 AI가 3랩을 완주해 결과창에서 경찰 상태가 초기화됐다.
- 타입 검사, 빌드, 테스트 98개 통과. 시드 17·29·401로 10코스 일반 8대와 전투 12대씩 60경기를 실행했다. 600대가 3랩을 완주했고 막힘 자동 복귀 0회, 교통 접촉 39회였다. 기존 선셋 시뮬레이션 10경기와 마그마 리프트 15경기도 통과했다. 기존 산길 버스와 마을 대향차의 접촉·회피도 프로덕션에서 대조했다.
- 격리한 IndexedDB에서 30,540 CR, BULLDOG 터보 3, 보스 10승과 챔피언, 기존 고스트 11개, 신규 v4 고스트 저장·재로딩을 확인했다. 코스 경로와 기록 경기 조건이 같아 레이아웃 버전은 유지했다.
- 친구 대전 v9는 호스트 시간으로 차량 위치를 재구성한다. 로컬에서 9248065의 v8과 v9를 양쪽으로 조합해 참가 거절 전후 기존 두 명과 대기실 상태가 같은지 검사했다. v9 동버전은 빗길 버스 위치와 게스트 조향 전달을 확인했다. 보행자와 경찰은 양쪽 모두 없었다. 로컬 신호와 BroadcastChannel을 사용했으며 인터넷 WebRTC는 확인하지 못했다.
- CLIFF EDGE 390×844에서 조건별 40프레임씩 세 번 측정한 FPS 중앙값은 AUTO 17.46 → 17.08, LOW 45.00 → 41.79였다. 변경 후 LOW는 29.62~43.33으로 편차가 컸다. 헤드리스 에뮬레이션 수치로 실물 폰에서의 성능과 소리는 미검증이다. 원본 결과는 `test-results/patrol/`에 보관했다. 원격 작업과 배포는 하지 않았다.
