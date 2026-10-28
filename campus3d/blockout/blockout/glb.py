"""A GLB of the blockout for the web and Blender: glTF's axes (y up, metres), so x is east, y is
up and z is south. Each building is a node named after it, holding one mesh per convex piece,
so a physics engine can use the pieces as convex colliders as they are.
"""

import numpy as np
import trimesh

# local (x east, y north, z up) -> glTF (x east, y up, z south)
Z_UP_TO_Y_UP = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], dtype=float)
GROUND = (110, 140, 90, 255)
WALL = (190, 120, 100, 255)


def write(path, terrain_v, terrain_f, buildings):
    """terrain_v (n, 3) and terrain_f (m, 3) in local metres; buildings as from build.py, each
    with .name, .osm and .prisms, a list of (polygon [(x, y)], z0, z1) in metres."""
    scene = trimesh.Scene()
    ground = trimesh.Trimesh(terrain_v, terrain_f, process=False)
    ground.fix_normals()
    ground.visual.face_colors = GROUND
    scene.add_geometry(ground, node_name="terrain", geom_name="terrain",
                       transform=Z_UP_TO_Y_UP)
    for b in buildings:
        label = b.name or b.osm
        for k, (poly, z0, z1) in enumerate(b.prisms):
            mesh = convex_prism(poly, z0, z1)
            mesh.visual.face_colors = WALL
            node = f"{label} [{b.osm}] {k}"
            scene.add_geometry(mesh, node_name=node, geom_name=node, transform=Z_UP_TO_Y_UP)
    scene.export(path)


def convex_prism(poly, z0, z1):
    """A closed mesh over a convex polygon [(x, y)], counter-clockwise, from z0 to z1."""
    n = len(poly)
    xy = np.asarray(poly, dtype=float)
    v = np.vstack([np.column_stack([xy, np.full(n, z0)]), np.column_stack([xy, np.full(n, z1)])])
    fan = [(0, k, k + 1) for k in range(1, n - 1)]
    faces = [(a, c, b) for a, b, c in fan]  # bottom, facing down
    faces += [(a + n, b + n, c + n) for a, b, c in fan]  # top, facing up
    for k in range(n):
        j = (k + 1) % n
        faces += [(k, j, j + n), (k, j + n, k + n)]
    return trimesh.Trimesh(v, faces, process=False)
