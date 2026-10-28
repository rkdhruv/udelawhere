"""A small reader for Entwine Point Tiles (EPT) over HTTP, enough to crop one area out of the
USGS 3DEP collection on AWS without PDAL.

An EPT dataset is an octree. ept.json gives the root cube's bounds; the node D-X-Y-Z is the cube
at depth D, index (X, Y, Z), whose points are in ept-data/D-X-Y-Z.laz. Every depth adds detail,
so an area's full point cloud is every node, at every depth, whose cube meets the area. The
hierarchy files list which nodes exist: a count of -1 means the node's own hierarchy file
continues the tree below it.
"""

import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np

USER_AGENT = "udelawhere-campus3d/0.1 (University of Delaware student project)"


def _get(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


class EPT:
    def __init__(self, base_url, cache_dir):
        self.base = base_url.rstrip("/")
        self.cache = Path(cache_dir)
        self.cache.mkdir(parents=True, exist_ok=True)
        self.meta = json.loads(self._cached("ept.json"))
        self.bounds = self.meta["bounds"]

    def _cached(self, rel):
        path = self.cache / rel
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            data = _get(f"{self.base}/{rel}")
            tmp = path.with_suffix(path.suffix + ".part")
            tmp.write_bytes(data)
            tmp.replace(path)
        return path.read_bytes()

    def node_box(self, key):
        """(xmin, ymin, xmax, ymax) of a node's cube, in the dataset's CRS."""
        d, x, y, _ = (int(v) for v in key.split("-"))
        x0, y0, _, x1, y1, _ = self.bounds
        sx, sy = (x1 - x0) / 2**d, (y1 - y0) / 2**d
        return (x0 + x * sx, y0 + y * sy, x0 + (x + 1) * sx, y0 + (y + 1) * sy)

    def nodes(self, box):
        """Keys of the nodes with points whose cube meets box (xmin, ymin, xmax, ymax)."""

        def meets(key):
            a = self.node_box(key)
            return a[0] < box[2] and a[2] > box[0] and a[1] < box[3] and a[3] > box[1]

        found, files = [], ["0-0-0-0"]
        while files:
            levels = [json.loads(self._cached(f"ept-hierarchy/{f}.json")) for f in files]
            files = []
            for hier in levels:
                for key, count in hier.items():
                    if not meets(key):
                        continue
                    if count == -1:
                        files.append(key)
                    elif count > 0:
                        found.append(key)
        return sorted(set(found))

    def points(self, box, workers=8, progress=None):
        """All points inside box, as a dict of numpy arrays (x, y, z in the dataset's CRS)."""
        keys = self.nodes(box)

        def read(key):
            las = laspy.read(io.BytesIO(self._cached(f"ept-data/{key}.laz")))
            x, y = np.asarray(las.x), np.asarray(las.y)
            keep = (x >= box[0]) & (x < box[2]) & (y >= box[1]) & (y < box[3])
            out = {
                "x": x[keep],
                "y": y[keep],
                "z": np.asarray(las.z)[keep],
                "cls": np.asarray(las.classification, dtype=np.uint8)[keep],
                "ret": np.asarray(las.return_number, dtype=np.uint8)[keep],
                "nret": np.asarray(las.number_of_returns, dtype=np.uint8)[keep],
            }
            if progress:
                progress(key)
            return out

        with ThreadPoolExecutor(workers) as pool:
            parts = list(pool.map(read, keys))
        return {k: np.concatenate([p[k] for p in parts]) for k in parts[0]}, len(keys)
