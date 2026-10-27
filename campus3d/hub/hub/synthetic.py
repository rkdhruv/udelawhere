"""Small synthetic captures for the tests and the example report: Stray Scanner sessions and Orb
capture folders, written in each app's format, with known problems injected.

    uv run python -m hub.synthetic OUTDIR    # writes OUTDIR/stray/{left,forward,right} and OUTDIR/orb
"""

import json
import math
import random
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np

from .orb import EARTH_RADIUS

FPS = 30
VIDEO_SIZE = (192, 144)  # px; real sessions are 1920 × 1440
DEPTH_SIZE = (64, 48)  # px; real depth maps are 256 × 192
FX = 140.0  # px, a 69° horizontal field of view at VIDEO_SIZE
RADIUS = 8.0  # m, the circle walked
EYE_HEIGHT = 1.4  # m

# The injected problems in the default session, in seconds from its start
FAST = (6.0, 9.0)  # walking at 2.4 m/s
LOW_LIDAR = (3.0, 5.0)  # mostly low confidence
BLUR = (12.0, 14.0)  # blurred video frames
JUMP = 16.0  # ARKit relocalises: the pose jumps 0.6 m
PAN = (19.0, 20.0)  # a quick look 50° to the side and back
GAP = (21.0, 22.0)  # frames dropped


def matrix_to_quat(r):
    """(x, y, z, w) from a rotation matrix (Shepperd's method, stable at every angle)."""
    tr = np.trace(r)
    k = int(np.argmax([tr, r[0, 0], r[1, 1], r[2, 2]]))
    if k == 0:
        s = 2 * math.sqrt(1 + tr)
        q = [(r[2, 1] - r[1, 2]) / s, (r[0, 2] - r[2, 0]) / s, (r[1, 0] - r[0, 1]) / s, s / 4]
    elif k == 1:
        s = 2 * math.sqrt(1 + r[0, 0] - r[1, 1] - r[2, 2])
        q = [s / 4, (r[0, 1] + r[1, 0]) / s, (r[0, 2] + r[2, 0]) / s, (r[2, 1] - r[1, 2]) / s]
    elif k == 2:
        s = 2 * math.sqrt(1 + r[1, 1] - r[0, 0] - r[2, 2])
        q = [(r[0, 1] + r[1, 0]) / s, s / 4, (r[1, 2] + r[2, 1]) / s, (r[0, 2] - r[2, 0]) / s]
    else:
        s = 2 * math.sqrt(1 + r[2, 2] - r[0, 0] - r[1, 1])
        q = [(r[0, 2] + r[2, 0]) / s, (r[1, 2] + r[2, 1]) / s, s / 4, (r[1, 0] - r[0, 1]) / s]
    return np.array(q)


def camera_rotation(yaw):
    """Camera-to-world rotation, camera in the OpenCV convention (z forward, y down), world y up,
    looking horizontally along (sin yaw, 0, cos yaw)."""
    z = np.array([math.sin(yaw), 0.0, math.cos(yaw)])
    y = np.array([0.0, -1.0, 0.0])
    x = np.cross(y, z)
    return np.stack([x, y, z], axis=1)


def texture(seed=0, size=(400, 300)):
    rng = np.random.default_rng(seed)
    img = rng.integers(0, 256, (size[1] // 4, size[0] // 4), dtype=np.uint8)
    img = cv2.resize(img, size, interpolation=cv2.INTER_NEAREST)
    return cv2.GaussianBlur(img, (3, 3), 0)


def make_stray_session(folder, seconds=24.0, problems=True, facing=90.0, seed=0, header="new",
                       boot_clock=5000.0, created=None):
    """A session walking a circle at 1 m/s, the camera `facing` degrees to the left of the
    direction of travel. With `problems`, the stretches above are injected."""
    folder = Path(folder)
    (folder / "depth").mkdir(parents=True, exist_ok=True)
    (folder / "confidence").mkdir(exist_ok=True)
    rng = np.random.default_rng(seed)
    t_all = np.arange(0, seconds, 1 / FPS)
    if problems:
        t_all = t_all[(t_all < GAP[0]) | (t_all >= GAP[1])]

    def inside(t, span):
        return span[0] <= t < span[1]

    rows, positions = [], []
    angle = 0.0
    prev = 0.0
    for t in t_all:
        speed = 2.4 if problems and inside(t, FAST) else 1.0
        angle += speed * (t - prev) / RADIUS
        prev = t
        pos = np.array([RADIUS * math.cos(angle), EYE_HEIGHT, -RADIUS * math.sin(angle)])
        if problems and t >= JUMP:
            pos = pos + np.array([0.6, 0.0, 0.0])
        travel = math.atan2(-math.sin(angle), -math.cos(angle))  # direction of motion
        yaw = travel + math.radians(facing)
        if problems and inside(t, PAN):
            yaw += math.radians(50) * math.sin(math.pi * (t - PAN[0]) / (PAN[1] - PAN[0]))
        rows.append((t, pos, matrix_to_quat(camera_rotation(yaw))))
        positions.append(pos)

    with open(folder / "odometry.csv", "w") as f:
        cols = "timestamp, frame, x, y, z, qx, qy, qz, qw"
        if header == "new":
            cols += ", fx, fy, cx, cy, distortion_center_x, distortion_center_y"
        f.write(cols + "\n")
        for k, (t, p, q) in enumerate(rows):
            line = f"{boot_clock + t}, {k:06d}, {p[0]}, {p[1]}, {p[2]}, {q[0]}, {q[1]}, {q[2]}, {q[3]}"
            if header == "new":
                line += f", {FX}, {FX}, {VIDEO_SIZE[0] / 2}, {VIDEO_SIZE[1] / 2}, , "
            f.write(line + "\n")
    with open(folder / "camera_matrix.csv", "w") as f:
        f.write(f"{FX}, 0.0, {VIDEO_SIZE[0] / 2}\n0.0, {FX}, {VIDEO_SIZE[1] / 2}\n0.0, 0.0, 1.0")
    with open(folder / "imu.csv", "w") as f:
        f.write("timestamp, a_x, a_y, a_z, alpha_x, alpha_y, alpha_z\n")
        for t in np.arange(0, seconds, 0.01):
            f.write(f"{boot_clock + t}, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0\n")

    tex = texture(seed)
    writer = cv2.VideoWriter(str(folder / "rgb.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), FPS, VIDEO_SIZE)
    w, h = VIDEO_SIZE
    for k, (t, _, _) in enumerate(rows):
        shift = int(t * 40) % (tex.shape[1] - w)
        frame = tex[(tex.shape[0] - h) // 2:(tex.shape[0] - h) // 2 + h, shift:shift + w]
        if problems and inside(t, BLUR):
            frame = cv2.GaussianBlur(frame, (0, 0), 3)
        writer.write(cv2.cvtColor(frame, cv2.COLOR_GRAY2BGR))

        dw, dh = DEPTH_SIZE
        depth = rng.normal(4000, 150, (dh, dw)).clip(500, 6000).astype(np.uint16)
        conf = np.full((dh, dw), 2, np.uint8)
        if problems and inside(t, LOW_LIDAR):
            conf[:] = rng.choice([0, 1, 2], (dh, dw), p=[0.6, 0.3, 0.1])
            depth[conf == 0] = 0
        cv2.imwrite(str(folder / "depth" / f"{k:06d}.png"), depth)
        cv2.imwrite(str(folder / "confidence" / f"{k:06d}.png"), conf)
    writer.release()
    if created is not None:
        set_mp4_creation_time(folder / "rgb.mp4", created)
    return folder


def set_mp4_creation_time(file, when):
    """Writes `when` into the movie header, as AVAssetWriter does on the phone."""
    data = bytearray(Path(file).read_bytes())
    i = data.find(b"mvhd")
    if i < 0:
        return
    seconds = int((when - datetime(1904, 1, 1, tzinfo=timezone.utc)).total_seconds())
    if data[i + 4] == 1:
        data[i + 8:i + 16] = seconds.to_bytes(8, "big")
    else:
        data[i + 8:i + 12] = seconds.to_bytes(4, "big")
    Path(file).write_bytes(bytes(data))


# Orb

GREEN = (39.6806, -75.7526)  # near the Green, Newark


def offset(lat, lon, east, north):
    return (lat + math.degrees(north / EARTH_RADIUS),
            lon + math.degrees(east / (EARTH_RADIUS * math.cos(math.radians(lat)))))


def swift_json(obj):
    """JSONEncoder with .prettyPrinted and .sortedKeys: two-space indent, " : " between key and
    value."""
    return json.dumps(obj, indent=2, sort_keys=True, separators=(",", " : ")) + "\n"


def iso(d):
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def make_orb_capture(root, date, lat=None, lon=None, accuracy=2.0, shots=8, planned=8, alignment=0.05,
                     stitched=True, stitch_error=None, folder=None, heading=None, north_spread=1.5,
                     blurred_shots=(), seed=0, name=None):
    cid = str(uuid.UUID(int=random.Random(seed).getrandbits(128), version=4)).upper()
    path = Path(root) / cid
    path.mkdir(parents=True, exist_ok=True)
    tex = texture(seed + 100, (320, 240))
    shot_records = []
    for k in range(shots):
        img = np.roll(tex, k * 23, axis=1)
        if k in blurred_shots:
            img = cv2.GaussianBlur(img, (0, 0), 4)
        file = f"shot-{k:02d}.jpg"
        cv2.imwrite(str(path / file), img)
        yaw = 2 * math.pi * k / max(planned, 1)
        r = [math.cos(yaw), -math.sin(yaw), 0.0, math.sin(yaw), math.cos(yaw), 0.0, 0.0, 0.0, 1.0]
        shot_records.append({"file": file, "target": k, "deviceRotation": r, "time": 100.0 + 2.5 * k})
    record = {
        "id": cid,
        "date": iso(date),
        "lens": "ultraWide",
        "longFOV": math.radians(106),
        "plannedShots": planned,
        "shots": shot_records,
    }
    if name:
        record["name"] = name
    if folder:
        record["folder"] = folder
    if lat is not None:
        record["location"] = {"latitude": lat, "longitude": lon, "accuracy": accuracy}
    if stitch_error:
        record["stitchError"] = stitch_error
    elif stitched:
        pano = {"width": 8192, "height": 4096, "seconds": 41.2, "matches": 1830,
                "date": iso(date + timedelta(minutes=2))}
        if alignment is not None:
            pano["alignmentDegrees"] = alignment
        if heading is not None:
            pano["headingDegrees"] = heading
        record["panorama"] = pano
        for file, size in (("pano.jpg", (256, 128)), ("planet.jpg", (128, 128)), ("thumb.jpg", (64, 32))):
            cv2.imwrite(str(path / file), cv2.resize(tex, size))
    if heading is not None:
        record["north"] = {"turnDegrees": 12.5, "spreadDegrees": north_spread, "samples": 240,
                           "calibration": "high"}
    (path / "capture.json").write_text(swift_json(record))
    return path


def make_orb_stations(root, folder="Pilot path"):
    """Eight stations walking east about 3 m apart, with one 9 m gap (between 5 and 6), a
    station whose stitch failed (3), one short of shots (7), a weak GPS fix (2), a blurred
    shot (4), and headings on all but the first two (the older app version)."""
    start = datetime(2026, 11, 21, 13, 0, tzinfo=timezone.utc)
    east = [0, 3, 6, 9, 12, 21, 24, 27]
    paths = []
    for k, e in enumerate(east):
        lat, lon = offset(*GREEN, e, 0.3 * math.sin(k))
        paths.append(make_orb_capture(
            root, start + timedelta(minutes=2 * k), lat, lon,
            accuracy=6.0 if k == 1 else 2.0,
            alignment=4.2 if k == 2 else 0.03 + 0.005 * k,
            shots=6 if k == 6 else 8,
            heading=None if k < 2 else (90 + 7 * k) % 360,
            blurred_shots=(3,) if k == 3 else (),
            folder=folder, seed=k + 1, name=f"Station {k + 1}"))
    return paths


def make_example(out):
    """The data for the example report: the mount's three phones and a set of Orb stations."""
    out = Path(out)
    start = datetime(2026, 11, 21, 13, 30, tzinfo=timezone.utc)
    make_stray_session(out / "stray" / "left", facing=90, seed=1, boot_clock=81234.5, created=start)
    make_stray_session(out / "stray" / "forward", facing=0, seed=2, problems=False, boot_clock=4321.0,
                       created=start + timedelta(seconds=2))
    make_stray_session(out / "stray" / "right", facing=-90, seed=3, problems=False, seconds=15.0,
                       boot_clock=990.25, created=start + timedelta(seconds=3))
    make_orb_stations(out / "orb")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    print(make_example(sys.argv[1]))
