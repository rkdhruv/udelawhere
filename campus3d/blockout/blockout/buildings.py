"""Buildings: OSM outlines, shifted onto the lidar, given a flat roof at the lidar's height, and
split into convex pieces that become brushes.
"""

import xml.etree.ElementTree as ET
from dataclasses import dataclass, field

import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon, box as shapely_box
from shapely.ops import unary_union

# Structures that are only a roof (canopies, covered walkways) would block paths if solid
SKIP_KINDS = {"roof", "carport", "construction", "ruins", "no"}


@dataclass
class Building:
    osm: str  # "way/123" or "relation/456"
    name: str
    kind: str
    outline: Polygon  # local metres
    tags: dict = field(default_factory=dict)
    ground: float = 0.0  # median ground around the outline
    base: float = 0.0  # lowest ground under the outline, where the brushes start
    roof: float = 0.0  # flat roof height
    points: int = 0  # roof points the height came from
    pieces: list = field(default_factory=list)  # convex polygons, local metres


def _tags(e):
    return {t.get("k"): t.get("v") for t in e.findall("tag")}


def read_osm(path, frame):
    """Every building in the OSM file, outlines in local metres."""
    root = ET.parse(path).getroot()
    ids, lons, lats = [], [], []
    for n in root.findall("node"):
        ids.append(n.get("id"))
        lons.append(float(n.get("lon")))
        lats.append(float(n.get("lat")))
    x, y = frame.lonlat_to_local(np.array(lons), np.array(lats))
    node = dict(zip(ids, zip(x.tolist(), y.tolist())))
    ways = {}
    for w in root.findall("way"):
        refs = [nd.get("ref") for nd in w.findall("nd")]
        if all(r in node for r in refs):
            ways[w.get("id")] = ([node[r] for r in refs], _tags(w))

    out = []
    for wid, (pts, tg) in ways.items():
        if "building" in tg and len(pts) >= 4 and pts[0] == pts[-1]:
            out.append(("way/" + wid, Polygon(pts), tg))
    for r in root.findall("relation"):
        tg = _tags(r)
        if "building" not in tg or tg.get("type") != "multipolygon":
            continue
        outers = [ways[m.get("ref")][0] for m in r.findall("member")
                  if m.get("type") == "way" and m.get("role") == "outer" and m.get("ref") in ways]
        inners = [ways[m.get("ref")][0] for m in r.findall("member")
                  if m.get("type") == "way" and m.get("role") == "inner" and m.get("ref") in ways]
        rings = [Polygon(p) for p in outers if len(p) >= 4 and p[0] == p[-1]]
        if not rings:
            continue
        shape = unary_union(rings).difference(unary_union([Polygon(p) for p in inners if len(p) >= 4]))
        out.append(("relation/" + r.get("id"), shape, tg))

    buildings = []
    for osm, shape, tg in out:
        if tg.get("building") in SKIP_KINDS:
            continue
        shape = shapely.make_valid(shape)
        polys = [shape] if isinstance(shape, Polygon) else [
            g for g in getattr(shape, "geoms", []) if isinstance(g, Polygon)]
        for i, p in enumerate(polys):
            if p.area > 4:
                buildings.append(Building(osm + (f"#{i}" if len(polys) > 1 else ""),
                                          tg.get("name", ""), tg.get("building"), p, tg))
    return buildings


def height_above_ground(pts, grid, cell=0.5):
    """A raster of the highest first return above the ground, and its origin, for align()."""
    x0, y0 = grid.x0, grid.y0
    ny, nx = (np.array(grid.z.shape) / cell).astype(int)
    first = pts["ret"] == 1
    j = ((pts["x"][first] - x0) / cell).astype(int)
    i = ((pts["y"][first] - y0) / cell).astype(int)
    ok = (i >= 0) & (i < ny) & (j >= 0) & (j < nx)
    h = pts["z"][first][ok] - grid.sample(pts["x"][first][ok], pts["y"][first][ok])
    top = np.full(ny * nx, -np.inf)
    np.maximum.at(top, i[ok] * nx + j[ok], h)
    return top.reshape(ny, nx), cell


def align(buildings, hag, x0, y0, cell, search=3.0, min_height=2.5):
    """The (iou, dx, dy) shift of the OSM outlines that best matches where the lidar sees
    something taller than min_height, searched in steps of the raster's cell over +-search
    metres. hag is the raster from height_above_ground, with its corner at (x0, y0)."""
    tall = hag > min_height
    ny, nx = tall.shape
    ys, xs = np.mgrid[0:ny, 0:nx]
    union = unary_union([b.outline for b in buildings])
    cx, cy = x0 + (xs + 0.5) * cell, y0 + (ys + 0.5) * cell
    inside = shapely.contains_xy(union, cx, cy)
    # score only near the outlines, where trees are few and walls are many
    near = shapely.contains_xy(union.buffer(search + 2.0).difference(union.buffer(-search - 2.0)),
                               cx, cy)
    tall &= near
    best = (-1.0, 0.0, 0.0)
    for dx in np.arange(-search, search + cell / 2, cell):
        for dy in np.arange(-search, search + cell / 2, cell):
            shifted = np.roll(np.roll(inside, int(round(dy / cell)), axis=0),
                              int(round(dx / cell)), axis=1)
            shifted &= near
            iou = (shifted & tall).sum() / max((shifted | tall).sum(), 1)
            if iou > best[0]:
                best = (float(iou), float(dx), float(dy))
    return best


def measure(b, pts_tree, pts, grid, shrink=1.0, roof_percentile=90):
    """Sets the building's ground, base and roof heights from the lidar."""
    ring = b.outline.buffer(4.0).difference(b.outline.buffer(1.0))
    rx, ry = _sample_points(ring, 1.0)
    rz = grid.sample(rx, ry) if len(rx) else np.array([0.0])
    b.ground = float(np.median(rz))
    ox, oy = _sample_points(b.outline, 1.0)
    under = grid.sample(ox, oy) if len(ox) else rz
    b.base = float(min(under.min(), rz.min()))
    core = b.outline.buffer(-shrink)
    if core.is_empty:
        core = b.outline
    x0, y0, x1, y1 = core.bounds
    idx = pts_tree(x0, y0, x1, y1)
    px, py, pz = pts["x"][idx], pts["y"][idx], pts["z"][idx]
    hit = shapely.contains_xy(core, px, py)
    roofz = pz[hit]
    b.points = int(hit.sum())
    b.roof = float(np.percentile(roofz, roof_percentile)) if b.points >= 20 else b.ground + 3.0


def _sample_points(geom, step):
    x0, y0, x1, y1 = geom.bounds
    xs = np.arange(x0 + step / 2, x1, step)
    ys = np.arange(y0 + step / 2, y1, step)
    if not len(xs) or not len(ys):
        c = geom.representative_point()
        return np.array([c.x]), np.array([c.y])
    gx, gy = np.meshgrid(xs, ys)
    gx, gy = gx.ravel(), gy.ravel()
    keep = shapely.contains_xy(geom, gx, gy)
    if not keep.any():
        c = geom.representative_point()
        return np.array([c.x]), np.array([c.y])
    return gx[keep], gy[keep]


def is_convex(poly, eps=1e-9):
    return poly.convex_hull.area - poly.area <= eps * max(poly.area, 1.0)


def convex_pieces(poly):
    """Splits a polygon (holes allowed) into convex pieces: a constrained Delaunay triangulation
    whose triangles are merged across shared edges while the result stays convex
    (Hertel-Mehlhorn). The pieces use only the polygon's own vertices."""
    if is_convex(poly) and not poly.interiors:
        return [poly]
    tris = [t for t in shapely.constrained_delaunay_triangles(poly).geoms if t.area > 1e-9]
    pieces = [list(t.exterior.coords)[:-1] for t in tris]

    def edges(p):
        return {frozenset((p[i], p[(i + 1) % len(p)])) for i in range(len(p))}

    merged = True
    while merged:
        merged = False
        # try the largest pieces first, so the pieces come out few and chunky
        order = sorted(range(len(pieces)), key=lambda k: -Polygon(pieces[k]).area)
        for a in order:
            ea = edges(pieces[a])
            for b in range(len(pieces)):
                if b == a or not (ea & edges(pieces[b])):
                    continue
                u = Polygon(pieces[a]).union(Polygon(pieces[b]))
                if isinstance(u, Polygon) and not u.interiors and is_convex(u):
                    pieces[a] = list(shapely.normalize(u.simplify(0)).exterior.coords)[:-1]
                    pieces.pop(b)
                    merged = True
                    break
            if merged:
                break
    return [Polygon(p) for p in pieces]


def snap(poly, unit):
    """The polygon with its vertices on a grid of unit metres, and collinear points removed."""
    def ring(coords):
        pts = np.round(np.asarray(coords) / unit) * unit
        return [tuple(p) for p in pts]
    p = Polygon(ring(poly.exterior.coords), [ring(r.coords) for r in poly.interiors])
    p = shapely.make_valid(p)
    if isinstance(p, MultiPolygon):
        p = max(p.geoms, key=lambda g: g.area)
    if not isinstance(p, Polygon):
        return None
    return p.simplify(0)


def clip_to(buildings, area):
    """Buildings cut to the area's rectangle; those outside it are dropped."""
    rect = shapely_box(*area)
    out = []
    for b in buildings:
        if not b.outline.intersects(rect):
            continue
        cut = b.outline.intersection(rect)
        if isinstance(cut, MultiPolygon):
            cut = max(cut.geoms, key=lambda g: g.area)
        if isinstance(cut, Polygon) and cut.area > 4:
            b.outline = cut
            out.append(b)
    return out


class PointIndex:
    """Finds the points in a rectangle quickly, by sorting them into square bins."""

    def __init__(self, x, y, bin_size=5.0):
        self.x0, self.y0, self.s = float(x.min()), float(y.min()), bin_size
        self.nx = int((x.max() - self.x0) / bin_size) + 1
        self.ny = int((y.max() - self.y0) / bin_size) + 1
        cell = self._cell(x, y)
        self.order = np.argsort(cell, kind="stable")
        self.start = np.searchsorted(cell[self.order], np.arange(self.nx * self.ny + 1))

    def _cell(self, x, y):
        i = np.clip(((y - self.y0) / self.s).astype(int), 0, self.ny - 1)
        j = np.clip(((x - self.x0) / self.s).astype(int), 0, self.nx - 1)
        return i * self.nx + j

    def __call__(self, x0, y0, x1, y1):
        j0, j1 = (np.clip(((np.array([x0, x1]) - self.x0) / self.s).astype(int), 0, self.nx - 1))
        i0, i1 = (np.clip(((np.array([y0, y1]) - self.y0) / self.s).astype(int), 0, self.ny - 1))
        parts = [self.order[self.start[i * self.nx + j0]:self.start[i * self.nx + j1 + 1]]
                 for i in range(i0, i1 + 1)]
        return np.concatenate(parts) if parts else np.array([], dtype=int)
