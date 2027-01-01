# Training mode

Training is a separate opt-in circuit. The Level 1 strike mission stays on its published path unless training is requested.

## Access

Open `play.html?mode=training` or `index.html?mode=training`.

- `&world=alpine` uses the alpine theme.
- `&aircraft=sf50` starts in the jet profile. `P` switches SR22 and SF50 during the circuit.

The strike briefing does not link here, so the default page stays the strike mission.

## Controls

Strike directions are unchanged: Up pitches down, Down pulls up, Left and Right bank.

Training adds:

- `W` / `S`, or `=` / `-`: power
- `[` / `]`: pitch trim
- `I`: hide or show the instrument strip
- `P`: switch aircraft profile
- `R`: reset the circuit

There is no turbo, cannon, or missile in training. Touch uses the existing flight stick. On a coarse pointer, `PWR+` and `PWR−` set power.

## Flight model

This is a practice model tuned toward published Cirrus speeds. It is not a certified SR22 or SF50 simulation.

The aircraft is a point mass flown along the nose. Power produces thrust. Drag rises with the square of speed, and induced drag rises with load factor. Pitch sets the flight path and trades airspeed for climb or descent. A coordinated turn uses `g * tan(bank) / speed`. Steeper bank raises load factor and stall speed, and it costs speed if power is left alone.

Hands-off, pitch eases toward the trimmed attitude and toward the speed that power can hold. The yoke does not auto-level the airplane when released; it springs back to neutral.

Arrow keys move a side-yoke. Deflection builds while the key is held and springs back when released. An exponential curve keeps small taps small. Pitch and roll rates fall off as airspeed approaches the stall.

Displayed airspeed is IAS. The model integrates TAS and converts with a standard-atmosphere density ratio for the displayed altitude. At these training altitudes the difference is a few knots. Vertical speed is the change in displayed altitude, smoothed briefly so the needle is readable. It is not an independent number.

Below the load-adjusted stall speed the nose drops and the aircraft sinks.

### SR22 profile

Drawn from the SR22 G6/G7 POH and Cirrus specifications:

| Mark | Value |
| --- | --- |
| Vso | 64 KIAS |
| Vs1 | 74 KIAS |
| Vx | 88 KIAS |
| Vy | 108 KIAS |
| Vg | 92 KIAS |
| Vno | 176 KIAS |
| Vne | 205 KIAS |
| Start | 120 KIAS, power 0.64 |

### SF50 profile

A jet feel, not a full Vision Jet systems model. V-speeds follow the SF50 TCDS and AFM summaries: stall about 67 KCAS in the landing configuration, clean practice stall 84 KIAS, Vmo 250 KIAS. Power spools more slowly than the piston. Mach limit is not modeled.

## Instruments

One quiet strip: IAS tape with stall and limit marks, attitude indicator with pitch ladder and bank scale, heading, altitude tape in feet, vertical speed, and power. `I` hides it.

Altitude feet are `(world Y + 400) * 6`. The offset keeps the desert floor above zero. It is a display datum, not a surveyed elevation.

## Tuning constants

All training numbers live in the `TRAIN` block at the top of `src/level1/training.js`.

| Constant | Value | Role |
| --- | --- | --- |
| World scale | 6 ft/unit | Shared with the strike mission |
| Altitude datum | +400 units | Display only |
| Spawn | x 0, z 2600, 240 units AGL | Open desert, northbound |
| Yoke rise / spring | pitch 0.18 / 0.16 s, roll 0.14 / 0.13 s | Side-yoke lag and return |
| Yoke expo | pitch 1.35, roll 1.28 | Small taps stay small |
| Full rates | pitch 0.11 rad/s, roll 0.30 rad/s at 120 KIAS | About 6 deg/s pitch and 17 deg/s roll |
| Speed stability | gain 0.0032, pitch gain 1.15 | Hands-off seek |
| SR22 thrust / drag | thrust 18.2, drag0 0.00020, induced 98000 | Level near 117 KIAS; a steep bank costs speed |
| Speed stability | pitch gain 0.55, max rate 0.045 rad/s | Hands-off recovery stays gentle |
| SF50 power lag | 0.85 s | Jet spool |
| Camera | 15.5 back, 4.6 up, FOV 62 | Direct chase at light-aircraft speed |

## Out of scope

Steep-turn, level-hold, and climb lessons are later passes. There is no landing gear, flap schedule, or Mach model yet.
