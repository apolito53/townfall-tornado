# Townfall Tornado · Route 53

Steer a tornado from Red Barn into the heart of Prairie County. Roofs peel off, cars tumble into storefronts, and toppling a utility pole cuts the lights on the block. Switch to the roadside camera to watch the storm pass.

## Run

From this directory, run `node build.mjs` with Node 18 or newer. Open `dist/index.html` in a WebGL 2 browser with hardware acceleration enabled. The HTML file contains the whole game. It works offline and needs no package install.

## Play

**Outbreak** gives you three minutes to go from EF0 to EF5. Head north through the barn to Maple Grove. Cross the traffic on Route 53 and cut across blocks to line up the next target. Each hit buys 4.5 seconds to continue the chain. Save a Surge for heavier buildings or a cluster of vehicles. Destroying objects helps recharge it.

**Free roam** has no timer. Pick one of six touchdown sites and any EF class. Try EF4 at the water tower. You can change intensity again from the pause menu. This build has one bounded county, 2.2 km on each side. Restart to rebuild it.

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
| Sound and fullscreen | M and F | Top right buttons where supported |
| Hide HUD / show performance | H and F3 | Keyboard only |

Roadside steering is north-up. With auto-steer enabled, the storm seeks a new target whenever you release the controls. Once it moves the storm, that run uses the separate assisted high score. Turn auto-steer off in settings to maintain a manual run while filming.

Choose **Watch replay** from the Outbreak results to revisit the same damage from another angle. Camera changes are live. The recording lasts until another game starts or the page closes. Scores and preferences stay in local browser storage when available.

## Implementation

- `src/world.js` produces seeded town data. `src/sim.js` advances it in fixed 1/60 second ticks with a spatial grid of structural targets, staged failures, traffic, 520 heavy debris slots and 1,280 smaller fragments. Gameplay uses arcade wind and collision rules.
- `src/renderer.js` batches geometry into reusable typed arrays. A depth pass supplies directional shadows. The scene depth bounds the volumetric funnel in `src/storm.js`, with the sky and cloud deck in `src/sky.js`.
- `tools/wind.cpp` integrates 80 sample trajectories across five materials. `src/chaff.js` reads the packed texture for instanced light debris. These decorative particles never change a score. Heavy vehicles and their impacts run in the live simulation.
- `src/audio.js` synthesizes the sound bank locally. `src/game.js` handles input, cameras, playback, quality, UI and sound events. The replay records steering and Surge before every physics step. It reproduces the simulation while allowing different camera views, sound variations and graphics settings.

Rebake the checked-in trajectory table after editing the C++ field.

```sh
g++ -std=c++17 -O2 tools/wind.cpp -o wind
./wind > src/wind.js
node build.mjs
```

## Verify

- `node tools/test-sim.cjs` checks an isolated vehicle strike against a wind-only control, progression timing on a fixed route, peak debris load, reset and transforms.
- `node tools/check-game.mjs` creates a local test build. Open `dist/check-game.html` to exercise WebGL, mode selection, pause, input, scoring, replay and auto-steer. It runs the long sequences without drawing intermediate frames.
- For a graphics check use the actual game. Fly past downtown, toggle both cameras, orbit, try Low and High, and restart. Auto quality adapts pixel count and effect detail to frame times. Reduce flashes also suppresses lens drops and camera shake.

The root Vercel configuration on this branch serves `route53/dist`. The root npm scripts still run the original prototype. This is a separate playable experiment alongside the existing v1 and v2 work.
