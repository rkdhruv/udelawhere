"""Delaware's 2024 aerial photos (FirstMap, 0.15 m a pixel) for an area: the texture of the
ground and roofs.

The ImageServer returns at most 4096 pixels a side, so a larger area comes down in tiles, which
are pasted into one image. The image is north up, in UTM 18N, so the frame's x and y map to its
columns and rows linearly; ortho.json records the box it covers.
"""

import io
import json
import math
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

from .ept import USER_AGENT

SERVICE = ("https://imagery.firstmap.delaware.gov/imagery/rest/services/DE_Imagery/"
           "DE_Imagery_2024/ImageServer/exportImage")
CELL = 0.15  # metres a pixel, the imagery's own resolution
MAX_TILE = 4000  # pixels a side, under the service's 4096
SOURCE = {
    "name": "Delaware FirstMap 2024 orthoimagery (DE_Imagery_2024), 0.152 m, 4-band",
    "url": SERVICE,
    "licence": "State of Delaware, Sanborn Map Company, Inc.; provided as is, without warranty",
}


def fetch_ortho(frame, box, out_dir, log=print):
    """Writes out_dir/ortho.jpg and ortho.json for the local box (xmin, ymin, xmax, ymax)."""
    x0, y0, x1, y1 = box
    width, height = round((x1 - x0) / CELL), round((y1 - y0) / CELL)
    nx, ny = math.ceil(width / MAX_TILE), math.ceil(height / MAX_TILE)
    image = Image.new("RGB", (width, height))
    for j in range(ny):
        for i in range(nx):
            c0, c1 = i * width // nx, (i + 1) * width // nx
            r0, r1 = j * height // ny, (j + 1) * height // ny
            # rows run north to south
            tx0, tx1 = x0 + c0 * CELL, x0 + c1 * CELL
            ty1, ty0 = y1 - r0 * CELL, y1 - r1 * CELL
            params = {
                "bbox": f"{frame.e0 + tx0},{frame.n0 + ty0},{frame.e0 + tx1},{frame.n0 + ty1}",
                "bboxSR": 32618, "imageSR": 32618, "size": f"{c1 - c0},{r1 - r0}",
                "format": "jpg", "compressionQuality": 92, "bandIds": "0,1,2",
                "interpolation": "RSP_BilinearInterpolation", "f": "image",
            }
            req = urllib.request.Request(f"{SERVICE}?{urllib.parse.urlencode(params)}",
                                         headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=300) as r:
                tile = Image.open(io.BytesIO(r.read())).convert("RGB")
            if tile.size != (c1 - c0, r1 - r0):
                raise RuntimeError(f"imagery tile came back {tile.size}, asked {(c1 - c0, r1 - r0)}")
            image.paste(tile, (c0, r0))
            log(f"  imagery tile {j * nx + i + 1} of {nx * ny}")
    out = Path(out_dir)
    image.save(out / "ortho.jpg", quality=92)
    meta = {"box_local": [x0, y0, x1, y1], "size": [width, height], "cell": CELL, "source": SOURCE}
    (out / "ortho.json").write_text(json.dumps(meta, indent=2) + "\n")
    log(f"imagery: {width} x {height} pixels -> {out / 'ortho.jpg'}")
    return out / "ortho.jpg"
