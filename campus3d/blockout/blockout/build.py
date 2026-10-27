"""Builds one area's blockout from the data that fetch.py downloaded (plan task T4).

Writes, under OUT/<area>/:
  <area>.glb        terrain and buildings for the web and Blender (glb.py)
  preview.png       the lidar's heights beside the blockout's, from above (preview.py)
  q3/baseq3/...     a Quake 3 .map for Shake Mod, with its textures and shaders (q3map.py). With
                    the area's aerial photo (fetch), the ground and roofs wear it; with
                    panoramas, so do the walls they see (texture.py)
  report.json       every building's heights, the OSM-to-lidar shift and the counts
"""

import json
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import Delaunay
from shapely import affinity
from shapely.geometry import Polygon

from . import buildings as B
from . import glb, ground, panorama, preview, q3map, texture
from .frame import Frame, UNITS_PER_METRE

U = UNITS_PER_METRE
UNIT = 1 / U  # one Source unit in metres
TOLERANCE = 0.2  # metres the terrain may be off the 1 m ground grid
SMOOTH = 1.5  # metres of Gaussian smoothing on the ground grid
SINK = 1.0  # metres a building goes below its lowest ground, so no gap shows
SKY_HEADROOM = 40.0  # metres of air above the tallest roof
SPAWN_SPACING = 2.0  # metres between spawn points, so their hulls don't overlap


class Scene:
    """An area's terrain and buildings, ready to write out."""


def prepare(area, data_dir, log=print):
    """The area's terrain (a TIN in local metres, snapped to whole units) and buildings."""
    frame = Frame()
    box = frame.area(area)
    data = Path(data_dir).expanduser() / area
    pts = dict(np.load(data / "points.npz"))
    wide = (box[0] - 30, box[1] - 30, box[2] + 30, box[3] + 30)

    grid = ground.ground_grid(pts, wide, smooth=SMOOTH)
    tv, tf, terr = ground.tin(grid, box, tolerance=TOLERANCE)
    # snap the terrain's vertices to whole units, so both exports and every brush agree
    tv = np.round(tv * U) / U
    log(f"terrain: {len(tf)} triangles, {terr:.2f} m from the ground grid at most")

    blds = B.read_osm(data / "osm.xml", frame)
    hag, cell = B.height_above_ground(pts, grid)
    iou_before = B.align(blds, hag, grid.x0, grid.y0, cell, search=0)[0]
    iou, dx, dy = B.align(blds, hag, grid.x0, grid.y0, cell)
    for b in blds:
        b.outline = affinity.translate(b.outline, dx, dy)
    log(f"OSM outlines shifted {dx:+.1f} m east, {dy:+.1f} m north (IoU {iou_before:.2f} -> {iou:.2f})")
    blds = B.clip_to(blds, box)
    index = B.PointIndex(pts["x"], pts["y"])
    surface = _surface(tv, tf)
    for b in blds:
        B.measure(b, index, pts, grid)
        # the base must be under the terrain everywhere under the outline, not just the grid
        bx, by = B._sample_points(b.outline, 1.0)
        b.base = min(b.base, float(surface(bx, by).min()))
        _pieces(b)
    blds = [b for b in blds if b.prisms]
    log(f"buildings: {len(blds)}, as {sum(len(b.prisms) for b in blds)} convex pieces")
    sc = Scene()
    sc.__dict__.update(frame=frame, box=box, data=data, pts=pts, grid=grid, tv=tv, tf=tf, terr=terr,
                       blds=blds, surface=surface, shift=(dx, dy), iou=(iou_before, iou))
    return sc


def build(area, data_dir, out_dir, panoramas=None, spawn=None, log=print):
    """panoramas: a folder of Orb panoramas to paint the walls with; spawn: the name of one of
    them, to stand the spawns where it was taken, facing its centre."""
    sc = prepare(area, data_dir, log)
    frame, box, pts, grid, tv, tf, terr = sc.frame, sc.box, sc.pts, sc.grid, sc.tv, sc.tf, sc.terr
    blds, surface, (dx, dy), (iou_before, iou) = sc.blds, sc.surface, sc.shift, sc.iou
    out = Path(out_dir) / area
    out.mkdir(parents=True, exist_ok=True)

    glb.write(out / f"{area}.glb", tv, tf, blds)
    preview.write(out / "preview.png", box, pts, grid, blds)

    photos, ground_shader, roof_shader, ground_axes = [], "ground", "roof", None
    if (sc.data / "ortho.jpg").exists():
        tex, (gx0, gy1, mx, my) = texture.ground_texture(sc.data, box, f"{area}_ground")
        photos.append(tex)
        ground_shader = roof_shader = tex.name
        ground_axes = q3map.plan_axes(gx0, gy1, mx, my, U)
        log(f"ground and roofs: the aerial photo, {tex.image.size[0]} x {tex.image.size[1]} pixels")
    panos, used, walls_tex = [], [], {}
    if panoramas:
        panos = panorama.load_all(panoramas, frame, surface, box)
        used = [q for q in panos if panorama.sky_fraction(q) > 0.05]
        log(f"panoramas: {len(panos)} near the area, {len(used)} outdoors: {[q.name for q in used]}")
        walls = texture.outside_walls(blds, surface)
        segs = np.array([[w.a, w.b] for w in walls])
        roofs = np.array([w.z1 for w in walls])
        walls_tex = texture.bake_walls(walls, used, segs, roofs, log=log)
        photos += [t for t, _ in walls_tex.values()]
        log(f"walls: {len(walls_tex)} of {len(walls)} outside walls painted from the panoramas")

    brushes = [q3map.terrain_prism(np.round(tv[t] * U), shader=ground_shader, axes=ground_axes)
               for t in tf]
    for i, b in enumerate(blds):
        for j, (poly, z0, z1) in enumerate(b.prisms):
            ring = np.round(np.asarray(poly) * U)
            zu0, zu1 = round(z0 * U), round(z1 * U)
            sides = {}
            for k in range(len(ring)):
                if (i, j, k) in walls_tex:
                    tex, _ = walls_tex[(i, j, k)]
                    a, c = ring[k], ring[(k + 1) % len(ring)]
                    sides[k] = (tex.name, q3map.wall_axes(a, c, zu1, float(np.hypot(*(c - a))),
                                                          zu1 - zu0, *tex.image.size))
            brushes.append(q3map.prism(ring, zu0, zu1, top=roof_shader, top_axes=ground_axes,
                                       sides=sides))
    top = max(b.roof for b in blds) + SKY_HEADROOM
    lo = (round(box[0] * U), round(box[1] * U), round((tv[:, 2].min() - 2) * U))
    hi = (round(box[2] * U), round(box[3] * U), round(top * U))
    brushes += q3map.sky_box(lo, hi)
    if spawn:
        at = next((q for q in panos if q.name == spawn), None)
        if at is None:
            raise SystemExit(f"no panorama called {spawn} near the area")
        # the panorama's heading is from true north; the map's yaw is counterclockwise from east
        yaw = round((90 - (at.heading + at.north_offset)) % 360)
        spawns = _spawns(blds, surface, tv, centre=(at.x, at.y), angle=yaw)
    else:
        spawns = _spawns(blds, surface, tv)
    name = f"ud_{area}"
    path = q3map.write(out / "q3", name, brushes, spawns,
                       f"UD campus blockout: {area}. Map data (c) OpenStreetMap contributors, "
                       "lidar USGS 3DEP, aerial imagery State of Delaware and Sanborn",
                       photos=photos)
    log(f"map: {path} ({len(brushes)} brushes, {len(spawns)} spawns)")

    report = {
        "area": area,
        "box_local_m": box,
        "osm_shift_m": [dx, dy],
        "osm_iou": [round(iou_before, 3), round(iou, 3)],
        "terrain": {"triangles": int(len(tf)), "max_error_m": round(terr, 3),
                    "z_range_m": [float(tv[:, 2].min()), float(tv[:, 2].max())]},
        "brushes": len(brushes),
        "panoramas": [{"name": q.name, "x": round(q.x, 1), "y": round(q.y, 1),
                       "heading": round(q.heading, 1), "gps_accuracy_m": q.accuracy,
                       "painted_walls": q in used} for q in panos],
        "painted_walls": len(walls_tex),
        "buildings": [
            {"name": b.name, "osm": b.osm, "kind": b.kind, "area_m2": round(b.outline.area, 1),
             "ground_m": round(b.ground, 2), "base_m": round(b.base, 2),
             "roof_m": round(b.roof, 2), "height_m": round(b.roof - b.ground, 2),
             "roof_points": b.points, "pieces": len(b.prisms)}
            for b in sorted(blds, key=lambda b: (b.name == "", b.name, b.osm))
        ],
    }
    (out / "report.json").write_text(json.dumps(report, indent=1) + "\n")
    return out


def _pieces(b):
    """Sets b.prisms: the outline, simplified and snapped to whole units, in convex pieces from
    the base to the roof (metres)."""
    shape = b.outline.simplify(0.3, preserve_topology=True)
    shape = B.snap(shape, UNIT)
    b.prisms = []
    if shape is None or shape.area < 4:
        return
    z0 = np.floor((b.base - SINK) * U) / U
    z1 = np.round(b.roof * U) / U
    for piece in B.convex_pieces(shape):
        ring = list(piece.exterior.coords)[:-1]
        if Polygon(ring).area < 0.05 or len(ring) < 3:
            continue
        if not Polygon(ring).exterior.is_ccw:
            ring.reverse()
        b.prisms.append((ring, float(z0), float(z1)))


def _surface(tv, tf):
    """The terrain's height at points (x, y), from its triangles."""
    tri = Delaunay(tv[:, :2])

    def height(x, y):
        p = np.column_stack([np.atleast_1d(x), np.atleast_1d(y)])
        s = tri.find_simplex(p)
        s = np.where(s < 0, tri.find_simplex(p, bruteforce=True), s)
        T = tri.transform[s]
        b2 = np.einsum("nij,nj->ni", T[:, :2], p - T[:, 2])
        bary = np.column_stack([b2, 1 - b2.sum(axis=1)])
        return (tv[tri.simplices[s], 2] * bary).sum(axis=1)

    return height


def _spawns(blds, surface, tv, count=8, centre=(0.0, 0.0), angle=90):
    """Spawn points on open ground around centre (the origin by default), on rings of
    SPAWN_SPACING, facing angle (degrees counterclockwise from east; 90 is north).
    Each stands 2 units above the highest terrain under its hull: at the hull's corners, or at a
    terrain vertex inside it."""
    taken = shapely.union_all([b.outline.buffer(1.0) for b in blds])
    spawns, r = [], 0
    while len(spawns) < count and r < 60:
        for k in range(max(1, 6 * r)):
            a = 2 * np.pi * k / max(1, 6 * r)
            x = centre[0] + r * SPAWN_SPACING * np.cos(a)
            y = centre[1] + r * SPAWN_SPACING * np.sin(a)
            if taken.contains(shapely.Point(x, y).buffer(0.6)):
                continue
            h = 16 * UNIT
            z = surface(np.array([x - h, x + h, x - h, x + h]), np.array([y - h, y - h, y + h, y + h])).max()
            under = (np.abs(tv[:, 0] - x) <= h) & (np.abs(tv[:, 1] - y) <= h)
            z = max(z, tv[under, 2].max()) if under.any() else z
            spawns.append(((round(x * U), round(y * U), int(np.ceil(z * U)) + 2), angle))
            if len(spawns) == count:
                break
        r += 1
    return spawns
