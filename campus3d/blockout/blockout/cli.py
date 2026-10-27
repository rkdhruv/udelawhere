"""blockout fetch AREA   download the area's OSM and lidar into the data folder
blockout build AREA   write the area's blockout (GLB and Shake Mod map) from that data
blockout compile AREA compile the map with q3map2 (podman) and pack its pk3
blockout check AREA   check the compiled map: spawns clear, roofs within 0.5 m of the lidar
"""

import argparse
import os
import sys

DEFAULT_DATA = os.environ.get("CAMPUS3D_DATA", "~/tmp/campus3d-data")


def main(argv=None):
    p = argparse.ArgumentParser(prog="blockout", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", default=DEFAULT_DATA,
                   help="data folder (default: $CAMPUS3D_DATA or %(default)s)")
    sub = p.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("fetch", help="download OSM and lidar for an area")
    f.add_argument("area")
    b = sub.add_parser("build", help="build an area's blockout")
    b.add_argument("area")
    b.add_argument("--out", default="out", help="output folder (default: %(default)s)")
    b.add_argument("--panoramas", help="a folder of Orb panoramas to paint the walls with")
    b.add_argument("--spawn", help="a panorama's name: put the spawns where it was taken")
    c = sub.add_parser("compile", help="compile an area's map and pack its pk3")
    c.add_argument("area")
    c.add_argument("--out", default="out", help="output folder (default: %(default)s)")
    c.add_argument("--no-light", action="store_true", help="skip the light stage")
    k = sub.add_parser("check", help="check an area's compiled map against its sources")
    k.add_argument("area")
    k.add_argument("--out", default="out", help="output folder (default: %(default)s)")
    a = p.parse_args(argv)

    if a.cmd == "fetch":
        from .fetch import fetch
        fetch(a.area, a.data)
    elif a.cmd == "build":
        from .build import build
        build(a.area, a.data, a.out, panoramas=a.panoramas, spawn=a.spawn)
    elif a.cmd == "compile":
        from .compile import compile_map
        compile_map(a.area, a.out, light=not a.no_light)
    elif a.cmd == "check":
        from .check import check
        return 0 if check(a.area, a.data, a.out) else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
