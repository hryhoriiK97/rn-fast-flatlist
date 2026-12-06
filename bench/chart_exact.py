"""Chart of the exact-build results: flag off vs on, median of the rounds, per scenario.

Usage: python3 bench/chart_exact.py results/2026-12-06/exact-build media/exact-build
Writes <out>-light.png and <out>-dark.png. Medians come from perf.txt (process= and js= in ms).
"""
import glob
import os
import re
import statistics
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

root, out = sys.argv[1], sys.argv[2]
SCENARIOS = [("img", "Image feed"), ("flat", "Text feed"), ("busy", "Text feed, busy JS")]
VARIANTS = [("A", "FlatList (flag off)"), ("B", "FlatList + patch (flag on)")]


def values(variant, scenario, key):
    vals = []
    for path in glob.glob(os.path.join(root, f"{variant}_{scenario}_*", "perf.txt")):
        m = re.search(rf"{key}=(\d+)", open(path).read().splitlines()[-1])
        vals.append(int(m.group(1)) / 1000)
    return statistics.median(vals)


THEMES = {
    "light": dict(surface="#fcfcfb", ink="#0b0b0b", ink2="#52514e", muted="#898781", grid="#e1e0d9",
                  series={"A": "#eb6834", "B": "#2a78d6"}),
    "dark": dict(surface="#1a1a19", ink="#f0efec", ink2="#c3c2b7", muted="#898781", grid="#2c2c2a",
                 series={"A": "#d95926", "B": "#3987e5"}),
}

for mode, t in THEMES.items():
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.6), dpi=200)
    fig.patch.set_facecolor(t["surface"])
    for ax, (key, title) in zip(axes, [("process", "Whole-app CPU (s)"), ("js", "JS thread CPU (s)")]):
        ax.set_facecolor(t["surface"])
        h = 0.34
        for row, (scen, name) in enumerate(SCENARIOS):
            a, b = values("A", scen, key), values("B", scen, key)
            for k, (v, val) in enumerate([("A", a), ("B", b)]):
                y = row + (k - 0.5) * (h + 0.04)
                ax.barh(y, val, height=h, color=t["series"][v], edgecolor=t["surface"], linewidth=2)
                label = f"{val:.1f}" if v == "A" else f"{val:.1f}  ({(b - a) / a * 100:+.0f}%)"
                ax.text(val + 0.6, y, label, va="center", fontsize=8.5,
                        color=t["ink"] if v == "B" else t["ink2"], fontweight="bold" if v == "B" else "normal")
        ax.set_yticks(range(len(SCENARIOS)), [n for _, n in SCENARIOS], color=t["ink2"], fontsize=9)
        ax.invert_yaxis()
        ax.set_title(title, loc="left", color=t["ink"], fontsize=10.5, fontweight="bold")
        ax.tick_params(axis="x", colors=t["muted"], labelsize=8)
        ax.tick_params(axis="y", length=0)
        ax.grid(axis="x", color=t["grid"], linewidth=0.8)
        ax.set_axisbelow(True)
        for side in ("top", "right", "left"):
            ax.spines[side].set_visible(False)
        ax.spines["bottom"].set_color(t["grid"])
        xmax = max(values("A", s, key) for s, _ in SCENARIOS)
        ax.set_xlim(0, xmax * 1.32)
    handles = [plt.Rectangle((0, 0), 1, 1, color=t["series"][v]) for v, _ in VARIANTS]
    fig.legend(handles, [n for _, n in VARIANTS], loc="upper center", ncol=2, frameon=False,
               fontsize=9, labelcolor=t["ink2"], bbox_to_anchor=(0.5, 1.0))
    fig.text(0.01, 0.01, "OSCAL TIGER 8 (low end), React Native 0.89.0-rc.5 release, max-speed flings, median of 3 rounds. "
             "Blank area 0% in every run.", fontsize=7.5, color=t["muted"])
    fig.tight_layout(rect=(0, 0.04, 1, 0.92))
    fig.savefig(f"{out}-{mode}.png", facecolor=t["surface"])
    print(f"{out}-{mode}.png")
