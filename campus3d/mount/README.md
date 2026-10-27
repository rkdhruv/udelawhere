# Three-phone mount

A handheld mount for walking 3D capture (tasks T6–T8 in
[the plan](../../docs/3d-campus-plan.md)). It holds three bare iPhones (the 14, 15 and 18 Pro
Max) in portrait, facing left, forward and right, with their cameras tilted 10° up. Because the
phones can't move relative to each other, COLMAP can treat them as one rig.

![The mount with all three phones, seen from behind and to the right](assembly.png)

Status: designed from Apple's dimensional drawings, rendered, and checked for collisions in
OpenSCAD; not yet printed. T8 is the fit test.

- `phones.md`: the phones' sizes, camera and button positions, and what the jaws must avoid.
- `mount.scad`: the parametric design, in OpenSCAD.
- `stl/`: the parts, ready to slice. `build.sh` remakes them and `assembly.png` from the design.
- `check.py`: renders every pair of parts in the assembly and fails if any two overlap.

## How it holds a phone

Each phone stands on a shelf, screen toward the hub, with its back against a spine. Two jaws grip
its long edges 79.5 mm above the shelf, which is 80–84 mm below each phone's top edge. That band
is clear of buttons on all three phones. The 18 Pro Max is the tight one: only 68.2–99.3 mm below
its top edge is clear, between its volume-down button and Camera Control, and its jaws sit at
73.9–93.9.

The jaw on the side-button edge is fixed. The one on the volume edge is a slider that locks with
two thumbscrews. Each jaw has a lip that reaches 0.8 mm over the phone's front edge, short of the
display glass, and a TPU liner that lines both the jaw and its lip. The liners are thicker under
the lips for thinner phones, so each phone is held against its spine with 0.2 mm to spare and
can't rock forward.

The USB-C port (Lightning on the 14 Pro Max) is over a slot through the shelf, so a straight
cable from a power bank in a backpack can plug in from below. A cable tie through the two slots
in the foot takes the strain off the port.

## Parts

| Part   | Count       | Print                                                      |
| ------ | ----------- | ---------------------------------------------------------- |
| hub    | 1           | PETG, flat side down                                       |
| tower  | 3           | PETG, as exported: on the outer face of the spine, foot up |
| slider | 3           | PETG, as exported: on its outer face                       |
| liner  | 2 per phone | TPU (95A), as exported: `liner-14`, `liner-15`, `liner-18` |

PETG rather than PLA, because PLA softens in a hot car. Use 4 walls and 40% infill. The tower
should print without supports, but check the slicer's overhang preview. Every part fits a
220 × 220 mm bed; the largest is the hub, at 150 mm across.

Each part comes out of `mount.scad` already in its print orientation:

```sh
./build.sh                                              # all parts to stl/, and assembly.png
openscad -D 'part="tower"' -o tower.stl mount.scad      # or one part
python3 check.py                                        # collisions, after any change
```

The console prints a check for each phone: where its slider closes, where its jaws sit, and how
thick its lip liners are.

## Hardware

| Item                                  | Count | Notes                                                                                                             |
| ------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| M4 heat-set insert, 5.6 mm hole, 6 mm | 12    | 2 per tower (slider screws) and 6 in the hub                                                                      |
| M4 × 8 nylon thumbscrew               | 6     | Locks each slider. Nylon keeps steel away from the phones' compasses. Longer screws bottom out in the blind holes |
| M4 × 12 socket-head bolt              | 6     | Tower to hub; stainless (A4) preferred. Longer bolts bottom out under the hub's inserts                           |
| 1/4"-20 hex nut                       | 1     | Slides into the hub from the back, for a monopod or handle                                                        |
| Felt or rubber pad, 0.5 mm            | 3     | On each spine, where it touches the phone's back                                                                  |
| Cable tie, 2.5 mm wide                | 3     | One per foot                                                                                                      |
| Monopod or camera handle, 1/4"-20     | 1     |                                                                                                                   |
| Lanyard                               | 1     | Through the hole in the hub                                                                                       |

## Assembling and loading

1. Press the inserts in with a soldering iron, and slide the nut into the hub.
2. Glue a pair of liners into each tower's jaws, one in the fixed jaw and one in the slider, and
   mark the tower with the phone they're for. The liners make each tower fit one phone.
3. Bolt the three towers to the hub. Facing forward is the hub's +x direction, away from the
   nut slot.
4. Open a slider fully. Lower the phone in from above, screen toward the hub, until it stands on
   the shelf with its side-button edge under the fixed jaw's lip. Push the slider closed and
   tighten both thumbscrews.
5. Check that nothing covers a lens, the LiDAR scanner, the flash or a button, and that the
   phone doesn't shift when you shake the mount over something soft.

Write down which phone went in which position in the capture log.

## Things to tune

All of these are parameters at the top of `mount.scad`. Run `python3 check.py` after changing
any of them.

- `yaws`: ±60° by default. The 1× camera sees 56.8° across in portrait, so ±60° leaves a small
  gap between views. Narrower angles overlap more, but bring the phones closer; the console
  check shows how close.
- `tilt`: 10° up. More tilt sees more of tall buildings but less ground, and leans the phones'
  tops toward each other.
- `jaw_c` and `jaw_h`: where the jaws grip. Keep them inside each phone's clear band
  (`phones.md`, section 6).
- `phone_w_nom`, `w_min` and `travel`: the slider's range. It fits the bare phones (76.7–78.0 mm
  wide), not phones in cases.
- `lip_clear`: the gap between a phone's face and its lip liners. Make it smaller if a phone
  rattles, or bigger if it's hard to load.
- `r_phone`: how far the phones sit from the centre. Smaller is more compact, until the phones'
  tops touch.
