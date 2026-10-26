# Three-phone mount

A handheld mount for walking 3D capture (tasks T6–T8 in
[the plan](../../docs/3d-campus-plan.md)). It holds three bare iPhones (the 14, 15 and 18 Pro
Max) in portrait, facing left, forward and right, with their cameras tilted 10° up. Because the
phones can't move relative to each other, COLMAP can treat them as one rig.

Status: designed from Apple's dimensional drawings, not yet printed. T8 is the fit test.

- `phones.md`: the phones' sizes, camera and button positions, and what the jaws must avoid.
- `mount.scad`: the parametric design, in OpenSCAD.

## How it holds a phone

Each phone stands on a shelf, with its back against a spine. Two jaws grip its long edges 78 mm
above the shelf, which is 82–85 mm below each phone's top edge. That band is clear of buttons on
all three phones. The 18 Pro Max is the tight one: only 68.2–99.3 mm below its top edge is clear,
between its volume-down button and Camera Control. The left jaw is fixed. The right jaw slides
and locks with two thumbscrews. Small lips over the front edge keep the phone from tipping
forward.

The USB-C port is over a slot through the shelf, so a straight cable from a power bank in a
backpack can plug in from below.

## Parts

| Part   | Count | Print                                                      |
| ------ | ----- | ---------------------------------------------------------- |
| hub    | 1     | PETG, flat side down                                       |
| tower  | 3     | PETG, as exported: on the outer face of the spine, foot up |
| slider | 3     | PETG, as exported: on its outer face                       |
| liner  | 6     | TPU, glued inside each jaw (or 1.5 mm rubber tape instead) |

PETG rather than PLA, because PLA softens in a hot car. Use 4 walls and 40% infill.

Each part except the assembly comes out of `mount.scad` already in its print orientation:

```sh
for p in hub tower slider liner; do openscad -D "part=\"$p\"" -o "$p.stl" mount.scad; done
openscad -o assembly.png --imgsize=1600,1200 mount.scad   # preview with phones
```

The console prints a check for each phone: where the slider closes, and how close neighbouring
phones come.

## Hardware

| Item                                  | Count | Notes                                                                                                             |
| ------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
| M4 heat-set insert, 5.6 mm hole, 6 mm | 12    | 2 per tower (slider screws) and 6 in the hub                                                                      |
| M4 × 8 nylon thumbscrew               | 6     | Locks each slider. Nylon keeps steel away from the phones' compasses. Longer screws bottom out in the blind holes |
| M4 × 16 bolt                          | 6     | Tower to hub; stainless (A4) preferred                                                                            |
| 1/4"-20 hex nut                       | 1     | Slides into the hub from the back, for a monopod or handle                                                        |
| Felt or rubber pad, 0.5 mm            | 3     | On each spine, where it touches the phone's back                                                                  |
| Monopod or camera handle, 1/4"-20     | 1     |                                                                                                                   |
| Lanyard                               | 1     | Through the hole in the hub                                                                                       |

## Assembling and loading

1. Press the inserts in with a soldering iron, slide the nut into the hub, and glue the liners
   into the jaws.
2. Bolt the three towers to the hub. Facing forward is the hub's +x direction, away from the
   nut slot.
3. With a slider open, lower a phone into its tower from above until it stands on the shelf.
   Push the slider closed and tighten both thumbscrews.
4. Check that nothing covers a lens, the LiDAR scanner, the flash or a button, and that the
   phone doesn't shift when you shake the mount over something soft.

Write down which phone went in which position in the capture log.

## Things to tune

All of these are parameters at the top of `mount.scad`:

- `yaws`: ±60° by default. The 1× camera sees 56.8° across in portrait, so ±60° leaves a small
  gap between views. Narrower angles overlap more, but bring the phones closer; the console
  check shows how close.
- `tilt`: 10° up. More tilt sees more of tall buildings but less ground, and leans the phones'
  tops toward each other.
- `jaw_c` and `jaw_h`: where the jaws grip. Keep them inside each phone's clear band
  (`phones.md`, section 3).
- `phone_w_nom`, `w_min` and `travel`: the slider's range. It fits the bare phones (76.7–78.0 mm
  wide), not phones in cases.
- `r_phone`: how far the phones sit from the centre. Smaller is more compact, until the phones'
  tops touch.
