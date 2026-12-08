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
| `src/flat6-core.js` · `src/flat6.js` · `src/flat6-worklet.js` | the engine sound, built one cylinder firing at a time; the mixer side; the audio-thread wrapper |
| `build-edition.mjs` · `dist/index.html` | the single-file edition and its build script |
| `vendor/` | three.js r180, vendored so nothing loads from the network |
| `reference/ref-01-profile.jpg` | the photo the car is measured from |
| `tests/` | the browser end-to-end test and its keyboard-driving bot; `capture.mjs` records the loose-bend clips, `analyze_audio.py` measures their sound |
| `dev/car.html` | a turntable for the car alone (`/dev/car.html?view=profile`, also `q34`, `rear`, `front`, `top`) |
| `shots/` | screenshots written by the test; `shots/clips/` holds the two loose-bend clips and their measurements |

## Single-file edition and rollback

- **Rollback point.** The build that was played and liked before Automotive Refinement 002 is commit `951041a`. History on this branch is never rewritten, so `git checkout 951041a -- tangerine` restores it exactly.
- **Single-file edition.** `node build-edition.mjs` (after one `npm install` in `tangerine/`, which fetches esbuild only) writes `dist/index.html`: the whole game in one page, three.js and every module inline, nothing fetched. It is built for a review page with a strict sandbox (`script-src 'unsafe-inline'; connect-src 'none'; worker-src 'none'`, no storage). The built file is committed.
- **Engine voice inside that sandbox.** A worklet module cannot be loaded there, so the same synthesis (`src/flat6-core.js`) runs on the main thread through a ScriptProcessorNode. Where a worklet can load (the dev server) it still runs on the audio thread. The trade: on the main thread the engine can crackle if a frame takes much longer than about 20 ms. That is unmeasured on real hardware.
- **Tests.** `node tests/edition.mjs` serves `dist/index.html` under the exact policy header and checks load, start, engine voice mode and level, driving, and that nothing was fetched or refused. `node tests/serve-edition.mjs` + `node tests/e2e.mjs --url=http://127.0.0.1:4174` runs the full regression against the single file.

## Automotive Refinement 002 (in progress)

Work in stages on this branch; each stage rebuilds `dist/index.html`. Sound and driving are in; the car model and the comparison clips follow. Full notes replace this section when the commission is complete.

- **Driving.** The tyres now have real wheel speed: a driven wheel can spin, a braked wheel can lock, and whatever a tyre spends on that it no longer has for cornering. Grip builds to a peak and then eases off gradually. Throttle and brake keys act like feet (quick to half, squeezed to full). Steering follows the slide when you let go. `tests/sim/` runs the same physics headless for measurement.
- **Sound.** The flat-six voice has been revised (firing jitter, exhaust turbulence, pipework resonances, stronger half orders, fan and valve train) and gravel now follows wheelspin as well as sideways slip. Nobody has listened to it yet.
- **Cars.** `T` on the title screen: Safari (standard, naturally aspirated), Safari Turbo (boost builds with revs), Arcade Nitrous (hold `Shift` or `X` with the throttle; limited burn, slow refill). The standard car has none of the other two's behaviour.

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

**Engine.** The engine described here at first (honk, burble, overrun pops, tip-in bark) has since been replaced; see *911 Engine Note* below. The two loose-bend clips and the table below still have the old engine.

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

## 911 Engine Note

Only the engine sound changed. The car, handling, physics, chase camera, route, dust, gravel, hangar and flight are as they were.

**Reference.** I chose a stock 1988 911 3.2 Carrera (naturally aspirated, air-cooled flat six) recorded binaurally on a highway drive with on-ramp pulls: [Porsche 911 3.2 Carrera POV highway drive, binaural audio (stuttcars.com)](https://www.stuttcars.com/video-porsche-911-3-2-carrera-pov-highway-drive-binaural-audio/). **I couldn't open it.** This container's network only reaches package registries, so I found the page in search results but couldn't play, download or measure the recording. I have no timestamps in it, and the new engine was not tuned against it. It's the recording I'd compare against. A Safari build would be closer still; the nearest I found was the 911 SC Safari in [Goodwood's loudest Porsches video](https://goodwood.com/grr/race/historic/video-the-loudest-porsches-ever-made), but that car is likely not stock, and I couldn't open that either. Nothing assumes the reference car's exact motor or exhaust is ours, and no recording is used in the game.

What guided the synthesis instead is how this kind of engine works, plus published descriptions of the 3.2 Carrera:
- 3.2-litre flat six, firing order 1-6-2-4-3-5, alternating banks.
- Each bank runs through heat exchangers into one rear silencer, with a single tailpipe.
- The Motronic injection cuts fuel on the overrun, so a stock car doesn't pop and bang when you lift.
- From outside and behind, the valve train clatter and the cooling fan are a large part of the sound.
- The wail people describe comes in above about 4,000 rpm.

**How it's made** (`src/flat6-worklet.js`, an AudioWorklet; `src/flat6.js` connects it to the mixer):
- **Pulses.** Every cylinder firing is its own exhaust pulse: a sharp blowdown and a slower push-out. How strong and how sharp a pulse is comes from the load (how much air the cylinder took in), not from the revs. At light load the pulses are soft, round and slightly uneven; at full load they are hard, sharp and even. So at the same revs, the note changes character with the throttle, not just its pitch.
- **Exhaust path.** Each bank's pulses ring through their own header pipe; the two pipes differ slightly in length, so the banks don't sound identical. Both then pass a heat exchanger and silencer stage: a dull, hollow note that gets brighter with load and revs.
- **Lift.** Off the throttle above about 1,350 rpm, fuel is cut. There is no combustion, just soft pumping pulses, so the exhaust falls away and the valve train (12 closing clicks per cycle) and the fan blade tone, neither of which cares about load, are left exposed.
- **Getting back on the throttle.** A few lean firings while fuel comes back, plus an intake gasp as the throttle opens.
- **What's not in it.** No pops, crackle, bark or clunk, and no gravel or volume changes to cover anything. The exhaust is placed a little left of centre, where the 3.2's tailpipe sits.

**The two clips for review** are in `shots/clips/`:
- `engine-v001.mp4`: the current engine (Sound & Slide 001).
- `engine-v002.mp4`: the revised engine.

They come from one drive (the clean pass through the loose bend) rendered once: identical frames, camera and inputs. The audio was rendered twice from the same seed, once per engine:
- **Gravel, wind and everything else are identical.** With each engine silenced, the two mixes differ by at most 1 in 32,768 (one bit).
- **Loudness-matched.** Both clips measure −12.7 LUFS integrated (EBU R128). The revised engine's game level is set to that calibration.
- **Reproduce.** `node tests/capture.mjs clean shots/clips/engine.mp4 --engines=v001,v002`, then `python3 tests/compare_engines.py shots/clips/engine`. The old engine is kept in `dev/engine001.js` for this only; the game doesn't load it.

**Where to listen** (clip seconds; revs and load from the driving trace):

| | what the car is doing |
|---|---|
| **0.0–2.1 s: pulling under load** | 2nd gear, full throttle, 5,000–6,800 rpm (the rear wheels spin on the gravel, so the revs flare) |
| **2.1 s: the lift into the bend** | Throttle shut and brakes on. On this surface the brakes lock the rear wheels, and the physics then drops the engine to idle (900 rpm) until about 3.6 s. So this moment is "lift to idle", not a lift at held revs. |
| **3.9–4.4 s: off the throttle at held revs** | 1st gear, throttle shut, about 3,300–4,700 rpm. This is the best place to hear the load change at similar revs: compare it with 12.0–12.6 s. |
| 4.4–10.0 s | Part throttle through the bend, 1st gear, about 4,650 rpm with wheelspin flares. |
| **10.1 s: back on the throttle at the exit** | 2nd gear, full throttle from about 3,200 rpm, pulling to about 4,800 by 12.6 s. |
| 12.7 s | Easing off to part throttle after the exit. |

**Measured** (engine contribution = full mix minus the engine-silenced mix; uncalibrated dB, compare within the table only):

| | current | revised |
|---|---|---|
| Full throttle vs throttle shut, same revs (3,600–4,700 rpm): level drop | 9.1 dB | 11.9 dB |
| … centre of the sound, full vs shut | 311 Hz → 107 Hz | 353 Hz → 332 Hz |
| … share of the engine's energy above 1 kHz, full vs shut | −12.6 → −29.9 dB | −12.8 → −15.9 dB |
| Idle under braking, below full-throttle pull | 13 dB | 21 dB |
| Overrun pops in the clip | 5 (random from render to render) | 0 |

When the throttle shuts, the current engine goes dull and boomy (its sound centres around 107 Hz). The revised engine gets quieter and thinner instead, and keeps its mechanical top end: the valve clatter and the fan. Whether that reads as a 911 is a listening question.

**What was listened to: nothing.** I can't hear audio. The spectrograms and numbers above are not a listening pass.

## Asset credits

- **three.js r180** (MIT, © 2010–2025 three.js authors): `vendor/three.module.js`, `vendor/three.core.js`. The licence is in `vendor/THREE-LICENSE.txt`.
- Everything else was made for this prototype and is generated at load time: the car, plane, hangar, terrain, rocks, scrub, sky, textures and all sound. There are no image, model, sample or font files; the HUD uses the system font.
- The reference photo is the user's own and is used only for measurement. It is not loaded by the game.

## Known limitations

- **Performance is unmeasured on real hardware.** All testing ran on software WebGL (SwiftShader) in a Linux container, at a few frames per second. There is no Mac, GPU or frame-rate result. The renderer lowers its own resolution when frames run long (`?fps` shows it).
- **Sound has been measured but not heard.** I can't listen. The loose-bend mix and the 911 engine note were checked with spectrograms, level measurements and the mixer's event log (see Sound & Slide 001 and 911 Engine Note). The rest of the game was checked only by gain levels. Whether the engine reads as an air-cooled 911, the gravel, and the footstep difference between dirt and concrete all need a pass on real speakers. The reference recording could not be opened from this container.
- **The engine needs AudioWorklet** (any current desktop Chrome, Safari or Firefox, served from `localhost`). Without it the game runs with no engine sound, and the console says why.
- **One reference photo.** The front face, rear, tail lights and cabin are provisional (see above).
- **The takeoff is assisted.** You control the throttle, a little rudder and the rotation. After liftoff the climb, the turn and the view back are scripted. There is no free flight.
- **On foot** you are a first-person camera with no visible body. The hangar has wall and prop collision, but nothing to climb.
- **Distance.** Terrain past about 1.5 km uses coarse tiles, and the mountains are a painted-geometry ring.
- No gamepad or touch controls. Keyboard is primary, and the mouse only orbits the inspect view.
