# 3D campus: plan

Status: proposed, 2026-10-26. Owner: Nate. Tracking issue: #53.
The evidence behind every number here is in the [research report](research/3d-campus.md).

## Goal

A 3D University of Delaware campus that you can walk and jump around in with CS:GO movement, and
that looks like the real campus where players spend their time.

There are two outputs, built on one shared base:

1. **UD campus in Shake Mod.** The jump-around version: exact CS:GO movement (walk, jump, bunny
   hop), KZ-style routes and ghost lobbies, running on Nate's Shake Mod engine and the desktop's
   server.
2. **3D mode in UDelaWhere.** A photoreal walk through a few hero areas in the browser, made from
   Gaussian splats captured with the team's iPhones.

The shared base is a **blockout**: terrain and building shells generated from Delaware's 2023
aerial lidar and OpenStreetMap. It is also what players collide with in both outputs.

### Out of scope

- **Photoreal capture of the whole campus.** At the density of the best published walked campus
  scan, one square kilometre takes about 400,000 images and 600 GPU-hours. Photoreal capture is
  for 1–3 hero areas.
- **Google Photorealistic 3D Tiles.** Their terms forbid deriving geometry from them.
- **Holding up the GeoGuessr game.** The main 360 photo shoot goes ahead on its own schedule. This
  plan asks only one thing of it: that Orb records a compass heading first (T10).

## Why this shape

Four findings from the research decide the design.

1. **Orb's panoramas have no depth.** Each capture turns the phone about the lens, so there is no
   parallax to triangulate. Real 3D needs a camera that moves through the scene: a walking
   capture.
2. **Bunny hopping needs clean collision.** Source movement reads the ground's slope every tick
   and clips velocity against it. A scanned floor is thousands of slightly tilted triangles, so it
   bleeds speed and breaks hops. Scans are for looks only; players collide with the blockout.
3. **The state has already measured the campus.** The USGS 3DEP collection DE_Statewide_B23
   (flown March–May 2023, 4.21 cm vertical error, free to use with acknowledgement) covers every
   roof and the ground. OpenStreetMap has 211 campus buildings, 173 of them named, but almost no
   heights; the lidar supplies those.
4. **Shake Mod already has the movement.** `modules/movement/csgo` reproduces the CS:GO server's
   movement at 128 tick, checked against traces from a real server. Shake Mod also has bhop, KZ
   and surf modes, ghost lobbies and dedicated servers. Nothing available for the web comes close.

## How it fits together

```mermaid
flowchart LR
  subgraph Base["Base geometry: whole campus"]
    L[USGS 3DEP lidar, 2023] --> B[Blockout generator]
    O[OpenStreetMap buildings] --> B
    I[FirstMap 2024 imagery] --> B
  end
  subgraph Capture["Capture: hero areas"]
    M[Three iPhones on a printed mount] --> H[Field hub: laptop and travel router]
    H -->|Tailscale| D[(Storage on mustang)]
  end
  subgraph Recon["Reconstruction"]
    D --> C[COLMAP: poses for the whole area]
    C --> K[Overlapping chunks]
    K --> G1[RTX 3060] & G2[RTX 3060] & G3[RTX 3070]
    G1 & G2 & G3 --> S[Splats with level of detail]
  end
  B --> SM[Shake Mod: UD campus map]
  B -->|collision| W[UDelaWhere 3D mode]
  S -->|visuals| W
  P[Orb panoramas with heading] -.->|later| W
```

### One coordinate frame

Everything is placed in UTM zone 18N metres (EPSG:32618), relative to one origin near the Green
that is recorded in `campus3d/frame.json`.

| Data source          | Arrives in                           | Conversion                   |
| -------------------- | ------------------------------------ | ---------------------------- |
| Lidar from USGS      | Web Mercator (EPSG:3857)             | Reprojected by the blockout  |
| Phone GPS and OSM    | WGS84 coordinates                    | Projected to UTM             |
| Shake Mod            | Source units, 1 unit ≈ 1 inch (z up) | Metres × 39.37               |
| three.js, in the web | Metres, y up                         | Axes swapped                 |
| COLMAP and splats    | Their own arbitrary frame            | Aligned with GPS, then lidar |

### Where things live

- **This plan and the research:** `docs/3d-campus-plan.md` and `docs/research/3d-campus.md`.
- **`campus3d/`** (new), the 3D pipeline:
  - `blockout/`: the generator, in Python run with uv. The Python version is pinned in
    `pyproject.toml`, with no `.python-version` file.
  - `mount/`: the OpenSCAD source, the STLs and the table of phone dimensions.
  - `hub/`: scripts for collecting captures in the field and syncing them.
  - `recon/`: the COLMAP and training scripts, and the container image.
- **Orb's changes** go in `orb/`: the compass heading (T10) and walk mode (T16).
- **The Shake Mod campus map is a generated output,** not committed anywhere. It holds
  OSM-derived geometry (ODbL), and Shake Mod's guardrails forbid third-party assets in its repo.
  The blockout writes it, and `SHAKE_KZ_MAPS=... make play` plays it from outside the repo. T20
  has to find a way for an experience file to reference such a map, since the launcher only
  finds project maps inside the repo.
- **Data stays out of git,** like `photos/`. Lidar, captures and splats live on mustang in one
  data folder, which T2 sets up. Where the web build's splat files are hosted is an open
  decision (D6).

## Licences

- **Shake Mod is GPL.** Its engine and `modules/movement/csgo` are GPL-2.0-or-later; `module.c`
  carries id Software's copyright. UDelaWhere declares no licence. Keeping the jump-around version
  inside Shake Mod keeps GPL code out of this repo. Bunny hopping in the web mode would need one
  of two things (D2): the team agrees to make the web client GPL, or someone writes the movement
  from its published descriptions.
- **Data:** OpenStreetMap needs ODbL attribution. USGS asks for acknowledgement. Delaware
  FirstMap imagery comes with a no-warranty disclaimer.
- **Tools:** COLMAP is BSD; gsplat and 3DTilesRendererJS are Apache-2.0; Spark and PlayCanvas
  `splat-transform` are MIT.
- **UD's marks:** any public release needs written approval from UD's Office of Communications
  and Marketing (T22).

## Phases and tasks

Each task is a GitLab issue (number in brackets) labelled `3d-campus` and assigned to Nate,
and #53 tracks them all. The dates are proposals for the team to adjust.

### Phase 0: groundwork (week of Oct 26)

| ID       | Task                            | Needs | Done when                                                                                                                  |
| -------- | ------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------- |
| T1 (#31) | Record the three GPU machines   | —     | A table of GPU model, VRAM, OS and free disk for each machine, and how it reaches mustang, is added to this plan           |
| T2 (#32) | Pull the campus geodata         | —     | Lidar cropped to the campus core, OSM buildings and 2024 imagery are on mustang in a set folder; point density is measured |
| T3 (#33) | Settle the team decisions D1–D6 | —     | Each decision below is recorded in `docs/decisions.md`                                                                     |

### Phase 1: blockout and movement, or "is it fun?" (Nov 2–15)

| ID       | Task                             | Needs | Done when                                                                                                                               |
| -------- | -------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| T4 (#34) | Blockout generator for the Green | T2    | A script writes the Green's terrain and buildings as GLB and as a Shake Mod map source, with building heights within 0.5 m of the lidar |
| T5 (#35) | Play the Green in Shake Mod      | T4    | The map compiles and loads with CS:GO movement; a playtest note covers feel, scale, compile time and world bounds                       |

### Phase 2: capture kit (Oct 26 – Nov 20, alongside phase 1)

| ID        | Task                                    | Needs | Done when                                                                                                                                 |
| --------- | --------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| T6 (#36)  | Research phone dimensions for the mount | —     | A table of body size, weight and camera and LiDAR positions for the 14, 15 and 18 Pro Max, from Apple's drawings, and the clamp choice    |
| T7 (#37)  | Design the three-phone mount            | T6    | Parametric OpenSCAD source and STLs are in `campus3d/mount/`, split into parts that fit the printer's bed                                 |
| T8 (#38)  | Print and fit-test the mount            | T7    | All three phones are held rigidly, no camera or LiDAR is blocked, and the actual angles are measured                                      |
| T9 (#39)  | Build the field hub                     | T1    | A test session goes from phone to laptop over the router, then to mustang over Tailscale, with no manual copying                          |
| T10 (#40) | Orb: record true-north heading          | —     | Each capture saves its heading and accuracy, outdoors heading matches a known landmark, and it merges **before the main GeoGuessr shoot** |
| T11 (#41) | Coverage check for the hub              | T9    | From a session's poses and GPS, a map of each phone's path, with blur, tracking loss and gaps flagged                                     |

### Phase 3: pilot (capture on the weekend of Nov 21–22; decisions by Dec 6)

| ID        | Task                         | Needs        | Done when                                                                                                                            |
| --------- | ---------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| T12 (#42) | Pilot capture of one area    | T8, T9       | About 50 × 50 m captured three ways (described below), with the data on mustang and a capture log                                    |
| T13 (#43) | Reconstruction v0 on mustang | T1, T2, T12  | COLMAP and splat training run end to end, and the three capture methods are compared on quality, minutes on site, GPU-hours and disk |
| T14 (#44) | Web 3D prototype             | T4, T13      | The pilot splat, aligned with the blockout, is walkable in the browser at 30 fps or more on a team laptop                            |
| T15 (#45) | Pilot review                 | T5, T13, T14 | Decisions are recorded on walk mode, mount angles, a 360 camera, station spacing and the capture protocol                            |

### Phase 4: production (December to March, gated by T15)

| ID        | Task                                   | Needs                    | Done when                                                                                                                                          |
| --------- | -------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| T16 (#46) | Orb walk mode (if T15 chooses it)      | T15                      | Orb records stills triggered by distance walked, with ARKit pose, LiDAR depth and GPS, exports COLMAP or nerfstudio format, and uploads to the hub |
| T17 (#47) | Training across the three machines     | T13                      | With one container image, an area is split into chunks, trained on separate machines and merged into one streamed splat                            |
| T18 (#48) | Capture and reconstruct the hero areas | T15, T17 (T16 if chosen) | Each hero area is a splat aligned with the blockout                                                                                                |
| T19 (#49) | 3D mode in UDelaWhere                  | T3, T14, T18             | A route in the app streams the hero areas, with desktop and phone controls, hosting settled and attribution shown                                  |
| T20 (#50) | UD campus experience in Shake Mod      | T3, T5                   | The blockout covers the campus core with landmark detail, spawn points and routes, playable in a ghost lobby on mustang                            |

### Phase 5: integration and release (April)

| ID        | Task                                          | Needs                        | Done when                                                                                                                                         |
| --------- | --------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| T21 (#51) | Place the GeoGuessr panoramas in 3D (stretch) | T10, T18                     | Each hero-area panorama is registered in the model, which opens up "movement between linked panoramas" (an open game mode in `docs/decisions.md`) |
| T22 (#52) | Release checks                                | before any public 3D release | Faces and number plates are blurred, UD has approved its marks, OSM and USGS are credited, and licences are reviewed                              |

### Order and gates

- **Phase 0 runs this week,** together with T6 and T10, the tasks that need nothing first.
- **Phases 1 and 2 run side by side.** The blockout needs no photos, and the capture kit needs no
  blockout.
- **Gate 1 is T5.** If hopping around a 1:1 Green isn't fun, rethink the scale or the idea before
  spending anything on capture.
- **Gate 2 is T15.** Nothing is bought and no walk-mode code is written until the pilot shows
  what the phones can do.
- **T10 goes first among the Orb changes.** Every panorama from the main shoot should carry a
  heading.

## Decisions needed (T3)

| ID  | Question                                                                  | Proposal                                                                                                       |
| --- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| D1  | Is the 3D campus part of the senior-design deliverable, and which output? | The web 3D mode is part of the project; the Shake Mod campus is Nate's side project built on the same blockout |
| D2  | May UDelaWhere include GPL code?                                          | No. The web mode walks without bunny hopping, and the bunny-hop version lives in Shake Mod                     |
| D3  | Which hero areas?                                                         | The Green and the Main Street frontage, plus one area the team picks                                           |
| D4  | Scale: 1:1 or scaled?                                                     | 1:1, unless T5 says otherwise. A CS jump clears about 1.45 m, and a kilometre takes 2.6 min at knife speed     |
| D5  | Purchases, and who pays                                                   | The items in the budget below; the 360 camera only if T15 asks for it                                          |
| D6  | Where the web build's splat files are hosted                              | Check UD GitLab's Pages size limit first; Supabase Storage is the fallback                                     |

## Capture kit

### The mount

- **Layout.** Three phones in portrait on one hub, facing left, forward and right. Start at ±60°
  of yaw with a 10° upward tilt; every angle is a parameter. The side phones see the facades
  with parallax as you walk. Because the mount is fixed, COLMAP can treat the three phones as one
  rig.
- **Holding the phones.** T6 found that no off-the-shelf clamp publishes its jaw height, and the
  18 Pro Max has only a 31 mm band clear of buttons on its edges. So the mount prints its own
  jaws: each phone stands on a shelf, gripped by a fixed jaw and a sliding one, both lined with
  TPU.
- **Handling.** The hub takes a monopod or handle (1/4"-20) and a lanyard. Loaded, the mount
  weighs about 1 kg, since the three phones alone are about 700 g.
- **Power and heat.** A slot under each phone takes a USB-C cable from a power bank in the
  backpack. The phones' backs stay open apart from a 30 mm spine, for airflow, because ARKit with
  the LiDAR on heats the phones.
- **Printing.** Every part fits a 220 × 220 mm bed. The design, STLs, hardware list and a
  collision check are in [`campus3d/mount/`](../campus3d/mount/README.md).

### The field hub

- **Network.** A travel router (about $40) in the backpack makes the local network. Don't rely on
  hotspot mode on the Asahi laptop's Wi-Fi.
- **Collection.** The laptop serves an SMB share, which the iPhone Files app can connect to, for
  the recorder apps. Later it also takes uploads from Orb's walk mode.
- **Sync.** A sync job sends sessions to mustang over Tailscale whenever mustang is reachable.
  Sessions stay on the laptop until their checksums match on mustang.
- **Not a live uplink.** Three phones produce roughly 15–25 MB/s, which is more than cellular or
  outdoor campus Wi-Fi will carry.

### The pilot (T12)

Capture one area of about 50 × 50 m three ways, the same day:

1. Orb panoramas every 3 m along one path.
2. The mount, with a recorder app on each phone that saves raw ARKit poses and depth. Stray
   Scanner is the first choice (free); Record3D and KIRI Engine Pro are fallbacks.
3. Optionally, a borrowed 360 camera walked along the same path.

### Capture protocol (first draft; T15 finalizes it)

- **When:** overcast mornings, on weekends or during breaks, for soft light and few people. Skip
  snow days. Captures from November to March are leaf-off, like the lidar.
- **How:** walk slowly, at about 1 m/s, in loops that end where they started. Overlap the routes
  at landmarks.
- **Log:** the time, weather, route, and anything odd.

## Reconstruction

- **mustang runs COLMAP 4.x over the whole area.** The global positions need every image in one
  place. The phones' ARKit poses are the starting guess.
- **Chunks** are about 50 × 50 m, with overlap. Each machine trains one: the 12 GB RTX 3060s take
  the larger chunks, and the 8 GB RTX 3070 takes smaller ones, or the COLMAP and depth jobs.
- **Trainer:** gsplat or LichtFeld Studio. Every machine runs the same container image; a Windows
  machine runs it through WSL2.
- **Collision for the splat areas comes from the blockout.** The voxel mesh from PlayCanvas
  `splat-transform` is used only to find walls the blockout is missing.
- **Output** is a streamed level-of-detail format, Spark's `.RAD` or PlayCanvas SOG; T14 picks
  one.
- **Rough cost, to be measured in T13:** about 40,000 m² is about 8 chunks, or about 40
  GPU-hours on 3060-class cards. That is scaled from the published campus scan and is a guess.

## Budget

| Item                                        | Cost                      | When                           |
| ------------------------------------------- | ------------------------- | ------------------------------ |
| Travel router                               | about $40                 | Phase 2                        |
| Three phone clamps with 1/4"-20 threads     | about $30                 | Phase 2, if T6 picks them      |
| Power bank and short cables                 | about $40, or one you own | Phase 2                        |
| Filament                                    | about $5–10               | Phase 2                        |
| Insta360 X5 (optional)                      | $549.99                   | Only if T15 asks for it        |
| World Labs Marble, Standard plan (optional) | $20 a month               | Only for a panorama experiment |

## Risks

| Risk                                                      | Effect                                              | What we do                                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Moving around the blockout isn't fun at 1:1               | The idea is weaker                                  | T5 tests it before any money is spent on capture                                                                |
| ARKit's position drifts on long walks                     | Chunks don't line up                                | Walk short loops; COLMAP refines the poses; GPS and the lidar anchor them                                       |
| People and cars                                           | Ghosts and floaters in splats                       | Shoot early in the morning; blur before release                                                                 |
| Weather and season                                        | Snow or hard shadows                                | Shoot on overcast days                                                                                          |
| Phones overheat or run flat                               | Lost sessions                                       | A power bank, airflow, breaks in the shade                                                                      |
| A 3060 turns out to be the 8 GB version                   | Smaller chunks                                      | T1 finds out; chunk size is a parameter                                                                         |
| The Asahi laptop has no CUDA, and WebGPU there is unknown | No training in the field; the viewer may need WebGL | Train on the desktops; keep a WebGL path                                                                        |
| Shake Mod can't take a 1.5 km map                         | The campus has to be split                          | Quake3e allows ±131,072 units (`qfiles.h`), about ±3.3 km at Source scale; T5 checks compile time and lightmaps |
| The 3D work crowds out the GeoGuessr game                 | Senior design slips                                 | Phase gates; the main photo shoot doesn't wait for 3D                                                           |
| AMD is buying World Labs                                  | Marble may change                                   | Use Marble only for optional experiments, and export everything                                                 |

## Later ideas (not tasks yet)

- **Depth "bubbles" at each GeoGuessr spot,** so players can lean around before guessing: DAP or
  DA360 depth through SPAG-4D, or Marble.
- **Hero-area meshes in the Shake Mod map.**
- **A compass in the game's 360 viewer,** using the heading from T10. Photo Sphere Viewer has a
  compass plugin.
- **Multiplayer in the web mode,** with Colyseus.
