# ROAD HAVOC web release quality review

Baseline: `c919fd5ed8011010c22ac992657337457907e43a`. The project has 11 circuits and location-specific scores, three normal event types, boss encounters, eight cars, driving practice, three steering options, online rooms, driver-club challenges and optional mock style ownership. The review focuses on practical web launch quality; it is not an Android app-store certification.

## Measured release risks and changes

1. **Adaptive rendering.** On 320×640, 390×844 and 844×390 mobile Chromium emulation with software WebGL (SwiftShader), the baseline Neon District race measured approximately 25.4, 26.1 and 26.8 smoothed frames per second during the sampled driving window. Auto mode previously had fixed pixel ratio/shadow policy. It now lowers rendering budget only after sustained slow frames, and slowly restores it after stable fast frames. Explicit low/medium/high settings remain authoritative. This does not change physics, traffic, touch zones, HUD sizing, or gameplay results. Low budget disables expensive dynamic shadows but retains existing car shadow sprites and visual cues. In the emulated 320px release-test drive, AUTO actually reached tier 2 (0.8 DPR); sampled rendering fell from 78 draw calls / 25,204 triangles to 48 / 11,138. The release-test FPS sample was 22.9 while music generation and other tasks were active, so this establishes reduced rendering work and functioning adaptation, not a measured FPS gain or physical phone result.
2. **Save resilience and recovery.** Existing IndexedDB profile data remains the primary save. Profile/revision writes are atomic. Successful saves mirror to local storage; if the primary transaction fails, a secondary save with a revision and known parent can be recovered on the next load. A conflicting or unknown-parent save is retained as a separate recovery file, never silently applied over a newer/unknown primary. A completed race with unsuccessful storage presents a retry action that awards that same result once, only when durable storage succeeds. Backup export/import transfers validated profile data (garage, credits, tour, club, controls/audio settings), with explicit preview and confirmation; ghosts are not exported or deleted. Invalid files, canceled restores and oversized imports leave the current save unchanged. In the mobile browser test, forced primary failure preserved a secondary restore and repaired it on reload; an unknown-parent pending save was separately retained; forced failure of both stores after a real 3-lap race followed by double retry credited the exact result once and survived reload. Backups are local game data; real purchase receipts and secure entitlement restoration require a separate production store integration.
3. **Mobile touch and readability.** At 320 px the baseline top menu/settings/close controls were 28–32 px high. Core menu/settings/close targets are now at least 44 CSS px, compact mobile labels are clearer, without changing steering/boost/item/drift controls. Short landscape phones use a one-row header without a decorative avatar so gameplay shortcuts remain visible and the page does not overflow. Backup/recovery UI is responsive and reduced-motion preferences reduce unnecessary menu animation.

## Subjective web quality rating

The rubric rates the current **web game**, not commercial revenue or Android readiness.

| Category | Before | After | Reason |
|---|---:|---:|---|
| Core gameplay and controls | 21/25 | 21/25 | Distinct steering, item/boost/drift, traffic, bosses, complete races; further human balancing needed. |
| Content and progression | 17/20 | 17/20 | 11 maps, tour, vehicles, club and fair mock cosmetics; long-run progression needs real player feedback. |
| Mobile UX and accessibility | 15/20 | 18/20 | Larger readable menu targets; recovery UI preview; existing steering and audio options preserved. |
| Reliability and performance | 15/20 | 18/20 | Adaptive render load, secondary save/recovery, duplicate-safe race retry; device-level profiling still required. |
| Audiovisual polish | 14/15 | 14/15 | Distinct visuals, 15 original soundtrack loops, adaptive and independent mixer; physical speaker/headphone verification remains. |
| **Total** | **82/100** | **88/100** | Priority release-risk improvements, not a guarantee of commercial readiness. |

## Remaining commercial release work

Actual Android package signing, Play internal/closed testing, Play Billing product catalog and validated entitlement handling, privacy/data safety disclosures, ratings, device/audio/thermal and accessibility checks, multiplayer network testing and player retention/balance are not covered by this web-only change. The web mock shop has no actual costs and is not a real payment system. No advertising or billing SDKs were introduced.
