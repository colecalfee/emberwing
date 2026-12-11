# Tangerine / The Drive In

Playable prototype 001: a companion to Emberwing. It runs on its own and changes nothing in Emberwing.

## Short Approach (this branch)

A shorter drive into the hangar, then you get in the plane and fly off. Branched from Drive In 003 (`eca8d35`), which is kept unchanged on `claude/tangerine-drive-in-prototype-r9lcyp`; its single file `dist/index.html` is left here byte-for-byte (`node tests/check-003.mjs` checks both).

**Play:** `dist/short-approach/index.html`, one self-contained page (`node build-edition.mjs` writes it).

**The drive.** The long rally route is gone. You start on gravel just before one loose right-hander (tightest radius about 50 m), climb a short rise to a saddle in the ridge, and at the crest the basin, the runway and the hangar open up below you; then a long open descent onto the concrete apron. 592 m of road. The car, its physics, the sound and the camera are 003's, untouched. Park anywhere on the apron clear of the yellow taxi lane: the switch-off prompt appears when you are stopped there (no checkpoint).

**The handoff.** `E` switches off (the engine goes quiet and ticks), `E` steps out, you walk about 10–15 s into the hangar shade, `E` at the plane's door puts you straight in the left seat: no card, no menu. The starter turns, the prop catches.

**The flight is free, not guided.** It is First Circuit's six-degree-of-freedom light-single model (`src/flight/`, copied unchanged from `claude/emberwing-civilian-prototype-jrpr9b` commit `3a85b82`; unarmed, its handbook figures recalled and unverified). `src/planeSim.js` adds what that model never had, because First Circuit starts on final approach: wheels on the ground (rolling resistance, side grip, nosewheel steering, the nosewheel's weight, the tail limit), the propeller's static pull below about 30 kt (the model's propeller made no thrust standing still), and keyboard shaping. Nothing is scripted: you open the throttle, keep it straight, rotate, climb, turn and throttle back yourself. Three light hands are on: with the roll keys released the wings ease back toward level; with the pitch keys released it holds about 70 kt (60 kt close to the ground) and damps the climb-and-dive swing; a held pull is softened as the wing nears the stall. Flaps are fixed at 10°. No crash: the ground holds the wheels wherever you touch it.

| Plane | |
|---|---|
| Throttle lever | `W` up · `S` down (it stays where you leave it) |
| Pitch | `↓` nose up (pull) · `↑` nose down |
| Bank | `←` `→` |
| Steer on the ground · rudder | `A` `D` (on the ground `←` `→` steer too) |
| Wheel brakes | `Space` |
| Cockpit → chase → look back at the road | `C` |
| Drive it again | `Enter` in the air, or `Esc` then `R` at any time |

Takeoff: hold `W` until the lever is up (prompted), keep it straight, and at about 48 kt hold `↓`. It leaves the ground at about 56 kt, roughly 220 m from the hangar.

**Sound.** Gravel to concrete under the tyres (003's surface mix), the hangar's room tone and reverb, the plane's starter, prop and engine, and wind that rises with airspeed (softer from the cockpit). No soundtrack. Everything is generated with standard Web Audio nodes; the car engine runs on the main thread under the delivery sandbox as before.

**Reduced motion** (`N`): as before, plus the cockpit camera does not roll the horizon with the wings.

**Tests.** `tests/e2e.mjs` (003's regression, route and ending steps updated) on the same single file under the same header: **37/37**, log in `tests/last-run.log`. `node tests/short-approach.mjs` plays the whole thing from a cold load by real key events, on the single file under the delivery page's exact header; `--url=http://localhost:4173` runs it on the dev server. `node --import ./tests/sim/three-loader.mjs tests/sim/short-route.mjs` and `tests/sim/flight.mjs` drive the route and fly the plane headless. `tests/e2e.mjs` is 003's regression with its route and ending steps updated. Results: see *Short Approach: results* at the end of this section.

## Short Approach: results

**Played from a cold load by real key events** (`tests/short-approach.mjs`) on `dist/short-approach/index.html` (708 kB, built from `dd40439`), served under the delivery page's exact header. Chromium 158 headless (Playwright), SwiftShader software WebGL, 640×360, game clock slowed to 0.3× so the keyboard bot keeps up; all times below are game time. **33/33 checks passed.** Screenshots and `report.json` in `shots/short-approach/`.

| | |
|---|---|
| Drive (engine running to switch-off), the test's keyboard bot | **45.4 s**: on the apron road at 41.6 s, about 4 s of the bot crawling into its parking spot. Crest (hangar in view) at 24.6 s after Enter. |
| Same route headless at the bot's pace / 25% keener | 39 s / 34 s to the route's end (`tests/sim/short-route.mjs`) |
| Walk, car door to plane door | 12.8 s |
| First airborne, from Enter at the car | **81.9 s** (park 47.1 s; walk, board, starter, throttle up, about 15 s of takeoff roll) |
| Liftoff | 56 kt, about 230 m from the hangar mark; 100 ft about 13.5 s later |
| Free flight checked | ↑/↓ pitch, ←/→ bank both ways (±18°), wings ease back to level when let go, throttle back to 0.32 and up again, 330 ft and still climbing after 35 s, no touch of the ground after liftoff |
| Look back | `C` twice: the road between the bend and the crest lands at the centre of the picture |
| Restart | `Enter` in the air: back in the car on the start line in one frame (105 ms of game time); `Esc` then `R` from the pause panel also. Clean state, plane back in the hangar, silent. A second full park-walk-board-liftoff after restart passed. |
| Mute | `M` takes the master bus to 0, `M` brings it back |
| Reduced motion | cockpit horizon does not roll (0.0° against 18.5° normally at 18° of bank) |
| Policy | storage refused and the game carries on; nothing fetched; nothing refused; no page errors; car engine on the main-thread voice, audible |

**The drive time is at the top of the 30–45 s aim** with the test's bot, which is cautious (19 m/s at most, 13 m/s through the bend, slow onto the apron). A person driving normally should be in the low-to-mid 30s; that is an estimate from the headless runs, not measured with a person.

**Not tested:** Safari, Firefox, a real Mac or any real GPU (all runs were software WebGL in a Linux container); frame rate and whether the main-thread engine crackles; anything by ear (no one has heard the starter, prop, wind or the new mix); trackpad or mouse look in the cockpit (there is none); touch (not required).

**Known rough edges.** From the crest the hangar is small in the picture at first (about 230 m away, in the basin); the runway line reads first. The cockpit is a simple frame, panel and yokes, not a detailed interior; the instruments are decorative (speed and height are in the corner readout). The flight model's numbers are First Circuit's, recalled and unverified.


## Play

Drive In 003 was reviewed as one self-contained page, `dist/index.html` (see *Single-file edition*). Nothing needs installing to play that page. The Short Approach page is `dist/short-approach/index.html`.

For development only: `node tangerine/serve.mjs` serves the unbundled sources at `http://localhost:4173` (Node 18 or newer, no dependencies). Add `?fps` to show the frame rate and render scale.

## Controls

| | |
|---|---|
| Start engine | `Enter` |
| Choose the car (title screen) | `T`: Safari · Safari Turbo · Arcade Nitrous |
| Look around the parked car | `I` · orbit `←→↑↓` or drag · zoom `Q` `Z` or scroll · focus `1` car `2` tyres `3` cabin |
| Throttle | `W` / `↑` |
| Brake, then reverse when stopped | `S` / `↓` (in reverse, `W` brakes) |
| Steer | `A` `D` / `←` `→`: tap to trim, hold to commit |
| Handbrake | `Space` |
| Nitrous (Arcade Nitrous car only) | hold `Shift` or `X` with the throttle |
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
| `src/car.js` · `src/carPhysics.js` | the car model, and its 240 Hz raycast-suspension, wheel-speed and tyre model, and the three car configurations |
| `src/hangar.js` · `src/plane.js` | the hangar room, apron and runway; the plane |
| `src/camera.js` · `src/input.js` · `src/audio.js` · `src/fx.js` | the camera rig, keyboard input, procedural sound, dust and tyre marks |
| `src/flat6-core.js` · `src/flat6.js` · `src/flat6-worklet.js` | the engine sound, built one cylinder firing at a time; the mixer side; the audio-thread wrapper |
| `build-edition.mjs` · `dist/index.html` | the single-file edition and its build script |
| `vendor/` | three.js r180, vendored so nothing loads from the network |
| `reference/ref-01-profile.jpg` | the photo the car is measured from |
| `shots/car-review/002-…` · `shots/clips/ar002/` | the four views of the car, and the old-versus-new sound clips |
| `tests/` | the browser end-to-end test and its keyboard-driving bot; `edition.mjs` tests the single file under its sandbox policy; `capture.mjs` records the loose-bend clips with the drivers in `drivers.mjs`; `analyze_audio.py` and `compare_engines.py` measure their sound |
| `tests/sim/` | the same physics and engine synthesis run headless in Node, for measuring handling and sound without a browser |
| `dev/car.html` · `dev/car-shots.mjs` | a turntable for the car alone, and the script that renders the review views |
| `dev/engine001.js` · `dev/flat6-worklet-002.js` | the two earlier engine voices, kept only to render comparison clips |
| `shots/` | screenshots written by the test; `shots/clips/` holds the two loose-bend clips and their measurements |

## Single-file edition and rollback

- **Rollback point.** The build that was played and liked before Automotive Refinement 002 is commit `951041a`. History on this branch is never rewritten, so `git checkout 951041a -- tangerine` restores it exactly.
- **Single-file edition.** `node build-edition.mjs` (after one `npm install` in `tangerine/`, which fetches esbuild only) writes `dist/index.html`: the whole game in one page, three.js and every module inline, nothing fetched. It is built for a review page with a strict sandbox (`script-src 'unsafe-inline'; connect-src 'none'; worker-src 'none'`, no storage). The built file is committed.
- **Engine voice inside that sandbox.** A worklet module cannot be loaded there, so the same synthesis (`src/flat6-core.js`) runs on the main thread through a ScriptProcessorNode. Where a worklet can load (the dev server) it still runs on the audio thread. The trade: on the main thread the engine can crackle if a frame takes much longer than about 20 ms. That is unmeasured on real hardware.
- **Tests.** `node tests/edition.mjs` serves `dist/index.html` under the exact policy header and checks load, start, engine voice mode and level, driving, and that nothing was fetched or refused. `node tests/serve-edition.mjs` + `node tests/e2e.mjs --url=http://127.0.0.1:4174` runs the full regression against the single file.

## Automotive Refinement 002

The route, the camera, the hangar, the aircraft and the flight are unchanged. This pass is about the car: how it looks, how it sounds, how it drives, and two optional versions of it.

### 01 The object

`src/car.js`, rebuilt. The reference is `reference/ref-01-profile.jpg`, the one photo supplied: a left-side profile.

- **Body.** One lofted surface from keyed cross-sections with six feature lines (sill, waist, shoulder, inner line, centre line), so the shapes that make a 911 can be drawn: front fenders standing proud of a sunk lid and ending in round upright lamps, a roof that peaks near the B-pillar and falls in one arc to the tail, a cabin that tapers in plan, rear haunches about 8 cm wider each side than the doors.
- **Ducktail.** Its own blade rising out of the engine lid, with an undercut and the notch where its ends meet the fenders; black grille ahead of it.
- **Glass, trim and shut lines** are drawn into a mask the paint reads, so the teardrop side window (traced from the photo), the door, the rocker strip and the arch openings have clean edges.
- **Details.** Impact bumpers with rub strip and black bellows, indicators in the bumper ends, tail lamps joined by a reflector band, arch lips, the raised louvred vent on the front lid, flag mirror, handles, wipers, four mud flaps, tube bars front and rear, exhaust.
- **Wheels and tyres.** Tall all-terrain tyres with block tread and shoulder lugs on black five-spoke rims.
- **Finish.** Orange sampled from the photo, matte with a faint satin sheen (the photo is gloss; the brief asks for matte).
- **Size.** 50,572 triangles. No badges, lettering, plate or stickers.

**From the photo:** the whole side elevation, including ride height, roof arc, screen rake, belt line, window outline, door lines, arch radii, tyre size, bumper heights and the ducktail's profile. **From general knowledge of 1974–89 911s, not from any photo:** the front face, the rear panel and light band, the widths, the cabin's taper, the rear glass and the roof crown. These should be checked against more photos. **A guess:** the lid vent's plan shape (the photo shows it edge-on).

**Views** (`shots/car-review/`, each also as `-clay`): `002-side.png`, `002-front-34.png`, `002-rear-34.png`, `002-driving-camera.png` (the real game on the loose bend) and `002-driving-camera-straight.png`; `002-overlay-on-reference.png` lays the model over the photo; `002-before-after.png`. `node dev/car-shots.mjs` and `python3 dev/car-compose.py` regenerate them.

**Still not right:** the tyres sit about 1.4 cm into the ground (drawn to the photo's size against the physics' rolling radius); shut lines and window rubbers soften at the closest inspect zoom; the ducktail's ends are softer than the photo's end plates; the mirror is close to, not exactly, the photo's; the cabin interior is the earlier one and barely readable through the glass; in clay the glass is a darker grey so the openings read.

### 02 Sound

**What could and could not be studied.** The brief asks for real air-cooled flat-six recordings to be studied. This container's network reaches package registries only; recording sites (tried: Wikimedia Commons, Freesound, the Internet Archive) are refused, so no recording was opened, measured or used. The voice is built from how this engine works and from what is published about it, and it was checked by measurement, not by ear. **Nobody has listened to it.** No recording, sample or third-party audio is in the game.

**What changed in the voice** (`src/flat6-core.js`). The previous voice measured as 89 to 97% pure harmonics with most of its energy below 300 Hz: regular and dull, which is what a synthesiser sounds like. The revision:
- **Irregularity.** Every firing lands a fraction of a degree late by a random amount (more at light load), and the gas leaving the pipe carries turbulence in step with the pulses. Harmonic share is now 78 to 87%.
- **The half-order growl.** One bank reaches the silencer weaker than the other, so the 1½, 4½ and 7½ orders sit under the firing note instead of cancelling.
- **Pipework.** Three resonances (about 410 Hz, 860 Hz and 2.65 kHz) give the hollow middle and, under load, the hard metallic edge. At 4,000 rpm and full throttle the centre of the sound moved from 338 Hz to about 500 Hz; at 6,000 rpm from 520 to about 770 Hz.
- **The mechanical layer.** Valve train louder, the cooling fan corrected to 11 blades at 1.68 times crank speed and made audible, both independent of load, so they are what is left on the overrun.
- **Rev limiter.** At the red line the ignition cuts for 60 ms at a time and the note stutters.
- **Throttle response.** Unchanged in principle: load, not revs, sets how hard each pulse is, with fuel cut on the overrun and lean firings as it comes back. The throttle key itself now behaves like a foot (see Driving), so a tap is a part-throttle note and a held key is the full one.

**Gravel and tyres follow the car.** The gravel wash and the stones are driven by how fast rubber is sliding over the ground at each tyre, sideways scrub and wheelspin or lock-up together, instead of by slip angle alone. Spinning the wheels from rest now throws stones before the car is moving; a locked wheel under braking scrubs.

**The clips** are in `shots/clips/ar002/`. They are game picture and game sound only, uncut, recorded by the keyboard drivers in `tests/drivers.mjs`:

| file | what it is |
|---|---|
| `pull-A-then-B.mp4` | **The one to listen to first.** A pull on the firm playa: flat out through 1st, 2nd and 3rd to 30 m/s, a clean lift for 2.2 s, back on the throttle, then brakes. First with the engine as it was in the build that was played (A, commit `951041a`), then the same drive with the revised engine (B). |
| `pull-A-engine-as-played.mp4` · `pull-B-engine-revised.mp4` | the two halves separately |
| `bend-A-then-B.mp4` (and `bend-A-…`, `bend-B-…`) | the loose bend, the same clean pass and inputs as before: part throttle through the bend, full throttle at the exit, where the rear tyres now spin and the gravel rises with them |
| `pull-engine-stage-1.mp4` | the same pull with the intermediate voice (commit `f660a8d`, the one in the first single-file build) |
| `slide-revised.mp4` | the loose bend taken as a power slide: turn in, stand on the throttle, about 21° of slip held on dabs of throttle with the steering following, caught and driven out. Revised engine. |
| `pull-turbo.mp4` | the pull in the Safari Turbo: whistle building with boost, the sigh on the lift |

Within each A/B pair the picture, the inputs, the gravel, the wind and every random choice are the same (with the engine silenced the two mixes differ by one part in 32,768), and the two are matched in integrated loudness: pull −12.2 and −12.2 LUFS, bend −14.4 and −14.6 LUFS. The physics is the new one in both halves; only the engine voice differs. `*.compare.json` and `*.trace.txt` hold the loudness figures and the revs, load and keys at every step.

Where to listen in the pull (seconds into each half): 0–1 rolling, 1.0 throttle down in 1st, about 3.2 the change to 2nd, 6.2 to 3rd, **6.3 the lift** (overrun to 8.4), **8.5 back on the throttle** in 4th, 10.7 lift and brakes.

**Measured** (the engine's share of each clip: full mix minus the same mix with the engine silenced):

| | A, as played | B, revised |
|---|---|---|
| Full throttle, 1st to 3rd: centre of the sound | 421 Hz | 746 Hz |
| … share of its energy above 1 kHz | −11.2 dB | −7.4 dB |
| … share below 150 Hz | −5.8 dB | −17.7 dB |
| Throttle shut at speed: level against the pull | −8.9 dB | −13.4 dB |
| … centre of the sound | 110 Hz (a low boom) | 743 Hz (valve train and fan left exposed) |
| … share above 1 kHz | −29.8 dB | −10.1 dB |
| Overrun crackles | 5 in the clip, at random | none |

So the revised voice is brighter and harder under load, drops further and thins out rather than booming on the lift, and has no pops. Those are facts about the signal. Whether it sounds like an air-cooled 911 is a question for ears, and no ears have been on it. The revised voice clips 7 samples at full scale in the bend clip (the exit, tyres spinning); the old one did not.

**Level.** The revised voice is set to the same integrated loudness (EBU R128) as the engine it replaced on the bend pass, and the mix has 1 dB more headroom after the compressor.

**Running it.** In the single-file edition the engine runs on the main thread (see *Single-file edition*). Its cost was measured in Node on this container while other jobs were running: about 16 to 22% of one core, worst 1,024-sample block 3.8 ms against a budget of 21.3 ms. A current laptop should be several times quicker; that is not measured.

### 03 Driving

`src/carPhysics.js`. The suspension, mass and gearing are as they were; the tyres, pedals and steering are new.

- **Wheels have their own speed.** Each wheel turns under engine torque, brake torque and the road's reaction. A driven wheel can spin, a braked wheel can lock. A limited-slip differential passes torque from the faster rear wheel to the slower.
- **One grip budget per tyre.** Sideways and lengthways slip are measured against the slip at which the surface gives its best grip, and share one curve: grip builds to a peak, then eases off gradually (a little on hardpack, more on loose ground). A tyre that is spinning or locked has less for cornering, never nothing: wheelspin can take at most about half of it. Lifting gives it back.
- **Weight transfer matters.** Grip follows the load on each tyre (slightly less than in proportion), so braking loads the nose and lightens the tail, and the car turns in on a lift.
- **Pedals are feet.** The throttle key goes quickly to half and is then squeezed to the floor over about a quarter of a second: a tap is a dab, a hold is flat out. The brake key takes about a fifth of a second to full pressure, and eases off a wheel that is locking so the fronts keep steering. The handbrake locks the rears outright.
- **Steering.** Lock still shrinks with speed. The fronts are held inside a window around the direction the front axle is travelling, a little past the slip angle of best grip, so a held key asks for all the front grip there is and no more. In a slide the wheels swing toward the direction of travel and a little beyond, as a driver's hands would let them: steer with the slide to hold it, against it to catch it, let go and it gathers itself up. This replaces the old automatic stabiliser.
- **Engine and gearbox.** Torque curve re-drawn as a 3.2-class flat six (262 N·m at 4,800, about 200 hp at 5,900). Engine braking rises with revs. The automatic box no longer drops to first when you lift at speed.
- **Dust and gravel.** Driven by each tyre's sliding speed. Wheelspin roosts stones and dust backward at a share of the tread's slip speed; a locked wheel pushes them ahead; a sideways slide throws them outward and leaves its haze in the car's wake. A front wheel only throws gravel when it is locked.

**Measured** with the game's own physics run headless (`tests/sim/`, keyboard inputs through the game's own key shaping; no browser, no rocks):

| | before | now |
|---|---|---|
| 0–60 mph from the start line, key held | 5.8 s, no wheelspin modelled | 6.7 s, rear tyres spinning up to 8 m/s |
| Braking from 25 m/s on the playa, key held | 33.6 m (0.95 g, more than the surface's grip) | 36.7 m (0.87 g), fronts kept rolling |
| Braking from 15 m/s on the loose section | 18.5 m | 16.0 m |
| Loose bend: turn in, floor it for 1 s, let go of everything | 14° of slip at most, hardly a slide | 18 to 21° of slip, straight again 0.6 s after the peak |
| The same, floored for 1.6 s | 8° or a spin, depending on speed | 25 to 38°, recovers |
| Turn in at 17 m/s off the throttle | 24°, 1.1 s to recover | 18°, 0.6 s to recover |
| Handbrake flick, then drive out | 9° | 12 to 16°, caught |
| Whole route, the test's keyboard bot | (browser) 231 s, 3.4 m off centre at most | 210 s, 3.0 m off centre at most, 0 s off the road |

Reproduce: `node --import ./tests/sim/three-loader.mjs tests/sim/measure.mjs` and `tests/sim/slides.mjs` (add `--config=turbo` or `--config=nitro`).

**What this means at the keyboard.** The car you played could be held flat through the loose section; this one spins its rear tyres there and the tail moves. That is the brief's "earned", but it is a change to a drive that was liked. If it is too lively, the one number to turn is `SXCAP` in `src/carPhysics.js` (how much cornering grip wheelspin may take); if too tame, the same number the other way.

### 04 Performance configurations

Chosen with `T` on the title screen (also while looking around the car); the choice is shown under the title and in the pause panel. It cannot be changed mid-drive.

- **Safari** (default). Naturally aspirated, as above. None of the code below runs for it: no boost, no nitrous, no gauge. This is tested.
- **Safari Turbo.** Boost needs revs and an open throttle: nothing below about 2,300 rpm, building over roughly 1.5 s low down and half a second once the engine is on song, dumped when the throttle shuts. Off boost it is slightly softer than the standard car (88% torque); on full boost it makes about 390 N·m (150%). A boost gauge sits under the speed. Sound: the turbine rounds the exhaust off (measured 5 to 7 dB less between 800 Hz and 5 kHz), a compressor whistle climbs from about 2.4 to 9.6 kHz with boost, the intake rushes, and lifting on boost lets the charge air out in a fluttering sigh. 0–60 mph 6.0 s.
- **Arcade Nitrous.** Labelled "Arcade" on the title screen, in the legend and on its gauge. Hold `Shift` or `X` with the throttle past half: 55% more torque for as long as the bottle lasts, 3.6 s from full. One press is one burn; an empty bottle needs the key released. It refills over 13 s, starting 1.4 s after the burn ends. Sound: a hiss as it opens, then a harder, brighter note. 0–60 mph 6.4 s (traction-limited on gravel; the gain is at speed).

### 05 Delivery and tests

- **Rollback.** The build that was played before this commission is commit `951041a`. The first single-file edition of the game with the engine audible in the sandbox is `52a2dc2`.
- **Single file.** `dist/index.html`, built from the commit named in its `tangerine:source` meta tag.

- **Source commit of the reviewed build:** `bbdecd2`. `dist/index.html` is 690 kB.
- **Sandbox test** (`node tests/edition.mjs`): the single file served under the review page's exact Content-Security-Policy header, Chromium. **23/23.** Loads with no errors; storage is refused and the game carries on; Enter starts and hands over the car; the engine voice runs on the main thread and its output measures non-silent at idle and louder under throttle; no "engine sound unavailable" warning; nothing fetched, nothing refused by the policy; the standard car has no boost, nitrous or gauge; turbo boost builds progressively and is dumped on a lift; nitrous is labelled arcade, does nothing without its key, drains in one limited burn and recovers.
- **Full regression** (`node tests/e2e.mjs` against the same file under the same header): **36/36**, log in `tests/last-run.log`, screenshots in `shots/e2e/`. Launch, look-around views, start, throttle, brake, reverse, the off-course recovery, focus loss with keys held, pause, the whole route by keyboard (231 s, 3.0 m off centre at most), the hangar first seen past the crest, parking, switch-off, stepping out, the hangar door, boarding, takeoff, the ending, and two restarts with clean state and audio.
- **One test step was changed.** The off-course step used to hold full lock and full throttle for 5.5 s; the car now circles on wheelspin instead of leaving, so the step turns for 1.8 s and then drives straight off. One check was added (the standard car is the default).
- **Headless** (`tests/sim/`): the route in all three cars at the bot's pace, each finished with 0 s off the road. Driven 25% quicker everywhere, the standard car finishes with 7.5 s off the road, the turbo spins and finishes, and the nitrous car leaves the route in the rough section: the bot is crude, and that pace is past the grip.

**Not checked, plainly.** No one has heard any sound. Nothing ran on a real GPU, on a Mac, or in Safari or Firefox; every browser run was Chromium with software WebGL in a Linux container, at a third of real time. Frame rate and whether the main-thread engine crackles under load are unknown. The headless harness has no rocks or poles in it. Real flat-six recordings could not be reached.

## Earlier work, kept for the record

The two sections below describe the game before Automotive Refinement 002. Their clips in `shots/clips/` and renders `shots/car-review/1-…` to `6-…` show the earlier car and the earlier engine sounds.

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

- **Sound has been measured but never heard.** Everything said about the engine, gravel and the two optional cars' sounds comes from spectra, levels and the mixer's event log. Real flat-six recordings could not be reached from this container.
- **Performance is unmeasured on real hardware.** All testing ran on software WebGL in a Linux container at a fraction of real time. There is no Mac, GPU, Safari or Firefox result. The renderer lowers its own resolution when frames run long (`?fps` shows it).
- **The engine in the single-file edition runs on the main thread**, because the review sandbox cannot load a worklet. It can crackle if a frame runs much longer than about 20 ms.
- **The car is harder to hold flat out than before**, on purpose (see *Driving*).
- **One reference photo.** The car's front, rear, plan shape and cabin are from general knowledge (see *The object*).
- **A hard edge sometimes shows on the soft shade under the car** at speed on undulating ground. It was there before this commission.
- **The takeoff is assisted.** You control the throttle, a little rudder and the rotation. After liftoff the climb, the turn and the view back are scripted. There is no free flight.
- **On foot** you are a first-person camera with no visible body. The hangar has wall and prop collision, but nothing to climb.
- **Distance.** Terrain past about 1.5 km uses coarse tiles, and the mountains are a painted-geometry ring.
- No gamepad or touch controls. Keyboard is primary, and the mouse only orbits the inspect view.
