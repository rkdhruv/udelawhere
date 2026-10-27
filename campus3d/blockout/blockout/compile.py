"""Compiles an area's Quake 3 map with q3map2 in a container, and packs the pk3 Shake Mod loads.

The stages are those of Shake Mod's proto/kz-csgo/mapconv/compile.sh: BSP with -meta -leaktest
-custinfoparms -ne 0.000001, then light with -fast -dirty. Vis is left out, since an open
outdoor map with one structural box has nothing to cull. The image is q3map2.Containerfile's,
built for the machine's own architecture.

Writes OUT/<area>/q3/baseq3/maps/<map>.bsp, its log beside it, and OUT/<area>/zz-<map>.pk3.
"""

import os
import subprocess
import zipfile
from pathlib import Path

from .q3map import NS

IMAGE = "localhost/udcampus-q3map2"
# A pk3's entries get one fixed time, so the same BSP packs to the same bytes
STAMP = (2026, 1, 1, 0, 0, 0)


def compile_map(area, out_dir, image=IMAGE, light=True, log=print):
    out = Path(out_dir) / area
    base = (out / "q3").resolve()
    name = f"ud_{area}"
    mapfile = f"/work/baseq3/maps/{name}.map"
    threads = os.cpu_count() or 4
    common = f"q3map2 -threads {threads} -game quake3 -fs_basepath /work"
    stages = [f"{common} -custinfoparms -meta -leaktest -ne 0.000001 {mapfile}"]
    if light:
        stages.append(f"{common} -light -custinfoparms -fast -dirty {mapfile}")
    script = " && ".join(f"echo '$ {s}' && {s}" for s in stages)
    logpath = base / "baseq3" / "maps" / f"{name}.bsp.log"
    with open(logpath, "w") as f:
        run = subprocess.run(["podman", "run", "--rm", "--network=none", "-v", f"{base}:/work",
                              image, "sh", "-c", script], stdout=f, stderr=subprocess.STDOUT)
    text = logpath.read_text(errors="replace")
    if run.returncode or "leaked" in text.lower():
        raise SystemExit(f"q3map2 failed; the log is {logpath}:\n" + "\n".join(text.splitlines()[-30:]))
    bsp = base / "baseq3" / "maps" / f"{name}.bsp"
    log(f"compiled {bsp} ({bsp.stat().st_size / 1e6:.1f} MB); log {logpath}")

    pk3 = out / f"zz-{name}.pk3"
    files = [bsp, base / "baseq3" / "scripts" / f"{NS}.shader",
             *sorted((base / "baseq3" / "textures" / NS).glob("*.tga")),
             *sorted((base / "baseq3" / "textures" / NS).glob("*.jpg"))]
    with zipfile.ZipFile(pk3, "w", zipfile.ZIP_DEFLATED) as z:
        for path in files:
            info = zipfile.ZipInfo(str(path.relative_to(base / "baseq3")), STAMP)
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, path.read_bytes())
    log(f"packed {pk3}")
    return pk3
