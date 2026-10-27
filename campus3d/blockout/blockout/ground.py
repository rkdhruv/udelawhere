"""The ground: a 1 m height grid from the lidar's ground returns, simplified to a triangulated
irregular network (TIN) whose surface stays within a set error of the grid.

Neighbouring triangles share their vertices exactly, so the terrain brushes built from them meet
without cracks or steps. Cells with no ground return (under buildings, mostly) are filled from
the nearest cells that have one.
"""

import numpy as np
from scipy import ndimage
from scipy.spatial import Delaunay

CELL = 1.0  # metres


class Grid:
    """Heights on cell centres: z[i, j] at x = x0 + (j + 0.5) * CELL, y = y0 + (i + 0.5) * CELL."""

    def __init__(self, z, x0, y0, filled):
        self.z, self.x0, self.y0, self.filled = z, x0, y0, filled

    def xy(self):
        ny, nx = self.z.shape
        xs = self.x0 + (np.arange(nx) + 0.5) * CELL
        ys = self.y0 + (np.arange(ny) + 0.5) * CELL
        return np.meshgrid(xs, ys)

    def sample(self, x, y):
        """Bilinear height at points (x, y)."""
        fx = (np.asarray(x) - self.x0) / CELL - 0.5
        fy = (np.asarray(y) - self.y0) / CELL - 0.5
        return ndimage.map_coordinates(self.z, [fy, fx], order=1, mode="nearest")


def ground_grid(pts, box, smooth=1.0):
    """The ground grid over box from the points' ground class (2), filled and lightly smoothed."""
    x0, y0, x1, y1 = box
    nx, ny = int(np.ceil((x1 - x0) / CELL)), int(np.ceil((y1 - y0) / CELL))
    g = pts["cls"] == 2
    j = ((pts["x"][g] - x0) / CELL).astype(int)
    i = ((pts["y"][g] - y0) / CELL).astype(int)
    ok = (i >= 0) & (i < ny) & (j >= 0) & (j < nx)
    idx = i[ok] * nx + j[ok]
    total = np.bincount(idx, weights=pts["z"][g][ok], minlength=nx * ny)
    count = np.bincount(idx, minlength=nx * ny)
    has = (count > 0).reshape(ny, nx)
    z = np.where(count > 0, total / np.maximum(count, 1), 0).reshape(ny, nx)
    # nearest ground cell for each empty one
    _, (ii, jj) = ndimage.distance_transform_edt(~has, return_indices=True)
    z = z[ii, jj]
    if smooth:
        z = ndimage.gaussian_filter(z, smooth, mode="nearest")
    return Grid(z, x0, y0, ~has)


def tin(grid, box, tolerance=0.15, edge_step=20.0, max_rounds=60):
    """Vertices (n, 3) and triangles (m, 3) of a TIN within tolerance metres of the grid, where
    the grid has ground returns: filled cells, under buildings, are left to the TIN.

    Starts from points every edge_step metres along the box's edge, then adds, in each triangle
    that is still out of tolerance, the grid point furthest from it, until none is.
    """
    x0, y0, x1, y1 = box
    gx, gy = grid.xy()
    gx, gy, gz = gx.ravel(), gy.ravel(), grid.z.ravel()
    inside = (gx > x0) & (gx < x1) & (gy > y0) & (gy < y1) & ~grid.filled.ravel()
    gx, gy, gz = gx[inside], gy[inside], gz[inside]

    def edge(a, b, n):
        return np.linspace(a, b, n, endpoint=False)

    nx = max(2, int(np.ceil((x1 - x0) / edge_step)))
    ny = max(2, int(np.ceil((y1 - y0) / edge_step)))
    ex = np.concatenate([edge(x0, x1, nx), np.full(ny, x1), edge(x1, x0, nx), np.full(ny, x0)])
    ey = np.concatenate([np.full(nx, y0), edge(y0, y1, ny), np.full(nx, y1), edge(y1, y0, ny)])
    px, py = list(ex), list(ey)
    pz = list(grid.sample(ex, ey))

    for _ in range(max_rounds):
        tri = Delaunay(np.column_stack([px, py]))
        simplex = tri.find_simplex(np.column_stack([gx, gy]))
        verts = np.column_stack([px, py, pz])
        t = tri.simplices[simplex]
        # barycentric interpolation of the TIN at each grid point
        T = tri.transform[simplex]
        b = np.einsum("nij,nj->ni", T[:, :2], np.column_stack([gx, gy]) - T[:, 2])
        bary = np.column_stack([b, 1 - b.sum(axis=1)])
        zi = (verts[t, 2] * bary).sum(axis=1)
        err = np.abs(zi - gz)
        bad = err > tolerance
        if not bad.any():
            break
        # the worst grid point of each triangle that is out of tolerance
        order = np.lexsort((-err[bad], simplex[bad]))
        cand = np.flatnonzero(bad)[order]
        first = np.r_[True, simplex[cand][1:] != simplex[cand][:-1]]
        add = cand[first]
        px += list(gx[add])
        py += list(gy[add])
        pz += list(gz[add])
    tri = Delaunay(np.column_stack([px, py]))
    return np.column_stack([px, py, pz]), tri.simplices, float(err.max())
