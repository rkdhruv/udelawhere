from pathlib import Path

import numpy as np

from blockout import q3map, texture
from blockout.panorama import Panorama


def _pano(heading, north_offset=0.0):
    p = Panorama(Path("x.jpg"), "x", 0.0, 0.0, heading, None, x=0.0, y=0.0, z=1.5)
    p.north_offset = north_offset
    return p


def test_panorama_centre_faces_its_heading_and_longitude_grows_clockwise():
    p = _pano(heading=90.0)  # the centre faces east
    u, v = p.uv(np.array([[10, 0, 1.5], [0, 10, 1.5], [0, -10, 1.5], [10, 0, 11.5]]))
    assert np.allclose(u, [0.5, 0.25, 0.75, 0.5])  # east, north (to the left), south (right)
    assert np.allclose(v[:3], 0.5)  # the horizon
    assert np.isclose(v[3], 0.25)  # 45 degrees up


def test_panorama_corrects_grid_north_to_true_north():
    # true north lies 1 degree clockwise of grid north: a point due grid-north is at true
    # bearing -1, one 360th of the image left of a panorama facing true north
    p = _pano(heading=0.0, north_offset=1.0)
    u, _ = p.uv(np.array([[0, 10, 1.5]]))
    assert np.isclose(u[0], 0.5 - 1 / 360)


def _texel(axes, point):
    u, us, v, vs, su, sv = axes
    return np.dot(point, u) / su + us, np.dot(point, v) / sv + vs


def test_plan_axes_put_the_image_corner_and_pixels_on_the_plan():
    axes = q3map.plan_axes(10.0, 50.0, 0.25, 0.5, units_per_metre=40.0)
    assert np.allclose(_texel(axes, (400, 2000, 7)), (0, 0))  # (10 m, 50 m): the top-left corner
    assert np.allclose(_texel(axes, (410, 1980, -3)), (1, 1))  # 0.25 m east, 0.5 m south


def test_wall_axes_run_along_the_wall_from_its_top():
    axes = q3map.wall_axes((100, 0), (100, 300), 500, 300, 200, 512, 256)
    assert np.allclose(_texel(axes, (100, 0, 500)), (0, 0))  # a, at the top
    assert np.allclose(_texel(axes, (100, 300, 300)), (512, 256))  # b, at the bottom


def test_a_wall_in_front_hides_what_is_below_its_roof_line():
    cam = np.array([0.0, 0.0, 1.5])
    targets = np.array([[10.0, 0.0], [10.0, 5.0]])
    segs = np.array([[[5.0, -1.0], [5.0, 1.0]]])  # a wall halfway along the first ray
    occ = texture._occlusion_heights(cam, targets, segs, np.array([4.0]), np.array([False]))
    # the ray to height z crosses x = 5 at 1.5 + (z - 1.5) / 2, so roof 4 hides z <= 6.5
    assert np.isclose(occ[0], 6.5)
    assert occ[1] == -np.inf  # the second ray misses the wall
