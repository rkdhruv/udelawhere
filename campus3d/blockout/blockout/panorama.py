"""Orb panoramas placed in the campus frame, so their pixels can be painted onto the blockout.

An Orb panorama is equirectangular and level (Orb stitches in a gravity-aligned frame): its middle
row is the horizon, and its middle column faces the compass heading that Orb writes as GPano
PoseHeadingDegrees (and EXIF GPSImgDirection), clockwise from true north. Longitude grows to the
right, clockwise seen from above (orb/Packages/PanoCore Math.swift, Equirect). So a direction with
true bearing b sits at column u = 0.5 + (b - heading) / 360.

The frame's y axis is UTM grid north, which near campus is about half a degree off true north;
the panorama corrects for it at its own position. The camera stands CAMERA_HEIGHT above the
ground at the panorama's GPS fix.
"""

import re
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer

CAMERA_HEIGHT = 1.5  # metres: a phone held for a shot
WIDTH = 4096  # pixels the panorama is kept at; plenty for texels of 10 cm at 10 m and beyond

Image.MAX_IMAGE_PIXELS = None  # 8K panoramas are 33.5 million pixels


def _rational(v):
    return float(v[0]) / float(v[1]) if isinstance(v, tuple) else float(v)


def _dms(values, ref):
    d, m, s = (_rational(v) for v in values)
    deg = d + m / 60 + s / 3600
    return -deg if ref in ("S", "W") else deg


@dataclass
class Panorama:
    path: Path
    name: str
    lat: float
    lon: float
    heading: float  # degrees clockwise from true north, of the panorama's middle column
    accuracy: float | None  # metres, GPS
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0
    north_offset: float = 0.0  # degrees clockwise from grid north to true north, here
    pixels: np.ndarray = field(default=None, repr=False)

    @classmethod
    def load(cls, path):
        im = Image.open(path)
        exif = im.getexif()
        gps = exif.get_ifd(0x8825)
        if 2 not in gps or 4 not in gps:
            raise ValueError(f"{path}: no GPS position")
        lat = _dms(gps[2], gps.get(1, "N"))
        lon = _dms(gps[4], gps.get(3, "E"))
        xmp = im.info.get("xmp", b"")
        xmp = xmp.decode("utf-8", "replace") if isinstance(xmp, bytes) else str(xmp)
        m = re.search(r'PoseHeadingDegrees(?:="|>)\s*([-\d.]+)', xmp)
        if m:
            heading = float(m.group(1))
        elif 17 in gps:
            heading = _rational(gps[17])
        else:
            raise ValueError(f"{path}: no compass heading (PoseHeadingDegrees or GPSImgDirection)")
        acc = _rational(gps[31]) if 31 in gps else None
        return cls(Path(path), Path(path).stem, lat, lon, heading % 360, acc)

    def place(self, frame, ground):
        """Sets the camera's position in the frame; ground(x, y) gives terrain heights."""
        t = Transformer.from_crs("EPSG:4326", frame.spec["crs"], always_xy=True)
        e, n = t.transform(self.lon, self.lat)
        e2, n2 = t.transform(self.lon, self.lat + 1e-4)
        self.north_offset = float(np.degrees(np.arctan2(e2 - e, n2 - n)))
        self.x, self.y = e - frame.e0, n - frame.n0
        self.z = float(np.asarray(ground(np.array([self.x]), np.array([self.y]))).ravel()[0]) + CAMERA_HEIGHT
        return self

    def load_pixels(self):
        if self.pixels is None:
            im = Image.open(self.path).convert("RGB")
            im = im.resize((WIDTH, WIDTH // 2), Image.LANCZOS)
            self.pixels = np.asarray(im)
        return self.pixels

    def uv(self, pts):
        """(u, v) in [0, 1) of world points (n, 3) in the frame, metres."""
        d = np.asarray(pts, dtype=float) - (self.x, self.y, self.z)
        grid_bearing = np.degrees(np.arctan2(d[:, 0], d[:, 1]))
        lon = (grid_bearing - self.north_offset - self.heading) / 360
        u = (0.5 + lon) % 1.0
        lat = np.degrees(np.arctan2(d[:, 2], np.hypot(d[:, 0], d[:, 1])))
        v = 0.5 - lat / 180
        return u, v

    def sample(self, pts):
        """Bilinear colours (n, 3) of the panorama at world points (n, 3)."""
        px = self.load_pixels().astype(np.float32)
        h, w, _ = px.shape
        u, v = self.uv(pts)
        fx, fy = u * w - 0.5, np.clip(v * h - 0.5, 0, h - 1)
        x0, y0 = np.floor(fx).astype(int), np.floor(fy).astype(int)
        ax, ay = (fx - x0)[:, None], (fy - y0)[:, None]
        x0, x1 = x0 % w, (x0 + 1) % w
        y1 = np.minimum(y0 + 1, h - 1)
        top = px[y0, x0] * (1 - ax) + px[y0, x1] * ax
        bottom = px[y1, x0] * (1 - ax) + px[y1, x1] * ax
        return (top * (1 - ay) + bottom * ay).astype(np.uint8)


def load_all(folder, frame, ground, box=None, margin=80.0):
    """Every panorama in folder with GPS and a heading, placed in the frame; with box, only those
    within margin metres of it."""
    out = []
    for path in sorted(Path(folder).expanduser().glob("*.jp*g")):
        try:
            p = Panorama.load(path)
        except ValueError as e:
            print(f"panorama skipped: {e}")
            continue
        p.place(frame, ground)
        if box is None or (box[0] - margin <= p.x <= box[2] + margin and box[1] - margin <= p.y <= box[3] + margin):
            out.append(p)
    return out


# ---- Telling outdoor panoramas from indoor ones


def sky_fraction(p, width=1024):
    """Share of the upper quarter of the panorama (above 45 degrees) that looks like sky: bright,
    and blue or near white. An indoor panorama has almost none."""
    im = Image.fromarray(p.load_pixels()).resize((width, width // 2), Image.BILINEAR)
    px = np.asarray(im).astype(int)[: width // 8]
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    sky = ((b > r + 12) & (b > 110)) | ((r + g + b) / 3 > 225)
    return float(sky.mean())
