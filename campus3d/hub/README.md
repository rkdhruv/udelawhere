# Field hub: capture coverage check

Checks the day's captures for what needs doing again: a Stray Scanner session where tracking was
lost, the walk was too fast or the video blurred, or an Orb station whose panorama didn't stitch
or that left a gap in the path (task T11, #41, in [the plan](../../docs/3d-campus-plan.md)). It
writes one HTML report, which works offline and in dark mode, so it can be read on the laptop in
the field, and a JSON summary beside it for scripts such as the sync job.

## Setup and use

You need [uv](https://docs.astral.sh/uv/).

```sh
cd campus3d/hub
uv sync
uv run coverage ~/captures/2026-11-21 --out out/2026-11-21.html   # also writes out/2026-11-21.json
uv run pytest
```

Each `PATH` can be an Orb capture folder (`Captures/<uuid>/`, with `capture.json`), a folder of
them (Orb's whole `Captures/`), a Stray Scanner session folder (with `odometry.csv`), or any
folder holding a mix: folders are searched for both. All the Stray Scanner sessions in one run are
compared as one set, as if recorded together by the mount's three phones, so check one walk at a
time. Stray Scanner names each session folder with a random hash; renaming the folders `left`,
`forward` and `right` when copying them off the phones makes the report easier to read. Orb captures are grouped into paths of stations by the library folder they are filed in
(their `folder` field), in the order they were taken.

| Option           | Does                                                                     |
| ---------------- | ------------------------------------------------------------------------ |
| `--out FILE`     | The report (default `coverage.html`); the JSON goes beside it as `.json` |
| `--json FILE`    | Put the JSON summary somewhere else                                      |
| `--no-video`     | Skip decoding `rgb.mp4`, so no blur check: much faster on long sessions  |
| `--no-shot-blur` | Skip the blur check on Orb's shots                                       |

The blur check decodes every frame of each video, which takes a few minutes for a ten-minute
session; everything else takes seconds. `out/` is ignored by git, as are `coverage.html` and
`coverage.json`.

To try it without real data, generate the synthetic captures the tests use and check them:

```sh
uv run python -m hub.synthetic ~/tmp/hub-example
uv run coverage ~/tmp/hub-example --out ~/tmp/hub-example/report.html
```

## Reading the report

- **What to re-capture**, at the top: every problem, worst first. _Re-capture_ (✕) and _Problem_
  (▲) are listed; _Check_ (!) and _Note_ (i) are folded away underneath. For a Stray Scanner
  session each item gives the video time (`m:ss.s` from the first frame, as a video player shows
  it) and the frame numbers, so it can be found in `rgb.mp4` or the depth folders.
- **Stray Scanner sessions.** With more than one, they're first drawn side by side with a table
  of start times and durations. Then each session gets its own card: figures (duration, length,
  speeds, how long each kind of problem lasts), its path seen from above with flagged stretches
  drawn over it, a timeline with one lane per kind of problem, and the list of problems. Hover
  over a mark to see its time and detail.
- **Orb captures.** Each path of stations gets a map in metres around the stations' centroid,
  north up. The stations are numbered and joined in the order taken, coloured by their worst
  problem, and drawn with a circle for the GPS accuracy and a tick for the panorama's heading. A
  table follows, with a thumbnail of each panorama.
- **Thresholds**, at the bottom: the numbers below.

The paths of Stray Scanner sessions are drawn in each phone's own ARKit frame: x across, z down
the page, metres. That frame begins wherever the phone was when recording started, and it has no
compass direction, so the path is not north-up. The three phones' paths aren't aligned with each
other, and aligning them is out of scope here; COLMAP does that in reconstruction. ARKit's
timestamps count from each phone's boot, so start times come from the creation time in
`rgb.mp4`'s header, or failing that from the file's modification time (marked approximate).

## What it checks, and the thresholds

The thresholds are constants at the top of [`hub/stray.py`](hub/stray.py) and
[`hub/orb.py`](hub/orb.py), each with the reason for its value.

### Stray Scanner sessions

| Check           | Flagged when                                                                                        | Why                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Tracking loss   | A step between frames implies over 3 m/s or 250°/s                                                  | Nobody carrying the mount moves that fast, so ARKit jumped (relocalised)                                                  |
|                 | No frames for over 0.5 s (and 3× the usual step), or time goes backwards                            | Loses a frame reconstruction would use; ARKit resets show as gaps                                                         |
| Too fast        | Walking over 1.5 m/s, averaged over 1 s                                                             | The protocol says about 1 m/s                                                                                             |
|                 | Frames 0.5 s apart share under 60% of the picture                                                   | Assumes reconstruction takes about 2 frames a second; 60% is a usual minimum for matching. Catches quick turns            |
| Blur            | Variance of the Laplacian under 35% of the session's median, one frame every 0.25 s, at 480 px wide | Sharpness depends on the scene, so each session is its own baseline                                                       |
| LiDAR low       | Under 50% of a frame's pixels at confidence 2                                                       | The LiDAR reaches about 5 m: the scene is mostly beyond it (or sky), so the depth won't help there. A note, not a problem |
| Phones together | Started over 10 s after the first, or recorded 5 s less than the longest                            | Phones started by hand take a few seconds; one that stops early probably stopped itself (heat, storage)                   |

Length and speed are measured on the ground (x and z), leaving out pose jumps. The overlap
estimate projects the centre of one frame, at the median LiDAR depth (5 m when there's none),
into the frame 0.5 s later, using the camera intrinsics from `odometry.csv` or
`camera_matrix.csv`.

### Orb captures

| Check                    | Flagged when                                                                      | Why                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Stitch                   | `alignmentDegrees` over 2° (re-capture), or over 0.1° (check), or a `stitchError` | Under about 0.1° is a good stitch; several degrees means matching failed                 |
| Shots                    | Fewer shots than `plannedShots`, or shot files missing                            | The panorama has holes                                                                   |
| GPS                      | No location, or accuracy over 10 m                                                | The station can't be placed                                                              |
| Spacing                  | Over 4.5 m between consecutive stations                                           | The plan's 3 m target, with half again as slack                                          |
| Spacing can't be trusted | Stations closer together than the worse of their two GPS accuracies               | The measured spacing is within the GPS error; a note                                     |
| Heading                  | `north.spreadDegrees` over 5°, or the compass uncalibrated                        | As Orb's `NorthReference.isReliable`; only captures from the orb-heading branch have one |
| Shot blur                | A shot under 35% of the capture's median sharpness                                | A note: a shot of open sky scores low too                                                |

## The formats

- **Orb**: `capture.json` is Swift's Codable encoding of `CaptureRecord`
  (`orb/Orb/Library/CaptureStore.swift`): ISO 8601 dates without fractions, sorted keys, and nil
  fields left out rather than written as null. `north` and `panorama.headingDegrees` come from the
  orb-heading branch and are used when present. Shots may be `.heic` or `.jpg`.
- **Stray Scanner**: read from the app's own encoders (github.com/strayrobots/scanner) and the
  StrayVisualizer wiki. `odometry.csv` is read by its header, so both the old nine-column file
  and the newer one with intrinsics work. Video frame k goes with odometry row k. Depth is 16-bit
  PNG in millimetres (or `.npy` from older versions), named by frame number like the confidence
  maps.

## Limits

- No real capture has been through it yet: the tests use synthetic sessions and stations
  ([`hub/synthetic.py`](hub/synthetic.py)), so the thresholds are first guesses to tune on the
  pilot (T12), and the protocol may change them in T15.
- Overlap uses only the centre of the picture and one depth per frame; it ignores roll and
  scenes with very uneven depth. The 2 frames a second it assumes for reconstruction is to be
  measured in T13.
- Blur is relative to the session's own median, so a session blurred from start to end looks
  fine. A blank wall or open sky can also look blurred.
- Station spacing is from the phones' GPS, which is often 3–5 m out on campus, so the 3 m spacing
  is often below the accuracy. Those pairs are noted rather than flagged.
- Sessions aren't aligned with each other or with GPS, so the check can't say whether the walk
  covered the planned area, only whether each recording is usable.
- 360 cameras aren't supported.
