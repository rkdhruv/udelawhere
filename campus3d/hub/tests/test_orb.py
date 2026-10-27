import json
import math
from datetime import datetime, timezone

import numpy as np
import pytest
from PIL import Image

from hub import orb, synthetic

DATE = datetime(2026, 11, 21, 13, 0, tzinfo=timezone.utc)


def problems(capture, severity=None):
    return [p["text"] for p in capture["problems"] if severity in (None, p["severity"])]


def test_fixture_matches_swift_encoding(tmp_path):
    path = synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN, heading=97.5)
    text = (path / "capture.json").read_text()
    assert '"date" : "2026-11-21T13:00:00Z"' in text  # .iso8601, no fractional seconds
    rec = json.loads(text)
    assert list(rec) == sorted(rec)  # .sortedKeys
    assert "name" not in rec and "stitchError" not in rec  # nil is left out
    assert rec["lens"] == "ultraWide" and len(rec["shots"][0]["deviceRotation"]) == 9
    assert path.name == rec["id"]


def test_good_capture_has_no_problems(tmp_path):
    c = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN, heading=97.5))
    assert c["problems"] == [] and orb.worst_severity(c) == "ok"
    assert c["stitch"] == "good" and c["heading_degrees"] == 97.5 and c["north_reliable"] is True
    assert c["long_fov_degrees"] == pytest.approx(106)
    assert c["shots"] == c["planned_shots"] == 8


def test_older_capture_without_heading(tmp_path):
    c = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN))
    assert c["heading_degrees"] is None and c["north"] is None and c["problems"] == []


@pytest.mark.parametrize("kwargs, severity, text", [
    ({"alignment": 4.2}, "critical", "matching failed"),
    ({"alignment": 0.5}, "warning", "seams"),
    ({"stitch_error": "Too few matches"}, "critical", "Stitch failed: Too few matches"),
    ({"stitched": False}, "note", "Not stitched"),
    ({"shots": 6}, "serious", "6 of 8 planned shots"),
    ({"accuracy": 25.0}, "warning", "GPS accuracy is 25 m"),
    ({"heading": 80.0, "north_spread": 12.0}, "warning", "Compass unreliable"),
    ({"blurred_shots": (2,)}, "note", "shot-02.jpg"),
])
def test_capture_problems(tmp_path, kwargs, severity, text):
    c = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN, **kwargs))
    assert any(text in t for t in problems(c, severity)), c["problems"]


def test_no_location(tmp_path):
    c = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE))
    assert any("No GPS" in t for t in problems(c, "serious"))


def test_missing_shot_file(tmp_path):
    path = synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN)
    (path / "shot-03.jpg").unlink()
    c = orb.analyze(path)
    assert any("shot-03.jpg" in t for t in problems(c, "serious"))


def test_heic_shots_are_read(tmp_path):
    pillow_heif = pytest.importorskip("pillow_heif")
    path = synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN)
    heic = path / "shot-00.heic"
    pillow_heif.from_pillow(Image.open(path / "shot-00.jpg")).save(heic)
    assert orb.shot_sharpness(heic) == pytest.approx(orb.shot_sharpness(path / "shot-00.jpg"), rel=0.5)


def test_local_metres():
    lat, lon = synthetic.offset(*synthetic.GREEN, 30.0, -40.0)
    x, y = orb.local_metres(lat, lon, *synthetic.GREEN)
    assert x == pytest.approx(30, abs=0.01) and y == pytest.approx(-40, abs=0.01)


@pytest.fixture(scope="module")
def stations(example):
    captures = [orb.analyze(p) for p in sorted((example / "orb").iterdir())]
    return captures, orb.station_set("Pilot path", captures)


def test_stations_are_in_time_order_around_the_centroid(stations):
    captures, st = stations
    assert [s["title"] for s in st["stations"]] == [f"Station {k}" for k in range(1, 9)]
    assert np.mean([s["x"] for s in st["stations"]]) == pytest.approx(0, abs=0.01)
    assert st["stations"][1]["x"] - st["stations"][0]["x"] == pytest.approx(3, abs=0.01)


def test_only_the_big_gap_is_flagged(stations):
    _, st = stations
    gaps = [(sp["from"], sp["to"]) for sp in st["spacing"] if "gap" in sp["flags"]]
    assert gaps == [(5, 6)]
    assert any("9.0 m between stations 5 and 6" in p["text"] for p in st["problems"])


def test_spacing_below_gps_accuracy_is_untrusted(stations):
    _, st = stations
    untrusted = [(sp["from"], sp["to"]) for sp in st["spacing"] if "untrusted" in sp["flags"]]
    assert untrusted == [(1, 2), (2, 3)]  # station 2 has a 6 m fix


def test_station_problems(stations):
    captures, st = stations
    worst = {s["title"]: s["worst"] for s in st["stations"]}
    assert worst["Station 3"] == "critical"  # alignment 4.2°
    assert worst["Station 7"] == "serious"  # 6 of 8 shots
    assert worst["Station 4"] == "note"  # a blurred shot
    assert [w for t, w in worst.items() if t not in ("Station 3", "Station 4", "Station 7")] == ["ok"] * 5


def test_captures_without_gps_stay_off_the_map(tmp_path):
    a = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE, *synthetic.GREEN, seed=1))
    b = orb.analyze(synthetic.make_orb_capture(tmp_path, DATE, seed=2))
    st = orb.station_set("x", [a, b])
    assert len(st["stations"]) == 1 and len(st["unplaced"]) == 1
    assert math.isclose(st["stations"][0]["x"], 0, abs_tol=1e-6)
