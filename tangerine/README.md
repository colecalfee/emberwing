# Tangerine / The Drive In

Playable prototype 001: a companion to Emberwing. It runs on its own and changes nothing in Emberwing.

## Play

```
node tangerine/serve.mjs
```

Open **http://localhost:4173** in desktop Chrome, Safari or Firefox. You need Node 18 or newer. There are no dependencies and no network access at runtime.

If you'd rather not use Node: `python3 -m http.server 4173 -d tangerine`, then open the same URL.

Optional: add `?fps` to the URL to show the frame rate and render scale in the top-right corner.

## Controls

| | |
|---|---|
| Start engine | `Enter` |
| Look around the parked car | `I` · orbit `←→↑↓` or drag · zoom `Q` `Z` or scroll · focus `1` car `2` tyres `3` cabin |
| Throttle | `W` / `↑` |
| Brake, then reverse when stopped | `S` / `↓` (in reverse, `W` brakes) |
| Steer | `A` `D` / `←` `→`: tap to trim, hold to commit |
| Handbrake | `Space` |
| Recover to the road | `R` |
| Chase / hood view | `C` |
| Switch off, step out, board | `E` |
| Walk / jog | `W` `A` `S` `D` · `Shift` |
| Take off | hold `W`, then hold `S` / `↓` when prompted |
| Pause | `Esc` (also pauses automatically when the tab loses focus) |
| Sound on/off | `M` (remembered) |
| Reduced motion | `N` (remembered; defaults to your OS setting) |
| mph / km/h | `U` |
| Hide the driving legend | `H` |

## What's in the folder

| | |
|---|---|
| `index.html` | page, HUD and styles |
| `src/main.js` | the state machine for the five beats, renderer, lights, HUD |
| `src/world.js` | the authored route, the terrain height and surface functions, the hangar layout |
| `src/terrain.js` | terrain tiles, the road ribbon, sky, rocks, scrub, poles, colliders |
| `src/car.js` · `src/carPhysics.js` | the car model, and its 240 Hz raycast-suspension and tyre model |
| `src/hangar.js` · `src/plane.js` | the hangar room, apron and runway; the plane |
| `src/camera.js` · `src/input.js` · `src/audio.js` · `src/fx.js` | the camera rig, keyboard input, procedural sound, dust and tyre marks |
| `vendor/` | three.js r180, vendored so nothing loads from the network |
| `reference/ref-01-profile.jpg` | the photo the car is measured from |
| `tests/` | the browser end-to-end test and its keyboard-driving bot |
| `dev/car.html` | a turntable for the car alone (`/dev/car.html?view=profile`, also `q34`, `rear`, `front`, `top`) |
| `shots/` | screenshots written by the test |

## The car and the photo

Only one photo was supplied, `reference/ref-01-profile.jpg`: a left-side profile. It governs the following, measured at about 4.5 mm per pixel:

- **Silhouette and proportions**: length 4.29 m, front overhang 0.81 m, wheelbase about 2.30 m, roof 1.49 m, belt line 1.08 m.
- **Stance and ride height**: rocker 0.37 m off the ground, arch tops at about 0.80 m.
- **Tyres and wheels**: 0.74 m all-terrain tyres, the arch gap and the tyre-to-body ratio, and the black five-spoke rims.
- **Details visible in profile**: round lamps, upright glass with a quarter-window divider, the sloping tail, whale-tail spoiler, black bumper bellows, black rocker strip, mud flaps behind each wheel, low tube bars at both ends.
- **Colour**: the hue is sampled from the sunlit and shaded panels.

**Disagreement:** the photo's paint is glossy and the brief asks for matte. The photo sets the hue; the brief sets the finish, which is matte with a soft sheen.

**Provisional, because no photo shows them:** the front face, the tail-light band, the rear view and the whole cabin. The photo's lettering is deliberately left off. These are period-plausible stand-ins and should be checked against further photos.

## Asset credits

- **three.js r180** (MIT, © 2010–2025 three.js authors): `vendor/three.module.js`, `vendor/three.core.js`. The licence is in `vendor/THREE-LICENSE.txt`.
- Everything else was made for this prototype and is generated at load time: the car, plane, hangar, terrain, rocks, scrub, sky, textures and all sound. There are no image, model, sample or font files; the HUD uses the system font.
- The reference photo is the user's own and is used only for measurement. It is not loaded by the game.

## Known limitations

- **Performance is unmeasured on real hardware.** All testing ran on software WebGL (SwiftShader) in a Linux container, at a few frames per second. There is no Mac, GPU or frame-rate result. The renderer lowers its own resolution when frames run long (`?fps` shows it).
- **Sound was checked by its gain levels only.** No one has listened to it: the mix, the flat-six character and the footstep difference between dirt and concrete need a pass on real speakers.
- **One reference photo.** The front face, rear, tail lights and cabin are provisional (see above).
- **The takeoff is assisted.** You control the throttle, a little rudder and the rotation. After liftoff the climb, the turn and the view back are scripted. There is no free flight.
- **On foot** you are a first-person camera with no visible body. The hangar has wall and prop collision, but nothing to climb.
- **Distance.** Terrain past about 1.5 km uses coarse tiles, and the mountains are a painted-geometry ring.
- No gamepad or touch controls. Keyboard is primary, and the mouse only orbits the inspect view.
