"""Stray Scanner sessions: reading the export, and the coverage checks on one session.

The format, from the app's encoders (github.com/strayrobots/scanner, StrayScanner/Helpers) and
the StrayVisualizer wiki:

- `odometry.csv`: a header, then one row per saved frame. Older versions write
  `timestamp, frame, x, y, z, qx, qy, qz, qw`; newer ones add `fx, fy, cx, cy,
  distortion_center_x, distortion_center_y` (the last two may be empty). `timestamp` is ARKit's
  frame time, seconds since the phone booted, so it can't be compared between phones. The
  position is metres in the session's ARKit world frame (y up, gravity aligned; x and z
  horizontal, wherever the session began). The quaternion is camera-to-world with the camera in
  the OpenCV convention (z forward, y down): the app turns ARKit's camera 180° about x.
- `rgb.mp4`: one video frame per odometry row, in order (frame k is row k).
- `depth/NNNNNN.png`: 16-bit, millimetres, 0 for no reading (256 × 192 on current phones);
  older versions saved `.npy`. `confidence/NNNNNN.png`: 8-bit, 0, 1 or 2. Both are named by the
  odometry's frame number, and a frame with no depth from ARKit has no file.
- `camera_matrix.csv`: the 3 × 3 intrinsics of the video frames.

The app may save every frame (60 fps) or every 2nd, 4th, 12th or 60th, and drops frames when
its encoder falls behind; a dropped frame leaves no row, only a longer step in `timestamp`.
"""

import csv
import struct
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np

# Walking: the plan's capture protocol says "walk slowly, at about 1 m/s". Half as fast again is
# still a brisk walk; above it, sustained for a second, the frames thin out and blur.
PROTOCOL_SPEED = 1.0  # m/s
MAX_WALK_SPEED = 1.5  # m/s, averaged over SPEED_WINDOW
SPEED_WINDOW = 1.0  # s

# Tracking loss. Nobody carrying the mount moves faster than a run (3 m/s is three times the
# protocol's pace) or turns faster than about 250°/s, so a step between two frames that implies
# more is ARKit jumping (relocalising) rather than the phone moving.
MAX_PLAUSIBLE_SPEED = 3.0  # m/s between consecutive frames
MAX_PLAUSIBLE_TURN_RATE = 250.0  # degrees/s between consecutive frames
# A gap in the timestamps longer than this loses at least one frame that reconstruction would
# have used (see RECON_FRAME_INTERVAL); ARKit resets also show up as gaps. For sessions saved at
# a low frame rate, a gap is only counted when it is also GAP_FACTOR times the usual step.
MAX_GAP = 0.5  # s
GAP_FACTOR = 3.0

# Overlap. COLMAP will not use all 60 frames a second; we assume it takes about 2 a second from
# each video (to settle in T13), and want consecutive frames it uses to share at least 60% of the
# picture, the usual minimum for reliable matching (Orb's own shot plan uses 40-55% between
# shots taken from one spot; moving shots need more).
RECON_FRAME_INTERVAL = 0.5  # s
MIN_OVERLAP = 0.6
# The distance to the scene, for the overlap estimate, when the LiDAR has no reading: about its
# range. Farther scenes overlap more, so this errs towards flagging.
FALLBACK_DEPTH = 5.0  # m

# Blur. The variance of the Laplacian depends on the scene, so a frame is compared with the
# session's own median; a sharp frame of a blank wall scores lower than a sharp frame of a tree.
# Frames are scaled to BLUR_WIDTH pixels wide first so phones with different resolutions score
# alike.
BLUR_SAMPLE_INTERVAL = 0.25  # s between the frames checked for blur and LiDAR confidence
BLUR_RATIO = 0.35  # flag a frame below this fraction of the session's median sharpness
BLUR_WIDTH = 480  # px

# LiDAR. ARKit's confidence is 2 where the depth is good. The LiDAR reaches about 5 m, so a frame
# that is mostly low confidence is mostly beyond its range (or sky): the depth won't help
# reconstruction there, though the video still can.
MIN_HIGH_CONFIDENCE = 0.5  # share of pixels with confidence 2

# Flagged frames closer together than this are reported as one stretch.
MERGE_GAP = 1.0  # s

ODOMETRY_COLUMNS = ["timestamp", "frame", "x", "y", "z", "qx", "qy", "qz", "qw"]
INTRINSIC_COLUMNS = ["fx", "fy", "cx", "cy"]
MP4_EPOCH = datetime(1904, 1, 1, tzinfo=timezone.utc)


def is_session(path):
    return (Path(path) / "odometry.csv").is_file()


def read_odometry(path):
    """The odometry as arrays: t (s), frame, pos (n × 3), quat (n × 4, x y z w), and the
    per-frame intrinsics (n × 4: fx fy cx cy) when the file has them."""
    with open(Path(path) / "odometry.csv", newline="") as f:
        rows = [r for r in csv.reader(f) if r and any(c.strip() for c in r)]
    header = [h.strip() for h in rows[0]]
    missing = [c for c in ODOMETRY_COLUMNS if c not in header]
    if missing:
        raise ValueError(f"{path}/odometry.csv lacks columns {missing}")
    col = {name: i for i, name in enumerate(header)}

    def column(name):
        return np.array([float(r[col[name]]) for r in rows[1:]])

    out = {
        "t": column("timestamp"),
        "frame": column("frame").astype(int),
        "pos": np.stack([column(c) for c in "xyz"], axis=1),
        "quat": np.stack([column(c) for c in ("qx", "qy", "qz", "qw")], axis=1),
        "intrinsics": None,
    }
    if all(c in col for c in INTRINSIC_COLUMNS):
        try:
            out["intrinsics"] = np.stack([column(c) for c in INTRINSIC_COLUMNS], axis=1)
        except ValueError:  # empty cells
            pass
    return out


def read_intrinsics(path, odometry):
    """fx, fy, cx, cy for the video frames: the median of odometry's per-frame values, else
    camera_matrix.csv, else None."""
    if odometry["intrinsics"] is not None and len(odometry["intrinsics"]):
        return np.median(odometry["intrinsics"], axis=0)
    file = Path(path) / "camera_matrix.csv"
    if file.is_file():
        k = np.loadtxt(file, delimiter=",")
        return np.array([k[0, 0], k[1, 1], k[0, 2], k[1, 2]])
    return None


def quat_to_matrix(q):
    """Rotation matrices (n × 3 × 3) from quaternions (n × 4, x y z w)."""
    q = q / np.linalg.norm(q, axis=1, keepdims=True)
    x, y, z, w = q.T
    return np.stack([
        np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], axis=1),
        np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], axis=1),
        np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], axis=1),
    ], axis=1)


def mp4_creation_time(file):
    """The creation time in an MP4's movie header (mvhd), or None. AVAssetWriter records the
    wall-clock time there, which, unlike ARKit's timestamps, is comparable between phones."""
    try:
        data = Path(file).read_bytes()
    except OSError:
        return None

    def boxes(start, end):
        i = start
        while i + 8 <= end:
            size, kind = struct.unpack_from(">I4s", data, i)
            header = 8
            if size == 1:
                size = struct.unpack_from(">Q", data, i + 8)[0]
                header = 16
            elif size == 0:
                size = end - i
            if size < header:
                return
            yield kind, i + header, i + size
            i += size

    for kind, start, end in boxes(0, len(data)):
        if kind != b"moov":
            continue
        for sub, s, _ in boxes(start, end):
            if sub == b"mvhd":
                version = data[s]
                seconds = (struct.unpack_from(">Q", data, s + 4)[0] if version == 1
                           else struct.unpack_from(">I", data, s + 4)[0])
                return MP4_EPOCH + timedelta(seconds=seconds) if seconds else None
    return None


def runs(mask):
    """(first, last) index pairs of the runs of True in a boolean array."""
    m = np.concatenate([[False], np.asarray(mask, bool), [False]])
    d = np.diff(m.astype(int))
    return list(zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1) - 1))


def merged_runs(mask, t, gap=MERGE_GAP):
    out = []
    for a, b in runs(mask):
        if out and t[a] - t[out[-1][1]] <= gap:
            out[-1] = (out[-1][0], b)
        else:
            out.append((a, b))
    return out


def sample_indices(t, interval):
    """Row indices about `interval` seconds apart."""
    targets = np.arange(t[0], t[-1] + 1e-9, interval)
    idx = np.clip(np.searchsorted(t, targets), 0, len(t) - 1)
    return np.unique(idx)


def spread_samples(n, samples, flags):
    """A per-row mask from flags on sampled rows: each sample stands for the rows up to the
    next sample."""
    mask = np.zeros(n, bool)
    ends = list(samples[1:]) + [n]
    for s, e, f in zip(samples, ends, flags):
        if f:
            mask[s:e] = True
    return mask


def sharpness(gray):
    h, w = gray.shape
    if w > BLUR_WIDTH:
        gray = cv2.resize(gray, (BLUR_WIDTH, round(h * BLUR_WIDTH / w)), interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def video_sharpness(file, rows):
    """Sharpness of the video frames at the given indices, and the video's frame count, size
    and nominal frame rate. Frames past the end of the video are left out."""
    cap = cv2.VideoCapture(str(file))
    if not cap.isOpened():
        return None
    info = {
        "frames": int(cap.get(cv2.CAP_PROP_FRAME_COUNT)),
        "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
        "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
        "fps": float(cap.get(cv2.CAP_PROP_FPS)),
    }
    wanted = set(int(r) for r in rows)
    last = max(wanted) if wanted else -1
    scores = {}
    i = 0
    while i <= last and cap.grab():
        if i in wanted:
            ok, img = cap.retrieve()
            if ok:
                scores[i] = sharpness(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
        i += 1
    cap.release()
    info["decoded"] = i
    return scores, info


def read_depth(path, frame):
    base = Path(path) / "depth" / f"{frame:06d}"
    if base.with_suffix(".png").is_file():
        return cv2.imread(str(base.with_suffix(".png")), cv2.IMREAD_UNCHANGED)
    if base.with_suffix(".npy").is_file():
        return np.load(base.with_suffix(".npy"))
    return None


def read_confidence(path, frame):
    file = Path(path) / "confidence" / f"{frame:06d}.png"
    if not file.is_file():
        return None
    img = cv2.imread(str(file), cv2.IMREAD_UNCHANGED)
    return img[:, :, 0] if img is not None and img.ndim == 3 else img


def lidar_stats(path, frame):
    """Share of high-confidence pixels and the median good depth (m) of one frame."""
    conf = read_confidence(path, frame)
    depth = read_depth(path, frame)
    share = float(np.mean(conf == 2)) if conf is not None else None
    median = None
    if depth is not None:
        good = depth > 0
        if conf is not None and conf.shape == depth.shape:
            good &= conf == 2
        if good.mean() > 0.05:
            median = float(np.median(depth[good])) / 1000
    return share, median


def overlap(pos, rot, depth, intr, i, j):
    """Estimated share of the picture frames i and j have in common (arrays of pairs): the
    centre of frame i, at the scene depth, projected into frame j; the shift along each image
    axis takes away that share of the picture. Rotation about the optical axis is ignored."""
    fx, fy, cx, cy = intr
    w, h = 2 * cx, 2 * cy
    p = pos[i] + rot[i][:, :, 2] * depth[:, None]
    c = np.einsum("nji,nj->ni", rot[j], p - pos[j])
    ahead = c[:, 2] > 0.05
    z = np.where(ahead, c[:, 2], 1)
    du = np.abs(fx * c[:, 0] / z)
    dv = np.abs(fy * c[:, 1] / z)
    ov = np.clip(1 - du / w, 0, 1) * np.clip(1 - dv / h, 0, 1)
    return np.where(ahead, ov, 0.0)


def analyze(path, video=True):
    """All the checks on one session. Returns a JSON-ready dict; arrays used for drawing are
    under the key "_draw"."""
    path = Path(path)
    odo = read_odometry(path)
    t, pos, quat = odo["t"], odo["pos"], odo["quat"]
    n = len(t)
    notes = []
    if n < 2:
        raise ValueError(f"{path}: odometry.csv has {n} rows")
    rot = quat_to_matrix(quat)
    dt = np.diff(t)
    median_dt = float(np.median(dt[dt > 0])) if np.any(dt > 0) else 0.0
    step = np.linalg.norm(np.diff(pos, axis=0), axis=1)
    hstep = np.linalg.norm(np.diff(pos[:, [0, 2]], axis=0), axis=1)
    dots = np.abs(np.sum(quat[:-1] * quat[1:], axis=1)
                  / np.linalg.norm(quat[:-1], axis=1) / np.linalg.norm(quat[1:], axis=1))
    turn = np.degrees(2 * np.arccos(np.clip(dots, 0, 1)))
    # Timestamp jitter can make one step very short; don't let that inflate the rates.
    safe_dt = np.maximum(dt, 0.5 * median_dt) if median_dt else np.maximum(dt, 1e-3)

    # Tracking loss, per step between consecutive rows
    gap_limit = max(MAX_GAP, GAP_FACTOR * median_dt)
    events = []
    lost = np.zeros(n - 1, bool)
    for k in range(n - 1):
        reasons = []
        if dt[k] <= 0:
            reasons.append(f"time went backwards or stood still ({dt[k]:+.3f} s)")
        elif dt[k] > gap_limit:
            reasons.append(f"{dt[k]:.2f} s with no frames")
        speed = step[k] / safe_dt[k]
        if speed > MAX_PLAUSIBLE_SPEED and dt[k] <= gap_limit:
            reasons.append(f"pose jumped {step[k]:.2f} m in {dt[k]:.3f} s ({speed:.0f} m/s)")
        rate = turn[k] / safe_dt[k]
        if rate > MAX_PLAUSIBLE_TURN_RATE and dt[k] <= gap_limit:
            reasons.append(f"pose turned {turn[k]:.0f}° in {dt[k]:.3f} s ({rate:.0f}°/s)")
        if reasons:
            lost[k] = True
            events.append({"kind": "tracking", "time": float(t[k + 1] - t[0]),
                           "frame": int(odo["frame"][k + 1]), "row": k + 1,
                           "detail": "; ".join(reasons)})

    # Length and speed, leaving out jumps (a gap's step is real movement, so it stays)
    jump = lost & (dt <= gap_limit)
    moved = np.where(jump, 0.0, hstep)
    length = float(moved.sum())
    duration = float(t[-1] - t[0])
    # Speed over a window centred on each frame
    cum = np.concatenate([[0.0], np.cumsum(moved)])
    lo = np.searchsorted(t, t - SPEED_WINDOW / 2)
    hi = np.minimum(np.searchsorted(t, t + SPEED_WINDOW / 2, side="right") - 1, n - 1)
    span = t[hi] - t[lo]
    has = span >= SPEED_WINDOW / 2
    window_speed = np.full(n, np.nan)
    window_speed[has] = (cum[hi[has]] - cum[lo[has]]) / span[has]
    if not np.any(has):
        window_speed[:] = length / max(duration, 1e-6)
    max_speed = float(np.nanmax(window_speed))

    # Samples for blur and LiDAR
    samples = sample_indices(t, BLUR_SAMPLE_INTERVAL)
    frames = odo["frame"]

    lidar_share = np.full(len(samples), np.nan)
    sample_depth = np.full(len(samples), np.nan)
    has_lidar = (path / "confidence").is_dir() or (path / "depth").is_dir()
    if has_lidar:
        for s, row in enumerate(samples):
            share, depth = lidar_stats(path, int(frames[row]))
            lidar_share[s] = np.nan if share is None else share
            sample_depth[s] = np.nan if depth is None else depth
        if np.all(np.isnan(lidar_share)):
            notes.append("No confidence maps found, so the LiDAR check was skipped.")
    else:
        notes.append("No depth or confidence folders, so the LiDAR check was skipped.")
    low_lidar = spread_samples(n, samples, np.nan_to_num(lidar_share, nan=1.0) < MIN_HIGH_CONFIDENCE)

    # Overlap between frames about RECON_FRAME_INTERVAL apart
    intr = read_intrinsics(path, odo)
    low_overlap = np.zeros(n, bool)
    min_overlap = None
    overlap_values = np.full(n, np.nan)
    if intr is None:
        notes.append("No intrinsics (camera_matrix.csv or odometry columns), so overlap wasn't "
                     "estimated.")
    else:
        j = np.searchsorted(t, t + RECON_FRAME_INTERVAL)
        j = np.maximum(j, np.arange(n) + 1)
        ok = j < n
        i_idx = np.flatnonzero(ok)
        j_idx = j[ok]
        lost_cum = np.concatenate([[0], np.cumsum(lost)])
        clean = lost_cum[j_idx] - lost_cum[i_idx] == 0
        i_idx, j_idx = i_idx[clean], j_idx[clean]
        per_row_depth = np.interp(np.arange(n), samples,
                                  np.where(np.isnan(sample_depth), FALLBACK_DEPTH, sample_depth))
        if len(i_idx):
            ov = overlap(pos, rot, per_row_depth[i_idx], intr, i_idx, j_idx)
            # Each pair is marked at the frame halfway between its two frames
            mid = np.searchsorted(t, (t[i_idx] + t[j_idx]) / 2)
            np.fmin.at(overlap_values, mid, ov)
            low_overlap[mid[ov < MIN_OVERLAP]] = True
            min_overlap = float(ov.min())
    fast_walk = np.nan_to_num(window_speed, nan=0.0) > MAX_WALK_SPEED
    too_fast = fast_walk | low_overlap

    # Blur
    sharp = np.full(len(samples), np.nan)
    video_info = None
    rgb = path / "rgb.mp4"
    if video and rgb.is_file():
        result = video_sharpness(rgb, samples)
        if result is None:
            notes.append("rgb.mp4 couldn't be opened, so blur wasn't checked.")
        else:
            scores, video_info = result
            for s, row in enumerate(samples):
                if row in scores:
                    sharp[s] = scores[row]
            if video_info["frames"] != n:
                notes.append(f"rgb.mp4 has {video_info['frames']} frames but odometry.csv has {n} "
                             "rows, so the video and the poses may not line up exactly.")
    elif not video:
        notes.append("Blur wasn't checked (--no-video).")
    else:
        notes.append("No rgb.mp4, so blur wasn't checked.")
    median_sharp = float(np.nanmedian(sharp)) if np.any(~np.isnan(sharp)) else None
    blur_flags = (sharp < BLUR_RATIO * median_sharp) if median_sharp else np.zeros(len(samples), bool)
    blurred = spread_samples(n, samples, blur_flags)

    # Stretches
    rel = t - t[0]
    stretches = []

    def add(kind, mask, describe):
        for a, b in merged_runs(mask, t):
            stretches.append({"kind": kind, "start": float(rel[a]), "end": float(rel[b]),
                              "first_frame": int(frames[a]), "last_frame": int(frames[b]),
                              "rows": [int(a), int(b)], "detail": describe(a, b)})

    def describe_fast(a, b):
        parts = []
        sp = np.nanmax(window_speed[a:b + 1]) if np.any(~np.isnan(window_speed[a:b + 1])) else None
        if sp is not None and sp > MAX_WALK_SPEED:
            parts.append(f"walking up to {sp:.1f} m/s")
        ov = overlap_values[a:b + 1]
        if np.any(ov < MIN_OVERLAP):
            parts.append(f"overlap down to {np.nanmin(ov):.0%} between frames "
                         f"{RECON_FRAME_INTERVAL:g} s apart")
        return "; ".join(parts) or "fast"

    def describe_blur(a, b):
        in_run = (samples >= a) & (samples <= b) & ~np.isnan(sharp)
        worst = np.nanmin(sharp[in_run]) / median_sharp if np.any(in_run) else None
        return f"sharpness down to {worst:.0%} of the session's median" if worst is not None else "blurred"

    def describe_lidar(a, b):
        in_run = (samples >= a) & (samples <= b) & ~np.isnan(lidar_share)
        mean = np.nanmean(lidar_share[in_run]) if np.any(in_run) else None
        return (f"{mean:.0%} of pixels high confidence on average; mostly beyond LiDAR range"
                if mean is not None else "low confidence")

    add("fast", too_fast, describe_fast)
    add("blur", blurred, describe_blur)
    add("lidar", low_lidar, describe_lidar)
    stretches.sort(key=lambda s: s["start"])

    created = mp4_creation_time(rgb) if rgb.is_file() else None
    if created:
        start, start_source = created, "rgb.mp4 creation time"
    else:
        source = rgb if rgb.is_file() else path / "odometry.csv"
        start = datetime.fromtimestamp(source.stat().st_mtime, timezone.utc) - timedelta(seconds=duration)
        start_source = f"modification time of {source.name}, less the duration (approximate)"

    flagged_time = {kind: float(sum(s["end"] - s["start"] for s in stretches if s["kind"] == kind))
                    for kind in ("fast", "blur", "lidar")}
    step_px = max(1, n // 2000)
    keep = np.unique(np.concatenate([np.arange(0, n, step_px), [n - 1],
                                     np.flatnonzero(lost), np.flatnonzero(lost) + 1]))
    return {
        "type": "stray",
        "name": path.name,
        "path": str(path),
        "frames": n,
        "frame_rate": round(1 / median_dt, 2) if median_dt else None,
        "start": start.isoformat(timespec="seconds"),
        "start_source": start_source,
        "clock_start": float(t[0]),
        "duration": duration,
        "length": length,
        "mean_speed": length / duration if duration > 0 else 0.0,
        "max_speed": max_speed,
        "min_overlap": min_overlap,
        "median_sharpness": median_sharp,
        "mean_high_confidence": float(np.nanmean(lidar_share)) if np.any(~np.isnan(lidar_share)) else None,
        "median_depth": float(np.nanmedian(sample_depth)) if np.any(~np.isnan(sample_depth)) else None,
        "video": video_info,
        "tracking_events": events,
        "stretches": stretches,
        "flagged_seconds": flagged_time,
        "notes": notes,
        "_draw": {
            "xz": pos[:, [0, 2]],
            "keep": keep,
            "lost_steps": np.flatnonzero(lost),
            "rel": rel,
            "samples": samples,
            "sharp": sharp,
            "lidar": lidar_share,
            "speed": window_speed,
        },
    }


# Several sessions recorded together, as by the mount's three phones. The phones are started by
# hand one after another, which takes a few seconds; more than START_TOLERANCE apart, they
# weren't started together. A phone that stops DURATION_TOLERANCE before the others probably
# stopped by itself (heat, storage), leaving its side uncovered.
START_TOLERANCE = 10.0  # s
DURATION_TOLERANCE = 5.0  # s


def compare(sessions):
    """Start times and durations of sessions recorded together."""
    starts = [datetime.fromisoformat(s["start"]) for s in sessions]
    first = min(starts)
    longest = max(s["duration"] for s in sessions)
    rows = []
    problems = []
    for s, start in zip(sessions, starts):
        offset = (start - first).total_seconds()
        short = longest - s["duration"]
        rows.append({"name": s["name"], "start": s["start"], "start_offset": offset,
                     "start_source": s["start_source"], "duration": s["duration"],
                     "shorter_than_longest": short})
        if offset > START_TOLERANCE:
            problems.append({"severity": "warning", "source": s["name"],
                             "text": f"started {offset:.0f} s after the first phone"})
        if short > DURATION_TOLERANCE:
            problems.append({"severity": "serious", "source": s["name"],
                             "text": f"recorded {short:.0f} s less than the longest session: did it "
                                     "stop by itself (heat, storage)?"})
    rows.sort(key=lambda r: r["start_offset"])
    approximate = any("approximate" in s["start_source"] for s in sessions)
    return {"sessions": rows, "problems": problems, "approximate_starts": approximate}
