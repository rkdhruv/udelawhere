"""Regenerates the tiny test photos in this folder. Run with Pillow: python3 make_fixtures.py"""

from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
GPS_IFD, EXIF_IFD = 0x8825, 0x8769


def save(name, gps=None, taken=None, xmp=None):
    exif = Image.Exif()
    exif[0x0112] = 1  # Orientation
    if gps:
        exif.get_ifd(GPS_IFD).update(gps)
    if taken:
        exif.get_ifd(EXIF_IFD).update(taken)
    extra = {"xmp": xmp.encode()} if xmp else {}
    Image.new("RGB", (16, 8), (40, 120, 60)).save(HERE / name, exif=exif, quality=90, **extra)


# 39.68029 N, 75.75237 W (the middle of the North Green), taken 2026-10-01 14:30 EDT.
save(
    "with-gps.jpg",
    gps={1: "N", 2: (39.0, 40.0, 49.044), 3: "W", 4: (75.0, 45.0, 8.532)},
    taken={0x9003: "2026:10:01 14:30:00", 0x9011: "-04:00"},
)
# What Orb writes for a panorama whose centre faces 162.8° from true north (Behind Smyth): the
# heading in EXIF, from true north, and in the XMP that 360 viewers read.
save(
    "with-heading.jpg",
    gps={16: "T", 17: 162.7981975},
    xmp=(
        '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF'
        ' xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
        '<rdf:Description rdf:about="" xmlns:GPano="http://ns.google.com/photos/1.0/panorama/"'
        ' GPano:ProjectionType="equirectangular" GPano:PoseHeadingDegrees="162.8"/>'
        "</rdf:RDF></x:xmpmeta>"
    ),
)
# What cameras write before they have a GPS fix.
save("zero-gps.jpg", gps={1: "N", 2: (0.0, 0.0, 0.0), 3: "E", 4: (0.0, 0.0, 0.0)})
# What our photos look like after a trip through GitHub: orientation only.
save("no-gps.jpg")
