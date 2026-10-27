"""The campus's one coordinate frame (campus3d/frame.json): UTM 18N metres relative to an origin
near the Green, z up, heights in the lidar's datum (NAVD88) minus the origin's elevation.

The lidar on AWS is in Web Mercator (EPSG:3857) and OSM in WGS84. Both go through PROJ to UTM
18N with no datum shift, so any NAD83/WGS84 difference shows up as part of the OSM-to-lidar
offset that buildings.align measures.
"""

import json
from pathlib import Path

import numpy as np
from pyproj import Transformer

FRAME_PATH = Path(__file__).resolve().parents[2] / "frame.json"
# Shake Mod's CS:GO movement works in Source units, 1 inch each
UNITS_PER_METRE = 1 / 0.0254


class Frame:
    def __init__(self, path=FRAME_PATH):
        self.spec = json.loads(Path(path).read_text())
        o = self.spec["origin"]
        self.e0, self.n0, self.z0 = o["easting"], o["northing"], o["elevation"]
        crs = self.spec["crs"]
        self._from_wgs84 = Transformer.from_crs("EPSG:4326", crs, always_xy=True)
        self._to_wgs84 = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
        self._from_3857 = Transformer.from_crs("EPSG:3857", crs, always_xy=True)
        self._to_3857 = Transformer.from_crs(crs, "EPSG:3857", always_xy=True)

    def area(self, name):
        a = self.spec["areas"][name]
        return (*a["min"], *a["max"])

    def lonlat_to_local(self, lon, lat):
        e, n = self._from_wgs84.transform(lon, lat)
        return np.asarray(e) - self.e0, np.asarray(n) - self.n0

    def mercator_to_local(self, x, y):
        e, n = self._from_3857.transform(x, y)
        return np.asarray(e) - self.e0, np.asarray(n) - self.n0

    def _corners(self, box):
        x0, y0, x1, y1 = box
        return np.array([x0, x1, x1, x0]) + self.e0, np.array([y0, y0, y1, y1]) + self.n0

    def lonlat_box(self, box):
        """(west, south, east, north) that covers a local box."""
        lon, lat = self._to_wgs84.transform(*self._corners(box))
        return lon.min(), lat.min(), lon.max(), lat.max()

    def mercator_box(self, box):
        x, y = self._to_3857.transform(*self._corners(box))
        return x.min(), y.min(), x.max(), y.max()
