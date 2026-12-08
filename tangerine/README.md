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
| `tests/` | the browser end-to-end test and its keyboard-driving bot; `capture.mjs` records the loose-bend clips, `analyze_audio.py` measures their sound |
| `dev/car.html` | a turntable for the car alone (`/dev/car.html?view=profile`, also `q34`, `rear`, `front`, `top`) |
| `shots/` | screenshots written by the test; `shots/clips/` holds the two loose-bend clips and their measurements |

## The car and the photo

Only one photo was supplied: `reference/ref-01-profile.jpg`, a clean left-side profile. The body is rebuilt from measurements taken off it at a 2.30 m wheelbase, corrected for the photo's slight rear-quarter perspective. `shots/car-review/6-overlay-on-reference.png` shows the model laid over the photo. That photo governs:

- **Proportions**: 3.92 m long, front overhang 0.68 m, rear overhang 0.94 m, roof 1.34 m.
- **Roof-to-tail curve**: a raked screen, a near-flat roof, then one continuous fastback curve rolling into the tail.
- **Short ducktail**: a separate kicked lip on the engine lid, with its trailing edge at 1.0 m and a black slatted grille ahead of it.
- **Rear fenders**: haunches carried wide and high over the rear wheels.
- **Stance and ride height**: rocker 0.32 m off the ground, a belt line at 0.93 m, and arches cut close around the tyres.
- **Tyres and wheels**: tall 0.69 m all-terrain tyres with black five-spoke rims. Tyre diameter is about half the roof height, as in the photo.
- **Details visible in profile**: round lamps, upright glass with a quarter-window divider, black bumper bellows at bumper height, black rocker strip, mud flaps behind each wheel, low tube bars at both ends, mirror and fuel filler. Nothing has been added that the photo doesn't show.
- **Colour**: the hue is sampled from the sunlit and shaded panels.

**Left off on purpose:** the raised vented panel on the photo's front lid, an accessory that doesn't help the shape, and the photo's lettering and stickers.

**Disagreement:** the photo's paint is glossy and the brief asks for matte. The photo sets the hue; the brief sets the finish, which is matte with a soft satin highlight.

**Provisional, because no photo shows them:** the front face, the rear panel and tail-light band, the rear view in general, the track width and the whole cabin. These are period-plausible stand-ins and should be checked against further photos.

## Sound & Slide 001: the loose bend

The bend is the existing loose-surface right-hander at about 2,980–3,030 m along the route (tightest radius about 33 m). The route, the car's shape and the handling are unchanged; only sound and particles were added.

**Engine (flat six).** Three states, each with its own sound:
- **On load** (throttle held open): a resonant intake honk and induction roar open up over the main voice.
- **On lift**: the honk collapses into a low, loose exhaust burble that wobbles at crank rate, with an intake exhale and a few overrun pops from high revs.
- **Back on the gas** after a lift of at least 0.35 s: a short bark through the honk, an intake gulp and a driveline clunk.

A lift only counts once the throttle has been held open, so feathering the key at part throttle stays a steady light load instead of a string of barks.

**Gravel.** Rolling straight on loose ground is a low granular hiss with the odd stone. As the rear slips sideways, a broad, toneless wash of ploughed gravel rises and individual stones start hitting the floorpan and wheel wells: hard clicks, some with a short metallic ring, some dull knocks, spread left to right. The rate follows the rear tyres' sideways scrub, from about one stone a second up to roughly 80. When the tyres hook up, the wash and the stones fall away within a quarter of a second. There is no skid squeal, smoke loop or music.

**What you see in the chase view.**
- Heavy grit and small stones come off a sliding or spinning rear tyre: dark, low and fast, on short ballistic arcs that end where they land.
- Fine dust is thrown at the same time, a few faint particles at a time. It is pulled along in the car's wake for a moment and rises slowly, so it is still hanging in the light around the car as it straightens and drives out. It brightens slightly when you look toward the sun through it.

Neither effect appears unless the tyres are actually sliding.

**The clips** are in `shots/clips/`. Each is one uncut take: no edits inside the pass, and the full audio track is game audio only.
- `loose-bend-clean.mp4`: on the gas down the run-in, lift and brake for the bend, feather through at about 10.7 m/s, back on the gas at the exit.
- `loose-bend-slide.mp4`: on the gas into the bend at about 17 m/s, then lift, flick the handbrake at turn-in, catch it with opposite lock and the throttle, hold 20–25° of slip for about 2 s, then straighten and hook up.

Both were driven with keyboard input by `tests/capture.mjs`. They start from the same route position and speed. This container cannot run the game in real time, so the capture steps game time exactly 1/60 s per frame and grabs every second frame (30 fps). It logs every sound call, then replays the log through the same `Audio` class into an `OfflineAudioContext`. The pictures and sound are the game's own; only the clock is stepped.

Reproduce them with `node tests/capture.mjs slide shots/clips/loose-bend-slide.mp4` (or `clean …`) while the server is running, then run `python3 tests/analyze_audio.py shots/clips/loose-bend-slide`.

**What was actually listened to: nothing.** I can't hear audio. The mix was checked by measurement only: spectrograms, band levels, and the mixer's own log of every lift, every back-on-gas and every stone (`*.analysis.png`, `*.analysis.json`, `*.events.json` next to each clip). Those measurements are below. Whether it sounds right still needs your ears.

Measured from the clips' own audio. Band levels are uncalibrated FFT dB, so compare them with each other, not with anything outside these files:

| | clean pass | controlled slide |
|---|---|---|
| Length, peak level | 15.9 s, −1.0 dBFS | 15.3 s, −0.9 dBFS |
| Engine lifts (mixer log) | 2.1 s (braking point), 12.7 s | 5.6 s (turn-in), 10.4 s |
| Back on the gas (mixer log) | 10.1 s (bend exit) | 6.7 s (the catch) |
| Overrun pops | 5 | 0 (random; that lift is carried by the burble and the exhale) |
| Stones per second, run-in straight | 4.0 (wheelspin, pulling hard) | 1.3 |
| Stones per second, 2,985–3,025 m | 0.5 | 71 (80 while the rear is sliding, 6.8–9.5 s) |
| Stones per second just after the bend | 4.1 (accelerating out) | 1.8 (hooked up) |
| 5–12 kHz band, 2,985–3,025 m | −19.5 dB | −9.0 dB |
| 1.5–5 kHz band, 2,985–3,025 m | −1.0 dB | +6.2 dB |

In the slide, the stone rate and the top band follow the rear slip up, and both drop back within about half a second of the hook-up: the 5–12 kHz band goes from −7.7 dB while sliding to −18.6 dB once hooked up. The spectrograms show the lift as a sharp loss of everything above about 1 kHz, and the back-on-gas as the honk harmonics returning at once. Two things I could not settle by measuring are whether the stones read as stones rather than static, and whether the load and lift voices sound like a flat six. Those need listening.

**Particles.** In the slide clip the grit shows as dark specks thrown low off the rear tyres. The fine dust hangs around the car as it straightens and drives out. In the thickest part of the slide (about 7–9 s) the dust softens the car's paint by about a third. The silhouette and the next turn stay clear. If that is too much, the knob is the haze opacity in `throwGravel` in `src/main.js`.

## Asset credits

- **three.js r180** (MIT, © 2010–2025 three.js authors): `vendor/three.module.js`, `vendor/three.core.js`. The licence is in `vendor/THREE-LICENSE.txt`.
- Everything else was made for this prototype and is generated at load time: the car, plane, hangar, terrain, rocks, scrub, sky, textures and all sound. There are no image, model, sample or font files; the HUD uses the system font.
- The reference photo is the user's own and is used only for measurement. It is not loaded by the game.

## Known limitations

- **Performance is unmeasured on real hardware.** All testing ran on software WebGL (SwiftShader) in a Linux container, at a few frames per second. There is no Mac, GPU or frame-rate result. The renderer lowers its own resolution when frames run long (`?fps` shows it).
- **Sound has been measured but not heard.** I can't listen. The loose-bend mix was checked with spectrograms and the mixer's event log (see Sound & Slide 001). The rest of the game was checked only by gain levels. The flat-six character, the gravel and the footstep difference between dirt and concrete all need a pass on real speakers.
- **One reference photo.** The front face, rear, tail lights and cabin are provisional (see above).
- **The takeoff is assisted.** You control the throttle, a little rudder and the rotation. After liftoff the climb, the turn and the view back are scripted. There is no free flight.
- **On foot** you are a first-person camera with no visible body. The hangar has wall and prop collision, but nothing to climb.
- **Distance.** Terrain past about 1.5 km uses coarse tiles, and the mountains are a painted-geometry ring.
- No gamepad or touch controls. Keyboard is primary, and the mouse only orbits the inspect view.
