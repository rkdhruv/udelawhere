# Three-iPhone scan mount: phone dimensions

iPhone 14 Pro Max, 15 Pro Max and 18 Pro Max. Compiled 2026-10-26.

All numbers are in mm unless marked. Most come from Apple's dimensional drawings for accessory makers
([index][DDidx]). The drawing PDFs are vector art. I read every dimension off a 300 dpi render, and
"sheet n" means PDF page n+1. Labels:

- **(spec)**: from Apple's tech specs page.
- **(drawing)**: a dimension printed on Apple's drawing.
- **(scaled)**: not dimensioned by Apple. I measured it off Apple's drawing, calibrated against
  dimensioned features. Accuracy is about ±0.5 mm.
- **(derived)**: I calculated it from the numbers above.
- **(3P)**: from a third party.

**Coordinates.** `y` is the distance from the top edge. `x` is the distance from the **side-button
edge**, which is the left edge when you look at the back with the cameras top-left; this is how Apple
dimensions the camera area. "Left" and "right" edge always mean as seen from the **front** (display):
the left edge has the switch or Action button and the volume buttons, and the right edge has the side
button and Camera Control.

The 18 Pro Max numbers come from Apple's own iPhone 18 Pro Max drawing ([DD18], dated 2026-09-09) and
spec pages ([TS18], [SP18]). They are not 17 Pro Max numbers. I also checked the 17 Pro Max drawing
([DD17]). It has the same outline and the same button and Camera Control positions. It differs in the
plateau (2.55 vs 2.78 tall), the lens glass (1.88 vs 2.11), the lens openings (Ø16.20 vs 16.58) and the
SIM-tray position.

## 1. Body

|                                                                          | 14 Pro Max                                                                               | 15 Pro Max                                                        | 18 Pro Max                                                        | Source                                       |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------- |
| Height (spec)                                                            | 160.7                                                                                    | 159.9                                                             | 163.4                                                             | [TS14] [TS15] [TS18]                         |
| Width (spec)                                                             | 77.6                                                                                     | 76.7                                                              | 78.0                                                              | same                                         |
| Depth (spec)                                                             | 7.85                                                                                     | 8.25                                                              | 8.75                                                              | same                                         |
| Weight (spec)                                                            | 240 g                                                                                    | 221 g                                                             | 249 g                                                             | same                                         |
| Height × width × depth (drawing)                                         | 160.71 × 77.58 × 7.85                                                                    | 159.86 × 76.73 × 8.25                                             | 163.43 × 77.98 × 8.75                                             | [DD14] [DD15] [DD18] sheet 1                 |
| Depth including the camera lenses (derived)                              | 12.03                                                                                    | 12.32                                                             | 13.64                                                             | body + "back to rear camera glass"           |
| Button protrusion beyond the frame (drawing)                             | switch 0.60; volume and side 0.45                                                        | all 0.45                                                          | Action, volume and side 0.45; Camera Control 0.00 (flush)         | sheet 1 front view                           |
| Width across the buttons (derived)                                       | 78.63                                                                                    | 77.63                                                             | 78.88                                                             | width + protrusions                          |
| Front cover glass width (drawing). Jaws must not reach the glass.        | 75.48, so 1.05 per side                                                                  | 74.73, so 1.00 per side                                           | 75.58, so 1.20 per side                                           | sheet 1                                      |
| Product center = MagSafe center, y / x (drawing)                         | 80.36 / 38.79                                                                            | 79.93 / 38.37                                                     | 81.71 / 38.99                                                     | sheet 2 (sheet 4 for the 18)                 |
| Corner radius                                                            | not a single radius                                                                      | not a single radius                                               | not a single radius                                               | none published                               |
| Corner profile points, (along the edge, inset) from the corner (drawing) | (17.32, 0) (12.74, 0.06) (8.23, 0.81) (4.25, 3.01) (1.47, 6.60) (0.21, 10.98) (0, 15.55) | (17.24, 0) (12.36, 0.05) (7.58, 0.90) (3.48, 3.48), then mirrored | (19.43, 0) (13.90, 0.04) (8.46, 0.92) (3.80, 3.80), then mirrored | sheet 1, "corner profile (all four corners)" |
| Circle through the 45° corner point (derived)                            | about R12                                                                                | R11.9                                                             | R13.0                                                             | inset ÷ 0.293                                |

Apple's corners are continuous-curvature, so a cradle that wraps a corner should follow the point list,
not a radius. Apple's specs say size and weight vary by configuration.

## 2. Camera plateau and lenses

Positions are lens or feature centers, given as (x from the side-button edge, y from the top).

|                                                                                                                  | 14 Pro Max                                                             | 15 Pro Max                                                                        | 18 Pro Max                                                                                                                    | Source                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Plateau shape                                                                                                    | square, in the top corner on the side-button edge                      | square, in the top corner on the side-button edge                                 | **full-width bar** across the top, like the 17 Pro: lenses at the side-button end, then flash, mic and LiDAR at the other end | sheet 1 rear view                                                   |
| Plateau footprint, outer outline                                                                                 | x 2.19–44.12, y 2.19–45.61 (41.9 × 43.4) (drawing)                     | x 2.41–45.22, y ≈2.4–46.54 (42.8 × 44.1). The top y is not dimensioned (drawing). | full width (77.98), from the top edge to y ≈ 48 (scaled)                                                                      | [DD14] [DD15] Detail A; [DD18] sheet 4, scaled                      |
| Plateau flat top, inner outline                                                                                  | x 4.79–41.52, y 4.79–43.01 (36.7 × 38.2) (drawing)                     | x 4.70–41.56, y 4.70–42.88 (36.9 × 38.2) (drawing)                                | x ≈ 5.0–73.0, y ≈ 5.1–42.8 (≈ 68 × 37.7) (scaled)                                                                             | same                                                                |
| Plateau height above the back                                                                                    | 1.85                                                                   | 2.05                                                                              | 2.78                                                                                                                          | sheet 1 side view                                                   |
| Lens glass height above the back                                                                                 | 4.18                                                                   | 4.07                                                                              | 4.89 (2.78 + 2.11)                                                                                                            | sheet 1 side view                                                   |
| Lens openings                                                                                                    | 3 × Ø15.61                                                             | 3 × Ø16.20                                                                        | 3 × Ø16.58                                                                                                                    | Detail A or D                                                       |
| Ultra Wide (13 mm)                                                                                               | cam 3: (32.12, 23.90)                                                  | cam 1: (14.17, 14.17)                                                             | cam 1: (14.37, 14.37)                                                                                                         | Detail A or D; lens identity from the keepout cone angle (last row) |
| **Main 1× (24 mm)**                                                                                              | cam 2: **(14.28, 33.52)**                                              | cam 2: **(14.17, 33.41)**                                                         | cam 2: **(14.37, 33.61)**                                                                                                     | same                                                                |
| Telephoto                                                                                                        | cam 1, 3× (77 mm): (14.28, 14.28)                                      | cam 3, 5× (120 mm): (32.16, 23.79)                                                | cam 3, 4× (100 mm): (32.49, 23.99)                                                                                            | same; focal lengths from [TS14] [TS15] [TS18]                       |
| Flash                                                                                                            | Ø6.90 at (32.12, 10.32)                                                | Ø6.90 at (32.16, 10.22)                                                           | Ø6.90 at (64.16, 13.82)                                                                                                       | Detail A or D                                                       |
| LiDAR scanner                                                                                                    | 4.78 × 8.82 keepout centered at y 37.50, on the x = 32.12 section line | Ø14.62 keepout at (32.16, 38.22)                                                  | Ø6.90 at (64.16, 34.16)                                                                                                       | sheet 2 Detail F; [DD18] Detail D                                   |
| Rear mic                                                                                                         | Ø1.15 at (37.91, 33.98)                                                | Ø0.75 at (37.95, 33.86)                                                           | Ø1.15 at (64.16, 23.99)                                                                                                       | Detail A or D                                                       |
| Main lens offset from the phone's centerline (derived)                                                           | 24.51 toward the side-button edge, 46.84 above center                  | 24.20, 46.52 above                                                                | 24.62, 48.10 above                                                                                                            | center minus lens position                                          |
| Apple keepout cones (full angle): UW / main / tele / LiDAR / flash inner and outer                               | 125.12° / 88.90° / 38.23° / 62.08° / 112° and 157°                     | 123° / 86° / 24.10° / 80.75° / 112° and 157°                                      | 125° / 90° / 34° / 84° / 123° and 157°                                                                                        | sheet 2 sections (sheet 3 for the 18)                               |
| Max height of a mount above the back at y = 68, staying out of every lens and LiDAR cone (derived, conservative) | 23.0 (UW cone limits)                                                  | 28.5 (LiDAR)                                                                      | 28.5 (UW)                                                                                                                     | cone from the lens edge at the lens-glass height                    |
| Same, also clearing the 157° flash cone (only matters if the flash or torch is used)                             | 12.9                                                                   | 13.1                                                                              | 13.1                                                                                                                          | same                                                                |

Apple labels the lenses only "rear camera 1/2/3". I matched each one to Ultra Wide, Main or Telephoto by
its keepout-cone angle: about 123–125° for the 120° Ultra Wide, 86–90° for the 24 mm Main, and 24–38°
for the telephoto. On the 15 Pro Max the telephoto and Ultra Wide sit in the opposite positions from
the 14 Pro Max.

On the 18 Pro Max, Apple marks the whole top band, y 0 to 58.01, at full width, as "do not obstruct
with metal" ([DD18] sheet 4). Keep the plateau and that band free.

## 3. Side buttons

Each cell gives the start–end distance from the top, then the length, then the center. Apple dimensions
each button by its center and its half-length ("2X" or "4X" dimension). Checked against the drawn
outlines.

| Control                                                                                            | 14 Pro Max                                                                                             | 15 Pro Max                                                       | 18 Pro Max                                                                                                                                                                                                               | Source                   |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| Left edge, top: mute switch or Action button                                                       | **Ring/Silent switch** (no Action button): 28.18–34.10, 5.92 long, c 31.14                             | Action: 28.65–34.69, 6.04, c 31.67                               | Action: 30.83–37.73, 6.90, c 34.28                                                                                                                                                                                       | sheet 1 left view        |
| Left: volume up                                                                                    | 38.69–50.49, 11.80, c 44.59                                                                            | 39.62–50.82, 11.20, c 45.22                                      | 42.83–54.03, 11.20, c 48.43                                                                                                                                                                                              | same                     |
| Left: volume down                                                                                  | 52.89–64.69, 11.80, c 58.79                                                                            | 53.82–65.02, 11.20, c 59.42                                      | 57.03–68.23, 11.20, c 62.63                                                                                                                                                                                              | same                     |
| Left: SIM tray (non-US models only; US models of all three are eSIM-only per [TS14] [TS15] [TS18]) | 78.27–94.21, c 86.24                                                                                   | 83.00–99.14, c 91.07                                             | 115.58–135.18, c 125.38                                                                                                                                                                                                  | same                     |
| Right edge: side (power) button                                                                    | 46.39–64.69, 18.30, c 55.54                                                                            | 47.32–65.02, 17.70, c 56.17                                      | 46.68–64.38, 17.70, c 55.53                                                                                                                                                                                              | sheet 1 right view       |
| Right: Camera Control                                                                              | none                                                                                                   | none                                                             | button 103.27–120.37, 17.10, c 111.82, flush with the frame                                                                                                                                                              | [DD18] sheet 1           |
| Right: Camera Control keepout for cases                                                            |                                                                                                        |                                                                  | 25.0 long at the surface (99.32–124.32), 2 × 4.20 across the edge, widening at 55° (about 0.7 mm more on each end per mm of height off the edge). Thin cases: 29.70 long measured 0.4 mm off the surface (96.97–126.67). | [DD18] sheet 2, Detail E |
| Right: no-metal side window (drawing note: "non-conductive material to be uniform thickness")      | 90.41–115.51 (c 102.96, 2 × 12.55)                                                                     | 88.10–113.20 (c 100.65, 2 × 12.55)                               | none shown                                                                                                                                                                                                               | sheet 2 side view        |
| **Edge band clear on both edges for clamp jaws (derived)**                                         | 64.7 to 128.7, where the bottom antenna zone starts. On a non-US unit, the SIM tray sits at 78.3–94.2. | 65.0 to 126.0. On a non-US unit, the SIM tray sits at 83.0–99.1. | **68.2 to 99.3 (31 mm)**, between volume-down and the Camera Control keepout                                                                                                                                             | from the rows above      |

## 4. Field of view of the 1× Main camera

|                                                                | 14 Pro Max                            | 15 Pro Max                              | 18 Pro Max                                         | Source                                                        |
| -------------------------------------------------------------- | ------------------------------------- | --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------- |
| 1× camera                                                      | 48MP Main, ƒ/1.78                     | 48MP Main, ƒ/1.78                       | 48MP Fusion Main, variable ƒ/1.48, 1.8, 2.8 or 4.0 | [TS14] [TS15] [TS18]                                          |
| 35 mm-equivalent focal length                                  | 24 mm                                 | 24 mm (the default lens can be changed) | 24 mm                                              | same                                                          |
| Sensor aspect ratio                                            | 4:3 (48MP output is 8064 × 6048) (3P) | 4:3 (assumed, same 48MP format)         | 4:3 (assumed)                                      | [9to5]; Apple doesn't publish it                              |
| Diagonal FOV (derived)                                         | 84.1°                                 | 84.1°                                   | 84.1°                                              | below                                                         |
| **Portrait, horizontal (derived)**                             | **56.8°**                             | **56.8°**                               | **56.8°**                                          | below                                                         |
| **Portrait, vertical (derived)**                               | **71.6°**                             | **71.6°**                               | **71.6°**                                          | below                                                         |
| Portrait horizontal in 16:9 video, full sensor width (derived) | 44.2°                                 | 44.2°                                   | 44.2°                                              | below                                                         |
| Cross-check: Apple's keepout cone for the Main lens            | 88.90°                                | 86°                                     | 90°                                                | the cone is slightly wider than the 84° diagonal, as expected |

How I got these numbers:

- A 35 mm-equivalent focal length is defined against the 36 × 24 mm frame's diagonal,
  √(36² + 24²) = 43.27 mm.
- A 4:3 frame with that diagonal measures 43.27 × 0.8 = 34.61 by 43.27 × 0.6 = 25.96 mm.
- With f = 24 mm:
  - long side: 2·atan(17.31 / 24) = **71.6°**
  - short side: 2·atan(12.98 / 24) = **56.8°**
  - diagonal: 2·atan(21.63 / 24) = **84.1°**
- In portrait, the short side is horizontal.
- 16:9 video keeps the sensor width and crops the height, so in portrait its horizontal FOV is
  2·atan(34.61 × 9/16 / 2 / 24) = **44.2°**.

Sanity check: the same formula gives 118° for the 13 mm Ultra Wide, and Apple quotes 120°.

Caveats:

- Apple rounds the focal length, so allow about ±2°.
- Video stabilization crops further.
- If the default lens is set to 28 mm, the portrait FOV is 49.7° × 63.4°; at 35 mm it is 40.7° × 52.6°.
  Keep the default at 24 mm.

Three phones aimed left, forward and right with no overlap would cover about 3 × 56.8 ≈ 170°
horizontally. For overlap between views, aim the side phones less than 56.8° off center.

## 5. Clamp shortlist (1/4"-20, jaw range covers 78 mm)

The widest phone is 77.98 at the middle band, and 78.88 across the buttons.

| Clamp                                                | Jaw range          | Mount                                                                 | Size, weight, build                                                                              | Price                                                                                                                                 | Fit for this rig                                                                                                                                                       | Source                                                                                     |
| ---------------------------------------------------- | ------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Ulanzi ST-02S** ("IronMan II", V2)                 | 66–94 (2.6–3.7 in) | 2 × 1/4"-20 (bottom and back), cold shoe                              | all metal with rubber pads; size not confirmed (one retailer lists 3.2 × 2.7 × 8.3 cm, 90 g, 3P) | €19.44 at Masterfoto. $14.95 at Ulanzi (search snippet only; that URL now redirects to the ST-27, so the ST-02S may be discontinued). | Spring posts plus a center thumbscrew (B&H description). Its jaw height is probably about 27–32 mm, which only just fits the 18's 31 mm band, so measure it first.     | [MF-ulanzi]; [BH-ulanzi] (page blocks fetching; range from the search snippet); [UL-st02s] |
| **SmallRig 4611 Metal Phone Holder with Arca-Swiss** | 57–90              | 1/4"-20 on the bottom, plus an Arca-Swiss plate (handy on a rail bar) | 92.4 × 38.0 × 40.0, 125 g; aluminum, stainless steel, silicone; 500 g load                       | $25.99 at Adorama (search snippet); S$40 at Cathay                                                                                    | Its body is 38–40 mm tall, so the jaws are likely taller than the 18's 31 mm band: they would hit volume-down or come close to Camera Control. Good for the 14 and 15. | [CP-4611]; [AD-4611]                                                                       |
| **JOBY GripTight PRO 3 Mount** (JB01739)             | 56–90 (2.2–3.5 in) | 2 × 1/4"-20 plus a ball head                                          | 8.5 × 4 × 16.3 cm, 140 g                                                                         | $64.95 at Adorama, $84 at B&H (search snippets); S$98 at Cathay                                                                       | Pinch-to-lock spring jaws. Jaw height not published.                                                                                                                   | [CP-joby]; [AD-joby]                                                                       |

None of the three publishes its jaw-pad height, and that is the number that matters for the 18 Pro Max.
To use one clamp model for all three phones, either:

- glue printed TPU pads about 20–24 mm tall onto the jaws and center them at **y ≈ 84**, or
- use the clamp for the 14 and 15 and a printed cradle for the 18.

All three phones can share y = 84 as the jaw center. Their Main lenses then sit 50.4–50.6 mm above the
jaw center, within 0.2 mm of each other.

## 6. What the mount must avoid

General rules from Apple's drawing notes:

- No bare metal touching the phone (note 1). Use padded jaws.
- No magnets, except MagSafe magnets, on the back (note 7).
- Any metal near the back must have a relative magnetic permeability of 1.05 or less (note 5).
- Covering the MagSafe area is fine: it only blocks charging. Keep steel parts and magnets out of the
  MagSafe and compass zone, the Ø57.5 ring and the R≈50 area below it, so the compass and MagSafe
  sensing aren't disturbed.

**iPhone 14 Pro Max**

- Jaws: keep them on y 64.7–128.7 on both edges. The right edge's 90.4–115.5 is a no-metal window,
  so the rubber pads are fine there, but keep metal jaw frames out. A non-US unit has its SIM tray at
  78.3–94.2 on the left edge.
- Buttons end at 64.69 on both edges. Leave at least 2 mm of margin.
- Back: the plateau covers x 0–44.1, y 0–45.6. At y = 68, the mount can rise up to 23 mm off the back
  (13 mm if you use the torch).
- No-metal antenna zones: on the side-button edge, y 0–34.0; on the volume edge, y 0–26.8; and the
  bottom from y 128.7.
- Front: jaws may overlap the face by no more than 1.0 mm, or they touch the display glass.
- If you charge while scanning, keep the Lightning port clear (keepout 13.65 × 6.85).

**iPhone 15 Pro Max**

- Jaws: keep them on y 65.0–126.0 on both edges. The right edge's 88.1–113.2 is a no-metal window, so
  rubber pads only there. A non-US unit has its SIM tray at 83.0–99.1.
- The Action button and the volume buttons sit at 28.7–65.0 on the left edge; the side button at
  47.3–65.0 on the right.
- Back: the plateau covers x 0–45.2, y 0–46.5. The Ø14.62 LiDAR keepout is centered at (32.2, 38.2).
  At y = 68, the mount can rise up to 28.5 mm off the back (13 mm with the torch).
- No-metal antenna zones: on the side-button edge, y 0–33.6; on the volume edge, y 0–28.6; and the
  bottom from y 126.1. Leave a USB-C keepout of 12.45 × 6.60.
- Front: no more than 1.0 mm of overlap.

**iPhone 18 Pro Max**

- Jaws: keep them on **y 68.2–99.3** on both edges, which is 31 mm, centered at about 83.8.
  - Volume-down ends at 68.23.
  - Camera Control is at 103.3–120.4, flush and touch-sensitive (it adjusts exposure, zoom and so on).
    Its keepout starts at 99.3 at the surface and moves about 0.7 mm closer to the jaw per mm of jaw
    height.
  - A non-US unit has its SIM tray at 115.6–135.2. Apple says the US 18 Pro Max is eSIM-only.
- Back: the plateau is a full-width bar to y ≈ 48 (scaled), and Apple's no-metal zone covers y 0–58.0
  at full width. Keep everything below y 58. At y = 68, the mount can rise up to 28.5 mm off the back
  (13 mm with the torch).
- Bottom no-metal zone: from y 131.1 along both edges, and full width from y 149.2. Leave a USB-C
  keepout of 12.45 × 6.60.
- Front: no more than 1.2 mm of overlap. The buttons protrude 0.45.

## Gaps and assumptions

- **18 Pro Max plateau outline:** Apple doesn't dimension it. The outline (bottom at about y 48, flat
  top at about 5–43 × 5–73) is scaled from the drawing, about ±0.5 mm. The plateau heights (2.78, plus
  2.11 to the lens glass) and all lens, flash, LiDAR and mic centers are dimensioned.
- **15 Pro Max plateau:** the top edge of the outer outline isn't dimensioned. I assumed 2.4, the same
  as its side edge.
- **14 Pro Max LiDAR:** only its y (37.50) and its keepout size are dimensioned. The x of 32.12 comes
  from the section line drawn through it.
- **Sensor aspect ratio:** Apple doesn't publish the sensor aspect ratio or the Main camera's FOV. The
  4:3 is from a third party for the 14 Pro and assumed for the 15 and 18.
- **Clamps:** jaw-pad heights aren't published for any clamp. B&H and Adorama pages block fetching, so
  those prices are search-snippet snapshots.

## Sources

[DDidx]: https://developer.apple.com/accessories/dimensional-drawings/
[DD14]: https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-14-pro-max.pdf
[DD15]: https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-15-pro-max.pdf
[DD17]: https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-17-pro-max.pdf
[DD18]: https://developer.apple.com/download/files/accessories/dimensional-drawings/iphone-18-pro-max.pdf
[TS14]: https://support.apple.com/en-us/111846
[TS15]: https://support.apple.com/en-us/111828
[TS18]: https://support.apple.com/en-us/148591
[SP18]: https://www.apple.com/iphone-18-pro/specs/
[9to5]: https://9to5mac.com/2022/09/16/use-48mp-iphone-14-pro-camera/
[MF-ulanzi]: https://www.masterfoto.lv/en/smartphone-holders/24863-ulanzi-st-02s-ironman-ii-phone-tripod-mount-black-v2.html
[BH-ulanzi]: https://www.bhphotovideo.com/c/product/1842584-REG/ulanzi_849_st_02s_phone_tripod.html
[UL-st02s]: https://ulanzi.com/products/st-02s-phone-tripod-mount-ulanzi
[CP-4611]: https://www.cathayphoto.com.sg/photo-video-accessories/tripods-supports-rigs/smallrig-4611-arca-swiss-smartphone-support
[AD-4611]: https://www.adorama.com/smallrig-4611-metal-phone-holder-arca-swiss-support/p/sr4611
[CP-joby]: https://www.cathayphoto.com.sg/photo-video-accessories/tripods-supports-rigs/joby-griptight-pro-3-mount
[AD-joby]: https://www.adorama.com/jb01739.html

- Apple dimensional drawings: index [DDidx]; [DD14] (dated 2022-09-21), [DD15] (2023-10-10),
  [DD18] (2026-09-09) and [DD17] (for comparison only).
- Apple tech specs: [TS14], [TS15], [TS18] and [SP18].
- Third party: [9to5] for the 48MP 8064 × 6048 output.
- Clamps: [MF-ulanzi], [BH-ulanzi], [UL-st02s], [CP-4611], [AD-4611], [CP-joby] and [AD-joby].
