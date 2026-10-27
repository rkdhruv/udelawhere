# Blockout generator

Turns the state's 2023 lidar and OpenStreetMap into simple, clean geometry of an area of campus:
terrain and flat-roofed buildings that a player can walk, jump and bunny hop on (task T4 in
[the plan](../../docs/3d-campus-plan.md)). Each area comes out two ways:

- a **GLB** for the web and Blender (metres, y up), with each building's convex pieces as
  separate meshes, ready to use as colliders;
- a **Quake 3 map** for Shake Mod (Source units, z up), compiled with q3map2 and packed as a pk3.

![The Green: lidar height above ground on the left, the blockout on the right](preview-green.png)

The Green, from above: the lidar's height above ground on the left, the blockout's on the right.
Lidar: USGS 3DEP. Building outlines © OpenStreetMap contributors.

## Setup

You need [uv](https://docs.astral.sh/uv/) and, for the Shake Mod map, podman.

```sh
cd campus3d/blockout
uv sync
podman build -t udcampus-q3map2 -f q3map2.Containerfile .   # q3map2, about 3 minutes
```

## Use

```sh
uv run blockout fetch green     # OSM, lidar and the 2024 aerial photo, into the data folder
uv run blockout build green     # out/green/: green.glb, preview.png, report.json, the .map
uv run blockout compile green   # q3map2, then out/green/zz-ud_green.pk3
uv run blockout check green     # the compiled map against the lidar
uv run pytest
```

With real imagery: the aerial photo (from `fetch`) always goes on the ground and roofs, and Orb
panoramas paint the walls they see. `--spawn` stands the spawns where one of them was taken:

```sh
uv run blockout build south_academy --panoramas ~/tmp/campus3d-data/panoramas/2026-10-27 \
  --spawn niche-south-academy
```

Areas are rectangles in `campus3d/frame.json`, in metres from the frame's origin. The data folder
is `$CAMPUS3D_DATA`, or `~/tmp/campus3d-data` until T2 settles where data lives on mustang.

To play an area in Shake Mod, from `~/code/shake-mod` (this opens the game):

```sh
SHAKE_KZ_MAPS=~/code/udelawhere/campus3d/blockout/out/green make play MAP=ud_green
```

A map name with no prefix plays under the csgo-kz ruleset. Add `RULESET=csgo-surf` for surf
mode.

`check` reads the compiled BSP and tests three things:

1. The map declares Shake Mod's Source lineage, has its spawns, and q3map2 kept every brush.
2. Every spawn's standing hull (32 × 32 × 72 units) is clear of solid brushes.
3. On six named buildings, the roof in the BSP is within 0.5 m of the lidar.

It measures the lidar the same way `build` does, so it tests the chain (the OSM shift, units, the
map and the compile), not whether that is the right way to measure a roof. `preview.png` is for
that: misplaced or mis-sized buildings show up side by side.

## How it works

- **Frame.** UTM 18N metres around the origin in `campus3d/frame.json`, z up, heights relative to
  36 m NAVD88, the ground in the middle of the North Green.
- **Lidar.** USGS 3DEP `DE_Statewide_B23` (spring 2023), read straight from its Entwine Point
  Tiles on AWS (`ept.py`), so PDAL isn't needed. Over the Green it has 14.7 points/m² (11.5 first
  returns/m²). Buildings aren't classified in it; only ground is.
- **Ground** (`ground.py`). A 1 m grid of the ground returns, with gaps (under buildings) filled
  from the nearest ground and lightly smoothed. It is then simplified to a triangulated irregular
  network that stays within 0.2 m of the grid wherever the grid had ground returns. Neighbouring
  triangles share their vertices exactly, so the terrain has no cracks or steps.
- **Buildings** (`buildings.py`).
  - OSM outlines are shifted onto the lidar. The shift that best matches where the lidar sees
    something tall near the outlines is found by search. On the Green it is 0.5 m east and 1.0 m
    south, about the NAD83/WGS84 difference.
  - Each roof is flat, at the 90th percentile of the returns inside the outline shrunk by 1 m.
  - Each building goes 1 m below its lowest ground, so no gap shows on a slope.
  - Outlines are simplified by 0.3 m, snapped to whole units, and split into convex pieces: a
    constrained triangulation, merged back while the pieces stay convex.
  - Roof-only structures (`building=roof`, carports) are left out, so covered walkways stay open.
- **Shake Mod map** (`q3map.py`).
  - Every plane point is a whole Source unit. Terrain triangles become prism brushes and
    building pieces become vertical prisms, all detail brushes.
  - A box of sky brushes seals the area, so the map can't leak, and players can't leave the
    area.
  - The worldspawn declares `sm_map_lineage source`, so Shake Mod's world module runs it the way
    it runs converted CS:GO maps. Spawns are `info_player_counterterrorist`, at the feet, on open
    ground near the origin.
  - Textures and shaders are generated (`udcampus/*`), so the map holds no third-party asset.
  - The tiles show a 1 m grid, which helps judge scale and speed.
- **Textures from real imagery** (`imagery.py`, `panorama.py`, `texture.py`).
  - The ground and roofs wear Delaware's 2024 aerial photo (0.15 m a pixel), as one image
    mapped by plan position, so it has no seams.
  - Orb writes each panorama's compass heading (GPano `PoseHeadingDegrees`) beside its GPS, so a
    panorama can be placed in the frame. Its camera stands 1.5 m above the ground there; grid
    north is corrected to true north. Panoramas that see almost no sky (indoors) are left out.
  - Each outside wall within 70 m of a panorama that sees it gets its own texture, 8 cm a texel:
    every texel is a point on the wall, coloured from the panorama that sees it nearest and most
    head on, unless another building stands in the way. Texels that only see sky (where the
    flat roof stands above the real eave) or nothing take the wall's average colour. A wall
    seen on less than a quarter of it keeps the placeholder brick.
  - Faces carry Valve 220 texture axes, which place each image exactly; q3map2 read them back
    within a millionth of the image. Photo textures are drawn at full brightness, since they
    already hold the light.
  - The GPS and compass put a panorama within a few metres and degrees (an overlay of the
    blockout's outlines on the niche panorama lines up within a few degrees). Seen from where it
    was taken, a wall looks like the photograph; walking away, the differences between the
    blockout and the real building show as stretching.
- **Compile** (`compile.py`). The BSP and light stages of Shake Mod's own `compile.sh`, in
  `q3map2.Containerfile`'s image, at the q3map2 commit Shake Mod pins. That image builds on arm64
  as well as amd64; Shake Mod's own image is amd64 only.

## The Green, 2026-10-26

| What                         | Result                                                  |
| ---------------------------- | ------------------------------------------------------- |
| Area                         | 460 × 650 m (x −230 to 230, y −290 to 360)              |
| Terrain                      | 6,242 triangles, within 0.2 m of the ground grid        |
| Buildings                    | 76, as 408 convex pieces                                |
| Map                          | 6,656 brushes; BSP stage 1 s, light 37 s on the laptop  |
| Files                        | 0.4 MB GLB, 3.7 MB pk3 (16.4 MB BSP with its lightmaps) |
| `check`: spawns clear        | 8 of 8                                                  |
| `check`: roofs against lidar | 6 of 6 within 0.01 m                                    |
| Whole run (build, compile)   | about 45 s                                              |

## South Academy Street, 2026-10-27

The area around the niche (`south_academy`, 365 × 264 m) with the October 27 panoramas: 1,404
terrain triangles and 34 buildings (1,544 brushes), the aerial photo on the ground and roofs, and
39 walls painted from 6 outdoor panoramas. The spawns stand at the niche, facing its panorama's
centre. It compiles in about 10 s, and `check` passes.

## Not modelled yet

- Roof shapes: every roof is flat at its 90th percentile, so a pitched roof is a block as tall as
  most of its ridge.
- Trees, lamp posts, fences, benches, stairs and low walls. Curbs and steps are smoothed into the
  terrain.
- Buildings missing from OSM, or built after spring 2023.
- Building interiors and archways: every building is solid.
- Trees and people in the panoramas, which end up painted on walls, and the walls no panorama
  sees, which keep the placeholder.
- A sky from the panoramas: the sky is still plain.

## Data and licences

The outputs contain OpenStreetMap data (ODbL 1.0: credit "© OpenStreetMap contributors"), USGS
3DEP lidar (public domain; please acknowledge the USGS), Delaware's 2024 aerial imagery (State of
Delaware and Sanborn Map Company, provided as is) and, when painted, the team's panoramas. The
map's message line says so. Outputs aren't committed here: data stays out of git. Don't commit
them to Shake Mod either: its
guardrails forbid third-party assets there, and OSM-derived geometry counts as one.
