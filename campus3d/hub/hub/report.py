"""The coverage report: one self-contained HTML file (inline CSS and SVG, no network) and a JSON
summary beside it."""

import base64
import io
import json
import math
from datetime import datetime, timezone
from html import escape
from pathlib import Path

import numpy as np

from . import orb as orb_checks
from . import stray as stray_checks

KINDS = {
    "tracking": "Tracking lost",
    "fast": "Too fast",
    "blur": "Blurred",
    "lidar": "LiDAR low",
}
SEVERITY = {
    "critical": ("✕", "Re-capture"),
    "serious": ("▲", "Problem"),
    "warning": ("!", "Check"),
    "note": ("i", "Note"),
    "ok": ("✓", "OK"),
}
# What each stretch kind means for the to-do list
KIND_SEVERITY = {"tracking": "critical", "fast": "serious", "blur": "serious", "lidar": "note"}

CSS = """
.viz-root {
  color-scheme: light;
  --surface-1: #fcfcfb; --surface-2: #f3f2ee; --border: #dddcd6;
  --text-primary: #0b0b0b; --text-secondary: #52514e; --text-muted: #8a8984;
  --grid: #e4e3df; --path: #9a9993;
  --kind-blur: #2a78d6; --kind-fast: #eb6834; --kind-lidar: #1baf7a;
  --good: #0ca30c; --warning: #fab219; --serious: #ec835a; --critical: #d03b3b; --note: #8a8984;
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .viz-root {
    color-scheme: dark;
    --surface-1: #1a1a19; --surface-2: #242423; --border: #3a3a37;
    --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #8f8e86;
    --grid: #383835; --path: #77766f;
    --kind-blur: #3987e5; --kind-fast: #d95926; --kind-lidar: #199e70;
  }
}
:root[data-theme="dark"] .viz-root {
  color-scheme: dark;
  --surface-1: #1a1a19; --surface-2: #242423; --border: #3a3a37;
  --text-primary: #f0efec; --text-secondary: #c3c2b7; --text-muted: #8f8e86;
  --grid: #383835; --path: #77766f;
  --kind-blur: #3987e5; --kind-fast: #d95926; --kind-lidar: #199e70;
}
html, body { margin: 0; }
.viz-root {
  background: var(--surface-1); color: var(--text-primary); min-height: 100vh;
  font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  padding: 16px clamp(12px, 3vw, 40px) 48px; box-sizing: border-box;
}
h1 { font-size: 1.6em; margin: 0 0 4px; }
h2 { font-size: 1.25em; margin: 32px 0 8px; padding-bottom: 4px; border-bottom: 1px solid var(--border); }
h3 { font-size: 1.05em; margin: 20px 0 6px; }
p, li { max-width: 80ch; }
.meta, .caption, .muted { color: var(--text-secondary); font-size: 0.9em; }
code { font-size: 0.92em; }
.callout { background: var(--surface-2); border-left: 3px solid var(--text-muted); padding: 8px 12px; border-radius: 4px; }
.card { background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; margin: 12px 0; }
.tiles { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
.tile { background: var(--surface-1); border: 1px solid var(--border); border-radius: 6px; padding: 6px 10px; min-width: 7.5em; }
.tile .v { font-size: 1.2em; font-weight: 600; font-variant-numeric: tabular-nums; }
.tile .k { color: var(--text-secondary); font-size: 0.8em; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.grid figure { margin: 0; }
figure { margin: 8px 0; }
figcaption { color: var(--text-secondary); font-size: 0.85em; }
svg { display: block; max-width: 100%; height: auto; }
svg text { fill: var(--text-secondary); font: 11px system-ui, sans-serif; }
svg .label { fill: var(--text-primary); font-weight: 600; }
.bg { fill: var(--surface-1); stroke: var(--border); }
.gridline { stroke: var(--grid); stroke-width: 1; }
.path { fill: none; stroke: var(--path); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.k-fast { stroke: var(--kind-fast); fill: var(--kind-fast); }
.k-blur { stroke: var(--kind-blur); fill: var(--kind-blur); }
.k-lidar { stroke: var(--kind-lidar); fill: var(--kind-lidar); }
.k-tracking { stroke: var(--text-primary); fill: var(--text-primary); }
.stretch { fill: none; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; opacity: 0.9; }
.stretch:hover, .lane rect:hover { opacity: 1; stroke-width: 7; }
.jump { fill: none; stroke-width: 2; stroke-dasharray: 3 3; }
.xmark { fill: none; stroke-width: 2.5; stroke-linecap: round; }
.endpoint { fill: var(--text-primary); stroke: var(--surface-1); stroke-width: 2; }
.scale { stroke: var(--text-secondary); stroke-width: 2; fill: none; }
.lane rect { stroke: none; opacity: 0.85; }
.acc { fill: var(--text-muted); fill-opacity: 0.12; stroke: var(--text-muted); stroke-opacity: 0.5; stroke-dasharray: 2 3; }
.link { stroke: var(--path); stroke-width: 2; fill: none; }
.link.gap { stroke: var(--serious); stroke-dasharray: 6 4; stroke-width: 2.5; }
.link.untrusted { stroke-dasharray: 1 4; stroke-linecap: round; }
.heading { stroke: var(--text-primary); stroke-width: 1.5; fill: var(--text-primary); }
.station { stroke: var(--surface-1); stroke-width: 2; }
.s-ok { fill: var(--good); } .s-note { fill: var(--note); } .s-warning { fill: var(--warning); }
.s-serious { fill: var(--serious); } .s-critical { fill: var(--critical); }
table { border-collapse: collapse; margin: 8px 0; font-size: 0.9em; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 4px 10px 4px 0; border-bottom: 1px solid var(--border); vertical-align: top; }
th { color: var(--text-secondary); font-weight: 600; }
td.num, th.num { text-align: right; white-space: nowrap; }
a { color: var(--kind-blur); }
.scroll { overflow-x: auto; }
.badge { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; font-weight: 600; font-size: 0.85em; }
.badge i { font-style: normal; display: inline-grid; place-items: center; width: 1.35em; height: 1.35em; border-radius: 50%; color: #0b0b0b; font-size: 0.8em; }
.b-critical i { background: var(--critical); color: #fff; } .b-serious i { background: var(--serious); }
.b-warning i { background: var(--warning); } .b-note i { background: var(--note); color: #fff; }
.b-ok i { background: var(--good); color: #fff; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 0.85em; color: var(--text-secondary); margin: 4px 0; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend svg { display: inline; }
.todo { list-style: none; padding: 0; }
.todo li { padding: 6px 0; border-bottom: 1px solid var(--border); display: grid; grid-template-columns: 8.5em 1fr; gap: 8px; max-width: none; }
.todo .where { color: var(--text-secondary); }
.thumb { width: 96px; height: auto; border-radius: 3px; display: block; }
details summary { cursor: pointer; color: var(--text-secondary); }
@media print { .viz-root { padding: 0; } .card { break-inside: avoid; } }
"""


def clock(seconds):
    """m:ss.s, as a video player shows it."""
    m, s = divmod(max(seconds, 0.0), 60)
    return f"{int(m)}:{s:04.1f}"


def badge(severity):
    icon, label = SEVERITY[severity]
    return f'<span class="badge b-{severity}"><i aria-hidden="true">{icon}</i>{label}</span>'


def fmt(value, spec, unit="", missing="–"):
    return missing if value is None or (isinstance(value, float) and math.isnan(value)) else f"{value:{spec}}{unit}"


def nice_length(target):
    for v in (0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000):
        if v >= target:
            return v
    return 1000


class Frame:
    """Maps metres to SVG pixels with equal scale on both axes."""

    def __init__(self, xs, ys, width, height, pad=28, flip_y=False, min_extent=2.0):
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        dx, dy = max(x1 - x0, min_extent), max(y1 - y0, min_extent)
        self.s = min((width - 2 * pad) / dx, (height - 2 * pad) / dy)
        self.cx, self.cy, self.w, self.h, self.flip = cx, cy, width, height, flip_y

    def __call__(self, x, y):
        px = self.w / 2 + (x - self.cx) * self.s
        py = self.h / 2 + ((self.cy - y) if self.flip else (y - self.cy)) * self.s
        return px, py

    def scale_bar(self):
        metres = nice_length(self.w / 4 / self.s)
        px = metres * self.s
        x, y = 12, self.h - 12
        return (f'<path class="scale" d="M{x},{y - 5}V{y}H{x + px:.1f}V{y - 5}"/>'
                f'<text x="{x + px + 6:.1f}" y="{y}">{metres:g} m</text>')


def points(pairs):
    return " ".join(f"{x:.1f},{y:.1f}" for x, y in pairs)


def xmark(x, y, r=5, cls="k-tracking"):
    return f'<path class="xmark {cls}" d="M{x - r:.1f},{y - r:.1f}L{x + r:.1f},{y + r:.1f}M{x - r:.1f},{y + r:.1f}L{x + r:.1f},{y - r:.1f}"/>'


def path_svg(session, width=560, height=420, small=False):
    """The session's path from above (ARKit x right, z down the page), with flagged stretches."""
    d = session["_draw"]
    xz = d["xz"]
    f = Frame(xz[:, 0], xz[:, 1], width, height, pad=20 if small else 28)
    lost = set(int(k) for k in d["lost_steps"])
    keep = d["keep"]
    lost_sorted = np.array(sorted(lost))
    parts = [f'<svg viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" '
             f'aria-label="Path of {escape(session["name"])} seen from above">',
             f'<rect class="bg" x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="6"/>']
    # The path, broken where tracking was lost
    line = []
    for a, b in zip(keep, list(keep[1:]) + [None]):
        line.append(f(*xz[a]))
        broken = b is None or (len(lost_sorted) and np.any((lost_sorted >= a) & (lost_sorted < b)))
        if broken:
            if len(line) > 1:
                parts.append(f'<polyline class="path" points="{points(line)}"/>')
            line = []
    stride = max(1, len(xz) // 2000)
    for s in session["stretches"]:
        a, b = s["rows"]
        rows = list(range(a, b + 1, stride)) + [b]
        pts = [f(*xz[r]) for r in rows]
        if len(pts) == 1:
            pts.append((pts[0][0] + 0.1, pts[0][1]))
        title = f'{KINDS[s["kind"]]} {clock(s["start"])}–{clock(s["end"])}: {s["detail"]}'
        parts.append(f'<polyline class="stretch k-{s["kind"]}" points="{points(pts)}">'
                     f'<title>{escape(title)}</title></polyline>')
    for e in session["tracking_events"]:
        r = e["row"]
        (x0, y0), (x1, y1) = f(*xz[r - 1]), f(*xz[r])
        title = f'Tracking lost at {clock(e["time"])} (frame {e["frame"]}): {e["detail"]}'
        parts.append(f'<g><title>{escape(title)}</title>'
                     f'<line class="jump k-tracking" x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}"/>'
                     f'{xmark(x1, y1)}</g>')
    sx, sy = f(*xz[0])
    ex, ey = f(*xz[-1])
    parts.append(f'<circle class="endpoint" cx="{sx:.1f}" cy="{sy:.1f}" r="5"><title>Start</title></circle>')
    parts.append(f'<rect class="endpoint" x="{ex - 4.5:.1f}" y="{ey - 4.5:.1f}" width="9" height="9"><title>End</title></rect>')
    if not small:
        for x, y, text, dy in ((sx, sy, "start", -8), (ex, ey, "end", 16)):
            right = x > width - 60
            parts.append(f'<text class="label" x="{x - 8 if right else x + 8:.1f}" y="{y + dy:.1f}" '
                         f'text-anchor="{"end" if right else "start"}">{text}</text>')
    parts.append(f.scale_bar())
    parts.append("</svg>")
    return "".join(parts)


def timeline_svg(session, width=800):
    """The session's flagged stretches along time, one lane per kind, to find them in the video."""
    lanes = ["tracking", "fast", "blur", "lidar"]
    left, right, lane_h, top = 96, 12, 18, 6
    height = top + lane_h * len(lanes) + 26
    dur = max(session["duration"], 1e-6)
    span = width - left - right

    def x(t):
        return left + t / dur * span

    parts = [f'<svg viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" '
             f'aria-label="Flagged stretches of {escape(session["name"])} along time">']
    step = nice_length(dur / 8)
    t = 0.0
    while t <= dur + 1e-9:
        parts.append(f'<line class="gridline" x1="{x(t):.1f}" x2="{x(t):.1f}" y1="{top}" y2="{top + lane_h * len(lanes)}"/>'
                     f'<text x="{x(t):.1f}" y="{height - 8}" text-anchor="middle">{clock(t)}</text>')
        t += step
    for k, kind in enumerate(lanes):
        y = top + k * lane_h
        parts.append(f'<text x="0" y="{y + lane_h - 5}">{KINDS[kind]}</text>')
        parts.append(f'<line class="gridline" x1="{left}" x2="{width - right}" y1="{y + lane_h / 2}" y2="{y + lane_h / 2}"/>')
        parts.append('<g class="lane">')
        if kind == "tracking":
            for e in session["tracking_events"]:
                title = f'{clock(e["time"])} (frame {e["frame"]}): {e["detail"]}'
                parts.append(f'<g><title>{escape(title)}</title>{xmark(x(e["time"]), y + lane_h / 2, 5)}</g>')
        else:
            for s in session["stretches"]:
                if s["kind"] != kind:
                    continue
                x0, x1 = x(s["start"]), max(x(s["end"]), x(s["start"]) + 3)
                title = f'{clock(s["start"])}–{clock(s["end"])}, frames {s["first_frame"]}–{s["last_frame"]}: {s["detail"]}'
                parts.append(f'<rect class="k-{kind}" x="{x0:.1f}" y="{y + 3}" width="{x1 - x0:.1f}" '
                             f'height="{lane_h - 6}" rx="2"><title>{escape(title)}</title></rect>')
        parts.append("</g>")
    parts.append("</svg>")
    return "".join(parts)


def path_legend():
    def line(cls, dash=""):
        return (f'<svg width="22" height="10" aria-hidden="true"><line class="{cls}" x1="1" y1="5" x2="21" y2="5" '
                f'style="stroke-width:4{dash}"/></svg>')

    items = [
        f'{line("path")} path walked',
        f'<svg width="12" height="12" aria-hidden="true">{xmark(6, 6, 4)}</svg> {KINDS["tracking"]} (dashed: the jump)',
        f'{line("k-fast")} {KINDS["fast"]}',
        f'{line("k-blur")} {KINDS["blur"]}',
        f'{line("k-lidar")} {KINDS["lidar"]} (mostly beyond range)',
        '<svg width="12" height="12" aria-hidden="true"><circle class="endpoint" cx="6" cy="6" r="4"/></svg> start',
        '<svg width="12" height="12" aria-hidden="true"><rect class="endpoint" x="2" y="2" width="8" height="8"/></svg> end',
    ]
    return '<div class="legend">' + "".join(f"<span>{i}</span>" for i in items) + "</div>"


def session_problems(s):
    out = []
    for e in s["tracking_events"]:
        out.append({"severity": "critical", "source": s["name"], "kind": "tracking",
                    "where": f'{clock(e["time"])}, frame {e["frame"]}', "text": e["detail"]})
    for st in s["stretches"]:
        out.append({"severity": KIND_SEVERITY[st["kind"]], "source": s["name"], "kind": st["kind"],
                    "where": f'{clock(st["start"])}–{clock(st["end"])}, frames {st["first_frame"]}–{st["last_frame"]}',
                    "text": f'{KINDS[st["kind"]]}: {st["detail"]}'})
    return out


def tiles(items):
    return '<div class="tiles">' + "".join(
        f'<div class="tile"><div class="v">{v}</div><div class="k">{escape(k)}</div></div>' for k, v in items) + "</div>"


def session_section(s):
    fs = s["flagged_seconds"]
    out = [f'<article class="card" id="s-{escape(s["name"])}"><h3>{escape(s["name"])}</h3>',
           f'<p class="meta"><code>{escape(s["path"])}</code></p>',
           tiles([
               ("duration", clock(s["duration"])),
               ("length walked", f'{s["length"]:.1f} m'),
               ("mean speed", f'{s["mean_speed"]:.2f} m/s'),
               ("max speed (1 s)", f'{s["max_speed"]:.2f} m/s'),
               ("frames", f'{s["frames"]} @ {fmt(s["frame_rate"], ".0f")} fps'),
               ("tracking losses", str(len(s["tracking_events"]))),
               ("too fast", f'{fs["fast"]:.1f} s'),
               ("blurred", f'{fs["blur"]:.1f} s'),
               ("LiDAR high confidence", fmt(s["mean_high_confidence"], ".0%")),
               ("lowest overlap", fmt(s["min_overlap"], ".0%")),
           ]),
           '<figure>', path_svg(s), '<figcaption>Seen from above in this phone\'s own ARKit frame '
           '(x across, z down the page): not north-up, and not aligned with the other phones. '
           'Hover a mark for its time.</figcaption></figure>',
           path_legend(),
           '<figure class="scroll">', timeline_svg(s),
           '<figcaption>Flagged stretches along the session; times are from the first frame, as in '
           'the video.</figcaption></figure>']
    problems = session_problems(s)
    if problems:
        out.append('<div class="scroll"><table><thead><tr><th></th><th>Video time, frames</th><th>What</th></tr></thead><tbody>')
        for p in sorted(problems, key=lambda p: p["where"]):
            out.append(f'<tr><td>{badge(p["severity"])}</td><td>{escape(p["where"])}</td><td>{escape(p["text"])}</td></tr>')
        out.append("</tbody></table></div>")
    else:
        out.append(f'<p>{badge("ok")} Nothing flagged.</p>')
    for n in s["notes"]:
        out.append(f'<p class="muted">{escape(n)}</p>')
    out.append("</article>")
    return "".join(out)


def sessions_together(sessions, comparison):
    out = ['<h3>Side by side</h3>',
           '<p class="callout">Each phone tracks its pose in its <strong>own</strong> ARKit frame, which '
           'starts wherever that phone was when its recording began and has no compass direction. '
           'So these paths are drawn separately, each at its own scale; they are not aligned with '
           'each other, and aligning them (or placing them on a map) is out of scope for this check. '
           'ARKit\'s timestamps also count from each phone\'s boot, so start times come from the '
           'video files instead.</p>',
           '<div class="grid">']
    for s in sessions:
        out.append(f'<figure>{path_svg(s, 320, 260, small=True)}<figcaption><a href="#s-{escape(s["name"])}">'
                   f'{escape(s["name"])}</a>: {clock(s["duration"])}, {s["length"]:.0f} m, '
                   f'{len(s["tracking_events"])} tracking losses, {len(s["stretches"])} stretches flagged</figcaption></figure>')
    out.append('</div>')
    out.append(path_legend())
    out.append('<div class="scroll"><table><thead><tr><th>Session</th><th>Started</th><th class="num">After first</th>'
               '<th class="num">Duration</th><th class="num">Shorter than longest</th><th class="num">Length</th>'
               '<th class="num">Mean speed</th></tr></thead><tbody>')
    by_name = {s["name"]: s for s in sessions}
    for row in comparison["sessions"]:
        s = by_name[row["name"]]
        out.append(f'<tr><td>{escape(row["name"])}</td><td>{escape(row["start"])}</td>'
                   f'<td class="num">{row["start_offset"]:.0f} s</td><td class="num">{clock(row["duration"])}</td>'
                   f'<td class="num">{row["shorter_than_longest"]:.1f} s</td><td class="num">{s["length"]:.1f} m</td>'
                   f'<td class="num">{s["mean_speed"]:.2f} m/s</td></tr>')
    out.append("</tbody></table></div>")
    sources = sorted(set(r["start_source"] for r in comparison["sessions"]))
    out.append(f'<p class="muted">Start times from: {escape("; ".join(sources))}.</p>')
    for p in comparison["problems"]:
        out.append(f'<p>{badge(p["severity"])} {escape(p["source"])}: {escape(p["text"])}</p>')
    return "".join(out)


def map_svg(st, width=640, height=420):
    """Stations in metres around their centroid, north up."""
    stations = st["stations"]
    xs = [s["x"] + d for s in stations for d in (-s["accuracy"], s["accuracy"])]
    ys = [s["y"] + d for s in stations for d in (-s["accuracy"], s["accuracy"])]
    f = Frame(xs, ys, width, height, flip_y=True, min_extent=10)
    parts = [f'<svg viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" '
             f'aria-label="Map of the stations in {escape(st["name"])}">',
             f'<rect class="bg" x="0.5" y="0.5" width="{width - 1}" height="{height - 1}" rx="6"/>']
    for s in stations:
        x, y = f(s["x"], s["y"])
        parts.append(f'<circle class="acc" cx="{x:.1f}" cy="{y:.1f}" r="{s["accuracy"] * f.s:.1f}">'
                     f'<title>GPS accuracy {s["accuracy"]:.1f} m</title></circle>')
    by_index = {s["index"]: s for s in stations}
    for sp in st["spacing"]:
        a, b = by_index[sp["from"]], by_index[sp["to"]]
        (x0, y0), (x1, y1) = f(a["x"], a["y"]), f(b["x"], b["y"])
        cls = "link " + " ".join(sp["flags"])
        parts.append(f'<line class="{cls}" x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}">'
                     f'<title>{sp["from"]}→{sp["to"]}: {sp["metres"]:.1f} m</title></line>')
        if "gap" in sp["flags"]:
            parts.append(f'<text class="label" x="{(x0 + x1) / 2:.1f}" y="{(y0 + y1) / 2 - 8:.1f}" '
                         f'text-anchor="middle">{sp["metres"]:.1f} m</text>')
    for s in stations:
        x, y = f(s["x"], s["y"])
        if s["heading"] is not None:
            b = math.radians(s["heading"])
            hx, hy = x + 20 * math.sin(b), y - 20 * math.cos(b)
            parts.append(f'<g><title>Panorama centre faces {s["heading"]:.0f}°</title>'
                         f'<line class="heading" x1="{x:.1f}" y1="{y:.1f}" x2="{hx:.1f}" y2="{hy:.1f}"/>'
                         f'<circle class="heading" cx="{hx:.1f}" cy="{hy:.1f}" r="2"/></g>')
        icon, label = SEVERITY[s["worst"]]
        parts.append(f'<g><title>{s["index"]}. {escape(s["title"])}: {label}</title>'
                     f'<circle class="station s-{s["worst"]}" cx="{x:.1f}" cy="{y:.1f}" r="7"/>'
                     f'<text class="label" x="{x:.1f}" y="{y - 11:.1f}" text-anchor="middle">{s["index"]}</text></g>')
    parts.append(f'<text class="label" x="{width - 20}" y="22" text-anchor="middle">N</text>'
                 f'<path class="heading" d="M{width - 20},28l-4,9h8z"/>'
                 f'<line class="heading" x1="{width - 20}" y1="36" x2="{width - 20}" y2="48"/>')
    parts.append(f.scale_bar())
    parts.append("</svg>")
    return "".join(parts)


def map_legend():
    def dot(sev):
        return f'<svg width="12" height="12" aria-hidden="true"><circle class="s-{sev}" cx="6" cy="6" r="5"/></svg>'

    def line(cls):
        return (f'<svg width="26" height="10" aria-hidden="true"><line class="{cls}" x1="1" y1="5" x2="25" y2="5"/></svg>')

    items = [f"{dot(s)} {SEVERITY[s][1]}" for s in ("ok", "note", "warning", "serious", "critical")]
    items += [f'{line("link")} in time order', f'{line("link gap")} gap over the target',
              f'{line("link untrusted")} closer than the GPS accuracy',
              '<svg width="14" height="14" aria-hidden="true"><circle class="acc" cx="7" cy="7" r="6"/></svg> GPS accuracy',
              '<svg width="20" height="10" aria-hidden="true"><line class="heading" x1="1" y1="5" x2="17" y2="5"/></svg> heading']
    return '<div class="legend">' + "".join(f"<span>{i}</span>" for i in items) + "</div>"


def thumbnail(path):
    """A small inline copy of the capture's thumb.jpg, or None."""
    file = Path(path) / "thumb.jpg"
    if not file.is_file():
        return None
    try:
        from PIL import Image

        with Image.open(file) as img:
            img.thumbnail((192, 96))
            buf = io.BytesIO()
            img.convert("RGB").save(buf, "JPEG", quality=70)
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    except OSError:
        return None


def orb_section(st, captures):
    by_id = {c["id"]: c for c in captures}
    out = [f'<article class="card"><h3>{escape(st["name"])}</h3>']
    if st["stations"]:
        c = st["centroid"]
        out.append(f'<figure>{map_svg(st)}<figcaption>Metres around the stations\' centroid '
                   f'({c["latitude"]:.6f}, {c["longitude"]:.6f}), north up, numbered in the order '
                   f'taken. Hover for details.</figcaption></figure>')
        out.append(map_legend())
    out.append('<div class="scroll"><table><thead><tr><th class="num">#</th><th></th><th>Capture</th><th>Taken</th>'
               '<th class="num">GPS&nbsp;±</th><th class="num">Shots</th><th>Stitch</th><th class="num">Heading</th>'
               '<th>Status</th><th>Problems</th></tr></thead><tbody>')
    index = {s["id"]: s["index"] for s in st["stations"]}
    for cid in st["captures"]:
        c = by_id[cid]
        thumb = thumbnail(c["path"])
        img = f'<img class="thumb" src="{thumb}" alt="">' if thumb else ""
        acc = fmt(c["location"]["accuracy"], ".1f", " m") if c["location"] else "no fix"
        if c["stitch"] in ("good", "fair", "failed"):
            stitch = f'{c["stitch"]}, {c["alignment_degrees"]:.2f}°'
        else:
            stitch = c["stitch"]
        heading = fmt(c["heading_degrees"], ".0f", "°")
        if c["north_reliable"] is False:
            heading += " (unreliable)"
        problems = "<br>".join(escape(p["text"]) for p in c["problems"]) or "–"
        taken = datetime.fromisoformat(c["date"]).strftime("%H:%M:%S&nbsp;UTC")
        out.append(f'<tr><td class="num">{index.get(cid, "–")}</td><td>{img}</td><td>{escape(c["title"])}<br>'
                   f'<span class="muted">{escape(Path(c["path"]).name)}</span></td><td>{taken}</td>'
                   f'<td class="num">{acc}</td><td class="num">{c["shots"]}/{c["planned_shots"]}</td>'
                   f'<td>{escape(stitch)}</td><td class="num">{heading}</td>'
                   f'<td>{badge(orb_checks.worst_severity(c))}</td><td>{problems}</td></tr>')
    out.append("</tbody></table></div>")
    if st["spacing"]:
        spacings = [sp["metres"] for sp in st["spacing"]]
        out.append(f'<p class="muted">Spacing between consecutive stations: median {np.median(spacings):.1f} m, '
                   f'largest {max(spacings):.1f} m (target {orb_checks.STATION_SPACING:g} m, flagged over '
                   f'{orb_checks.MAX_SPACING:g} m).</p>')
    for p in st["problems"]:
        out.append(f'<p>{badge(p["severity"])} {escape(p["text"])}</p>')
    out.append("</article>")
    return "".join(out)


THRESHOLDS = [
    ("Stray", "Walking speed (1 s average)", f"over {stray_checks.MAX_WALK_SPEED:g} m/s",
     f"protocol: about {stray_checks.PROTOCOL_SPEED:g} m/s"),
    ("Stray", "Overlap of frames", f"under {stray_checks.MIN_OVERLAP:.0%} between frames "
     f"{stray_checks.RECON_FRAME_INTERVAL:g} s apart", "assumes reconstruction uses ~2 frames/s"),
    ("Stray", "Tracking: speed between frames", f"over {stray_checks.MAX_PLAUSIBLE_SPEED:g} m/s", "faster than a run"),
    ("Stray", "Tracking: turn rate between frames", f"over {stray_checks.MAX_PLAUSIBLE_TURN_RATE:g}°/s", ""),
    ("Stray", "Tracking: timestamp gap", f"over {stray_checks.MAX_GAP:g} s and {stray_checks.GAP_FACTOR:g}× the usual step", ""),
    ("Stray", "Blur (Laplacian variance)", f"under {stray_checks.BLUR_RATIO:.0%} of the session's median",
     f"a frame every {stray_checks.BLUR_SAMPLE_INTERVAL:g} s"),
    ("Stray", "LiDAR confidence", f"under {stray_checks.MIN_HIGH_CONFIDENCE:.0%} of pixels at confidence 2", "LiDAR range ~5 m"),
    ("Stray", "Phones together", f"started over {stray_checks.START_TOLERANCE:g} s apart, or one "
     f"{stray_checks.DURATION_TOLERANCE:g} s shorter", ""),
    ("Orb", "Stitch alignment", f"good under {orb_checks.ALIGNMENT_GOOD:g}°, failed over {orb_checks.ALIGNMENT_FAILED:g}°", ""),
    ("Orb", "Station spacing", f"over {orb_checks.MAX_SPACING:g} m, or under the GPS accuracy",
     f"plan: every {orb_checks.STATION_SPACING:g} m"),
    ("Orb", "GPS accuracy", f"over {orb_checks.POOR_ACCURACY:g} m", ""),
    ("Orb", "Compass", f"spread over {orb_checks.RELIABLE_NORTH_SPREAD:g}° or uncalibrated", "as Orb's NorthReference"),
    ("Orb", "Shot blur", f"under {stray_checks.BLUR_RATIO:.0%} of the capture's median", "sky scores low too"),
]


def build(sessions, comparison, captures, sets, inputs):
    """Returns (html, summary dict)."""
    problems = []
    for s in sessions:
        problems += session_problems(s)
    if comparison:
        problems += [dict(p, kind="together", where="") for p in comparison["problems"]]
    for c in captures:
        for p in c["problems"]:
            problems.append({"severity": p["severity"], "source": f'Orb: {c["title"]}', "kind": "orb",
                             "where": c["folder"] or "", "text": p["text"]})
    for st in sets:
        for p in st["problems"]:
            problems.append({"severity": p["severity"], "source": f'Orb set: {st["name"]}', "kind": "orb-set",
                             "where": "", "text": p["text"]})
    order = {s: k for k, s in enumerate(orb_checks.SEVERITIES)}
    problems.sort(key=lambda p: order[p["severity"]])
    counts = {s: sum(p["severity"] == s for p in problems) for s in orb_checks.SEVERITIES}

    now = datetime.now(timezone.utc).astimezone()
    out = ['<!doctype html><html lang="en"><head><meta charset="utf-8">'
           '<meta name="viewport" content="width=device-width, initial-scale=1">'
           '<meta name="color-scheme" content="light dark">'
           f'<title>Capture coverage, {now:%Y-%m-%d %H:%M}</title><style>{CSS}</style></head>'
           '<body><main class="viz-root">',
           '<h1>Capture coverage</h1>',
           f'<p class="meta">Generated {now:%Y-%m-%d %H:%M %Z} from {len(sessions)} Stray Scanner '
           f'session(s) and {len(captures)} Orb capture(s): ' + ", ".join(f"<code>{escape(i)}</code>" for i in inputs) + "</p>",
           '<h2>What to re-capture</h2>']
    out.append(tiles([(SEVERITY[s][1], f'{SEVERITY[s][0]} {counts[s]}') for s in orb_checks.SEVERITIES]))
    act = [p for p in problems if p["severity"] in ("critical", "serious")]
    if act:
        out.append('<ul class="todo">')
        for p in act:
            where = f' <span class="where">· {escape(p["where"])}</span>' if p["where"] else ""
            out.append(f'<li><span>{badge(p["severity"])}</span><span><strong>{escape(p["source"])}</strong>'
                       f'{where}<br>{escape(p["text"])}</span></li>')
        out.append("</ul>")
    else:
        out.append(f'<p>{badge("ok")} Nothing needs re-capturing.</p>')
    rest = [p for p in problems if p["severity"] not in ("critical", "serious")]
    if rest:
        out.append(f'<details><summary>{len(rest)} lesser item(s) to check</summary><ul class="todo">')
        for p in rest:
            where = f' <span class="where">· {escape(p["where"])}</span>' if p["where"] else ""
            out.append(f'<li><span>{badge(p["severity"])}</span><span><strong>{escape(p["source"])}</strong>'
                       f'{where}<br>{escape(p["text"])}</span></li>')
        out.append("</ul></details>")

    if sessions:
        out.append("<h2>Stray Scanner sessions</h2>")
        if comparison:
            out.append(sessions_together(sessions, comparison))
        for s in sessions:
            out.append(session_section(s))
    if captures:
        out.append("<h2>Orb captures</h2>")
        out.append('<p class="muted">Grouped by the folder they are filed in on the phone; each group '
                   'is treated as one path of stations.</p>')
        for st in sets:
            out.append(orb_section(st, captures))
    out.append('<h2>Thresholds</h2><div class="scroll"><table><thead><tr><th>Source</th><th>Check</th>'
               '<th>Flagged when</th><th>Why</th></tr></thead><tbody>')
    for row in THRESHOLDS:
        out.append("<tr>" + "".join(f"<td>{escape(c)}</td>" for c in row) + "</tr>")
    out.append('</tbody></table></div><p class="muted">See <code>campus3d/hub/README.md</code> for what '
               'each check measures and its limits.</p></main></body></html>')

    summary = {
        "generated": now.isoformat(timespec="seconds"),
        "inputs": inputs,
        "counts": counts,
        "problems": problems,
        "stray_sessions": [{k: v for k, v in s.items() if k != "_draw"} for s in sessions],
        "stray_together": comparison,
        "orb_captures": captures,
        "orb_sets": sets,
    }
    return "\n".join(out), summary


def plain(obj):
    """Numpy values to Python ones, and NaN to None, so the JSON is strict."""
    if isinstance(obj, dict):
        return {k: plain(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, np.ndarray)):
        return [plain(v) for v in obj]
    if isinstance(obj, np.generic):
        obj = obj.item()
    if isinstance(obj, float) and not math.isfinite(obj):
        return None
    return obj


def to_json(obj):
    return json.dumps(plain(obj), indent=2, allow_nan=False) + "\n"
