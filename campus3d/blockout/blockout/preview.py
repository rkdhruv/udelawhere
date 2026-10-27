"""preview.png: the lidar's height above ground beside the blockout's, from above, north up, on
one colour scale, so misplaced or mis-sized buildings stand out."""

import struct
import zlib

import numpy as np
import shapely

CELL = 1.0  # metres per pixel
MAX_H = 30.0  # metres at the top of the colour scale


def _png(rgb):
    h, w, _ = rgb.shape
    raw = b"".join(b"\x00" + rgb[y].tobytes() for y in range(h))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(
            ">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))


def _colour(h):
    """Grey ground under 1 m, then blue to yellow to red up to MAX_H."""
    t = np.clip(h / MAX_H, 0, 1)[..., None]
    lo, mid, hi = np.array([40, 70, 160]), np.array([240, 220, 60]), np.array([200, 40, 40])
    c = np.where(t < 0.5, lo + (mid - lo) * (t / 0.5), mid + (hi - mid) * ((t - 0.5) / 0.5))
    return np.where(h[..., None] < 1.0, np.array([70, 70, 70]), c).astype(np.uint8)


def write(path, box, pts, grid, buildings):
    x0, y0, x1, y1 = box
    nx, ny = int((x1 - x0) / CELL), int((y1 - y0) / CELL)
    xs = x0 + (np.arange(nx) + 0.5) * CELL
    ys = y1 - (np.arange(ny) + 0.5) * CELL  # north up
    gx, gy = np.meshgrid(xs, ys)
    ground = grid.sample(gx.ravel(), gy.ravel()).reshape(ny, nx)

    first = pts["ret"] == 1
    j = ((pts["x"][first] - x0) / CELL).astype(int)
    i = ((y1 - pts["y"][first]) / CELL).astype(int)
    ok = (i >= 0) & (i < ny) & (j >= 0) & (j < nx)
    top = np.full(ny * nx, -np.inf)
    np.maximum.at(top, i[ok] * nx + j[ok], pts["z"][first][ok])
    top = top.reshape(ny, nx)
    lidar = np.where(np.isfinite(top), top - ground, 0)

    model = np.zeros((ny, nx))
    for b in buildings:
        for poly, _, z1 in b.prisms:
            inside = shapely.contains_xy(shapely.Polygon(poly), gx, gy)
            model[inside] = np.maximum(model[inside], z1 - ground[inside])

    gap = np.full((ny, 8, 3), 255, np.uint8)
    rgb = np.concatenate([_colour(lidar), gap, _colour(model)], axis=1)
    with open(path, "wb") as f:
        f.write(_png(np.ascontiguousarray(rgb)))
