"""Checks a compiled area against its sources, reading the BSP itself (Quake 3 IBSP version 46):

1. The world declares the Source lineage and has its spawns, and q3map2 kept every brush.
2. Each spawn's standing hull (32 x 32 x 72 units, origin at the feet, lifted 1 unit as Shake
   Mod lifts a Source-lineage spawn) overlaps no solid brush. A box overlaps a brush unless one
   of the brush's planes has the whole box in front of it; q3map2 adds the axial bevel planes
   that make this test exact, as the engine's collision relies on.
3. For the checked buildings, the roof height in the BSP is within 0.5 m of the lidar's: the
   90th percentile of the returns inside the outline, measured again here (plan task T4).
"""

import json
import re
import struct
from pathlib import Path

import numpy as np
import shapely

from .frame import UNITS_PER_METRE as U

LUMPS = 17
CONTENTS_SOLID = 1
HULL = ((-16, -16, 0), (16, 16, 72))
SPAWN_LIFT = 1
CHECKED = ["Memorial Hall", "Morris Library", "Gore Hall", "Smith Hall", "Evans Hall", "Wolf Hall"]
HEIGHT_TOLERANCE = 0.5  # metres


def read_bsp(path):
    data = Path(path).read_bytes()
    ident, version = struct.unpack_from("<4si", data, 0)
    lumps = struct.unpack_from(f"<{2 * LUMPS}i", data, 8)

    def lump(i):
        off, size = lumps[2 * i], lumps[2 * i + 1]
        return data[off:off + size]

    shaders = [struct.unpack_from("<64sii", lump(1), k * 72) for k in range(len(lump(1)) // 72)]
    planes = np.frombuffer(lump(2), dtype="<f4").reshape(-1, 4)
    brushes = np.frombuffer(lump(8), dtype="<i4").reshape(-1, 3)
    sides = np.frombuffer(lump(9), dtype="<i4").reshape(-1, 2)
    text = lump(0).rstrip(b"\0").decode("latin-1")
    entities = [dict(re.findall(r'"([^"]*)"\s+"([^"]*)"', block))
                for block in re.findall(r"\{([^{}]*)\}", text)]
    return {"ident": ident, "version": version, "shaders": shaders, "planes": planes,
            "brushes": brushes, "sides": sides, "entities": entities}


def solid_brush_planes(bsp):
    """(planes, shader name) of each solid brush."""
    out = []
    for first, n, shader in bsp["brushes"]:
        name, _, contents = bsp["shaders"][shader]
        if contents & CONTENTS_SOLID:
            out.append((bsp["planes"][bsp["sides"][first:first + n, 0]],
                        name.rstrip(b"\0").decode("latin-1")))
    return out


def box_hits(lo, hi, planes):
    """Whether the box lo..hi overlaps the convex brush bounded by planes (n, d)."""
    n, d = planes[:, :3], planes[:, 3]
    # the corner of the box furthest behind each plane
    corner = np.where(n > 0, lo, hi)
    return bool(np.all((corner * n).sum(axis=1) < d - 0.01))


def check(area, data_dir, out_dir, log=print):
    out = Path(out_dir) / area
    name = f"ud_{area}"
    bsp = read_bsp(out / "q3" / "baseq3" / "maps" / f"{name}.bsp")
    report = json.loads((out / "report.json").read_text())
    failures = []

    world = bsp["entities"][0]
    spawns = [e for e in bsp["entities"] if e.get("classname") == "info_player_counterterrorist"]
    ok1 = (bsp["ident"] == b"IBSP" and bsp["version"] == 46
           and world.get("sm_map_lineage") == "source" and spawns
           and len(bsp["brushes"]) >= report["brushes"])
    log(f"1. {bsp['ident'].decode()} v{bsp['version']}, lineage {world.get('sm_map_lineage')}, "
        f"{len(spawns)} spawns, {len(bsp['brushes'])} brushes for {report['brushes']} written: "
        + ("ok" if ok1 else "FAIL"))
    if not ok1:
        failures.append(1)

    solids = solid_brush_planes(bsp)
    stuck = []
    for e in spawns:
        o = np.array([float(v) for v in e["origin"].split()]) + (0, 0, SPAWN_LIFT)
        lo, hi = o + HULL[0], o + HULL[1]
        if any(box_hits(lo, hi, p) for p, _ in solids):
            stuck.append(e["origin"])
    log(f"2. spawn hulls clear of {len(solids)} solid brushes: "
        + ("ok" if not stuck else f"FAIL, stuck at {stuck}"))
    if stuck:
        failures.append(2)

    pts = dict(np.load(Path(data_dir).expanduser() / area / "points.npz"))
    by_name = {b["name"]: b for b in report["buildings"]}
    # the Green's landmarks where the area has them, else the area's six largest named buildings
    names = [n for n in CHECKED if n in by_name] or [
        b["name"] for b in sorted(report["buildings"], key=lambda b: -b["area_m2"]) if b["name"]][:6]
    rows = []
    for bname in names:
        b = by_name.get(bname)
        if not b:
            continue
        outline = _outline(out, b["osm"])
        core = outline.buffer(-1.0)
        hit = shapely.contains_xy(core, pts["x"], pts["y"])
        lidar = float(np.percentile(pts["z"][hit], 90))
        roof = _bsp_roof(solids, outline) / U
        rows.append((bname, roof, lidar))
    worst = max((abs(r - l) for _, r, l in rows), default=0.0)
    for bname, roof, lidar in rows:
        log(f"   {bname:16s} BSP roof {roof:6.2f} m, lidar {lidar:6.2f} m, off {roof - lidar:+.2f}")
    ok3 = rows and worst <= HEIGHT_TOLERANCE
    log(f"3. {len(rows)} checked roofs within {HEIGHT_TOLERANCE} m of the lidar: "
        + ("ok" if ok3 else f"FAIL, worst {worst:.2f} m"))
    if not ok3:
        failures.append(3)
    return not failures


def _outline(out, osm):
    """The building's outline as the GLB has it (its pieces' union), in local metres."""
    import trimesh
    scene = trimesh.load(out / f"{out.name}.glb")
    polys = []
    for node, geom in scene.graph.to_flattened().items():
        if f"[{osm}]" in node:
            mesh = scene.geometry[geom["geometry"]]
            v = trimesh.transform_points(mesh.vertices, geom["transform"])  # x east, y up, z south
            polys.append(shapely.MultiPoint(np.column_stack([v[:, 0], -v[:, 2]])).convex_hull)
    return shapely.union_all(polys)


def _bsp_roof(solids, outline):
    """The highest top of a solid brush, not sky, that covers a point inside the outline, in
    units: a brush covers the point when it is behind every one of its vertical planes."""
    p = outline.representative_point()
    xy = np.array([p.x * U, p.y * U])
    best = -np.inf
    for planes, shader in solids:
        if "sky" in shader:
            continue
        n, d = planes[:, :3], planes[:, 3]
        walls, tops = np.abs(n[:, 2]) < 1e-6, n[:, 2] > 0.999
        if tops.any() and np.all(n[walls, :2] @ xy <= d[walls] + 1e-3):
            best = max(best, float(d[tops].max()))
    return best
