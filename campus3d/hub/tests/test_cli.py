import json

import pytest

from hub import cli


@pytest.fixture(scope="module")
def run(example, tmp_path_factory):
    out = tmp_path_factory.mktemp("report") / "report.html"
    summary = cli.run([str(example)], out, log=lambda *a: None)
    return out, summary


def test_finds_every_capture_and_session(example):
    captures, sessions, empty = cli.discover([example])
    assert len(captures) == 8 and [s.name for s in sessions] == ["forward", "left", "right"]
    assert empty == []
    # A single capture or session folder, or its JSON or CSV, works too
    assert cli.discover([captures[0] / "capture.json"])[0] == [captures[0]]
    assert cli.discover([sessions[0]])[1] == [sessions[0]]


def test_report_and_summary_are_written(run):
    out, summary = run
    html = out.read_text()
    data = json.loads(out.with_suffix(".json").read_text())  # strict JSON: no NaN
    assert data["counts"] == summary["counts"] == {"critical": 3, "serious": 6, "warning": 0, "note": 4}
    assert len(data["stray_sessions"]) == 3 and len(data["orb_captures"]) == 8
    assert "_draw" not in data["stray_sessions"][0]
    assert [s["name"] for s in data["stray_sessions"]] == ["left", "forward", "right"]  # by start


def test_report_is_self_contained(run):
    html = run[0].read_text()
    for external in ("<script", "<link", 'src="http', "url(http", "@import"):
        assert external not in html
    assert "prefers-color-scheme: dark" in html
    assert html.count("<svg") > 10
    assert "pose jumped" in html and "9.0 m between stations 5 and 6" in html
    assert "aligning them" in html  # says ARKit frames are per phone


def test_nothing_to_check(tmp_path):
    with pytest.raises(SystemExit):
        cli.run([str(tmp_path)], tmp_path / "r.html", log=lambda *a: None)
    with pytest.raises(SystemExit):
        cli.run([str(tmp_path / "missing")], tmp_path / "r.html", log=lambda *a: None)
