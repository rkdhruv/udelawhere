"""Downloads what one area's blockout is built from (plan task T2): OSM for the buildings and the
2023 USGS 3DEP lidar for the ground and building heights.

Writes, under DATA/<area>/:
  osm.xml      the OSM API's map call for the area plus a margin
  points.npz   the lidar points in the area plus a margin, in local metres (frame.json)
  ortho.jpg    the 2024 aerial photo of the area plus a margin, north up (ortho.json: its box)
  sources.json where each came from, when, and its licence
The lidar's EPT nodes are cached under DATA/ept-cache/, so a second run downloads nothing.
"""

import json
import time
import urllib.request
from pathlib import Path

import numpy as np

from .ept import EPT, USER_AGENT
from .frame import Frame
from .imagery import SOURCE as ORTHO_SOURCE, fetch_ortho

LIDAR = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/DE_Statewide_1_B23"
OSM_API = "https://api.openstreetmap.org/api/0.6/map"
MARGIN = 30  # metres around the area, so outlines and ground at its edge are complete

SOURCES = {
    "lidar": {
        "name": "USGS 3DEP DE_Statewide_B23 (work unit DE_Statewide_1_B23), Entwine Point Tiles",
        "url": LIDAR,
        "collected": "2023-03-18 to 2023-05-11",
        "licence": "Public domain (USGS); acknowledge the U.S. Geological Survey",
    },
    "osm": {
        "name": "OpenStreetMap",
        "url": OSM_API,
        "licence": "ODbL 1.0; credit '© OpenStreetMap contributors'",
    },
}


def fetch(area, data_dir, log=print):
    frame = Frame()
    box = frame.area(area)
    wide = (box[0] - MARGIN, box[1] - MARGIN, box[2] + MARGIN, box[3] + MARGIN)
    out = Path(data_dir).expanduser() / area
    out.mkdir(parents=True, exist_ok=True)

    w, s, e, n = frame.lonlat_box(wide)
    url = f"{OSM_API}?bbox={w:.6f},{s:.6f},{e:.6f},{n:.6f}"
    log(f"OSM: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        (out / "osm.xml").write_bytes(r.read())

    fetch_ortho(frame, wide, out, log=log)

    ept = EPT(LIDAR, Path(data_dir).expanduser() / "ept-cache")
    mbox = frame.mercator_box(wide)
    done = []

    def progress(key):
        done.append(key)
        if len(done) % 50 == 0:
            log(f"  {len(done)} lidar nodes read")

    log(f"Lidar: nodes meeting {[round(v) for v in mbox]} (EPSG:3857)")
    pts, n_nodes = ept.points(mbox, progress=progress)
    x, y = frame.mercator_to_local(pts["x"], pts["y"])
    keep = (x >= wide[0]) & (x < wide[2]) & (y >= wide[1]) & (y < wide[3])
    np.savez_compressed(
        out / "points.npz",
        x=x[keep].astype(np.float32),
        y=y[keep].astype(np.float32),
        z=(pts["z"][keep] - frame.z0).astype(np.float32),
        cls=pts["cls"][keep],
        ret=pts["ret"][keep],
        nret=pts["nret"][keep],
    )
    count = int(keep.sum())
    area_m2 = (wide[2] - wide[0]) * (wide[3] - wide[1])
    sources = {
        "area": area,
        "box_local": wide,
        "fetched": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "lidar_nodes": n_nodes,
        "lidar_points": count,
        "lidar_points_per_m2": round(count / area_m2, 1),
        "sources": {**SOURCES, "ortho": ORTHO_SOURCE},
    }
    (out / "sources.json").write_text(json.dumps(sources, indent=2) + "\n")
    log(f"{count:,} points ({sources['lidar_points_per_m2']}/m²) from {n_nodes} nodes -> {out}")
    return out
