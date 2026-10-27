import numpy as np
import shapely
from shapely.geometry import Polygon

from blockout import buildings as B
from blockout import ground, q3map
from blockout.check import box_hits


def test_convex_pieces_cover_an_l_shape_with_convex_pieces():
    shape = Polygon([(0, 0), (10, 0), (10, 4), (4, 4), (4, 10), (0, 10)])
    pieces = B.convex_pieces(shape)
    assert len(pieces) == 2
    assert all(B.is_convex(p) for p in pieces)
    assert abs(shapely.union_all(pieces).area - shape.area) < 1e-9


def test_convex_pieces_keep_a_courtyard_open():
    shape = Polygon([(0, 0), (10, 0), (10, 10), (0, 10)], [[(3, 3), (7, 3), (7, 7), (3, 7)]])
    pieces = B.convex_pieces(shape)
    assert all(B.is_convex(p) for p in pieces)
    assert abs(sum(p.area for p in pieces) - shape.area) < 1e-9
    assert not any(p.contains(shapely.Point(5, 5)) for p in pieces)


def test_snap_puts_vertices_on_the_grid():
    unit = 0.0254
    p = B.snap(Polygon([(0.01, 0.02), (1.003, 0.0), (1.0, 1.011), (0.0, 0.999)]), unit)
    coords = np.asarray(p.exterior.coords) / unit
    assert np.allclose(coords, np.round(coords))


def _planes(brush):
    """(normal, distance) of each side, computed from its text as q3map2 would."""
    out = []
    for line in brush.lines():
        nums = line.replace("(", " ").replace(")", " ").split()
        p0, p1, p2 = (np.array(list(map(float, nums[k:k + 3]))) for k in (0, 3, 6))
        n = np.cross(p2 - p0, p1 - p0)
        n /= np.linalg.norm(n)
        out.append((n, float(n @ p0)))
    return out


def test_prism_planes_point_out_of_the_brush():
    brush = q3map.prism([(0, 0), (64, 0), (64, 32), (0, 32)], 0, 100)
    centre = np.array([32, 16, 50])
    for n, d in _planes(brush):
        assert n @ centre < d  # the centre is behind every plane


def test_terrain_prism_planes_point_out_of_the_brush():
    brush = q3map.terrain_prism([(0, 0, 10), (100, 0, 30), (0, 100, 20)])
    centre = np.array([25, 25, 5])
    for n, d in _planes(brush):
        assert n @ centre < d


def test_box_hits_uses_every_plane():
    planes = np.array([[1, 0, 0, 10], [-1, 0, 0, 0], [0, 1, 0, 10], [0, -1, 0, 0],
                       [0, 0, 1, 10], [0, 0, -1, 0]], dtype=float)
    assert box_hits(np.array([5, 5, 5]), np.array([6, 6, 6]), planes)
    assert not box_hits(np.array([11, 5, 5]), np.array([12, 6, 6]), planes)
    # touching a face is not overlapping
    assert not box_hits(np.array([0, 0, 10]), np.array([5, 5, 20]), planes)


def test_tin_stays_within_tolerance_of_a_tilted_bumpy_grid():
    ys, xs = np.mgrid[0:60, 0:80]
    z = 0.05 * xs + 0.5 * np.exp(-((xs - 40) ** 2 + (ys - 30) ** 2) / 50.0)
    grid = ground.Grid(z.astype(float), 0.0, 0.0, np.zeros_like(z, dtype=bool))
    v, t, err = ground.tin(grid, (0, 0, 80, 60), tolerance=0.05)
    assert err <= 0.05
    assert len(t) < 0.1 * z.size  # far fewer triangles than cells
