# Emberwing / First Circuit: civilian review prototype

An unarmed approach-and-landing prototype in Emberwing's visual language: large quiet landscape, almost no HUD, the feeling of moving through air. You start at pilot eye height on a 1.8 nm straight-in final to runway 01 at a small Cartersville-inspired field at dawn, in a Cessna 172S. You fly one repeatable approach in calm air, then the same approach with a scripted wind change. A go-around is credited as a good decision.

**This is a review prototype. It is not approved flight training, not a training device, and not a substitute for instruction from a certificated flight instructor.** Nothing here has been reviewed by an instructor or checked against a physical aircraft handbook (see below).

It lives entirely in `civilian/first-circuit/`. It does not change, import from, or rename anything in the live Level 1 game. The only shared things are `vendor/three.module.js` (imported read-only) and `scripts/static-server.cjs` (used read-only by the checks). Nothing has been deployed.

## Play it

- **Simplest:** open `review/first-circuit-review.html` in Chrome or Safari. It's a single self-contained file (Three.js inlined), with no server and no network.
- **From source:** `npm start` at the repo root, then open `http://127.0.0.1:8892/civilian/first-circuit/index.html`.

| Input | Does |
| --- | --- |
| **Press & drag** (trackpad or mouse) | Pitch and bank. The offset from where you pressed is the yoke position: drag toward you = nose up, sideways = bank. Small drags are deliberately subtle (5 px deadzone, soft curve, full deflection at 190 px). **Letting go returns the controls to neutral; it does not level the airplane.** |
| W / S, or two-finger scroll | Throttle |
| F / V | Flaps up / down one notch (0-10-20-30) |
| [ / ] | Elevator trim |
| A / D | Rudder (overrides the auto-coordination while held) |
| Arrows | Alternative pitch/bank input |
| 1 / 2 | Calm air / wind change |
| R · P · Esc · M | Fly it again · pause · menu · mute |

**Approach 1, calm air.** No wind at any height. Trimmed at 65 KCAS, flaps 30, on a 3° path. The windsock hangs limp, the farm smoke rises straight up and flattens under the dawn inversion, and the valley mist sits still.

**Approach 2, wind change.** Starts with wind from 020° at 11 kt (nearly straight down the runway). When you first descend through 450 ft above the field, the wind veers over 7 s to 290° at 9 kt, gusting 15: a left crosswind with the headwind gone, plus a brief patch of sinking air. You see it as airspeed decay, a sink below the path, drift to the right, the smoke plume bending east, the mist starting to stream, and, on short final, the windsock standing out and swinging. The trigger is altitude-based, so the change arrives at the same point every time you fly it. The scripted test pilot goes around at about 430 ft. If it presses on instead, it lands firmly in a 7° crab.

**Debrief.** Plain facts, no score: where you added power and what the airspeed, PAPI and centreline looked like at that moment, or where and how you touched down. Any go-around, in either approach, is headed *"A good decision. You can always go around."*

## The aircraft: Cessna 172S Skyhawk SP

I chose it because it's the most widely documented civilian trainer. All numbers and their sources are in `src/aircraft.js`. Every value carries a provenance tag:

| Tag | Meaning |
| --- | --- |
| `HANDBOOK_RECALLED` | Believed to be in the 172S Information Manual/POH, written from my knowledge. **I could not open the handbook during this build** (the build environment's network only reaches package registries; flying-club copies of the POH, the FAA type certificate data sheet 3A12 and the FAA Airplane Flying Handbook were all unreachable). |
| `SEARCH_CORROBORATED` | Also matched by independent web-search excerpts during the build. These are secondary sources, not the handbook. |
| `TEXTBOOK_ESTIMATE` | Generic light-single flight-dynamics data. Not 172S-specific; not in the POH. |
| `TUNED` | Model parameters I adjusted so the simulation reproduces the targets above. |
| `PROTOTYPE` | My design choices, with no real-world source. |

### What's modelled

- **Rigid body, six degrees of freedom**, with linear stability derivatives (pitch, roll and yaw damping; dihedral; weathercock; adverse yaw), integrated at 120 Hz with fixed steps, so runs are deterministic and repeatable.
- **Lift curve with a rounded stall.** CLmax for each flap setting is *derived* from the handbook stall speeds (53/51/48 KCAS at 2550 lb), not entered by hand. Post-stall: lift loss, extra drag, nose-down break and a slight wing drop. There's a stall horn tied to angle of attack, plus a little buffet.
- **Flaps 0/10/20/30:** lift, drag and a nose-up pitching tendency; electric travel at 3.5°/s.
- **Fixed-pitch propeller:** 180 hp, with efficiency that rises with airspeed, a static-thrust cap, windmilling drag at idle, engine lag, a nose-up pitching moment and a left-turning yaw moment with power.
- **Ground effect** (high wing, so weaker), which gives some float in the flare.
- **ISA atmosphere** at a 759 ft field elevation, with a wind gradient near the ground. The wind script also adds gusts and a brief sink.
- **Auto-coordinated rudder** in flight: a prototype stand-in for the pilot's feet. A/D takes manual control.
- **Instruments:** airspeed (with arcs from the 172S limits), attitude, altimeter (MSL), turn coordinator, heading, VSI, tachometer, flap position, throttle and trim position. A PAPI on the left at the 300 m aiming point is physically angle-correct from the pilot's eye.

### Checked against the handbook reference values

`node civilian/first-circuit/tools/calibrate.mjs` solves steady-flight states from the same force code the simulation uses. It compares them with the reference values above:

| Check | Model | Reference | Reference source |
| --- | --- | --- | --- |
| Stall, flaps 0° (KCAS, 2550 lb) | 52.7 | 53 | recalled |
| Stall, flaps 10° | 50.6 | 51 | recalled |
| Stall, flaps 30° | 47.4 | 48 | recalled |
| Best glide speed | 66.5 | 68 | recalled |
| Glide ratio, idle | 9.1 : 1 | ~9.1 : 1 | recalled |
| Vy | 69 | 74 | recalled |
| Max rate of climb, sea level, 2550 lb | 727 fpm | 730 fpm | recalled |
| Stall horn margin, flaps 0° / 30° | 8.7 / 6.2 kt | 5–10 kt | recalled |

These say the model matches *the numbers I believe the handbook contains*. They don't say those numbers are right for any particular airplane. `src/aircraft.js` is laid out so an instructor or owner can replace each value from their POH and re-run the script.

Limitations confirmed by search excerpts but not built into physics checks: Vne 163, Vno 129, Va 105 at 2550 lb, Vfe 110 (0–10°) / 85 (10–30°) KIAS, normal approach 60–70 KIAS with flaps 30, balked landing at 60 KIAS with flaps 20. The excerpt for that last one didn't name the model.

### Automated flight checks

- `node civilian/first-circuit/tools/sim-check.mjs` runs headless in Node. It checks that calm air lands at the aim point, that runs are deterministic, that the wind change happens and a go-around is credited, that a voluntary go-around in calm air is credited, that releasing the controls neutralises the aileron within 0.25 s while the bank holds (24° → 27° three seconds later), and that hands-off flight from trim stays steady.
- `node civilian/first-circuit/tools/check.cjs` runs in a real browser through the real input path: Playwright press-and-drags on the canvas and holds W/S. It checks that calm air lands, that the wind change ends in a credited go-around, that R restarts, that release neutralises input without levelling, that a 20 px drag gives under 6% deflection, and that there are no page errors. Screenshots go to `.artifacts/first-circuit/` (git-ignored).

### Needs a flight instructor's review

1. **Every `HANDBOOK_RECALLED` number**, against the POH for a specific serial number, especially stall speeds, the stall-warning margin, best glide, Vy and climb rate, and the balked-landing procedure and speeds.
2. **The go-around trigger and debrief wording.** The prototype counts a go-around once the throttle reaches 85% or more and the airplane is climbing. The debrief compares against the handbook balked-landing flow (full power, flaps 20, 60 KIAS, then flaps 10). Is that the right teaching emphasis? Should it mention stabilised-approach criteria explicitly?
3. **The scripted wind change.** Is a loss of about 11 kt of headwind, plus a 9 G15 kt left crosswind and brief sink at 450 ft, a fair and realistic exercise for this airplane? The 15 kt gust sits at the 172S's maximum demonstrated crosswind.
4. **Control feel**, especially pitch response to power and flap changes, how strongly the nose rises in a full-power go-around with approach trim, and roll rate. The stability derivatives are textbook values, not 172S flight-test data.
5. **Auto-coordinated rudder.** It removes a core skill (rudder in the flare and in crosswind), and that should be a deliberate teaching choice. With the auto rudder, a crosswind touchdown happens in a crab, which the debrief flags as a side load.
6. **The landing judgement thresholds** (firm above 500 fpm; accident above 950 fpm, above 11° of bank, or off the runway).
7. **The view from the left seat:** glareshield height, how much cowl shows, where the posts and compass sit.

## Couldn't verify

- **Any value against an actual 172S POH or the FAA TCDS 3A12.** Neither could be reached from the build environment.
- **The airspeed indicator shows calibrated airspeed** (no position-error table). Near the stall it reads high compared with a real ASI: about 48 instead of 40 with flaps 30.
- **Pitching moments from flaps and power, the left-turning tendency, control-surface travel, inertias and all stability derivatives** are textbook or invented magnitudes.
- **RPM** is a cosmetic mapping from throttle and airspeed, not an engine model. There's no mixture, carb heat (fuel injected anyway), fuel, weight-and-balance or CG effects.
- **The ground roll isn't simulated.** After a survivable touchdown the airplane decelerates along the runway on a script. There's no tyre, brake, crosswind-on-ground, bounce, porpoise or nose-wheel dynamics.
- **Gusts and turbulence** affect the airplane as a whole: no gust gradients across the wing.
- **Real-time performance on a Mac.** The build container has no GPU, so I rendered everything in software (about 0.5 fps). The scene has about 79,000 low-poly instanced trees (around 2 million triangles). The page lowers its render resolution toward 1× if frames run slow, but frame rate on Apple hardware still needs checking.
- **Safari.** All browser checks ran in Chromium. The single-file build relies on module `blob:` URLs, which current Safari supports, but I didn't test it there.
- **The field** is a fictional small field, not a survey of Cartersville (KVPC). Runway length and width, orientation, elevation, lighting, the PAPI, threshold strobes and the river are prototype choices.
- **Audio** wasn't heard: no speakers in the build environment, and the capture is silent.

## The 30-second capture

`review/first-circuit-wind-change-30s.mp4`: Approach 2, simulation time 52–82 s. It shows the end of the calm final, the wind change at 450 ft, the airspeed decay, the go-around at about 430 ft, flaps 20, the climb out, and the debrief.

- **Uncut:** the simulation runs continuously from the start of the approach. Every frame inside the 30 s window is rendered and kept; nothing is trimmed, re-timed or composited.
- **The pilot is the scripted test pilot (`src/test-pilot.js`), not a person.** It flies through the real controls: press-and-drag mouse motion (the faint ring and dot near the centre are that drag), W/S for throttle, F for flaps.
- **Offline rendering:** with no GPU here, frames were rendered offline at a fixed 1/30 s step and encoded at 30 fps, so playback speed equals simulation speed. On a real GPU the same page runs in real time.
- **No audio.**
- **Per-second telemetry** is in `review/first-circuit-wind-change-30s.json`, with stills beside it. Regenerate with `node civilian/first-circuit/tools/capture.cjs shift 52 30 1920 1080`.

## Files

```
civilian/first-circuit/
  index.html, style.css       page and styles (Emberwing restraint: small bone type, no chrome)
  src/aircraft.js             172S data with provenance tags
  src/flight-model.js         6-DOF model, trim solver (pure, Node-testable)
  src/scenario.js             field, terrain, wind scripts, PAPI, approach monitor, debrief
  src/world.js                dawn sky, haze, terrain, trees, river, runway, lights, windsocks, smoke, mist
  src/cockpit.js              glareshield, cowl, posts, compass, live instrument panel
  src/input.js                press-and-drag and keyboard input
  src/audio.js                engine, airflow, stall horn, touchdown
  src/main.js                 loop, UI, capture hooks
  src/test-pilot.js           scripted pilot for checks and capture only
  tools/                      calibrate, sim-check, browser check, capture, single-file build
  review/                     single-file build, capture, stills, telemetry
```

If this folder is ever merged to `main`, GitHub Pages would publish it at `/civilian/first-circuit/`, because Pages serves the repository directly. Treat a merge as a deployment decision.
