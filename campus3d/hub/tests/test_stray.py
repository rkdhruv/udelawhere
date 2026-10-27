import math
from datetime import datetime, timezone

import numpy as np
import pytest

from hub import stray, synthetic


@pytest.fixture(scope="module")
def bad(bad_session):
    return stray.analyze(bad_session)


@pytest.fixture(scope="module")
def clean(clean_session):
    return stray.analyze(clean_session)


def within(t, span, slack=0.6):
    return span[0] - slack <= t <= span[1] + slack


def kinds(result, kind):
    return [s for s in result["stretches"] if s["kind"] == kind]


def test_reads_both_odometry_headers(tmp_path):
    new = synthetic.make_stray_session(tmp_path / "new", seconds=2, problems=False, header="new")
    old = synthetic.make_stray_session(tmp_path / "old", seconds=2, problems=False, header="old")
    a, b = stray.read_odometry(new), stray.read_odometry(old)
    assert np.allclose(a["pos"], b["pos"]) and np.allclose(a["quat"], b["quat"])
    assert a["intrinsics"] is not None and b["intrinsics"] is None
    # Without the per-frame columns, the intrinsics come from camera_matrix.csv
    assert np.allclose(stray.read_intrinsics(old, b), [synthetic.FX, synthetic.FX, 96, 72])


def test_quaternions_turn_the_right_way():
    q = np.array([[0, math.sin(math.pi / 4), 0, math.cos(math.pi / 4)]])  # 90° about y
    r = stray.quat_to_matrix(q)[0]
    assert np.allclose(r @ [0, 0, 1], [1, 0, 0])
    for yaw in np.linspace(-3, 3, 13):
        rot = synthetic.camera_rotation(yaw)
        assert np.allclose(stray.quat_to_matrix(synthetic.matrix_to_quat(rot)[None])[0], rot)


def test_path_and_speed(clean):
    assert clean["duration"] == pytest.approx(24, abs=0.1)
    assert clean["length"] == pytest.approx(24, rel=0.02)
    assert clean["mean_speed"] == pytest.approx(1.0, rel=0.02)
    assert clean["max_speed"] == pytest.approx(1.0, rel=0.05)
    assert clean["frame_rate"] == pytest.approx(30)


def test_clean_session_has_nothing_flagged(clean):
    assert clean["tracking_events"] == []
    assert clean["stretches"] == []
    assert clean["notes"] == []
    assert clean["mean_high_confidence"] == pytest.approx(1.0)
    assert clean["min_overlap"] > stray.MIN_OVERLAP


def test_pose_jump_and_gap_are_tracking_losses(bad):
    events = bad["tracking_events"]
    assert len(events) == 2
    jump, gap = events
    assert jump["time"] == pytest.approx(synthetic.JUMP, abs=0.05) and "jumped" in jump["detail"]
    assert gap["time"] == pytest.approx(synthetic.GAP[1], abs=0.05) and "no frames" in gap["detail"]


def test_jump_is_left_out_of_the_length(bad):
    # 24 s at 1 m/s plus the fast stretch's extra 3 s at 1.4 m/s. The walk carries on through
    # the gap, so that step counts; the 0.6 m jump must not.
    expected = 24 + 3 * 1.4
    assert bad["length"] == pytest.approx(expected, abs=0.2)


def test_fast_walking_and_quick_pan_are_too_fast(bad):
    fast = kinds(bad, "fast")
    assert len(fast) == 2
    walk, pan = fast
    assert within(walk["start"], synthetic.FAST) and within(walk["end"], synthetic.FAST)
    assert "walking up to 2.4 m/s" in walk["detail"]
    assert within(pan["start"], synthetic.PAN) and within(pan["end"], synthetic.PAN)
    assert "overlap" in pan["detail"]
    assert bad["max_speed"] == pytest.approx(2.4, rel=0.05)


def test_blurred_frames_are_flagged(bad):
    (blur,) = kinds(bad, "blur")
    assert within(blur["start"], synthetic.BLUR, 0.3) and within(blur["end"], synthetic.BLUR, 0.3)
    assert blur["first_frame"] == pytest.approx(synthetic.BLUR[0] * synthetic.FPS, abs=10)


def test_low_lidar_confidence_is_flagged(bad):
    (low,) = kinds(bad, "lidar")
    assert within(low["start"], synthetic.LOW_LIDAR, 0.3) and within(low["end"], synthetic.LOW_LIDAR, 0.3)


def test_without_video_there_is_no_blur_check(bad_session):
    result = stray.analyze(bad_session, video=False)
    assert kinds(result, "blur") == []
    assert any("--no-video" in n for n in result["notes"])


def write_odometry(folder, rows):
    folder.mkdir()
    with open(folder / "odometry.csv", "w") as f:
        f.write("timestamp, frame, x, y, z, qx, qy, qz, qw\n")
        for k, (t, x, yaw) in enumerate(rows):
            q = synthetic.matrix_to_quat(synthetic.camera_rotation(yaw))
            f.write(f"{t}, {k:06d}, {x}, 1.4, 0.0, {q[0]}, {q[1]}, {q[2]}, {q[3]}\n")
    return folder


def test_backwards_time_and_fast_turns_are_tracking_losses(tmp_path):
    rows = [(k / 60, k / 60, 0.0) for k in range(120)]
    rows[60] = (rows[58][0], rows[60][1], 0.0)  # timestamp goes back
    rows[90] = (rows[90][0], rows[90][1], 1.5)  # 86° in one frame
    result = stray.analyze(write_odometry(tmp_path / "s", rows))
    details = [e["detail"] for e in result["tracking_events"]]
    assert any("backwards" in d for d in details)
    assert any("turned" in d for d in details)
    assert any("No rgb.mp4" in n for n in result["notes"])


def test_mp4_creation_time(tmp_path, bad_session):
    when = datetime(2026, 11, 21, 13, 30, tzinfo=timezone.utc)
    assert stray.mp4_creation_time(bad_session / "rgb.mp4") == when
    assert stray.mp4_creation_time(tmp_path / "missing.mp4") is None


def test_sessions_together(example):
    sessions = [stray.analyze(example / "stray" / n, video=False) for n in ("left", "forward", "right")]
    together = stray.compare(sessions)
    assert [r["name"] for r in together["sessions"]] == ["left", "forward", "right"]
    assert [r["start_offset"] for r in together["sessions"]] == [0, 2, 3]
    assert not together["approximate_starts"]
    (problem,) = together["problems"]
    assert problem["source"] == "right" and "less than the longest" in problem["text"]


def test_late_start_is_flagged(example):
    sessions = [stray.analyze(example / "stray" / n, video=False) for n in ("left", "forward")]
    sessions[1] = dict(sessions[1], start="2026-11-21T13:30:30+00:00")
    problems = stray.compare(sessions)["problems"]
    assert any("started 30 s after" in p["text"] for p in problems)


def test_runs_merge_when_close():
    t = np.arange(10.0)
    mask = np.array([1, 1, 0, 1, 0, 0, 0, 1, 1, 0], bool)
    assert stray.runs(mask) == [(0, 1), (3, 3), (7, 8)]
    assert stray.merged_runs(mask, t, gap=2) == [(0, 3), (7, 8)]
