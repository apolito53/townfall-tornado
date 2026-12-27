# Townfall Tornado · Route 53 Cinematic

Steer a tornado from Red Barn into the heart of Prairie County. Roofs peel off, cars tumble into storefronts, and toppling a utility pole cuts the lights on the block. Switch to the roadside camera to watch the storm pass.

## Run

From this directory, run `node build.mjs` with Node 18 or newer. Open `dist/index.html` in a WebGL 2 browser with hardware acceleration enabled. The HTML file contains the whole game. It works offline and needs no package install.

## Chaser

Select **Chaser** to drive the pickup. Choose a trip on the second row or append its link fragment to the game URL. The normal build opens on Outbreak. Run `node build.mjs --chaser` for a standalone copy that opens on Free Drive.

| Trip | Link | What to do |
| --- | --- | --- |
| Free Drive | `#drive` | Explore or follow the storm for as long as you like. The clock counts up. |
| Field Tour | `#tour` | Collect two readings, upload downtown and return to Red Barn within five minutes. |
| Quick Chase | `#chaser` | Get one reading and escape with three probes and a 90-second limit. |

**Free Drive** runs the weather even when you're parked. The storm follows a 10-minute, 20-second circuit through town and the farms. Damage stays until you restart. A wreck puts you back on Route 53. You can also pause and choose **Recover truck**. Both preserve the storm, distance and readings. The radar suggests optional probe locations. In Free Drive and Field Tour, a fourth drop replaces your oldest probe.

**Field Tour** starts with two seconds of probe readings at 75 mph or more. Drive to the city relay on Route 53, stop within 32 m and stay parked for three seconds. Uploading repairs the truck and restocks the rack. Plant a fresh probe in the path of winds of at least 100 mph for two seconds. You can head south while it transmits. Return within 32 m of the Red Barn marker with both readings and at least 245 m between you and the storm. Missed a crossing? Follow the next diamond or set up anywhere along the forecast track.

**Quick Chase** starts on the same road. Hold W or tap Cruise, pass the gas station and release a probe as the diamond turns green. Keep going north until you're 245 m clear with two seconds of readings at 75 mph or more. Hold Q or tap Track for a look back.

Both timed trips wait for your first throttle, probe drop or drone launch. Each saves its own best successful gust. At the report, choose **Keep driving** to continue in Free Drive in the same county, including after a wreck or timeout. Timed trips support replays. Free Drive skips recording to keep memory use bounded.

Tap to make small corrections, hold to turn. **Road assist** gently brings the pickup parallel to the road after a small correction. You control the lane, and wind can still push you across it. Select **Manual** under Controls & settings to disable this help. The **Space bar** setting restores the original probe shortcut if you prefer. Both settings are saved locally.

On phones, steer with your left thumb. Slide between arrows or pedals without lifting. Keep your right thumb on Gas and slide up onto Probe to release one while accelerating. Alternatively, tap **Cruise** to keep the throttle open and use your right thumb for probes or the camera. Tap Cruise again, brake or pause to cancel it. Hold the brake through the brief stop to reverse. Hold the circled P to stop without reversing.

A probe slides with the truck’s momentum and takes 0.65 seconds to anchor. The two seconds of readings must come from the same probe. Watch your crosswind and avoid flying debris.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Accelerate | W or ↑ | Hold Gas or tap Cruise |
| Brake, hold to reverse | S or ↓ | Brake |
| Steer | A / D or ← / → | Left and right arrows |
| Handbrake | Space or Shift | Hold (P) |
| Release one probe | E | Tap Probe or slide up from Gas |
| Cab or exterior | C | Exterior / Cab |
| Launch FPV drone | G | Drone |
| Look toward the storm | Hold Q or toggle Track | Track |
| Look around | Drag toward the view you want | Drag the scenery. Swipe down to look up. |
| Radar mode | R | Tap the radar |
| Park or resume wipers | X | Automatic wipers |
| Night / pause | N / Esc | Top controls |

In the cab, exterior or Track view, drag in any direction to look around. Release to recenter. Look up through the panoramic roof, turn around to check the probes in the bed or look down at the wheel and radio. Press **H** to hide the HUD while keeping the physical instruments visible. On a touchscreen you can keep one thumb on Gas while you look up at the funnel with the other.

The radar faces north. White marks the pickup. Amber marks a forecast crossing. The dashed track projects the storm’s motion. REF draws a simulated echo around the funnel. VEL measures the local wind along each pixel’s line of sight, with green approaching and red receding. The radar uses the game’s wind field. The radio and sensor displays are fictional.

The northbound lane is reserved for the pickup. Oncoming and cross traffic continue through the intersection. Grass reduces grip. The truck has arcade handling and simplified collision volumes. The post-run map shows the truck in teal and the storm in orange. Watch replay to change view or lighting during the same intercept.

### Fly the drone

Tap **Drone** from the truck on any trip. For a direct start, open `#fpv` and choose **Launch drone**. Run `node build.mjs --fpv` for an offline copy with that start screen.

The drone takes off above the pickup and tracks the funnel. Push sideways to circle it with one thumb. Let go to slow to a hover. The drone holds altitude and automatically climbs over rooftops. The amber marker on the compass points toward the storm.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Fly forward, backward or sideways | WASD or arrows | Left stick |
| Climb / descend | Hold Space / Shift | Hold the right up / down buttons |
| Aim freely | Drag in the direction you want to look | Drag the scenery. Swipe down to look up. |
| Toggle storm tracking | Q | Track |
| Return to the cab | G | Truck |

Press **H** for a clean view. Press **H** again or tap anywhere on the flight view to bring back the controls. Dragging still aims the camera. On desktop, move the mouse to reveal **Show HUD** again after it fades. Resuming a chase or switching between the truck and drone also restores the controls.

Dragging switches off tracking and keeps your chosen angle when you release. The truck brakes on launch. The storm, probes and clock keep running, so watch the truck health indicator next to the range. In replays the truck follows the original drive and you can fly your own path.

## Compare graphics

Choose **Compare graphics** on the title screen or press **B** during a run. Drag the divider with a mouse or finger. Left and right arrows move it, and Home and End show either whole image. Press N to change lighting. B or Escape returns to the same view and simulation step. The comparison renders each side once at the same resolution and holds them still. It excludes camera jitter and motion blur. Use the Rendering selector in settings to try each version in motion.

High and the highest Auto tier use camera and object motion vectors, temporal accumulation and an optional short shutter. Reduce flashes also turns off motion blur. Balanced uses a single frame for smoothing and shorter reflection rays. Low uses the basic renderer for either selection. F3 shows the active path, internal resolution and frame rate.

## Play

**Outbreak** gives you three minutes to go from EF0 to EF5. Head north through the barn to Maple Grove. Cross the traffic on Route 53 and cut across blocks to line up the next target. Each hit buys 4.5 seconds to continue the chain. Save a Surge for heavier buildings or a cluster of vehicles. Destroying objects helps recharge it.

**Free roam** has no timer. Pick one of seven touchdown sites and any EF class. Try EF4 at the water tower, or start at Nick’s and steer north toward the neon sign. You can change intensity again from the pause menu. This build has one bounded county, 2.2 km on each side. Restart to rebuild it.

| Action | Desktop | Touch |
| --- | --- | --- |
| Steer | WASD, arrows or left mouse | Drag or use the stick |
| Surge | Space | Surge |
| Roadside / aerial | C | Camera button |
| Orbit aerial view | Right drag | Second finger |
| Distance | Mouse wheel | Pause settings |
| Reset view / change roadside position | R | Toggle camera twice |
| Pause | P or Escape | Pause |
| Change EF in Free roam | 0 through 5 | Pause settings |
| Sunset or night | N | Sun or moon button |
| Photo mode | V | Pause, then Photo mode |
| Sound and fullscreen | M and F | Top right buttons where supported |
| Hide HUD / show performance | H and F3 | Keyboard only |

**Photo mode** freezes the view, including airborne debris. Drag sideways to orbit the tornado and up or down to change height. Use Zoom and Aim up to frame the shot. Switch between sunset and night, then choose Save PNG for a clean render without interface elements. Press V or Escape to resume.

Share a link ending in `#night` or `#sunset` to set the initial lighting without overwriting anyone’s saved setting. The lighting switch works on replays too. Reduce flashes is available under Controls & settings.

Roadside steering is north-up. With auto-steer enabled, the storm seeks a new target whenever you release the controls. Once it moves the storm, that run uses the separate assisted high score. Turn auto-steer off in settings to maintain a manual run while filming.

Choose **Watch replay** from the Outbreak results to revisit the same damage from another angle. Camera changes are live. The recording lasts until another game starts or the page closes. Scores and preferences stay in local browser storage when available.

## Implementation

- `src/driver.js` timestamps changes to keyboard and touch controls. Chaser records steering, throttle, handbrake, deployment and the active steering assist per tick. A replay uses the recorded inputs even if the player changes a setting.
- `src/intercept.js` applies a time-varying forecast to the 60 Hz StormSim controller. The pickup, wind and independent probe samples run at the same fixed step. Cameras, wipers and radar display settings have no effect on scoring.
- `src/truck.js` anchors the camera, body and bed to the suspension. `src/coachwork.js`, `src/cabin.js` and `src/dashboard.js` build the meshes. `src/hands.js` solves both elbows from fixed shoulders and wheel-mounted grips.
- `src/vehicle.js` renders the cab in the main depth and motion passes. The glass pass places rain on the panes and clears the swept arcs. The three mirrors sample one reduced-resolution rear view. `src/cluster.js` updates the instrument faces and `src/cockpit.js` supplies the radar texture and external HUD.
- Audio uses the existing Web Audio mixer with generated engine and equipment cues. The three WX transmissions in `src/radio.js` are synthetic Flite RMS voice clips. Regenerate them with `node tools/bake-radio.mjs` if FFmpeg with Flite is installed. Playback and ordinary builds need no FFmpeg installation.

- `src/world.js` produces seeded town data. `src/sim.js` advances it in fixed 1/60 second ticks with a spatial grid of structural targets, staged failures, traffic, 520 heavy debris slots and 1,280 smaller fragments. Gameplay uses arcade wind and collision rules.
- `src/renderer.js` batches geometry into reusable typed arrays. A depth pass supplies directional shadows. The scene depth bounds the volumetric funnel in `src/storm.js`, with the sky and cloud deck in `src/sky.js`.
- `tools/wind.cpp` integrates 80 sample trajectories across five materials. `src/chaff.js` reads the packed texture for instanced light debris. These decorative particles never change a score. Heavy vehicles and their impacts run in the live simulation.
- `src/surface.js` shades the county in local surface coordinates. `src/lighting.js` draws contact shadows and light from traffic, windows and poles to a ground atlas. `src/prairie.js` adds near-camera vegetation. `src/optics.js` uses the resolved view for bloom and approximate wet road reflections. Objects outside the frame cannot appear in those reflections.
- `src/radiance.js` captures the procedural sky into a high dynamic range panorama and generates mipmapped layers for material normals and roughness. The material shader uses these for its GGX highlights and approximate diffuse and specular environment lighting. RGBA16F render targets have a packed RGBA8 fallback.
- `src/lens.js` traces wet road reflections against opaque depth and uses a separate projected estimate for the translucent funnel. Reprojected history is clipped to a local color neighborhood and rejected on camera cuts, discontinuities, flashes or depth mismatches. A short, depth-gated shutter integrates camera and rigid-body motion. The scene goes through bloom and a film curve before UI compositing.
- The two smaller EF4 and EF5 funnels, roadside plants and fine architectural trim are cosmetic. The same fixed-step storm determines lift, impact damage and scoring at every quality setting. Low skips postprocessing, grass and dynamic shadows.
- `src/audio.js` synthesizes the sound bank locally. `src/game.js` handles input, cameras, playback, quality, UI and sound events. The replay records steering and Surge before every physics step. It reproduces the simulation while allowing different camera views, sound variations and graphics settings.

Rebake the checked-in trajectory table after editing the C++ field.

```sh
g++ -std=c++17 -O2 tools/wind.cpp -o wind
./wind > src/wind.js
node build.mjs
```

## Verify

- `node tools/test-cab.cjs` checks the mesh data, camera clearance, suspension transform and the steering grips from lock to lock.
- `node tools/test-chaser.cjs` checks the drive, 75 mph threshold, separation, missed drops, timer, vehicle damage, steering, brake, reverse and deterministic replay. The in-browser checks also cover the camera, radar, wipers, single-release input and return to Outbreak.
- `node tools/test-tour.cjs` drives all four legs with keyboard inputs, checks both wind thresholds, interrupts an upload and verifies the replay.
- `node tools/test-drive.cjs` runs more than a full circuit, cycles the rack, checks recovery and continues after timeout and truck loss.
- `node tools/test-drone.cjs` checks flight response, automatic hover, low passes, obstacle clearance, tracking, altitude limits and a live storm intercept.
- After building, `node tools/check-fpv.cjs` tests the flight controls in Playwright and Chromium, including multi-touch, camera direction, pause, cancellation and returning to the truck. Set `CHROMIUM_PATH` to use a local Chromium executable.
- After building, `node tools/check-touch.cjs` uses Playwright and Chromium to check mobile target sizes, simultaneous contacts, sliding, cancellation, Cruise and a full touch intercept with replay. Set `CHROMIUM_PATH` to use a local Chromium executable.

- `node tools/test-sim.cjs` checks an isolated vehicle strike against a wind-only control, progression timing on a fixed route, peak debris load, reset and transforms.
- `node tools/check-game.mjs` creates a local test build. Open `dist/check-game.html` to exercise WebGL, mode selection, pause, input, scoring, replay and auto-steer. It runs the long sequences without drawing intermediate frames.
- For a graphics check use the actual game. Fly past downtown, toggle both cameras, orbit, try Low and High, and restart. Auto quality adapts pixel count and effect detail to frame times. Reduce flashes also suppresses lens drops and camera shake.

