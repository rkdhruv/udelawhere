"""Orb captures: reading `capture.json`, and the checks on one capture and on a set of stations.

`capture.json` is Swift's Codable encoding of `CaptureRecord` (orb/Orb/Library/CaptureStore.swift)
with `.iso8601` dates (`2026-11-21T14:03:12Z`, no fractions) and sorted keys. Optional fields that
are nil are left out, not written as null: `name`, `folder`, `location`, `panorama`,
`stitchError`, `panorama.alignmentDegrees`, and from the orb-heading branch on, `north` and
`panorama.headingDegrees`. `lens` is "ultraWide" or "wide"; `longFOV` is radians.
"""

import json
import math
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image

from .stray import BLUR_RATIO, sharpness

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:  # HEIC shots then go unchecked for blur
    pass

# Stitching. alignmentDegrees is the RMS ray misalignment after bundle adjustment: a good stitch
# is under about 0.1°, and several degrees means the matching failed and the panorama is torn.
ALIGNMENT_GOOD = 0.1  # degrees
ALIGNMENT_FAILED = 2.0  # degrees

# GPS. The plan puts stations about 3 m apart along a path. A spacing up to half as much again is
# still fine for matching between stations; more is a gap to fill. A capture whose fix is worse
# than POOR_ACCURACY can't even place the station on the right side of a path.
STATION_SPACING = 3.0  # m, the plan's target
MAX_SPACING = 4.5  # m
POOR_ACCURACY = 10.0  # m

# Heading, from Orb's PanoCore NorthReference.reliableSpreadDegrees: a wider spread of the compass
# against the gyroscope means a disturbed compass.
RELIABLE_NORTH_SPREAD = 5.0  # degrees

# Blur per shot, compared with the capture's median; a shot of open sky also scores low, so these
# are notes to look at, not failures.
MIN_SHOTS_FOR_BLUR = 4
SHOT_SCALE_WIDTH = 640  # px; decode small, HEIC shots are 12 MP

EARTH_RADIUS = 6_371_008.8  # m, mean


def is_capture(path):
    return (Path(path) / "capture.json").is_file()


def parse_date(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def shot_sharpness(file):
    try:
        with Image.open(file) as img:
            img.draft("L", (SHOT_SCALE_WIDTH, SHOT_SCALE_WIDTH))
            img = img.convert("L")
            img.thumbnail((SHOT_SCALE_WIDTH, SHOT_SCALE_WIDTH))
            return sharpness(np.asarray(img))
    except (OSError, ValueError):
        return None


def analyze(path, blur=True):
    """Checks on one capture folder. Returns a JSON-ready dict with a list of problems, each
    (severity, text) with severity "critical", "serious", "warning" or "note"."""
    path = Path(path)
    rec = json.loads((path / "capture.json").read_text())
    problems = []
    date = parse_date(rec["date"])
    loc = rec.get("location")
    if loc is None:
        problems.append(("serious", "No GPS position (the phone had no precise fix)"))
    elif loc["accuracy"] > POOR_ACCURACY:
        problems.append(("warning", f"GPS accuracy is {loc['accuracy']:.0f} m"))

    shots = rec.get("shots", [])
    planned = rec.get("plannedShots", 0)
    if len(shots) < planned:
        problems.append(("serious", f"{len(shots)} of {planned} planned shots taken"))
    missing = [s["file"] for s in shots if not (path / s["file"]).is_file()]
    if missing:
        problems.append(("serious", f"{len(missing)} shot files missing: {', '.join(missing[:5])}"))

    pano = rec.get("panorama")
    alignment = pano.get("alignmentDegrees") if pano else None
    if rec.get("stitchError"):
        stitch = "error"
        problems.append(("critical", f"Stitch failed: {rec['stitchError']}"))
    elif pano is None:
        stitch = "not stitched"
        problems.append(("note", "Not stitched yet"))
    elif alignment is None:
        stitch = "unknown"
        problems.append(("note", "Stitched, but no alignment figure was recorded"))
    elif alignment > ALIGNMENT_FAILED:
        stitch = "failed"
        problems.append(("critical", f"Alignment {alignment:.2f}°: matching failed, re-shoot"))
    elif alignment > ALIGNMENT_GOOD:
        stitch = "fair"
        problems.append(("warning", f"Alignment {alignment:.2f}°: check the panorama for seams"))
    else:
        stitch = "good"
    if pano is not None and not (path / "pano.jpg").is_file():
        problems.append(("warning", "panorama recorded but pano.jpg is missing"))

    north = rec.get("north")
    heading = pano.get("headingDegrees") if pano else None
    north_reliable = None
    if north is not None:
        north_reliable = (north.get("spreadDegrees", 0) <= RELIABLE_NORTH_SPREAD
                          and north.get("calibration") != "uncalibrated")
        if not north_reliable:
            problems.append(("warning", f"Compass unreliable (spread {north.get('spreadDegrees', 0):.1f}°, "
                                        f"calibration {north.get('calibration') or 'unknown'})"))

    shot_scores = []
    if blur and len(shots) >= MIN_SHOTS_FOR_BLUR:
        scores = [shot_sharpness(path / s["file"]) if s["file"] not in missing else None for s in shots]
        valid = [v for v in scores if v is not None]
        if len(valid) >= MIN_SHOTS_FOR_BLUR:
            median = float(np.median(valid))
            blurred = [s["file"] for s, v in zip(shots, scores) if v is not None and v < BLUR_RATIO * median]
            shot_scores = [{"file": s["file"], "sharpness": v, "blurred": v is not None and v < BLUR_RATIO * median}
                           for s, v in zip(shots, scores)]
            if blurred:
                problems.append(("note", f"Possibly blurred shots (or plain sky): {', '.join(blurred)}"))

    return {
        "type": "orb",
        "id": rec["id"],
        "name": rec.get("name"),
        "title": rec.get("name") or date.strftime("%b %d %H:%M"),
        "path": str(path),
        "date": date.isoformat(),
        "folder": rec.get("folder"),
        "location": loc,
        "lens": rec.get("lens"),
        "long_fov_degrees": math.degrees(rec["longFOV"]) if "longFOV" in rec else None,
        "planned_shots": planned,
        "shots": len(shots),
        "stitch": stitch,
        "alignment_degrees": alignment,
        "matches": pano.get("matches") if pano else None,
        "panorama_size": [pano["width"], pano["height"]] if pano else None,
        "stitch_error": rec.get("stitchError"),
        "heading_degrees": heading,
        "north": north,
        "north_reliable": north_reliable,
        "shot_sharpness": shot_scores,
        "problems": [{"severity": s, "text": t} for s, t in problems],
    }


def local_metres(lat, lon, lat0, lon0):
    """East and north metres from (lat0, lon0); fine over a few hundred metres."""
    x = math.radians(lon - lon0) * EARTH_RADIUS * math.cos(math.radians(lat0))
    y = math.radians(lat - lat0) * EARTH_RADIUS
    return x, y


def station_set(name, captures):
    """Checks on a set of captures taken as stations along a path: their positions in metres
    around the centroid, in time order, and the spacing between consecutive stations."""
    ordered = sorted(captures, key=lambda c: c["date"])
    placed = [c for c in ordered if c["location"]]
    unplaced = [c["title"] for c in ordered if not c["location"]]
    if not placed:
        return {"name": name, "captures": [c["id"] for c in ordered], "stations": [], "spacing": [],
                "unplaced": unplaced, "problems": []}
    lat0 = float(np.mean([c["location"]["latitude"] for c in placed]))
    lon0 = float(np.mean([c["location"]["longitude"] for c in placed]))
    stations = []
    for k, c in enumerate(placed):
        x, y = local_metres(c["location"]["latitude"], c["location"]["longitude"], lat0, lon0)
        stations.append({"index": k + 1, "id": c["id"], "title": c["title"], "x": x, "y": y,
                         "accuracy": c["location"]["accuracy"], "heading": c["heading_degrees"],
                         "worst": worst_severity(c)})
    spacing = []
    problems = []
    for a, b in zip(stations, stations[1:]):
        d = math.hypot(b["x"] - a["x"], b["y"] - a["y"])
        acc = max(a["accuracy"], b["accuracy"])
        flags = []
        if d > MAX_SPACING:
            flags.append("gap")
            problems.append({"severity": "serious",
                             "text": f"{d:.1f} m between stations {a['index']} and {b['index']} "
                                     f"(target {STATION_SPACING:g} m): add stations between them"})
        if d < acc:
            flags.append("untrusted")
            problems.append({"severity": "note",
                             "text": f"Stations {a['index']}–{b['index']}: {d:.1f} m apart but GPS "
                                     f"accuracy is {acc:.0f} m, so the spacing can't be trusted"})
        spacing.append({"from": a["index"], "to": b["index"], "metres": d, "accuracy": acc, "flags": flags})
    if unplaced:
        problems.append({"severity": "warning",
                         "text": f"{len(unplaced)} capture(s) without GPS left off the map: {', '.join(unplaced)}"})
    return {"name": name, "centroid": {"latitude": lat0, "longitude": lon0},
            "captures": [c["id"] for c in ordered], "stations": stations, "spacing": spacing,
            "unplaced": unplaced, "problems": problems}


SEVERITIES = ["critical", "serious", "warning", "note"]


def worst_severity(capture):
    found = [p["severity"] for p in capture["problems"]]
    for s in SEVERITIES:
        if s in found:
            return s
    return "ok"
