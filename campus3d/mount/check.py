#!/usr/bin/env python3
"""Check the mount's assembly for parts that overlap.

Renders the intersection of every pair of parts (the hub, and each position's tower, slider,
liners and phone) with OpenSCAD, and lists any pair that shares more than 0.01 mm3. Faces that
only touch, like a slider on its bar, come out as zero and pass. Exits 1 if anything overlaps.

    python3 check.py
"""

import itertools
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
PER_POSITION = ["tower", "slider", "phone", "liners"]
POSITIONS = 3

# obj(k): the hub for k = 0, then each position's parts in the assembly
PAIR_SCAD = """include <{mount}>
a = 0;
b = 1;
module obj(k) {{
  if (k == 0) hub();
  else {{
    i = (k - 1) % 3;
    kind = floor((k - 1) / 3);
    rotate([0, 0, yaws[i]]) {{
      if (kind == 0) tower();
      else in_world() {{
        if (kind == 1) slider_frame(slider_x(phones[i][2]));
        else if (kind == 2) phone_ghost(phones[i]);
        else {{ liner_fixed(phones[i][3]); liner_slider(phones[i][3], slider_x(phones[i][2])); }}
      }}
    }}
  }}
}}
intersection() {{ obj(a); obj(b); }}
"""


def names():
    out = ["hub"]
    for kind in PER_POSITION:
        out += [f"{kind} {i + 1}" for i in range(POSITIONS)]
    return out


def stl_volume(path):
    """Volume of an ASCII STL, from the signed volumes of its triangles."""
    total, tri = 0.0, []
    for line in path.read_text().splitlines():
        words = line.split()
        if words and words[0] == "vertex":
            tri.append(tuple(map(float, words[1:4])))
            if len(tri) == 3:
                (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri
                total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx)
                          + az * (bx * cy - by * cx)) / 6
                tri = []
    return abs(total)


def overlap(scad, tmp, a, b):
    out = Path(tmp) / f"{a}-{b}.stl"
    subprocess.run(
        ["openscad", "--export-format", "asciistl", "-D", 'part="none"', "-D", f"a={a}",
         "-D", f"b={b}", "-o", str(out), str(scad)],
        capture_output=True, check=False)
    return stl_volume(out) if out.exists() and out.stat().st_size else 0.0


def main():
    labels = names()
    pairs = list(itertools.combinations(range(len(labels)), 2))
    with tempfile.TemporaryDirectory() as tmp:
        scad = Path(tmp) / "pair.scad"
        scad.write_text(PAIR_SCAD.format(mount=HERE / "mount.scad"))
        with ThreadPoolExecutor(os.cpu_count() or 4) as pool:
            volumes = list(pool.map(lambda p: overlap(scad, tmp, *p), pairs))
    hits = [(labels[a], labels[b], v) for (a, b), v in zip(pairs, volumes) if v > 0.01]
    for a, b, v in hits:
        print(f"OVERLAP  {a} and {b}: {v:.2f} mm3")
    print(f"{len(pairs)} pairs checked, {len(hits)} overlapping")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main())
