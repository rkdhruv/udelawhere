"""Checks Orb captures and Stray Scanner sessions for what needs re-capturing, and writes an HTML
report with a JSON summary beside it.

    uv run coverage PATH... --out report.html
"""

import argparse
import sys
from collections import defaultdict
from pathlib import Path

from . import orb, report, stray

SKIP = {".git", ".venv", "node_modules", "depth", "confidence", "distortion"}


def discover(paths):
    """Orb capture folders and Stray Scanner session folders in or under the given paths."""
    captures, sessions, empty = [], [], []

    def walk(p):
        if orb.is_capture(p):
            captures.append(p)
            return True
        if stray.is_session(p):
            sessions.append(p)
            return True
        found = False
        for child in sorted(p.iterdir()):
            if child.is_dir() and child.name not in SKIP and not child.name.startswith("."):
                found = walk(child) or found
        return found

    for raw in paths:
        p = Path(raw)
        if p.is_file() and p.name in ("capture.json", "odometry.csv"):
            p = p.parent
        if not p.is_dir():
            raise SystemExit(f"coverage: {raw} is not a folder")
        if not walk(p):
            empty.append(raw)
    return sorted(set(captures)), sorted(set(sessions)), empty


def run(paths, out, json_out=None, video=True, shot_blur=True, log=print):
    captures_dirs, session_dirs, empty = discover(paths)
    for e in empty:
        log(f"coverage: no Orb captures or Stray Scanner sessions in {e}")
    if not captures_dirs and not session_dirs:
        raise SystemExit("coverage: nothing to check")

    sessions = []
    for d in session_dirs:
        log(f"Stray Scanner session {d}")
        try:
            sessions.append(stray.analyze(d, video=video))
        except (ValueError, OSError) as e:
            log(f"  skipped: {e}")
    sessions.sort(key=lambda s: s["start"])
    comparison = stray.compare(sessions) if len(sessions) > 1 else None

    captures = []
    for d in captures_dirs:
        try:
            captures.append(orb.analyze(d, blur=shot_blur))
        except (ValueError, KeyError, OSError) as e:
            log(f"Orb capture {d} skipped: {e}")
    groups = defaultdict(list)
    for c in captures:
        groups[c["folder"] or "Top level of the library"].append(c)
    sets = [orb.station_set(name, cs) for name, cs in sorted(groups.items())]
    if captures:
        log(f"{len(captures)} Orb captures in {len(sets)} set(s)")

    html, summary = report.build(sessions, comparison, captures, sets, [str(p) for p in paths])
    out = Path(out)
    json_out = Path(json_out) if json_out else out.with_suffix(".json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html)
    json_out.write_text(report.to_json(summary))
    c = summary["counts"]
    log(f"Re-capture: {c['critical']}, problems: {c['serious']}, to check: {c['warning']}, notes: {c['note']}")
    log(f"Report: {out}\nSummary: {json_out}")
    return summary


def main(argv=None):
    parser = argparse.ArgumentParser(prog="coverage", description=__doc__.split("\n\n")[0])
    parser.add_argument("paths", nargs="+", metavar="PATH",
                        help="an Orb capture folder, a folder of them, or a Stray Scanner session folder "
                             "(folders are searched for both)")
    parser.add_argument("--out", default="coverage.html", help="the HTML report (default: coverage.html)")
    parser.add_argument("--json", help="the JSON summary (default: the report's name with .json)")
    parser.add_argument("--no-video", action="store_true", help="skip decoding rgb.mp4 (no blur check)")
    parser.add_argument("--no-shot-blur", action="store_true", help="skip the blur check on Orb's shots")
    args = parser.parse_args(argv)
    run(args.paths, args.out, args.json, video=not args.no_video, shot_blur=not args.no_shot_blur)
    return 0


if __name__ == "__main__":
    sys.exit(main())
