"""Real imagery on the blockout: the 2024 aerial photo on the ground and roofs, and the panoramas
on the walls they see.

The ground texture is the aerial photo resampled to one power-of-two image over the area, mapped
by plan position, so it has no seams. Each building wall that an outdoor panorama sees gets its
own texture: every texel is a point on the wall, coloured from the panorama that sees it best
(nearest, and most nearly head on), unless another building stands in the way. A wall that no
panorama sees well keeps the placeholder brick.

A wall is painted from where each panorama was taken, so standing at that spot the view matches
the photograph even where the blockout differs from the real building (pitched roofs, bay
windows, trees). Walking away, those differences show as stretching.
"""

import json
from dataclasses import dataclass

import numpy as np
from PIL import Image

MAX_GROUND = 4096  # pixels a side of the ground texture
WALL_TEXEL = 0.08  # metres a texel on walls: windows and doors read clearly
MAX_WALL = 1024  # pixels a side of a wall texture
REACH = 70.0  # metres from a panorama to the walls it paints
MIN_COVERAGE = 0.25  # share of a wall's visible texels a panorama must see to texture it
GRAZING = 0.15  # cosine below which a wall is seen too edge-on to use


def _pow2(n, cap):
    return int(min(cap, 2 ** max(4, int(np.ceil(np.log2(max(n, 16)))))))


@dataclass
class Texture:
    name: str
    image: Image.Image


def ground_texture(data, box, name):
    """(Texture, mapping): the aerial photo over box as one image, and the mapping
    (x0, y1, metres per pixel across, metres per pixel down) from plan position to its pixels."""
    meta = json.loads((data / "ortho.json").read_text())
    ox0, oy0, ox1, oy1 = meta["box_local"]
    im = Image.open(data / "ortho.jpg").convert("RGB")
    sx = im.size[0] / (ox1 - ox0)
    sy = im.size[1] / (oy1 - oy0)
    x0, y0, x1, y1 = box
    crop = im.crop((round((x0 - ox0) * sx), round((oy1 - y1) * sy),
                    round((x1 - ox0) * sx), round((oy1 - y0) * sy)))
    w = _pow2((x1 - x0) / meta["cell"], MAX_GROUND)
    h = _pow2((y1 - y0) / meta["cell"], MAX_GROUND)
    tex = Texture(name, crop.resize((w, h), Image.LANCZOS))
    return tex, (x0, y1, (x1 - x0) / w, (y1 - y0) / h)


@dataclass
class Wall:
    """One outside face of a building piece: from a to b in plan, z0 to z1 high (metres)."""
    building: int
    piece: int
    edge: int
    a: np.ndarray
    b: np.ndarray
    z0: float
    z1: float
    ground: float  # lowest ground along its foot

    @property
    def normal(self):
        d = self.b - self.a
        return np.array([d[1], -d[0]]) / np.hypot(*d)  # outward for counter-clockwise rings


def outside_walls(blds, surface):
    """The building faces that face the open air: those no other piece shares."""
    key = lambda p, q: tuple(sorted((tuple(np.round(p, 3)), tuple(np.round(q, 3)))))
    count = {}
    for b in blds:
        for poly, _, _ in b.prisms:
            for k in range(len(poly)):
                e = key(poly[k], poly[(k + 1) % len(poly)])
                count[e] = count.get(e, 0) + 1
    walls = []
    for i, b in enumerate(blds):
        for j, (poly, z0, z1) in enumerate(b.prisms):
            for k in range(len(poly)):
                a, c = np.asarray(poly[k], float), np.asarray(poly[(k + 1) % len(poly)], float)
                if count[key(a, c)] > 1 or np.hypot(*(c - a)) < 0.5:
                    continue
                t = np.linspace(0, 1, 5)
                g = float(surface(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t).min())
                walls.append(Wall(i, j, k, a, c, z0, z1, g))
    return walls


def _occlusion_heights(cam, targets, segs, roofs, skip):
    """For rays from cam (x, y, z) to each target (n, 2) in plan: the height on the target below
    which a building's wall blocks the view. A ray to height z on the target is blocked by a wall
    it crosses at fraction t of the way, with roof r, when cam_z + (z - cam_z) t <= r, that is
    when z <= cam_z + (r - cam_z) / t."""
    c = np.asarray(cam[:2])
    p, q = segs[:, 0], segs[:, 1]
    d = targets - c  # (n, 2)
    e = q - p  # (m, 2)
    denom = d[:, None, 0] * e[None, :, 1] - d[:, None, 1] * e[None, :, 0]  # (n, m)
    w = p[None, :, :] - c  # (1, m, 2)
    with np.errstate(divide="ignore", invalid="ignore"):
        t = (w[..., 0] * e[None, :, 1] - w[..., 1] * e[None, :, 0]) / denom  # along the ray
        s = (w[..., 0] * d[:, None, 1] - w[..., 1] * d[:, None, 0]) / denom  # along the wall
        hit = (t > 0.02) & (t < 0.995) & (s >= 0) & (s <= 1) & ~skip[None, :]
        z = np.where(hit, cam[2] + (roofs[None, :] - cam[2]) / np.where(hit, t, 1), -np.inf)
    return z.max(axis=1)


def bake_walls(walls, panos, segs, roofs, log=print):
    """Textures for the walls the panoramas see. Returns {(building, piece, edge): (Texture,
    (width_m, height_m))}; segs (m, 2, 2) and roofs (m,) are every outside wall, for occlusion."""
    out = {}
    for n, w in enumerate(walls):
        width = float(np.hypot(*(w.b - w.a)))
        mid = (w.a + w.b) / 2
        near = [p for p in panos if np.hypot(p.x - mid[0], p.y - mid[1]) < REACH
                and np.dot(w.normal, (p.x - mid[0], p.y - mid[1])) > 0]
        if not near:
            continue
        visible_h = w.z1 - max(w.z0, w.ground)
        if visible_h <= 0.5:
            continue
        tw, th = _pow2(width / WALL_TEXEL, MAX_WALL), _pow2((w.z1 - w.z0) / WALL_TEXEL, MAX_WALL)
        s = (np.arange(tw) + 0.5) / tw
        zs = w.z1 - (np.arange(th) + 0.5) / th * (w.z1 - w.z0)  # row 0 is the top
        cols = w.a[None, :] + (w.b - w.a)[None, :] * s[:, None]  # (tw, 2)
        best = np.full((th, tw), np.inf)
        colour = np.zeros((th, tw, 3), np.uint8)
        ab = np.array([w.a, w.b])
        self_seg = (np.isclose(segs, ab).all(axis=(1, 2)) | np.isclose(segs, ab[::-1]).all(axis=(1, 2)))
        for p in near:
            cam = np.array([p.x, p.y, p.z])
            # walls near the line of sight, for occlusion
            lo = np.minimum(cols.min(0), cam[:2])
            hi = np.maximum(cols.max(0), cam[:2])
            box = ((segs[:, :, 0].max(1) >= lo[0]) & (segs[:, :, 0].min(1) <= hi[0])
                   & (segs[:, :, 1].max(1) >= lo[1]) & (segs[:, :, 1].min(1) <= hi[1]))
            occ = _occlusion_heights(cam, cols, segs[box], roofs[box], self_seg[box])
            view = cols - cam[:2]
            dist = np.hypot(view[:, 0], view[:, 1])
            cos = np.abs(view @ w.normal) / dist
            score = (dist / np.maximum(cos, GRAZING))[None, :] * np.ones((th, 1))
            seen = (zs[:, None] > occ[None, :]) & (zs[:, None] > w.ground - 0.2) & (cos[None, :] > GRAZING)
            take = seen & (score < best)
            if not take.any():
                continue
            rr, cc = np.nonzero(take)
            pts = np.column_stack([cols[cc], zs[rr]])
            colour[rr, cc] = p.sample(pts)
            best[take] = score[take]
        # sky seen where the blockout's flat roof stands above the real eave: not wall
        c = colour.astype(int)
        sky = ((c[..., 2] > c[..., 0] + 12) & (c[..., 2] > 110)) | (c.mean(axis=2) > 225)
        best[sky] = np.inf
        above = zs > w.ground
        covered = np.isfinite(best) & above[:, None]
        if covered.sum() < MIN_COVERAGE * max(1, above.sum() * tw):
            continue
        # unseen texels: the wall's own average colour, so gaps read as wall, not as holes
        mean = colour[covered].mean(axis=0).astype(np.uint8)
        colour[~np.isfinite(best)] = mean
        name = f"wall_{w.building}_{w.piece}_{w.edge}"
        out[(w.building, w.piece, w.edge)] = (Texture(name, Image.fromarray(colour)), (width, w.z1 - w.z0))
        if log and len(out) % 25 == 0:
            log(f"  {len(out)} walls textured ({n + 1} of {len(walls)} looked at)")
    return out
